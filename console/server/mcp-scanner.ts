/**
 * MCP Scene Scanner — spawns the VrseBuilder MCP server as a child process and
 * queries the Unity scene for art objects via unity_search_all_loaded_scenes.
 * Returns an ArtSceneCatalog without needing a full Claude Agent SDK session.
 *
 * Migrated unity-mcp-pro → VrseBuilder MCP: find_gameobjects →
 * unity_search_all_loaded_scenes, get_hierarchy → unity_scene_hierarchy,
 * get_components → unity_gameobject_components, open_scene → unity_scene_open.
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
      await client.callTool('unity_search_all_loaded_scenes', {
        name_pattern: '___vrseclaw_ping___',
        limit: 1,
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
  /** Not provided by unity_search_all_loaded_scenes; derived from hierarchy where needed. */
  childCount?: number;
  active?: boolean;
  sceneName?: string;
}

/**
 * Query GameObjects across all loaded scenes via the VrseBuilder MCP parity tool
 * `unity_search_all_loaded_scenes` (replaces unity-mcp-pro `find_gameobjects`).
 * Maps the old params (query→name_pattern, max_results→limit) and unwraps the new
 * `{ matches: [...] }` response shape. JSON parse failures yield []; connection
 * errors (thrown by callTool) propagate to the caller.
 */
async function searchLoadedScenes(
  client: McpClient,
  namePattern: string,
  limit: number,
  opts: { includeInactive?: boolean; regex?: boolean } = {},
): Promise<FindResult[]> {
  const raw = await client.callTool('unity_search_all_loaded_scenes', {
    name_pattern: namePattern,
    limit,
    include_inactive: opts.includeInactive ?? true,
    ...(opts.regex ? { regex: true } : {}),
  });
  try {
    // VrseBuilder MCP wraps every tool payload as { success, data: <C# result> };
    // unity-mcp-pro returned the C# result unwrapped. Unwrap .data when present.
    const root = JSON.parse(raw) as { data?: { matches?: FindResult[] }; matches?: FindResult[] };
    const payload = root?.data ?? root;
    return payload?.matches ?? [];
  } catch {
    return [];
  }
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
    const matches = await searchLoadedScenes(client, prefix, 500, { includeInactive: true });
    return matches.filter(r => r.name.startsWith(prefix));
  });

  const resultSets = await Promise.all(queries);
  let allResults = resultSets.flat();

  // Fallback: if no prefixed objects, search under known art hierarchy roots.
  // Connection errors surface from searchLoadedScenes; parse failures yield [].
  if (allResults.length === 0) {
    for (const rootName of ART_HIERARCHY_ROOTS) {
      const rootMatches = await searchLoadedScenes(client, rootName, 5, { includeInactive: true });
      const rootObj = rootMatches.find(r => r.name === rootName);
      if (!rootObj) continue;
      // unity_search_all_loaded_scenes requires a non-empty name_pattern (an empty
      // pattern errors), so enumerate every object with a match-any regex, then
      // scope by path prefix to this root's direct/2nd-level descendants.
      const descendants = await searchLoadedScenes(client, '.', 500, { includeInactive: true, regex: true });
      const scoped = descendants.filter(r =>
        r.path.startsWith(rootObj.path + '/') &&
        r.path.split('/').length <= rootObj.path.split('/').length + 3
      );
      if (scoped.length > 0) {
        allResults = scoped;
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
  active?: boolean;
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
        await client.callTool('unity_scene_open', { path: scenePath });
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
      const matches = await searchLoadedScenes(client, prefix, 500, { includeInactive: true });
      return matches.filter(r => r.name.startsWith(prefix));
    });

    const resultSets = await Promise.all(queries);
    let allResults = resultSets.flat();

    // Fallback: if no prefixed objects found, search for objects under known
    // art hierarchy roots (e.g. #h1Meshes in Philips BGS projects).
    // Connection errors propagate from searchLoadedScenes; parse failures yield [].
    if (allResults.length === 0) {
      console.log('[McpScanner] No prefixed art objects found — trying hierarchy root fallback');
      for (const rootName of ART_HIERARCHY_ROOTS) {
        const rootMatches = await searchLoadedScenes(client, rootName, 5, { includeInactive: true });
        const rootObj = rootMatches.find(r => r.name === rootName);
        if (!rootObj) continue;
        // unity_search_all_loaded_scenes requires a non-empty name_pattern (an empty
        // pattern errors), so enumerate every object with a match-any regex, then
        // scope by path prefix (direct + 2nd-level children only).
        const descendants = await searchLoadedScenes(client, '.', 500, { includeInactive: true, regex: true });
        const scoped = descendants.filter(r =>
          r.path.startsWith(rootObj.path + '/') &&
          r.path.split('/').length <= rootObj.path.split('/').length + 3
        );
        if (scoped.length > 0) {
          console.log(`[McpScanner] Found art root "${rootName}" with ${scoped.length} descendants — scanning`);
          allResults = scoped;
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

    // Step 1.5: Get full scene hierarchy ONCE (for children lookup).
    // unity_scene_hierarchy accepts { maxDepth } and wraps roots in { hierarchy: [...] }.
    // Its nodes do NOT carry a `path` field (unlike unity-mcp-pro's get_hierarchy),
    // so we compute each node's hierarchy path while indexing — matching the C#
    // GetHierarchyPath format (root/child/grandchild, no leading slash) used by
    // unity_search_all_loaded_scenes result paths, so the lookup keys line up.
    const hierarchyMap = new Map<string, HierarchyNode>();
    try {
      const hierRaw = await client.callTool('unity_scene_hierarchy', { maxDepth: 3 });
      // Unwrap the VrseBuilder MCP { success, data: {...} } envelope (old MCP was unwrapped).
      const hierRoot = JSON.parse(hierRaw);
      const hierData = hierRoot?.data ?? hierRoot;
      function indexHierarchy(node: HierarchyNode, parentPath: string) {
        const path = parentPath ? `${parentPath}/${node.name}` : node.name;
        node.path = path;
        hierarchyMap.set(path, node);
        if (node.children) node.children.forEach(c => indexHierarchy(c, path));
      }
      const roots: HierarchyNode[] = Array.isArray(hierData?.hierarchy)
        ? hierData.hierarchy
        : Array.isArray(hierData)
          ? hierData
          : (hierData?.name || hierData?.path)
            ? [hierData]
            : [];
      roots.forEach(root => indexHierarchy(root, ''));
    } catch {
      // Hierarchy unavailable — children will be empty (graceful degradation)
      console.log('[McpScanner] unity_scene_hierarchy failed — children data will be empty');
    }

    // Step 2: For each object, get components in batches (children from hierarchy map)
    const enhancedObjects: ArtSceneObjectEnhanced[] = [];
    const batches = batchArray(baseResults, 10);

    for (const batch of batches) {
      const enrichments = await Promise.allSettled(
        batch.map(async (r) => {
          // Get components via unity_gameobject_components (replaces unity-mcp-pro
          // get_components). Param is 'path'; pass include_properties:false to skip
          // the heavy serialized-property payload — the scanner only needs type names.
          let components: string[] = [];
          try {
            const compRaw = await client.callTool('unity_gameobject_components', {
              path: r.path,
              include_properties: false,
            });
            const compRoot = JSON.parse(compRaw);
            const compData = compRoot?.data ?? compRoot;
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
          // unity_search_all_loaded_scenes doesn't return childCount; fall back to
          // the children resolved from the hierarchy tree.
          childCount: r.childCount ?? children.length,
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
  cachedFullCatalog = null;
  fullCacheTimestamp = 0;
  fullCacheScenePath = undefined;
}

// ─── Full Catalog Scanner (prefix-agnostic — every renderer-bearing art object) ─
//
// The enhanced scanner above keys off VRse prefixes (GRB_/TCH_/…) and only falls
// back to a narrow hierarchy-root sweep. For the source picker we must list EVERY
// real art object regardless of naming, so a storyboard can bind sources without
// the art scene being pre-tagged.
//
// Strategy: a single unity_scene_hierarchy call returns the whole active scene with
// each node's component type-names inline — so we get names, paths, components and
// children in ONE round trip (no per-object component fetches). We keep nodes that
// carry a renderer (MeshRenderer / SkinnedMeshRenderer) — i.e. actual geometry a
// user would source — and skip pure container/empty/system nodes.

let cachedFullCatalog: EnhancedArtSceneCatalog | null = null;
let fullCacheTimestamp = 0;
let fullCacheScenePath: string | undefined;

const RENDERER_COMPONENT_HINTS = ['MeshRenderer', 'SkinnedMeshRenderer'];

/**
 * Scan the (active or opened) scene for ALL renderer-bearing objects, independent
 * of VRse naming prefixes. Backs the storyboard source picker.
 *
 * @param forceRefresh - bypass the 5-minute cache
 * @param scenePath - if provided, opens this scene first (so its objects are active)
 */
export async function scanFullCatalog(forceRefresh = false, scenePath?: string): Promise<EnhancedArtSceneCatalog> {
  if (
    !forceRefresh &&
    cachedFullCatalog &&
    Date.now() - fullCacheTimestamp < ENHANCED_CACHE_TTL_MS &&
    (!scenePath || fullCacheScenePath === scenePath)
  ) {
    return cachedFullCatalog;
  }

  const startTime = Date.now();
  const client = await getSharedClient();

  // Open the art scene if requested so its objects are in the ACTIVE scene
  // (unity_scene_hierarchy reports the active scene only).
  if (scenePath) {
    console.log(`[McpScanner] (full) Opening scene: ${scenePath}`);
    try {
      await client.callTool('unity_scene_open', { path: scenePath });
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to open art scene "${scenePath}": ${msg}`);
    }
  }

  // One hierarchy call — components are inline on every node.
  let roots: HierarchyNode[] = [];
  try {
    const hierRaw = await client.callTool('unity_scene_hierarchy', { maxDepth: 20, maxNodes: 10000 });
    const hierRoot = JSON.parse(hierRaw);
    const hierData = hierRoot?.data ?? hierRoot;
    roots = Array.isArray(hierData?.hierarchy)
      ? hierData.hierarchy
      : Array.isArray(hierData)
        ? hierData
        : (hierData?.name || hierData?.path)
          ? [hierData]
          : [];
    if (hierData?.truncated) {
      console.warn('[McpScanner] (full) unity_scene_hierarchy truncated — some deep objects may be missing; raise maxNodes if the picker is incomplete.');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`unity_scene_hierarchy failed during full catalog scan: ${msg}`);
  }

  const enhancedObjects: ArtSceneObjectEnhanced[] = [];

  function walk(node: HierarchyNode, parentPath: string): void {
    const path = parentPath ? `${parentPath}/${node.name}` : node.name;
    const components = node.components ?? [];
    const childNodes = node.children ?? [];

    if (components.some(c => RENDERER_COMPONENT_HINTS.includes(c))) {
      const children: ArtSceneObjectChild[] = childNodes.map(c => ({
        name: c.name,
        path: `${path}/${c.name}`,
        components: c.components ?? [],
      }));
      enhancedObjects.push({
        name: node.name,
        path,
        childCount: childNodes.length,
        prefix: detectPrefix(node.name),
        components,
        children,
        hasAnimator: hasComponent(components, 'Animator'),
        hasGameObjectQuery: hasComponent(components, 'GameObjectQuery'),
        hasGrabbable: hasComponent(components, 'GrabbableWrapper') || hasComponent(components, 'Grabbable'),
        hasPlacePoint: hasComponent(components, 'PlacePointWrapper') || hasComponent(components, 'PlacePoint'),
        hasPivotLimiter: hasComponent(components, 'PivotRotateLimiter'),
        isActive: node.active !== false,
        derivedNames: detectDerivedNames(children),
      });
    }

    for (const c of childNodes) walk(c, path);
  }
  for (const r of roots) walk(r, '');

  enhancedObjects.sort((a, b) => a.name.localeCompare(b.name));

  const catalog: EnhancedArtSceneCatalog = {
    scenePath: scenePath || 'scanned-via-mcp-full',
    scannedAt: new Date().toISOString(),
    scanDurationMs: Date.now() - startTime,
    objects: enhancedObjects,
    stats: computeCatalogStats(enhancedObjects),
  };

  cachedFullCatalog = catalog;
  fullCacheTimestamp = Date.now();
  fullCacheScenePath = scenePath;
  return catalog;
}
