import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import * as nodePath from 'path';
import type WebSocket from 'ws';
import { captureGitDiff } from './git-diff';
import { readEnvFile } from './env-file';
import {
  insertBuild,
  updateBuild,
  getBuild,
  insertLogEntry,
  insertActivityItem,
  writeActivityImage,
  getLogsForBuild,
  getActivityForBuild,
  getBuildThread,
} from './db/index';
import {
  type Stage,
  type StageMap,
  makeInitialStageMap,
  inferStageFromToolWithInput,
  inferStageFromText,
  advanceStageMap,
  finalizeStageMap,
  extractArtifactPath,
  stageIndex,
} from './stage-parser';
import { interpretToolCall, interpretToolResult } from './tool-activity-interpreter';
import type { ActivityItem } from '../lib/types';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ClaudeEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'error' | 'done' | 'stage_change';
  stage?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolResultId?: string;
  content?: string;
  timestamp: number;
}

export interface BuildState {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  prompt: string;
  storyboardName?: string;
  stages: StageMap;
  startedAt?: Date;
  eventBuffer: ClaudeEvent[]; // replay buffer for reconnects
  abortController?: AbortController;
  artifactPaths: Set<string>;  // files written during this build
  claudeSessionId?: string;    // captured from first system/init message
  // Token usage accumulators (updated live per assistant turn)
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  numTurns: number;
  // Visual Activity Feed
  activityBuffer: ActivityItem[];
  pendingToolCalls: Map<string, { toolName: string; toolInput: Record<string, unknown> }>;
  lastScreenshotTime: number;
  // Continuation tracking
  isContinuation: boolean;     // true for continueRun() and resumeSession() builds
  parentBuildId?: string;      // source build ID for continue/resume
  // Stage timing instrumentation
  stageTimings: Record<string, { start: number; end?: number }>;
  // Open Project / prime / SOP-generation support
  kind: 'full' | 'prime' | 'continuation' | 'generate';
  projectPaths?: ProjectPaths;
  primeMtimes?: Record<string, number>;
}

export interface ProjectPaths {
  artScene: string;
  devScene?: string;
  storyJson?: string;
}

interface WsMessage {
  type: string;
  [key: string]: unknown;
}

// ─── Pre-build helpers ───────────────────────────────────────────────────────

/**
 * Extract art_scene and dev_scene paths from a storyboard prompt.
 * Works with both YAML frontmatter and <storyboard_file> XML wrappers.
 */
/**
 * Default container paths under QueryObjects in the dev scene.
 * Read by VRseBatchSetup.cs at task execution time. Storyboard frontmatter can
 * override per-module via `container_paths:` block; defaults match the standard
 * VRse hierarchy template.
 */
const DEFAULT_CONTAINER_PATHS = {
  grabbable: 'QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Grabbable',
  touchable: 'QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Touchable',
  placepoint: 'QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Placepoint',
  props: 'QueryObjects/#h1 Story Objects/#h2 Non Interactables/#h3 Props',
  spawnPointsRoot: 'Spawn Points',
} as const;

interface ScenePaths {
  artScene: string;
  devScene?: string;
  storyJson?: string;
  storyJsonMode?: 'new' | 'append';
  containerPaths: typeof DEFAULT_CONTAINER_PATHS;
  artSceneRoot: string;
}

function extractScenePaths(prompt: string): ScenePaths | null {
  const artMatch = prompt.match(/art_scene:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
  if (!artMatch) return null;
  const artScene = artMatch[1].trim();

  const devMatch = prompt.match(/dev_scene:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
  const devScene = devMatch ? devMatch[1].trim() : undefined;

  const sjMatch = prompt.match(/story_json:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
  const storyJson = sjMatch ? sjMatch[1].trim() : undefined;

  const sjmMatch = prompt.match(/story_json_mode:\s*["']?(new|append)["']?\s*(?:\n|$)/);
  const storyJsonMode = (sjmMatch ? sjmMatch[1].trim() : 'new') as 'new' | 'append';

  // Derive artSceneRoot from filename: "Assets/.../Foo.unity" → "Foo"
  const artSceneRoot = (artScene.split(/[\\/]/).pop() ?? '').replace(/\.unity$/i, '');

  // Container paths default; storyboard can override per-module via container_paths: block.
  // Format: container_paths: { grabbable: "...", touchable: "...", placepoint: "...", props: "...", spawnPointsRoot: "..." }
  const containerPaths = { ...DEFAULT_CONTAINER_PATHS };
  const cpBlockMatch = prompt.match(/container_paths:\s*\{([^}]+)\}/);
  if (cpBlockMatch) {
    const block = cpBlockMatch[1];
    for (const key of Object.keys(DEFAULT_CONTAINER_PATHS) as Array<keyof typeof DEFAULT_CONTAINER_PATHS>) {
      const re = new RegExp(`${key}:\\s*["']([^"']+)["']`);
      const m = block.match(re);
      if (m) (containerPaths as Record<string, string>)[key] = m[1];
    }
  }

  return { artScene, devScene, storyJson, storyJsonMode, containerPaths, artSceneRoot };
}

/**
 * Build the prompt sent to Claude for an Open Project prime. Read-only by design:
 * we explicitly instruct the agent not to modify anything, only to populate its
 * session memory with project state so future corrections are fast and accurate.
 */
function buildPrimePrompt(paths: ProjectPaths): string {
  const lines = [
    `<project>`,
    `art_scene: ${paths.artScene}`,
  ];
  if (paths.devScene)  lines.push(`dev_scene: ${paths.devScene}`);
  if (paths.storyJson) lines.push(`story_json: ${paths.storyJson}`);
  lines.push(`</project>`, ``);

  const storyTarget = paths.storyJson ?? '<the project Story JSON>';
  const sceneTarget = paths.devScene ?? paths.artScene;

  lines.push(
    `This is a PRIME load, not a build. Do exactly these steps and then stop — do not modify anything:`,
    ``,
    `1. Read ${storyTarget} (the full file).`,
    `2. Read Assets/Editor/LastGOQIds.json (if it exists; otherwise note that it doesn't).`,
    `3. Run scan_enhanced on ${sceneTarget} to capture the current object hierarchy.`,
    `4. Take ONE screenshot of the current scene state via the Unity MCP.`,
    `5. Write a brief summary: project name, chapter count, placed-object count, and any obvious issues.`,
    ``,
    `Do NOT modify any files. Do NOT create or move objects. The user will issue follow-up`,
    `instructions after this prime completes. The point of this load is to populate your session`,
    `with the project's current state so subsequent corrections can act on it directly.`,
  );

  return lines.join('\n');
}

/**
 * Build the prompt for a SOP→storyboard GENERATION session. This is NOT a build:
 * the agent runs the parse-sop-to-storyboard skill to turn an SOP/rough storyboard
 * into a VRse-format storyboard `.md`, writes it to Assets/Storyboards/<name>.md, and
 * stops — it must NOT open Unity, scan, or modify any scene. Source binding is done
 * later by the console's catalog picker, so the agent leaves objects WITHOUT
 * `[source: …]` (logical name + (type) only).
 */
interface GenerateScenePaths {
  project?: string;
  artScene: string;
  devScene?: string;
  storyJson?: string;
}

/** Build the exact YAML frontmatter the generated storyboard must start with, from
 *  user-supplied scene paths — so the model NEVER invents/guesses project config. */
function buildGenerateFrontmatter(name: string, scene: GenerateScenePaths): string {
  const lines = [
    '---',
    `module: "${name}"`,
    `project: "${scene.project?.trim() || name}"`,
    'formatVersion: 2.0',
    `art_scene: "${scene.artScene}"`,
  ];
  if (scene.devScene)  lines.push(`dev_scene: "${scene.devScene}"`);
  if (scene.storyJson) lines.push(`story_json: "${scene.storyJson}"`);
  lines.push(
    'story_json_mode: new',
    'defaults:',
    '  firstWarningTimer: 30',
    '  lastWarningTimer: 20',
    '---',
  );
  return lines.join('\n');
}

function buildGeneratePrompt(sopText: string, name: string, scene: GenerateScenePaths): string {
  const outPath = `Assets/Storyboards/${name}.md`;
  const frontmatter = buildGenerateFrontmatter(name, scene);
  return [
    `<sop_file path="${name}">`,
    sopText,
    `</sop_file>`,
    ``,
    `This is a STORYBOARD GENERATION task, not a build. Use the parse-sop-to-storyboard skill`,
    `to convert the SOP above into a VRse-compatible storyboard, then STOP.`,
    ``,
    `Rules:`,
    `1. Write the finished storyboard to ${outPath} in ONE Write call (then Edit only if needed). This file is the deliverable.`,
    `2. The file MUST begin with EXACTLY this frontmatter — copy it verbatim, do NOT change, add, or invent any scene path or field (these are the user's real project paths):`,
    ``,
    frontmatter,
    ``,
    `3. Declare each object as \`- Alias (type)\` and DO NOT add \`[source: …]\` — source binding`,
    `   is done afterward in the console via the catalog picker. Placepoints keep [allows:]/[on:],`,
    `   spawn points keep [near:]. Do NOT require GRB_/TCH_/PP_/SP_ art prefixes.`,
    `4. Do NOT open Unity, do NOT scan the scene, do NOT create/move objects, do NOT run a build.`,
    `5. Work efficiently: lean on the skill's rules; don't re-read large reference files unless necessary.`,
    `6. STOP as soon as ${outPath} is written — do NOT print the full storyboard back (the console reads it from disk) and do NOT emit a separate parse log unless trivially cheap. A short one-line confirmation is enough.`,
  ].join('\n');
}

/**
 * Extract storyboard content from a build prompt.
 * Returns the storyboard XML block or YAML frontmatter content.
 */
function extractStoryboardContext(prompt: string): string | null {
  // Try XML wrapper first: <storyboard_file ...>...</storyboard_file>
  const xmlMatch = prompt.match(/<storyboard_file[^>]*>[\s\S]*?<\/storyboard_file>/);
  if (xmlMatch) return xmlMatch[0];

  // Try <storyboard>...</storyboard> with optional closing tag (match to end if unclosed)
  const rawMatch = prompt.match(/<storyboard>[\s\S]*?(?:<\/storyboard>|$)/);
  if (rawMatch) return rawMatch[0];

  // Try bare YAML frontmatter with storyboard content
  const yamlMatch = prompt.match(/---\s*\nmodule:[\s\S]*?---[\s\S]+/);
  if (yamlMatch) return yamlMatch[0];

  return null;
}

// ─── Watchdog timeout (ms) ────────────────────────────────────────────────────
const WATCHDOG_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes of silence triggers warning

// ─── BuildManager ─────────────────────────────────────────────────────────────

class BuildManager extends EventEmitter {
  private queue: BuildState[] = [];
  private active: BuildState | null = null;
  private clients: Map<string, Set<WebSocket>> = new Map();
  /** Clients subscribed to global build events (dashboard connections, no buildId) */
  private globalClients: Set<WebSocket> = new Set();
  private watchdogTimer: NodeJS.Timeout | null = null;

  // ── Enqueue ──────────────────────────────────────────────────────────────

  async enqueue(prompt: string, storyboardName?: string): Promise<string> {
    const id = uuidv4();
    const now = Date.now();

    const build: BuildState = {
      id,
      status: 'queued',
      prompt,
      storyboardName,
      stages: makeInitialStageMap(),
      eventBuffer: [],
      artifactPaths: new Set(),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      numTurns: 0,
      activityBuffer: [],
      pendingToolCalls: new Map(),
      lastScreenshotTime: 0,
      isContinuation: false,
      stageTimings: {},
      kind: 'full',
    };

    this.queue.push(build);

    await insertBuild({
      id,
      status: 'queued',
      prompt,
      storyboard_name: storyboardName ?? null,
      stages: JSON.stringify(build.stages),
      created_at: now,
      kind: 'full',
    });

    // Kick off processing without blocking
    void this.processQueue();

    // Notify all queued builds of their new positions
    this.broadcastQueuePositions();

    // Tell global subscribers (dashboard) a new build was created
    this.broadcastGlobal({ type: 'build_created', buildId: id });

    return id;
  }

  // ── Open Project: prime ───────────────────────────────────────────────────

  /**
   * Enqueue an Open Project prime — a short read-only session that loads project
   * state into Claude's memory without running the 9-stage build pipeline. The
   * resulting build can then be the root of a correction thread.
   *
   * Returns the new build ID.
   */
  async primeProject(paths: ProjectPaths): Promise<string> {
    const id = uuidv4();
    const now = Date.now();

    const prompt = buildPrimePrompt(paths);

    // A prime has no 9-stage pipeline — start with an empty stage map. The
    // build page detects kind === 'prime' and renders a single "Loading
    // project" row instead of the 9 stages.
    const build: BuildState = {
      id,
      status: 'queued',
      prompt,
      stages: {} as StageMap,
      eventBuffer: [],
      artifactPaths: new Set(),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      numTurns: 0,
      activityBuffer: [],
      pendingToolCalls: new Map(),
      lastScreenshotTime: 0,
      isContinuation: false,
      stageTimings: {},
      kind: 'prime',
      projectPaths: paths,
    };

    this.queue.push(build);

    await insertBuild({
      id,
      status: 'queued',
      prompt,
      storyboard_name: null,
      stages: JSON.stringify(build.stages),
      created_at: now,
      kind: 'prime',
      project_paths: JSON.stringify(paths),
    });

    void this.processQueue();
    this.broadcastQueuePositions();
    this.broadcastGlobal({ type: 'build_created', buildId: id });

    return id;
  }

  // ── SOP → Storyboard generation ───────────────────────────────────────────

  /**
   * Enqueue a storyboard-generation session: a read-only-to-Unity Claude session
   * that runs parse-sop-to-storyboard on the supplied SOP text and writes a VRse
   * storyboard to Assets/Storyboards/<name>.md. No 9-stage pipeline, no scene
   * mutation. The produced .md then appears in the wizard's storyboard list.
   * Returns the new build ID.
   */
  async generateStoryboard(sopText: string, name: string, scene: GenerateScenePaths): Promise<string> {
    // Guard against stacking: refuse if a generation for the same name is already
    // queued or running (prevents accidental double-clicks from piling up serial
    // sessions that overwrite each other's output).
    const pending = [this.active, ...this.queue].some(
      b => b != null && b.kind === 'generate' && b.storyboardName === name
        && (b.status === 'queued' || b.status === 'running'),
    );
    if (pending) {
      const err = new Error(`A storyboard generation for "${name}" is already queued or running — wait for it to finish or cancel it first.`) as Error & { code?: string };
      err.code = 'DUPLICATE_GENERATE';
      throw err;
    }

    const id = uuidv4();
    const now = Date.now();
    const prompt = buildGeneratePrompt(sopText, name, scene);

    const build: BuildState = {
      id,
      status: 'queued',
      prompt,
      storyboardName: name,
      stages: {} as StageMap, // no pipeline — build page renders a single row
      eventBuffer: [],
      artifactPaths: new Set(),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      numTurns: 0,
      activityBuffer: [],
      pendingToolCalls: new Map(),
      lastScreenshotTime: 0,
      isContinuation: false,
      stageTimings: {},
      kind: 'generate',
    };

    this.queue.push(build);

    await insertBuild({
      id,
      status: 'queued',
      prompt,
      storyboard_name: name,
      stages: JSON.stringify(build.stages),
      created_at: now,
      kind: 'generate',
    });

    void this.processQueue();
    this.broadcastQueuePositions();
    this.broadcastGlobal({ type: 'build_created', buildId: id });

    return id;
  }

  // ── Client registration ───────────────────────────────────────────────────

  registerClient(buildId: string, ws: WebSocket): void {
    if (!this.clients.has(buildId)) {
      this.clients.set(buildId, new Set());
    }
    this.clients.get(buildId)!.add(ws);

    // Always rehydrate from DB + in-memory together. In-memory may be ahead of
    // DB by a few ms (writes are fire-and-forget), so dedup by a tuple key.
    void this.sendReplayFromMerged(buildId, ws).catch((err) => {
      console.error(`[BuildManager] sendReplayFromMerged failed for ${buildId}:`, err);
    });
  }

  /**
   * Load logs + activity from DB, merge with any in-memory state (active or queued
   * build), dedup, and send replay + activity_replay over the WS.
   */
  private async sendReplayFromMerged(buildId: string, ws: WebSocket): Promise<void> {
    const inMemory = this.findBuild(buildId);

    // Status + stages: prefer in-memory (live), fall back to DB row.
    let status: string;
    let stages: unknown;
    if (inMemory) {
      status = inMemory.status;
      stages = inMemory.stages;
    } else {
      const dbBuild = await getBuild(buildId);
      if (!dbBuild) return; // build doesn't exist anywhere
      status = dbBuild.status;
      try { stages = JSON.parse(dbBuild.stages); } catch { stages = {}; }
    }

    // ── Logs: DB rows + in-memory eventBuffer, deduped by (timestamp, type, content) ──
    const [dbLogs, dbActivity] = await Promise.all([
      getLogsForBuild(buildId),
      getActivityForBuild(buildId),
    ]);

    const eventsFromDb: ClaudeEvent[] = dbLogs.map((row) => ({
      type: row.type as ClaudeEvent['type'],
      stage: row.stage ?? undefined,
      toolName: row.tool_name ?? undefined,
      content: row.content ?? undefined,
      timestamp: row.timestamp,
    }));

    const eventKey = (e: ClaudeEvent) => `${e.timestamp}|${e.type}|${e.content ?? ''}`;
    const seenEvents = new Set(eventsFromDb.map(eventKey));
    const mergedEvents = [...eventsFromDb];
    if (inMemory) {
      for (const e of inMemory.eventBuffer) {
        const k = eventKey(e);
        if (!seenEvents.has(k)) {
          seenEvents.add(k);
          mergedEvents.push(e);
        }
      }
      mergedEvents.sort((a, b) => a.timestamp - b.timestamp);
    }

    this.sendToWs(ws, {
      type: 'replay',
      buildId,
      status,
      stages,
      events: mergedEvents,
    } as WsMessage);

    // ── Activity items: DB rows (paths → imageUrl) + in-memory (still has imageData) ──
    const activityFromDb: ActivityItem[] = dbActivity.map((row) => {
      let metadata: Record<string, unknown> | undefined;
      if (row.metadata) {
        try { metadata = JSON.parse(row.metadata) as Record<string, unknown>; } catch { /* */ }
      }
      const item: ActivityItem & { imageUrl?: string } = {
        id: row.id,
        category: row.category as ActivityItem['category'],
        title: row.title,
        detail: row.detail ?? undefined,
        metadata,
        toolName: row.tool_name ?? undefined,
        stage: row.stage ?? undefined,
        timestamp: row.timestamp,
      };
      if (row.image_path) {
        // Frontend fetches via /api/activity-images/{buildId}/{itemId}
        item.imageUrl = `/api/activity-images/${encodeURIComponent(buildId)}/${encodeURIComponent(row.id)}`;
      }
      return item;
    });

    const seenActivity = new Set(activityFromDb.map((i) => i.id));
    const mergedActivity = [...activityFromDb];
    if (inMemory) {
      for (const item of inMemory.activityBuffer) {
        if (!seenActivity.has(item.id)) {
          seenActivity.add(item.id);
          mergedActivity.push(item);
        }
      }
      mergedActivity.sort((a, b) => a.timestamp - b.timestamp);
    }

    if (mergedActivity.length > 0) {
      this.sendToWs(ws, {
        type: 'activity_replay',
        buildId,
        items: mergedActivity,
      } as WsMessage);
    }
  }

  unregisterClient(buildId: string, ws: WebSocket): void {
    const set = this.clients.get(buildId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        this.clients.delete(buildId);
      }
    }
  }

  // ── Global (dashboard) client registration ────────────────────────────────

  /** Register a client that wants all build lifecycle events (no specific buildId). */
  registerGlobalClient(ws: WebSocket): void {
    this.globalClients.add(ws);
    // Send current queue state immediately so dashboard is up-to-date on connect
    this.sendToWs(ws, {
      type: 'connected',
      buildId: null,
      queueDepth: this.queue.length,
      activeBuildId: this.active?.id ?? null,
      timestamp: Date.now(),
    });
  }

  unregisterGlobalClient(ws: WebSocket): void {
    this.globalClients.delete(ws);
  }

  // ── Cancel ────────────────────────────────────────────────────────────────

  cancelBuild(buildId: string): void {
    const build = this.findBuild(buildId);
    if (!build) return;

    build.abortController?.abort();
    build.status = 'cancelled';

    // Remove from queue if not started
    this.queue = this.queue.filter((b) => b.id !== buildId);

    void updateBuild(buildId, {
      status: 'cancelled',
      completed_at: Date.now(),
    });

    this.broadcast(buildId, {
      type: 'build_cancelled',
      buildId,
    });

    // Notify dashboard that the build list changed
    this.broadcastGlobal({ type: 'build_cancelled', buildId });
  }

  // ── Internal: find build in queue or active ───────────────────────────────

  private findBuild(id: string): BuildState | undefined {
    if (this.active?.id === id) return this.active;
    return this.queue.find((b) => b.id === id);
  }

  // ── Internal: queue processor ─────────────────────────────────────────────

  private async processQueue(): Promise<void> {
    if (this.active !== null) return; // already running one
    if (this.queue.length === 0) return;

    const build = this.queue.shift()!;
    this.active = build;

    try {
      await this.run(build);
    } catch (err) {
      // Outer safety net – run() should handle its own errors
      console.error('[BuildManager] Unhandled error in run():', err);
    } finally {
      this.active = null;
      this.broadcastQueuePositions(); // update remaining queued builds
      void this.processQueue();       // process next
    }
  }

  // ── Internal: run a build via Claude Agent SDK ────────────────────────────

  private async run(build: BuildState): Promise<void> {
    build.status = 'running';
    build.startedAt = new Date();

    await updateBuild(build.id, {
      status: 'running',
    });

    this.broadcast(build.id, {
      type: 'build_started',
      buildId: build.id,
      timestamp: Date.now(),
    });

    const abortController = new AbortController();
    build.abortController = abortController;

    this.startWatchdog(build);

    try {
      // Dynamically import to avoid issues at module load time
      const { query } = await import('@anthropic-ai/claude-agent-sdk');

      let currentStage: Stage | undefined;

      // If this build has a session to resume/continue, pass it to the SDK.
      // claudeSessionId is only pre-set for resume and continue builds (not fresh ones).
      const isResume = !!build.claudeSessionId;
      // Re-read .env.local each build so settings UI changes (model, max turns)
      // take effect on the next build without needing a dev-server restart.
      const envFile  = readEnvFile();
      const maxTurns = parseInt(envFile.MAX_TURNS ?? process.env.MAX_TURNS ?? '100', 10) || 100;
      const model    = (envFile.CLAUDE_MODEL ?? process.env.CLAUDE_MODEL ?? '').trim() || undefined;

      const modelEvent: ClaudeEvent = {
        type: 'text',
        content: `[Build] Using model: ${model ?? 'sdk-default'}`,
        timestamp: Date.now(),
      };
      this.bufferAndBroadcast(build, modelEvent);
      await insertLogEntry(build.id, modelEvent);

      // ── Pre-build: cold-start cleanup ────────────────────────────────────
      // Every build is a fresh iteration by default. Wipes stale JSON artifacts so the
      // model can't lean on prior-build state. Skipped only when storyboard frontmatter
      // declares `story_json_mode: append` (the explicit resume signal).
      // Cleanup surfaces:
      //   - LastGOQIds.json    → '[]' (empty ID map; no false-positive resume detection)
      //   - batch_tasks.json   → '{"tasks":[]}' (no leaked task list)
      //   - art_summary.json   → deleted (regenerated by `00 List Art Scene Objects`)
      //   - ArtSceneObjects.txt→ deleted (sibling to art_summary.json)
      //   - <storyJson>        → empty shell (only on mode=new; skipped on append)
      //   - <storyJson>.bak.*  → all backup files in the same directory deleted
      // Dev-scene module objects are cleared by the `clear_module_objects` batch task at the
      // start of `batch_tasks.json` (handled by VRseBatchSetup, not the orchestrator).
      const cwd = process.env.VRSEBOT_CWD?.trim();
      if (cwd && !build.isContinuation && build.kind !== 'prime' && build.kind !== 'generate') {
        const scenePathsForCleanup = extractScenePaths(build.prompt);
        const isColdStart = scenePathsForCleanup?.storyJsonMode !== 'append';

        if (isColdStart) {
          try {
            const cleanups: Array<{ rel: string; mode: 'truncate' | 'delete'; content?: string }> = [
              { rel: 'Assets/Editor/LastGOQIds.json', mode: 'truncate', content: '[]\n' },
              { rel: 'Assets/Editor/batch_tasks.json', mode: 'truncate', content: '{\n  "tasks": []\n}\n' },
              { rel: 'Assets/Editor/art_summary.json', mode: 'delete' },
              { rel: 'Assets/Editor/ArtSceneObjects.txt', mode: 'delete' },
            ];

            // Truncate output Story JSON to an empty shell on mode=new
            if (scenePathsForCleanup?.storyJson) {
              cleanups.push({
                rel: scenePathsForCleanup.storyJson,
                mode: 'truncate',
                content: '{\n  "name": "",\n  "formatVersion": 2.0,\n  "chapters": [],\n  "defaults": ""\n}\n',
              });
            }

            const cleared: string[] = [];
            for (const c of cleanups) {
              const full = nodePath.join(cwd, c.rel);
              try {
                if (c.mode === 'truncate' && c.content) {
                  fs.mkdirSync(nodePath.dirname(full), { recursive: true });
                  fs.writeFileSync(full, c.content);
                  cleared.push(`truncated ${c.rel}`);
                } else if (c.mode === 'delete' && fs.existsSync(full)) {
                  fs.unlinkSync(full);
                  cleared.push(`deleted ${c.rel}`);
                }
              } catch (err) {
                console.error(`[BuildManager] Cold-start cleanup failed for ${c.rel}:`, err);
              }
            }

            // Delete .bak.* files alongside the Story JSON (overwrite-protection backups from prior builds)
            if (scenePathsForCleanup?.storyJson) {
              try {
                const storyDir = nodePath.dirname(nodePath.join(cwd, scenePathsForCleanup.storyJson));
                if (fs.existsSync(storyDir)) {
                  let bakCount = 0;
                  for (const f of fs.readdirSync(storyDir)) {
                    if (f.includes('.bak.') || f.endsWith('.bak')) {
                      fs.unlinkSync(nodePath.join(storyDir, f));
                      bakCount++;
                    }
                  }
                  if (bakCount > 0) cleared.push(`deleted ${bakCount} .bak file(s)`);
                }
              } catch (err) {
                console.error('[BuildManager] Cold-start .bak cleanup failed:', err);
              }
            }

            const cleanupEvent: ClaudeEvent = {
              type: 'text',
              content: `[Pre-build] Cold-start cleanup: ${cleared.length > 0 ? cleared.join('; ') : 'nothing to clear'}`,
              timestamp: Date.now(),
            };
            this.bufferAndBroadcast(build, cleanupEvent);
            await insertLogEntry(build.id, cleanupEvent);
          } catch (err) {
            console.error('[BuildManager] Cold-start cleanup block failed:', err);
          }
        } else {
          const skipEvent: ClaudeEvent = {
            type: 'text',
            content: `[Pre-build] Cold-start cleanup SKIPPED (story_json_mode: append) — using existing state`,
            timestamp: Date.now(),
          };
          this.bufferAndBroadcast(build, skipEvent);
          await insertLogEntry(build.id, skipEvent);
        }
      }

      // ── Pre-build: write BuildConfig.json from storyboard scene paths ────
      // Prevents stale config from a prior module build from contaminating this one.
      if (cwd) {
        const scenePaths = extractScenePaths(build.prompt);
        if (scenePaths) {
          try {
            const configPath = nodePath.join(cwd, 'Assets/Editor/BuildConfig.json');
            const configData: Record<string, unknown> = { artScene: scenePaths.artScene };
            if (scenePaths.devScene) configData.devScene = scenePaths.devScene;
            configData.artSceneRoot = scenePaths.artSceneRoot;
            configData.containerPaths = scenePaths.containerPaths;
            fs.writeFileSync(configPath, JSON.stringify(configData, null, 2) + '\n');

            const sysEvent: ClaudeEvent = {
              type: 'text',
              content: `[Pre-build] Wrote BuildConfig.json — artScene: ${scenePaths.artScene}${scenePaths.devScene ? `, devScene: ${scenePaths.devScene}` : ''}, artSceneRoot: ${scenePaths.artSceneRoot}`,
              timestamp: Date.now(),
            };
            this.bufferAndBroadcast(build, sysEvent);
            await insertLogEntry(build.id, sysEvent);
          } catch (err) {
            console.error('[BuildManager] Failed to pre-write BuildConfig.json:', err);
          }
        }
      }

      // ── Pre-build: write storyboard to disk for agent reference ──────────
      // Survives context compression — agent can re-read from disk on long builds.
      const storyboardContent = extractStoryboardContext(build.prompt);
      if (storyboardContent && cwd) {
        try {
          const sbPath = nodePath.join(cwd, 'Assets/Editor/CurrentBuildStoryboard.md');
          fs.writeFileSync(sbPath, storyboardContent);
          const sbEvent: ClaudeEvent = {
            type: 'text',
            content: `[Pre-build] Wrote storyboard to Assets/Editor/CurrentBuildStoryboard.md (${storyboardContent.length} chars)`,
            timestamp: Date.now(),
          };
          this.bufferAndBroadcast(build, sbEvent);
          await insertLogEntry(build.id, sbEvent);
        } catch (err) {
          console.error('[BuildManager] Failed to write storyboard file:', err);
        }
      }

      // ── Pre-build: truncate TempVRseConverter.cs generated section ────────
      // For fresh builds only — removes stale prior-module menu items so the
      // agent doesn't waste time reading/appending to a 2000-line file.
      if (cwd && !build.isContinuation && build.kind !== 'prime' && build.kind !== 'generate') {
        try {
          const converterPath = nodePath.join(cwd, 'Assets/Editor/TempVRseConverter.cs');
          if (fs.existsSync(converterPath)) {
            const converterContent = fs.readFileSync(converterPath, 'utf-8');
            const marker = '// === GENERATED MENU ITEMS BELOW ===';
            const markerIdx = converterContent.indexOf(marker);
            if (markerIdx !== -1) {
              // Keep boilerplate up to and including the marker, close the class
              const truncated = converterContent.substring(0, markerIdx + marker.length) + '\n}\n';
              fs.writeFileSync(converterPath, truncated);
              const truncEvent: ClaudeEvent = {
                type: 'text',
                content: `[Pre-build] Truncated TempVRseConverter.cs generated section (${converterContent.length} → ${truncated.length} chars)`,
                timestamp: Date.now(),
              };
              this.bufferAndBroadcast(build, truncEvent);
              await insertLogEntry(build.id, truncEvent);
            }
          }
        } catch (err) {
          console.error('[BuildManager] Failed to truncate converter:', err);
        }
      }

      // ── Pre-build: write BuildContext.json with key file paths ─────────────
      // Gives the agent a single reference for storyboard, IDs, catalogs, and scene paths
      // instead of spending 2-3 minutes discovering them via Glob.
      //
      // **Embeds Story JSON skeleton + translation-table guide DIRECTLY** so the agent
      // gets them automatically when it reads BuildContext.json (always required).
      // Removes the "model didn't read templates" failure mode without forcing a
      // separate Read tool call. Trade: ~3KB extra in BuildContext.json per build.
      if (cwd) {
        try {
          const scenePaths = extractScenePaths(build.prompt);

          // Resolve skill template paths — try global first, fall back to project-local override.
          const homedir = require('os').homedir();
          const skeletonGlobal = nodePath.join(homedir, '.claude/skills/vrse-module-pipeline/templates/full-module-skeleton.json');
          const guideGlobal    = nodePath.join(homedir, '.claude/skills/vrse-module-pipeline/templates/skeleton-guide.md');
          const skeletonLocal  = nodePath.join(cwd, '.claude/skills/vrse-module-pipeline/templates/full-module-skeleton.json');
          const guideLocal     = nodePath.join(cwd, '.claude/skills/vrse-module-pipeline/templates/skeleton-guide.md');

          const readIfExists = (...candidates: string[]): string | null => {
            for (const p of candidates) {
              try { if (fs.existsSync(p)) return fs.readFileSync(p, 'utf-8'); } catch {}
            }
            return null;
          };

          const skeletonContent = readIfExists(skeletonLocal, skeletonGlobal);
          const guideContent    = readIfExists(guideLocal, guideGlobal);

          const buildContext: Record<string, unknown> = {
            storyboardPath: storyboardContent ? 'Assets/Editor/CurrentBuildStoryboard.md' : null,
            idMapPath: 'Assets/Editor/LastGOQIds.json',
            artSummaryPath: 'Assets/Editor/art_summary.json',
            batchTasksPath: 'Assets/Editor/batch_tasks.json',
            catalogs: {
              actions: '.claude/skills/action-catalog.md',
              triggers: '.claude/skills/trigger-catalog.md',
              moments: '.claude/skills/moment-templates.md',
            },
            // Templates are EMBEDDED (not referenced) so the model receives them
            // automatically when reading BuildContext.json — no separate Read needed,
            // no chance the model "forgets" to consult them.
            templates: {
              fullModuleSkeleton: skeletonContent ?? '<<<SKELETON_NOT_FOUND — re-install vrse-module-pipeline skill>>>',
              skeletonGuide: guideContent ?? '<<<SKELETON_GUIDE_NOT_FOUND — re-install vrse-module-pipeline skill>>>',
            },
            ...(scenePaths ? { scenePaths } : {}),
          };
          fs.writeFileSync(
            nodePath.join(cwd, 'Assets/Editor/BuildContext.json'),
            JSON.stringify(buildContext, null, 2) + '\n'
          );
          const skeletonOk = skeletonContent !== null;
          const guideOk    = guideContent !== null;
          const ctxEvent: ClaudeEvent = {
            type: 'text',
            content: `[Pre-build] Wrote BuildContext.json with key file paths + embedded templates (skeleton: ${skeletonOk ? `${skeletonContent!.length} chars` : 'MISSING'}, guide: ${guideOk ? `${guideContent!.length} chars` : 'MISSING'})`,
            timestamp: Date.now(),
          };
          this.bufferAndBroadcast(build, ctxEvent);
          await insertLogEntry(build.id, ctxEvent);
        } catch (err) {
          console.error('[BuildManager] Failed to write BuildContext.json:', err);
        }
      }

      // Build MCP servers map — SDK does NOT auto-read .mcp.json, must be explicit
      const mcpServerPath = process.env.UNITY_MCP_SERVER_PATH?.trim();
      const mcpServers = mcpServerPath
        ? {
            // Key = the MCP tool-call prefix the agent sees (mcp__<key>__*). Must be 'vrsebuilder'
            // to match the renamed interactive .mcp.json key — the server binary is VrseBuilder MCP
            // (path from UNITY_MCP_SERVER_PATH), so an honest label avoids the "looks like old unity-mcp-pro" confusion.
            'vrsebuilder': {
              type: 'stdio' as const,
              command: 'node',
              args: [mcpServerPath],
              env: {},
            },
          }
        : undefined;

      const queryOptions = {
        cwd: process.env.VRSEBOT_CWD || (() => { throw new Error('VRSEBOT_CWD not set — configure Unity Project Path in Settings'); })(),
        permissionMode: 'bypassPermissions' as const,
        allowDangerouslySkipPermissions: true,
        maxTurns,
        abortController,
        // CRITICAL: Load project CLAUDE.md + .claude/skills from the VRseBot cwd
        settingSources: ['project' as const, 'user' as const],
        ...(mcpServers ? { mcpServers } : {}),
        ...(model ? { model } : {}),
        ...(isResume && build.claudeSessionId
          ? { resume: build.claudeSessionId }
          : {}),
      };

      for await (const message of query({
        prompt: build.prompt,
        options: queryOptions,
      })) {
        // Reset watchdog on every message
        this.startWatchdog(build);

        if (abortController.signal.aborted) break;

        // ── Token usage accumulation ─────────────────────────────────────
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rawMsg = message as any;
        if (rawMsg.type === 'assistant') {
          // Per-turn usage from each assistant BetaMessage
          const usage = (rawMsg.message ?? rawMsg)?.usage;
          if (usage) {
            build.inputTokens    += usage.input_tokens             ?? 0;
            build.outputTokens   += usage.output_tokens            ?? 0;
            build.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
            // Broadcast live update so the UI can show running totals
            this.broadcast(build.id, {
              type: 'stats_update',
              buildId: build.id,
              inputTokens:     build.inputTokens,
              outputTokens:    build.outputTokens,
              cacheReadTokens: build.cacheReadTokens,
              numTurns:        build.numTurns,
            });
          }
        }

        // The final `result` message contains cumulative totals — use them
        // to overwrite accumulated values for accuracy, and capture num_turns.
        if (rawMsg.type === 'result') {
          if (rawMsg.usage) {
            build.inputTokens     = rawMsg.usage.input_tokens             ?? build.inputTokens;
            build.outputTokens    = rawMsg.usage.output_tokens            ?? build.outputTokens;
            build.cacheReadTokens = rawMsg.usage.cache_read_input_tokens  ?? build.cacheReadTokens;
          }
          if (typeof rawMsg.num_turns === 'number') {
            build.numTurns = rawMsg.num_turns;
          }
        }

        // Parse the SDK message into our ClaudeEvent format
        const events = this.parseMessage(message, currentStage);

        for (const event of events) {
          // ── Stage inference ──────────────────────────────────────────────
          let inferredStage: Stage | undefined;

          if (event.type === 'tool_call' && event.toolName) {
            // Use input-aware inference for tool calls
            inferredStage = inferStageFromToolWithInput(
              event.toolName,
              (event.toolInput as Record<string, unknown>) ?? {}
            );

            // Collect artifact paths (files written by Write/Edit)
            const artifact = extractArtifactPath(
              event.toolName,
              (event.toolInput as Record<string, unknown>) ?? {}
            );
            if (artifact) build.artifactPaths.add(artifact);

          } else if (event.type === 'text' && event.content) {
            // Require weight >= 2 from text to avoid false triggers on
            // incidental keyword matches in long responses
            inferredStage = inferStageFromText(event.content, 2);
          }

          // Only advance — never regress
          if (inferredStage && inferredStage !== currentStage) {
            const { map, changed } = advanceStageMap(build.stages, inferredStage);
            if (changed) {
              // ── Stage timing instrumentation ─────────────────────────────
              const now = Date.now();
              if (currentStage && build.stageTimings[currentStage]) {
                build.stageTimings[currentStage].end = now;
              }
              build.stageTimings[inferredStage] = { start: now };

              currentStage = inferredStage;
              build.stages = map;

              const stageEvent: ClaudeEvent = {
                type: 'stage_change',
                stage: currentStage,
                content: `→ Stage: ${currentStage}`,
                timestamp: Date.now(),
              };

              this.bufferAndBroadcast(build, stageEvent);
              await insertLogEntry(build.id, stageEvent);

              // Emit a stage transition card in the activity feed
              const stageActivity: ActivityItem = {
                id: uuidv4(),
                category: 'stage',
                title: `Stage: ${currentStage.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
                stage: currentStage,
                timestamp: Date.now(),
              };
              this.bufferAndBroadcastActivity(build, stageActivity);

              await updateBuild(build.id, {
                stages: JSON.stringify(build.stages),
              });

              this.broadcast(build.id, {
                type: 'stage_update',
                buildId: build.id,
                stages: build.stages,
              });
            }
          }

          // Capture session_id on first system/init message
          const maybeSessionId = (event as ClaudeEvent & { _sessionId?: string })._sessionId;
          if (maybeSessionId && !build.claudeSessionId) {
            build.claudeSessionId = maybeSessionId;
            await updateBuild(build.id, { claude_session_id: maybeSessionId });
          }

          // ── Visual Activity Feed ─────────────────────────────────────────
          if (event.type === 'tool_call' && event.toolName) {
            const toolUseId = (event as ClaudeEvent & { _toolUseId?: string })._toolUseId;
            if (toolUseId) {
              build.pendingToolCalls.set(toolUseId, {
                toolName: event.toolName,
                toolInput: event.toolInput ?? {},
              });
            }
            delete (event as ClaudeEvent & { _toolUseId?: string })._toolUseId;

            const activity = interpretToolCall(event.toolName, event.toolInput ?? {});
            if (activity) this.bufferAndBroadcastActivity(build, activity);
          }

          if (event.type === 'tool_result') {
            const rawContent = (event as ClaudeEvent & { _rawContent?: unknown })._rawContent;
            delete (event as ClaudeEvent & { _rawContent?: unknown })._rawContent;

            const pending = event.toolResultId
              ? build.pendingToolCalls.get(event.toolResultId)
              : null;
            if (pending && rawContent !== undefined) {
              const activity = interpretToolResult(pending.toolName, pending.toolInput, rawContent);
              if (activity) {
                // Screenshot throttle: skip imageData if < 3s since last screenshot
                if (activity.imageData) {
                  if (Date.now() - build.lastScreenshotTime < 3000) {
                    activity.imageData = undefined;
                  } else {
                    build.lastScreenshotTime = Date.now();
                  }
                }
                this.bufferAndBroadcastActivity(build, activity);
              }
              if (event.toolResultId) build.pendingToolCalls.delete(event.toolResultId);
            }
          }

          this.bufferAndBroadcast(build, event);
          await insertLogEntry(build.id, event);
        }

      }

      // ── Finalize stage timings ─────────────────────────────────────────
      if (currentStage && build.stageTimings[currentStage]) {
        build.stageTimings[currentStage].end = Date.now();
      }

      // Detect incomplete pipeline — check both stage detection AND actual artifact on disk.
      // Continuation builds pass the gate only if the inherited stages already reached
      // story-json (prevents blanket-skip when parent was itself incomplete).
      // Prime builds don't run the pipeline — they read state and stop — so skip the
      // story-json gate entirely; primes succeed if the SDK exits without error.
      const storyJsonInArtifacts = [...build.artifactPaths].some(
        (p) => p.toLowerCase().includes('trainingstory.json')
      );
      const inheritedStoryJson = build.isContinuation &&
        Object.entries(build.stages).some(
          ([stage, state]) =>
            stageIndex(stage as Stage) >= stageIndex('story-json') && state === 'done'
        );
      // Continuations whose thread root is a prime live in the free-form Open
      // Project flow — agents can answer questions, make small edits, or do
      // nothing pipeline-related. The story-json gate doesn't apply.
      let inPrimeThread = false;
      if (build.kind === 'continuation') {
        try {
          const chain = await getBuildThread(build.id);
          inPrimeThread = chain.length > 0 && chain[0].kind === 'prime';
        } catch { /* fall through to gate */ }
      }

      const storyJsonReached =
        build.kind === 'prime' ||
        build.kind === 'generate' ||
        inPrimeThread ||
        inheritedStoryJson ||
        storyJsonInArtifacts ||
        (currentStage !== undefined &&
          stageIndex(currentStage) >= stageIndex('story-json'));

      this.clearWatchdog();

      const completedAt = Date.now();
      const duration = build.startedAt
        ? Math.round((completedAt - build.startedAt.getTime()) / 1000)
        : null;

      // For primes, snapshot mtimes of the files we care about so future
      // corrections can detect drift and re-read what's stale.
      if (build.kind === 'prime' && build.projectPaths) {
        const cwdForMtimes = process.env.VRSEBOT_CWD?.trim();
        if (cwdForMtimes) {
          const mtimes: Record<string, number> = {};
          const candidates = [
            build.projectPaths.storyJson,
            build.projectPaths.devScene,
            build.projectPaths.artScene,
            'Assets/Editor/LastGOQIds.json',
          ].filter((p): p is string => Boolean(p));
          for (const rel of candidates) {
            try {
              const abs = nodePath.isAbsolute(rel) ? rel : nodePath.join(cwdForMtimes, rel);
              if (fs.existsSync(abs)) {
                mtimes[rel] = fs.statSync(abs).mtimeMs;
              }
            } catch { /* skip */ }
          }
          build.primeMtimes = mtimes;
          try {
            await updateBuild(build.id, { prime_mtimes: JSON.stringify(mtimes) });
          } catch (err) {
            console.error('[BuildManager] Failed to persist prime_mtimes:', err);
          }
        }
      }

      if (!storyJsonReached) {
        const incompleteMsg =
          `Pipeline incomplete — agent stopped at stage "${currentStage ?? 'unknown'}" before reaching story-json. ` +
          `Increase MAX_TURNS (currently ${maxTurns}) or resume the build.`;

        build.status = 'failed';
        build.stages = finalizeStageMap(build.stages, false);

        await updateBuild(build.id, {
          status: 'failed',
          stages: JSON.stringify(build.stages),
          completed_at: completedAt,
          error_message: incompleteMsg,
          stage_timings: Object.keys(build.stageTimings).length > 0
            ? JSON.stringify(build.stageTimings)
            : undefined,
        });

        const errEvent: ClaudeEvent = {
          type: 'error',
          content: incompleteMsg,
          timestamp: Date.now(),
        };
        this.bufferAndBroadcast(build, errEvent);
        await insertLogEntry(build.id, errEvent);

        this.broadcast(build.id, {
          type: 'build_complete',
          buildId: build.id,
          status: 'failed',
          stages: build.stages,
          error: incompleteMsg,
        });

        this.broadcastGlobal({ type: 'build_complete', buildId: build.id, status: 'failed' });
      } else {
        build.status = 'completed';
        build.stages = finalizeStageMap(build.stages, true);

        // Capture git diff of what changed in the project
        const diffCwd = process.env.VRSEBOT_CWD ?? '';
        let diffJson: string | undefined;
        try {
          const diff = captureGitDiff(diffCwd);
          if (diff.isGitRepo && (diff.summary.length > 0)) {
            diffJson = JSON.stringify(diff);
          }
        } catch { /* non-fatal — diff is best-effort */ }

        await updateBuild(build.id, {
          status: 'completed',
          stages: JSON.stringify(build.stages),
          completed_at: completedAt,
          duration: duration ?? undefined,
          artifact_paths: build.artifactPaths.size > 0
            ? JSON.stringify([...build.artifactPaths])
            : undefined,
          diff_output: diffJson,
          input_tokens:      build.inputTokens  || undefined,
          output_tokens:     build.outputTokens || undefined,
          cache_read_tokens: build.cacheReadTokens || undefined,
          num_turns:         build.numTurns || undefined,
          stage_timings: Object.keys(build.stageTimings).length > 0
            ? JSON.stringify(build.stageTimings)
            : undefined,
        });

        // Build stage timing summary for the completion log
        const timingSummary = Object.entries(build.stageTimings)
          .map(([stage, t]) => {
            const dur = ((t.end ?? Date.now()) - t.start) / 1000;
            return `${stage}: ${Math.round(dur)}s`;
          })
          .join(', ');

        const doneEvent: ClaudeEvent = {
          type: 'done',
          content: `Build completed successfully.${timingSummary ? ` Stage timings: ${timingSummary}` : ''}`,
          timestamp: Date.now(),
        };
        this.bufferAndBroadcast(build, doneEvent);
        await insertLogEntry(build.id, doneEvent);

        this.broadcast(build.id, {
          type: 'build_complete',
          buildId: build.id,
          status: 'completed',
          stages: build.stages,
          duration,
          inputTokens:     build.inputTokens,
          outputTokens:    build.outputTokens,
          cacheReadTokens: build.cacheReadTokens,
          numTurns:        build.numTurns,
        });

        // Notify dashboard clients so they can refresh the build list
        this.broadcastGlobal({ type: 'build_complete', buildId: build.id, status: 'completed' });
      }

    } catch (err: unknown) {
      this.clearWatchdog();

      const errorMsg = err instanceof Error ? err.message : String(err);

      // Don't mark as failed if intentionally cancelled
      // Cast needed: cancelBuild() mutates status externally outside TS control flow
      if (
        (build.status as BuildState['status']) !== 'cancelled' &&
        !(err instanceof Error && err.name === 'AbortError')
      ) {
        build.status = 'failed';
        build.stages = finalizeStageMap(build.stages, false);

        await updateBuild(build.id, {
          status: 'failed',
          stages: JSON.stringify(build.stages),
          completed_at: Date.now(),
          error_message: errorMsg,
        });

        const errEvent: ClaudeEvent = {
          type: 'error',
          content: errorMsg,
          timestamp: Date.now(),
        };
        this.bufferAndBroadcast(build, errEvent);
        await insertLogEntry(build.id, errEvent);

        this.broadcast(build.id, {
          type: 'build_complete',
          buildId: build.id,
          status: 'failed',
          stages: build.stages,
          error: errorMsg,
        });

        // Notify dashboard clients so they can refresh the build list
        this.broadcastGlobal({ type: 'build_complete', buildId: build.id, status: 'failed' });
      }

      console.error(`[BuildManager] Build ${build.id} failed:`, err);
    }
  }

  // ── Parse SDK message into ClaudeEvent[] ─────────────────────────────────

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private parseMessage(message: any, currentStage?: Stage): ClaudeEvent[] {
    const events: ClaudeEvent[] = [];
    const now = Date.now();

    if (!message || typeof message !== 'object') return events;

    const msgType: string = message.type ?? '';

    // ── assistant turn: { type:'assistant', message: BetaMessage }
    if (msgType === 'assistant') {
      // SDK wraps the Anthropic BetaMessage inside message.message
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const betaMsg: any = message.message ?? message;
      const content: unknown[] = Array.isArray(betaMsg.content) ? betaMsg.content : [];

      for (const block of content as Record<string, unknown>[]) {
        if (block.type === 'text' && typeof block.text === 'string') {
          events.push({
            type: 'text',
            content: block.text,
            stage: currentStage,
            timestamp: now,
          });
        } else if (block.type === 'tool_use') {
          const toolName = typeof block.name === 'string' ? block.name : 'unknown';
          const toolEvent: ClaudeEvent & { _toolUseId?: string } = {
            type: 'tool_call',
            toolName,
            toolInput: (block.input ?? {}) as Record<string, unknown>,
            content: `${toolName}(${JSON.stringify(block.input ?? {}).slice(0, 300)})`,
            stage: currentStage,
            timestamp: now,
          };
          if (typeof block.id === 'string') toolEvent._toolUseId = block.id;
          events.push(toolEvent);
        }
      }

      // Also surface any assistant-level errors (auth_failed, billing, etc.)
      if (message.error && typeof message.error === 'string') {
        events.push({
          type: 'error',
          content: `[Claude error] ${message.error}`,
          stage: currentStage,
          timestamp: now,
        });
      }
    }

    // ── user turn: { type:'user', message: MessageParam }
    // Contains tool_result blocks after each tool call
    if (msgType === 'user') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const msgParam: any = message.message ?? message;
      const content: unknown[] = Array.isArray(msgParam.content) ? msgParam.content : [];

      for (const block of content as Record<string, unknown>[]) {
        if (block.type === 'tool_result') {
          const raw =
            typeof block.content === 'string'
              ? block.content
              : JSON.stringify(block.content ?? '').slice(0, 500);
          const resultEvent: ClaudeEvent & { _rawContent?: unknown } = {
            type: 'tool_result',
            toolResultId: typeof block.tool_use_id === 'string' ? block.tool_use_id : undefined,
            content: raw,
            stage: currentStage,
            timestamp: now,
          };
          // Attach full (non-truncated) content for the activity interpreter
          if (block.content !== undefined) resultEvent._rawContent = block.content;
          events.push(resultEvent);
        }
      }
    }

    // ── system init: emit a status text so the log shows "Session started"
    if (msgType === 'system' && message.subtype === 'init') {
      // Capture the session_id for potential resume
      if (typeof message.session_id === 'string' && message.session_id) {
        events.push({
          type: 'text',
          content: `[System] Session started · model: ${message.model ?? 'unknown'} · cwd: ${message.cwd ?? '?'} · session: ${message.session_id}`,
          stage: currentStage,
          timestamp: now,
          // Smuggle session_id in a custom field so run() can pick it up
          _sessionId: message.session_id,
        } as ClaudeEvent & { _sessionId: string });
      } else {
        events.push({
          type: 'text',
          content: `[System] Session started · model: ${message.model ?? 'unknown'} · cwd: ${message.cwd ?? '?'}`,
          stage: currentStage,
          timestamp: now,
        });
      }
    }

    // ── auth_status: show when Claude is authenticating
    if (msgType === 'auth_status') {
      const lines: string[] = Array.isArray(message.output) ? message.output : [];
      const out = lines.join(' ') || (message.isAuthenticating ? 'Authenticating…' : 'Authenticated');
      events.push({
        type: 'text',
        content: `[Auth] ${out}`,
        stage: currentStage,
        timestamp: now,
      });
    }

    // ── result: terminal message with final output text
    if (msgType === 'result') {
      if (typeof message.result === 'string' && message.result.trim()) {
        events.push({
          type: 'text',
          content: message.result,
          stage: currentStage,
          timestamp: now,
        });
      }
    }

    return events;
  }

  // ── Broadcast helpers ─────────────────────────────────────────────────────

  private bufferAndBroadcast(build: BuildState, event: ClaudeEvent): void {
    build.eventBuffer.push(event);
    // Cap buffer at 2000 events
    if (build.eventBuffer.length > 2000) {
      build.eventBuffer.splice(0, build.eventBuffer.length - 2000);
    }
    this.broadcast(build.id, { type: 'event', buildId: build.id, event });
  }

  private bufferAndBroadcastActivity(build: BuildState, item: ActivityItem): void {
    build.activityBuffer.push(item);
    // Cap in-memory activity buffer at 50 items (memory pressure guard).
    // DB has the full set, so registerClient() can rehydrate the rest.
    if (build.activityBuffer.length > 50) {
      build.activityBuffer.shift();
    }

    // Persist to DB (fire-and-forget; don't block the message loop).
    // If imageData is present, write it to disk and store the path.
    let imagePath: string | null = null;
    if (item.imageData) {
      imagePath = writeActivityImage(build.id, item.id, item.imageData);
    }
    void insertActivityItem(build.id, item, imagePath).catch((err) => {
      console.error(`[BuildManager] insertActivityItem failed for ${build.id}:`, err);
    });

    // Live clients still receive imageData inline (no extra round-trip).
    this.broadcast(build.id, { type: 'activity', buildId: build.id, item: item as unknown as Record<string, unknown> });
  }

  private broadcast(buildId: string, data: WsMessage): void {
    const set = this.clients.get(buildId);
    if (!set || set.size === 0) return;
    const payload = JSON.stringify(data);
    for (const ws of set) {
      try {
        // readyState 1 = OPEN
        if ((ws as unknown as { readyState: number }).readyState === 1) {
          (ws as unknown as { send: (data: string) => void }).send(payload);
        }
      } catch {
        // Client may have already closed
      }
    }
  }

  private sendToWs(ws: WebSocket, data: WsMessage): void {
    try {
      const typed = ws as unknown as { readyState: number; send: (d: string) => void };
      if (typed.readyState === 1) {
        typed.send(JSON.stringify(data));
      }
    } catch {
      // ignore
    }
  }

  /** Broadcast to ALL connected clients — per-build subscribers AND global dashboard clients. */
  private broadcastGlobal(data: WsMessage): void {
    const payload = JSON.stringify(data);

    // Per-build subscribers
    for (const set of this.clients.values()) {
      for (const ws of set) {
        try {
          if ((ws as unknown as { readyState: number }).readyState === 1) {
            (ws as unknown as { send: (d: string) => void }).send(payload);
          }
        } catch { /* ignore */ }
      }
    }

    // Global (dashboard) subscribers
    for (const ws of this.globalClients) {
      try {
        if ((ws as unknown as { readyState: number }).readyState === 1) {
          (ws as unknown as { send: (d: string) => void }).send(payload);
        }
      } catch { /* ignore */ }
    }
  }

  // ── Watchdog ──────────────────────────────────────────────────────────────

  private startWatchdog(build: BuildState): void {
    this.clearWatchdog();
    this.watchdogTimer = setTimeout(() => {
      const warnEvent: ClaudeEvent = {
        type: 'text',
        content:
          '[Watchdog] No activity for 5 minutes. Build may be stuck. Consider cancelling.',
        stage: undefined,
        timestamp: Date.now(),
      };
      this.bufferAndBroadcast(build, warnEvent);
    }, WATCHDOG_TIMEOUT_MS);
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  // ── Public: queue info ────────────────────────────────────────────────────

  getQueueDepth(): number {
    return this.queue.length;
  }

  getActiveBuildId(): string | null {
    return this.active?.id ?? null;
  }

  isRunning(): boolean {
    return this.active !== null;
  }

  /** 1-indexed position in queue, or null if not queued / currently active. */
  getQueuePosition(buildId: string): number | null {
    const idx = this.queue.findIndex((b) => b.id === buildId);
    return idx >= 0 ? idx + 1 : null;
  }

  // ── Retry ─────────────────────────────────────────────────────────────────

  /**
   * Re-enqueue a build using the same prompt + storyboard (fresh Claude session).
   * Returns the new build ID, or null if the source build is not found.
   */
  async retry(sourceBuildId: string): Promise<string | null> {
    const source = await getBuild(sourceBuildId);
    if (!source) return null;
    return this.enqueue(source.prompt, source.storyboard_name ?? undefined);
  }

  /**
   * Resume a failed/cancelled build by continuing the same Claude session.
   * Passes `resume: sessionId` so Claude has full context of what was done.
   * Carries forward the source build's stage map so the pipeline-incomplete check
   * knows story-json was already reached (if it was).
   * Returns the new build ID, or null if the source build / session is not found.
   */
  async resumeSession(sourceBuildId: string): Promise<string | null> {
    const source = await getBuild(sourceBuildId);
    if (!source || !source.claude_session_id) return null;

    const id = uuidv4();
    const now = Date.now();

    // Carry forward completed stages from source build
    let sourceStages: StageMap;
    try { sourceStages = JSON.parse(source.stages); } catch { sourceStages = makeInitialStageMap(); }

    // Inject storyboard context so the agent doesn't need to mine JSONL
    const storyboardCtx = extractStoryboardContext(source.prompt);
    const contextBlock = storyboardCtx
      ? `\n\n<context>\nOriginal storyboard for reference:\n${storyboardCtx}\n</context>\n\n`
      : '';
    const resumePrompt = `[Resuming session ${source.claude_session_id}]${contextBlock}\nThe previous build was interrupted. Please continue from where you left off.`;

    const build: BuildState = {
      id,
      status: 'queued',
      prompt: resumePrompt,
      storyboardName: source.storyboard_name ?? undefined,
      stages: sourceStages,
      eventBuffer: [],
      artifactPaths: new Set(),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      numTurns: 0,
      activityBuffer: [],
      pendingToolCalls: new Map(),
      lastScreenshotTime: 0,
      claudeSessionId: source.claude_session_id,
      isContinuation: true,
      parentBuildId: sourceBuildId,
      stageTimings: {},
      kind: 'continuation',
    };

    this.queue.push(build);

    await insertBuild({
      id,
      status: 'queued',
      prompt: resumePrompt,
      kind: 'continuation',
      storyboard_name: source.storyboard_name ?? null,
      stages: JSON.stringify(build.stages),
      created_at: now,
      claude_session_id: source.claude_session_id,
      parent_build_id: sourceBuildId,
    });

    void this.processQueue();
    this.broadcastQueuePositions();

    return id;
  }

  /**
   * If the thread originated from an Open Project prime, compare the prime's
   * captured mtimes against current disk state. Returns a `<file_changes>` block
   * to prepend to the correction prompt if anything drifted (so Claude knows to
   * re-read those files), and updates the prime's stored mtimes so the same
   * drift isn't flagged again on the next correction.
   */
  private async detectPrimeDrift(sourceBuildId: string): Promise<string> {
    const chain = await getBuildThread(sourceBuildId);
    const prime = chain.find((b) => b.kind === 'prime');
    if (!prime || !prime.prime_mtimes) return '';

    let recorded: Record<string, number>;
    try { recorded = JSON.parse(prime.prime_mtimes) as Record<string, number>; } catch { return ''; }

    const cwd = process.env.VRSEBOT_CWD?.trim();
    if (!cwd) return '';

    const changed: string[] = [];
    const updated: Record<string, number> = { ...recorded };
    for (const [rel, recordedMtime] of Object.entries(recorded)) {
      try {
        const abs = nodePath.isAbsolute(rel) ? rel : nodePath.join(cwd, rel);
        if (!fs.existsSync(abs)) continue;
        const currentMtime = fs.statSync(abs).mtimeMs;
        if (currentMtime > recordedMtime + 1) { // +1ms slop for filesystems with low resolution
          changed.push(rel);
          updated[rel] = currentMtime;
        }
      } catch { /* skip */ }
    }

    if (changed.length === 0) return '';

    // Persist the updated mtimes so we don't keep re-flagging the same drift.
    try {
      await updateBuild(prime.id, { prime_mtimes: JSON.stringify(updated) });
    } catch (err) {
      console.error('[BuildManager] Failed to update prime_mtimes after drift detection:', err);
    }

    return (
      `<file_changes>\n` +
      `The following files were modified externally since this project was loaded. ` +
      `Re-read them before acting on the user's request:\n` +
      changed.map((c) => `  - ${c}`).join('\n') +
      `\n</file_changes>\n\n`
    );
  }

  /**
   * Continue a completed build by sending a new correction/instruction message
   * to the same Claude session. Carries forward stage progress and injects
   * the original storyboard context so the agent has immediate access.
   * Returns the new build ID, or null if not found.
   */
  async continueRun(sourceBuildId: string, message: string): Promise<string | null> {
    const source = await getBuild(sourceBuildId);
    if (!source || !source.claude_session_id) return null;

    const id = uuidv4();
    const now = Date.now();

    // Carry forward completed stages from source build
    let sourceStages: StageMap;
    try { sourceStages = JSON.parse(source.stages); } catch { sourceStages = makeInitialStageMap(); }

    // Inject storyboard context so the agent doesn't need to mine JSONL.
    // For Open Project threads, source.prompt is the prime instruction (no
    // storyboard), so extractStoryboardContext returns null — that's fine.
    const storyboardCtx = extractStoryboardContext(source.prompt);
    const contextBlock = storyboardCtx
      ? `<context>\nOriginal storyboard for reference:\n${storyboardCtx}\n</context>\n\n`
      : '';
    const driftBlock = await this.detectPrimeDrift(sourceBuildId);
    const fullPrompt = `${driftBlock}${contextBlock}${message}`;

    const build: BuildState = {
      id,
      status: 'queued',
      prompt: fullPrompt,
      storyboardName: source.storyboard_name ?? undefined,
      stages: sourceStages,
      eventBuffer: [],
      artifactPaths: new Set(),
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      numTurns: 0,
      activityBuffer: [],
      pendingToolCalls: new Map(),
      lastScreenshotTime: 0,
      claudeSessionId: source.claude_session_id,
      isContinuation: true,
      parentBuildId: sourceBuildId,
      stageTimings: {},
      kind: 'continuation',
    };

    this.queue.push(build);

    await insertBuild({
      id,
      status: 'queued',
      prompt: fullPrompt,
      kind: 'continuation',
      storyboard_name: source.storyboard_name ?? null,
      stages: JSON.stringify(build.stages),
      created_at: now,
      claude_session_id: source.claude_session_id,
      parent_build_id: sourceBuildId,
    });

    void this.processQueue();
    this.broadcastQueuePositions();

    return id;
  }

  // ── Queue position broadcasts ─────────────────────────────────────────────

  /**
   * Send a queue_position message to every queued build's WS subscribers.
   * Call this whenever the queue changes (enqueue / dequeue).
   */
  broadcastQueuePositions(): void {
    for (let i = 0; i < this.queue.length; i++) {
      const build = this.queue[i];
      this.broadcast(build.id, {
        type: 'queue_position',
        buildId: build.id,
        position: i + 1,          // 1-indexed
        queueDepth: this.queue.length,
      });
    }

    // Also broadcast a global queue_depth_update to any connected clients
    // (they may not be subscribed to a specific build)
    this.broadcastGlobal({
      type: 'queue_depth_update',
      queueDepth: this.queue.length,
      activeBuildId: this.active?.id ?? null,
    });
  }
}

// Singleton
export const buildManager = new BuildManager();
