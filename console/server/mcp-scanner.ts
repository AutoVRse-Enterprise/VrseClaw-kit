/**
 * MCP Scene Scanner — spawns unity-mcp-pro as a child process and queries
 * the Unity scene for art objects via find_gameobjects.
 * Returns an ArtSceneCatalog without needing a full Claude Agent SDK session.
 */

import { spawn, type ChildProcess } from 'child_process';
import type {
  ArtSceneCatalog,
  ArtSceneObject,
  ArtSceneObjectEnhanced,
  ArtSceneObjectChild,
  EnhancedArtSceneCatalog,
} from '../lib/art-scene-catalog';
import { detectPrefix, computeCatalogStats } from '../lib/art-scene-catalog';

// ─── MCP JSON-RPC Transport ─────────────────────────────────────────────────

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number;
  result?: { content?: Array<{ type: string; text: string }> };
  error?: { code: number; message: string };
}

class McpClient {
  private process: ChildProcess;
  private nextId = 1;
  private pending = new Map<number, {
    resolve: (value: JsonRpcResponse) => void;
    reject: (reason: Error) => void;
  }>();
  private buffer = '';
  private dead = false;
  /**
   * Set to true when a tool call fails with "Unity editor is not connected".
   * The next getSharedClient() call will re-run waitForUnityConnection before
   * reusing this instance, rather than returning a handle whose Unity side is gone.
   */
  public needsReconnect = false;

  constructor(serverPath: string) {
    this.process = spawn('node', [serverPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env },
    });

    this.process.stdout!.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString();
      this.processBuffer();
    });

    this.process.stderr!.on('data', (chunk: Buffer) => {
      // Log MCP server stderr for debugging but don't fail
      const msg = chunk.toString().trim();
      if (msg) console.log('[McpScanner] MCP stderr:', msg);
    });

    const onDeath = (why: string) => {
      if (this.dead) return;
      this.dead = true;
      for (const { reject } of this.pending.values()) {
        reject(new Error(`MCP client process ${why}`));
      }
      this.pending.clear();
      // If the module-scope singleton points at us, clear it so the next
      // getSharedClient() call respawns cleanly.
      if (sharedClient === this) {
        sharedClient = null;
      }
    };
    this.process.on('exit', (code, signal) => onDeath(`exited (code=${code}, signal=${signal})`));
    this.process.on('error', (err) => onDeath(`errored: ${err.message}`));
  }

  isDead(): boolean {
    return this.dead;
  }

  private processBuffer(): void {
    // MCP SDK 1.27+ uses newline-delimited JSON (one JSON object per line)
    while (true) {
      const newlineIndex = this.buffer.indexOf('\n');
      if (newlineIndex === -1) break;

      const line = this.buffer.slice(0, newlineIndex).replace(/\r$/, '');
      this.buffer = this.buffer.slice(newlineIndex + 1);

      if (!line.trim()) continue; // skip empty lines

      try {
        const msg = JSON.parse(line) as JsonRpcResponse;
        if (msg.id != null && this.pending.has(msg.id)) {
          const { resolve } = this.pending.get(msg.id)!;
          this.pending.delete(msg.id);
          resolve(msg);
        }
      } catch {
        // Ignore non-JSON lines
      }
    }
  }

  private send(request: JsonRpcRequest): void {
    const body = JSON.stringify(request);
    this.process.stdin!.write(body + '\n');
  }

  async request(method: string, params?: Record<string, unknown>): Promise<JsonRpcResponse> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request timed out: ${method}`));
      }, 15000);

      this.pending.set(id, {
        resolve: (res) => { clearTimeout(timer); resolve(res); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });

      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  async initialize(): Promise<void> {
    await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'vrsebot-console-scanner', version: '1.0.0' },
    });
    // Send initialized notification (no id = notification, newline-delimited)
    const body = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' });
    this.process.stdin!.write(body + '\n');
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    const res = await this.request('tools/call', { name, arguments: args });
    if (res.error) {
      // If Unity has detached from the MCP server, mark this client for
      // reconnect so the next getSharedClient() call re-runs waitForUnityConnection.
      if (res.error.message.includes('Unity editor is not connected')) {
        this.needsReconnect = true;
      }
      throw new Error(`MCP tool error: ${res.error.message}`);
    }
    const textContent = res.result?.content?.find(c => c.type === 'text');
    return textContent?.text ?? '';
  }

  close(): void {
    for (const { reject } of this.pending.values()) {
      reject(new Error('MCP client closed'));
    }
    this.pending.clear();
    this.process.kill();
  }
}

// ─── Persistent scanner MCP client (singleton) ──────────────────────────────
//
// A single long-lived MCP server process is spawned at backend boot via
// initScannerMcp() and reused for every scan. This avoids the race where the
// old per-scan spawn+kill pattern issued tool calls before Unity's plugin
// (which polls ports 6605-6609 on a 3s interval) had a chance to connect.

let sharedClient: McpClient | null = null;
let sharedClientPromise: Promise<McpClient> | null = null;

/**
 * Poll a cheap MCP tool until Unity attaches or a deadline elapses.
 * Unity's MCP Pro plugin polls ports 6605-6609 every 3 seconds, so we give
 * it up to 15 seconds to notice the freshly-spawned server and connect.
 */
async function waitForUnityConnection(client: McpClient): Promise<void> {
  const deadline = Date.now() + 15_000;
  let lastError: unknown = null;
  while (Date.now() < deadline) {
    try {
      await client.callTool('find_gameobjects', {
        query: '___vrseclaw_ping___',
        max_results: 1,
        include_inactive: false,
      });
      // Any response (even an empty one) means Unity is attached.
      client.needsReconnect = false;
      return;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Unity editor is not connected')) {
        // Keep polling — Unity's next reconnect cycle should pick us up.
        client.needsReconnect = false; // reset after each poll iteration
        await new Promise(r => setTimeout(r, 500));
        continue;
      }
      // Any other error is a real failure, not a wait.
      throw err;
    }
  }
  const suffix = lastError instanceof Error ? ` (last error: ${lastError.message})` : '';
  throw new Error(
    'Unity editor is not connected to the MCP server. Open the Unity project and check that the "Unity MCP Pro" window shows "Connected" (not "Waiting for MCP server..."), then retry.' + suffix
  );
}

/**
 * Return the persistent scanner MCP client, spawning one if needed.
 * Concurrent callers share a single spawn promise.
 */
async function getSharedClient(): Promise<McpClient> {
  if (sharedClient && !sharedClient.isDead() && !sharedClient.needsReconnect) {
    return sharedClient;
  }
  // If a stale client is marked for reconnect but its process is still alive,
  // just re-run waitForUnityConnection against it rather than respawning.
  if (sharedClient && !sharedClient.isDead() && sharedClient.needsReconnect) {
    const existing = sharedClient;
    await waitForUnityConnection(existing);
    return existing;
  }
  if (sharedClientPromise) {
    return sharedClientPromise;
  }

  const serverPath = process.env.UNITY_MCP_SERVER_PATH?.trim();
  if (!serverPath) {
    throw new Error('UNITY_MCP_SERVER_PATH is not configured in .env.local');
  }

  sharedClientPromise = (async () => {
    const client = new McpClient(serverPath);
    try {
      await client.initialize();
      await waitForUnityConnection(client);
      sharedClient = client;
      return client;
    } catch (err) {
      // Spawn failed — kill the child so we don't leak a zombie, and clear
      // the promise so the next caller can retry.
      try { client.close(); } catch { /* ignore */ }
      throw err;
    } finally {
      sharedClientPromise = null;
    }
  })();

  return sharedClientPromise;
}

/**
 * Spawn the persistent scanner MCP client at backend boot.
 * Safe to call when Unity is not running — logs a warning and returns without
 * crashing the server. The next on-demand scan will retry the spawn.
 */
export async function initScannerMcp(): Promise<void> {
  const serverPath = process.env.UNITY_MCP_SERVER_PATH?.trim();
  if (!serverPath) {
    console.warn('[McpScanner] UNITY_MCP_SERVER_PATH is not set — scanner disabled until configured.');
    return;
  }
  try {
    await getSharedClient();
    console.log('[McpScanner] Persistent MCP client ready, Unity attached.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Unity editor is not connected')) {
      console.warn('[McpScanner] Unity editor is not running yet — scanner will reconnect on demand.');
    } else {
      console.error('[McpScanner] Failed to spawn persistent MCP client:', msg);
    }
  }
}

/** Kill the persistent scanner MCP client, e.g. on server shutdown. */
export function shutdownScannerMcp(): void {
  if (sharedClient) {
    try { sharedClient.close(); } catch { /* ignore */ }
    sharedClient = null;
  }
  sharedClientPromise = null;
}

// ─── Art Object Prefixes ────────────────────────────────────────────────────

const ART_PREFIXES = ['GRB_', 'TCH_', 'SMP_', 'PVT_', 'PP_'];

/**
 * Hierarchy root names that typically contain art scene objects when
 * VRse prefixes are not used (e.g. Philips BGS projects).
 */
const ART_HIERARCHY_ROOTS = ['#h1Meshes', '#h1 Meshes', 'Art', 'ArtScene', 'Meshes'];

// ─── Scanner ────────────────────────────────────────────────────────────────

interface FindResult {
  name: string;
  path: string;
  childCount: number;
  active?: boolean;
}

/**
 * Scan the active Unity scene for art objects via MCP.
 * Spawns the MCP server, queries for each prefix, deduplicates, and returns a catalog.
 */
export async function scanArtCatalog(): Promise<ArtSceneCatalog> {
  const client = await getSharedClient();

  // Query for objects by each prefix in parallel. Connection errors propagate;
  // only JSON parse failures are swallowed (in which case that prefix just
  // contributes zero results).
  const queries = ART_PREFIXES.map(async (prefix) => {
    const raw = await client.callTool('find_gameobjects', {
      query: prefix,
      max_results: 500,
      include_inactive: true,
    });
    try {
      const data = JSON.parse(raw) as { results?: FindResult[] };
      return (data.results ?? []).filter(r => r.name.startsWith(prefix));
    } catch {
      return [];
    }
  });

  const resultSets = await Promise.all(queries);
  let allResults = resultSets.flat();

  // Fallback: if no prefixed objects, search under known art hierarchy roots.
  // Per-root try/catch only swallows the "root not found" case — connection
  // errors will surface when the next client.callTool() is invoked.
  if (allResults.length === 0) {
    for (const rootName of ART_HIERARCHY_ROOTS) {
      const raw = await client.callTool('find_gameobjects', {
        query: rootName, max_results: 1, include_inactive: true,
      });
      let rootObj: FindResult | undefined;
      try {
        const data = JSON.parse(raw) as { results?: FindResult[] };
        rootObj = data.results?.find(r => r.name === rootName);
      } catch {
        continue;
      }
      if (rootObj && rootObj.childCount > 0) {
        const descRaw = await client.callTool('find_gameobjects', {
          query: '', max_results: 500, include_inactive: true,
        });
        try {
          const descData = JSON.parse(descRaw) as { results?: FindResult[] };
          allResults = (descData.results ?? []).filter(r =>
            r.path.startsWith(rootObj!.path + '/') &&
            r.path.split('/').length <= rootObj!.path.split('/').length + 3
          );
        } catch {
          allResults = [];
        }
        break;
      }
    }
  }

  // Deduplicate by path
  const seen = new Set<string>();
  const objects: ArtSceneObject[] = [];

  for (const r of allResults) {
    if (seen.has(r.path)) continue;
    seen.add(r.path);
    objects.push({
      name: r.name,
      path: r.path,
      hasAnimator: false, // Not critical for matching — would need get_components per object
      childCount: r.childCount ?? 0,
    });
  }

  // Sort by name for consistency
  objects.sort((a, b) => a.name.localeCompare(b.name));

  return {
    scenePath: 'scanned-via-mcp',
    scannedAt: new Date().toISOString(),
    objects,
  };
}

// ─── Enhanced Scanner (deep scan with components + children) ───────────────

let cachedEnhancedCatalog: EnhancedArtSceneCatalog | null = null;
let enhancedCacheTimestamp = 0;
const ENHANCED_CACHE_TTL_MS = 300_000; // 5 minutes

interface ComponentInfo {
  name: string;
  type: string;
}

interface HierarchyNode {
  name: string;
  path: string;
  children?: HierarchyNode[];
  components?: string[];
}

/** Batch an array into chunks of a given size */
function batchArray<T>(arr: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    batches.push(arr.slice(i, i + size));
  }
  return batches;
}

/** Detect derived child names from children list */
function detectDerivedNames(children: ArtSceneObjectChild[]): ArtSceneObjectEnhanced['derivedNames'] {
  let meshChild: string | null = null;
  let tooltip: string | null = null;
  let ghostHighlight: string | null = null;
  let placePoint: string | null = null;

  for (const child of children) {
    const n = child.name;
    if (n.endsWith('_Mesh') && !meshChild) meshChild = n;
    if (n.endsWith('_ToolTip') && !tooltip) tooltip = n;
    if (n.endsWith('_GhostHighlight') && !ghostHighlight) ghostHighlight = n;
    if (n.endsWith('_PlacePoint') && !placePoint) placePoint = n;
  }

  return { meshChild, tooltip, ghostHighlight, placePoint };
}

/** Check if a component list contains a given component name (partial match) */
function hasComponent(components: string[], search: string): boolean {
  return components.some(c => c.toLowerCase().includes(search.toLowerCase()));
}

/**
 * Enhanced scan: finds objects by prefix, then queries components + children for each.
 * Returns rich catalog with component data, children, and derived name detection.
 *
 * @param forceRefresh - bypass cache
 * @param scenePath - if provided, opens this scene in Unity before scanning
 *                    (e.g. "Assets/Scenes/Art/LoadAFT_Art.unity")
 */
export async function scanEnhancedCatalog(forceRefresh = false, scenePath?: string): Promise<EnhancedArtSceneCatalog> {
  // Return cached if fresh (only if same scene or no scene specified)
  if (
    !forceRefresh &&
    cachedEnhancedCatalog &&
    Date.now() - enhancedCacheTimestamp < ENHANCED_CACHE_TTL_MS &&
    (!scenePath || cachedEnhancedCatalog.scenePath === scenePath)
  ) {
    return cachedEnhancedCatalog;
  }

  const startTime = Date.now();
  const client = await getSharedClient();

  // NOTE: no outer try/finally — the shared client is process-lifetime,
  // managed by initScannerMcp/shutdownScannerMcp. Any error propagates to
  // the HTTP handler, which surfaces it to the UI. The bare block below
  // preserves the original body's indentation and scoping from when this
  // was wrapped in a try { } finally { client.close(); }.
  {
    // Step 0: Open the art scene if a path was provided
    if (scenePath) {
      console.log(`[McpScanner] Opening scene: ${scenePath}`);
      try {
        await client.callTool('open_scene', { path: scenePath });
        // Wait briefly for scene to finish loading
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[McpScanner] Failed to open scene "${scenePath}": ${msg}`);
        throw new Error(`Failed to open art scene "${scenePath}": ${msg}`);
      }
    }

    // Step 1: Find all objects by prefix. Connection errors propagate;
    // only JSON parse failures are swallowed.
    const queries = ART_PREFIXES.map(async (prefix) => {
      const raw = await client.callTool('find_gameobjects', {
        query: prefix,
        max_results: 500,
        include_inactive: true,
      });
      try {
        const data = JSON.parse(raw) as { results?: FindResult[] };
        return (data.results ?? []).filter(r => r.name.startsWith(prefix));
      } catch {
        return [];
      }
    });

    const resultSets = await Promise.all(queries);
    let allResults = resultSets.flat();

    // Fallback: if no prefixed objects found, search for objects under known
    // art hierarchy roots (e.g. #h1Meshes in Philips BGS projects).
    // Connection errors propagate; only the "root missing / bad JSON" case is caught.
    if (allResults.length === 0) {
      console.log('[McpScanner] No prefixed art objects found — trying hierarchy root fallback');
      for (const rootName of ART_HIERARCHY_ROOTS) {
        const raw = await client.callTool('find_gameobjects', {
          query: rootName,
          max_results: 1,
          include_inactive: true,
        });
        let rootObj: FindResult | undefined;
        try {
          const data = JSON.parse(raw) as { results?: FindResult[] };
          rootObj = data.results?.find(r => r.name === rootName);
        } catch {
          continue;
        }
        if (rootObj && rootObj.childCount > 0) {
          console.log(`[McpScanner] Found art root "${rootName}" with ${rootObj.childCount} children — scanning descendants`);
          // Get all objects that have this root in their path
          // We query broadly and filter by path prefix
          const descRaw = await client.callTool('find_gameobjects', {
            query: '',
            max_results: 500,
            include_inactive: true,
          });
          try {
            const descData = JSON.parse(descRaw) as { results?: FindResult[] };
            allResults = (descData.results ?? []).filter(r =>
              r.path.startsWith(rootObj!.path + '/') &&
              // Exclude deep system children (keep only direct and 2nd-level children)
              r.path.split('/').length <= rootObj!.path.split('/').length + 3
            );
          } catch {
            allResults = [];
          }
          break;
        }
      }
    }

    // Deduplicate by path
    const seen = new Set<string>();
    const baseResults: FindResult[] = [];
    for (const r of allResults) {
      if (seen.has(r.path)) continue;
      seen.add(r.path);
      baseResults.push(r);
    }

    // Step 1.5: Get full scene hierarchy ONCE (for children lookup)
    // get_hierarchy only accepts { max_depth } — no per-object root_path param
    const hierarchyMap = new Map<string, HierarchyNode>();
    try {
      const hierRaw = await client.callTool('get_hierarchy', { max_depth: 3 });
      const hierData = JSON.parse(hierRaw);
      function indexHierarchy(node: HierarchyNode) {
        if (node.path) hierarchyMap.set(node.path, node);
        if (node.children) node.children.forEach(indexHierarchy);
      }
      if (hierData.path) {
        indexHierarchy(hierData);
      } else if (Array.isArray(hierData)) {
        (hierData as HierarchyNode[]).forEach(indexHierarchy);
      } else if (hierData.hierarchy) {
        // Some MCP versions wrap in { hierarchy: [...] }
        const roots = Array.isArray(hierData.hierarchy) ? hierData.hierarchy : [hierData.hierarchy];
        roots.forEach(indexHierarchy);
      }
    } catch {
      // Hierarchy unavailable — children will be empty (graceful degradation)
      console.log('[McpScanner] get_hierarchy failed — children data will be empty');
    }

    // Step 2: For each object, get components in batches (children from hierarchy map)
    const enhancedObjects: ArtSceneObjectEnhanced[] = [];
    const batches = batchArray(baseResults, 10);

    for (const batch of batches) {
      const enrichments = await Promise.allSettled(
        batch.map(async (r) => {
          // Get components — parameter is 'path', NOT 'game_object_path'
          let components: string[] = [];
          try {
            const compRaw = await client.callTool('get_components', {
              path: r.path,
            });
            const compData = JSON.parse(compRaw);
            if (Array.isArray(compData.components)) {
              components = (compData.components as ComponentInfo[]).map(c => c.type || c.name);
            } else if (Array.isArray(compData)) {
              components = (compData as ComponentInfo[]).map(c => c.type || c.name);
            }
          } catch {
            // Components query failed — continue with empty list
          }

          // Look up children from pre-fetched hierarchy (no per-object MCP call)
          let children: ArtSceneObjectChild[] = [];
          const hierNode = hierarchyMap.get(r.path);
          if (hierNode?.children) {
            children = hierNode.children.map(c => ({
              name: c.name,
              path: c.path ?? '',
              components: c.components ?? [],
            }));
          }

          return { findResult: r, components, children };
        })
      );

      for (const result of enrichments) {
        if (result.status !== 'fulfilled') continue;
        const { findResult: r, components, children } = result.value;

        const enhanced: ArtSceneObjectEnhanced = {
          name: r.name,
          path: r.path,
          childCount: r.childCount ?? 0,
          prefix: detectPrefix(r.name),
          components,
          children,
          hasAnimator: hasComponent(components, 'Animator'),
          hasGameObjectQuery: hasComponent(components, 'GameObjectQuery'),
          hasGrabbable: hasComponent(components, 'GrabbableWrapper') || hasComponent(components, 'Grabbable'),
          hasPlacePoint: hasComponent(components, 'PlacePointWrapper') || hasComponent(components, 'PlacePoint'),
          hasPivotLimiter: hasComponent(components, 'PivotRotateLimiter'),
          isActive: r.active !== false,
          derivedNames: detectDerivedNames(children),
        };

        enhancedObjects.push(enhanced);
      }
    }

    // Sort by name
    enhancedObjects.sort((a, b) => a.name.localeCompare(b.name));

    const catalog: EnhancedArtSceneCatalog = {
      scenePath: scenePath || 'scanned-via-mcp',
      scannedAt: new Date().toISOString(),
      scanDurationMs: Date.now() - startTime,
      objects: enhancedObjects,
      stats: computeCatalogStats(enhancedObjects),
    };

    // Cache result
    cachedEnhancedCatalog = catalog;
    enhancedCacheTimestamp = Date.now();

    return catalog;
  }
}

/** Clear the enhanced catalog cache (useful for testing or manual invalidation) */
export function clearEnhancedCatalogCache(): void {
  cachedEnhancedCatalog = null;
  enhancedCacheTimestamp = 0;
}
