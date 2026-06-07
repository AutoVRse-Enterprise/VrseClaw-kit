import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { eq, desc, notInArray, asc } from 'drizzle-orm';
import * as fs from 'fs';
import * as path from 'path';
import * as schema from './schema';
import type {
  NewBuild,
  Build,
  NewLog,
  NewCheckpoint,
  Checkpoint,
  NewActivityItemRow,
  ActivityItemRow,
} from './schema';
import type { ClaudeEvent } from '../build-manager';
import type { ActivityItem } from '../../lib/types';

// Ensure data directory exists
const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const ACTIVITY_IMAGES_DIR = path.join(DATA_DIR, 'activity-images');

const DB_PATH = path.join(DATA_DIR, 'builds.db');

const client = createClient({
  url: `file:${DB_PATH}`,
});

export const db = drizzle(client, { schema });

// ─── Build helpers ────────────────────────────────────────────────────────────

export async function insertBuild(build: NewBuild): Promise<Build> {
  const result = await db.insert(schema.builds).values(build).returning();
  return result[0];
}

export async function updateBuild(
  id: string,
  updates: Partial<Omit<Build, 'id'>>
): Promise<Build | undefined> {
  const result = await db
    .update(schema.builds)
    .set(updates)
    .where(eq(schema.builds.id, id))
    .returning();
  return result[0];
}

export async function getBuild(id: string): Promise<Build | undefined> {
  const result = await db
    .select()
    .from(schema.builds)
    .where(eq(schema.builds.id, id));
  return result[0];
}

export async function clearBuilds(): Promise<number> {
  // Only delete terminal builds — never delete running or queued
  const result = await db
    .delete(schema.builds)
    .where(notInArray(schema.builds.status, ['running', 'queued']))
    .returning({ id: schema.builds.id });

  // FK cascade drops activity_items rows, but image files on disk aren't tracked
  // by SQLite. Walk each deleted build's image folder and remove it.
  for (const { id } of result) {
    const dir = path.join(ACTIVITY_IMAGES_DIR, id);
    try {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch (err) {
      console.error(`[clearBuilds] Failed to remove ${dir}:`, err);
    }
  }

  return result.length;
}

export async function listBuilds(limit = 50): Promise<Build[]> {
  return db
    .select()
    .from(schema.builds)
    .orderBy(desc(schema.builds.created_at))
    .limit(limit);
}

// ─── Log helpers ──────────────────────────────────────────────────────────────

export async function insertLogEntry(buildId: string, event: ClaudeEvent): Promise<void> {
  const entry: NewLog = {
    build_id: buildId,
    type: event.type as NewLog['type'],
    stage: event.stage ?? null,
    tool_name: event.toolName ?? null,
    content: event.content ?? null,
    timestamp: event.timestamp,
  };
  await db.insert(schema.logs).values(entry);
}

export async function getLogsForBuild(buildId: string): Promise<schema.Log[]> {
  return db
    .select()
    .from(schema.logs)
    .where(eq(schema.logs.build_id, buildId))
    .orderBy(schema.logs.timestamp);
}

// ─── Activity item helpers ────────────────────────────────────────────────────

/**
 * Decode a base64 PNG/JPEG and write it under data/activity-images/{buildId}/{itemId}.png.
 * Returns the relative path (forward-slashed) suitable for storing in image_path,
 * or null on failure.
 */
export function writeActivityImage(
  buildId: string,
  itemId: string,
  imageData: string
): string | null {
  try {
    const dir = path.join(ACTIVITY_IMAGES_DIR, buildId);
    fs.mkdirSync(dir, { recursive: true });
    const abs = path.join(dir, `${itemId}.png`);
    // imageData may include a data URL prefix; strip if present
    const base64 = imageData.replace(/^data:image\/[a-z]+;base64,/i, '');
    fs.writeFileSync(abs, Buffer.from(base64, 'base64'));
    return `activity-images/${buildId}/${itemId}.png`;
  } catch (err) {
    console.error(`[writeActivityImage] Failed for ${buildId}/${itemId}:`, err);
    return null;
  }
}

/**
 * Resolve a stored relative image path to an absolute filesystem path.
 * Returns null if the resolved path escapes ACTIVITY_IMAGES_DIR (defence in depth).
 */
export function resolveActivityImagePath(relPath: string): string | null {
  const abs = path.resolve(DATA_DIR, relPath);
  const root = path.resolve(ACTIVITY_IMAGES_DIR);
  if (!abs.startsWith(root + path.sep) && abs !== root) return null;
  return abs;
}

export async function insertActivityItem(
  buildId: string,
  item: ActivityItem,
  imagePath: string | null
): Promise<void> {
  const entry: NewActivityItemRow = {
    id: item.id,
    build_id: buildId,
    category: item.category,
    title: item.title,
    detail: item.detail ?? null,
    image_path: imagePath,
    metadata: item.metadata ? JSON.stringify(item.metadata) : null,
    tool_name: item.toolName ?? null,
    stage: item.stage ?? null,
    timestamp: item.timestamp,
  };
  // Upsert-ish: ignore if id already present (idempotent under retry/replay scenarios).
  try {
    await db.insert(schema.activityItems).values(entry);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/UNIQUE constraint|PRIMARY KEY/i.test(msg)) throw err;
  }
}

export async function getActivityForBuild(buildId: string): Promise<ActivityItemRow[]> {
  return db
    .select()
    .from(schema.activityItems)
    .where(eq(schema.activityItems.build_id, buildId))
    .orderBy(asc(schema.activityItems.timestamp));
}

// ─── Build thread helpers ─────────────────────────────────────────────────────

/**
 * Resolve the full thread (chain of builds) that contains the given build ID.
 * Walks up via parent_build_id to find the root, then walks down via a recursive
 * CTE to gather all descendants. Returns the chain ordered by created_at ASC.
 * Returns an empty array if the build doesn't exist.
 */
export async function getBuildThread(id: string): Promise<Build[]> {
  // Walk up to find root
  let rootId = id;
  while (true) {
    const current = await getBuild(rootId);
    if (!current) return [];
    if (!current.parent_build_id) break;
    rootId = current.parent_build_id;
  }

  // Walk down via recursive CTE (libsql supports WITH RECURSIVE; Drizzle does not
  // wrap this cleanly, so use the raw client).
  const rs = await client.execute({
    sql: `
      WITH RECURSIVE thread(id) AS (
        SELECT id FROM builds WHERE id = ?
        UNION ALL
        SELECT b.id FROM builds b JOIN thread t ON b.parent_build_id = t.id
      )
      SELECT b.* FROM builds b
        JOIN thread t ON b.id = t.id
        ORDER BY b.created_at ASC
    `,
    args: [rootId],
  });

  return rs.rows as unknown as Build[];
}

// ─── Recent projects (grouped by art_scene) ───────────────────────────────────

export interface RecentProject {
  artScene: string;
  devScene: string | null;
  storyJson: string | null;
  lastBuildId: string;
  lastKind: 'full' | 'prime' | 'continuation' | 'generate';
  lastUpdated: number;
  lastStatus: string;
  storyboardName: string | null;
  buildCount: number;
}

/**
 * Pull the "latest build per project" view, where project identity = art_scene path.
 * Walks the builds table extracting paths from prompts (full builds) or project_paths
 * column (primes/continuations), then groups by artScene and keeps the most recent.
 * Returns at most `limit` projects, newest first.
 */
export async function listRecentProjects(limit = 20): Promise<RecentProject[]> {
  const rs = await client.execute({
    sql: `SELECT id, prompt, project_paths, kind, status, created_at, storyboard_name
            FROM builds
            ORDER BY created_at DESC`,
    args: [],
  });

  type Row = {
    id: string;
    prompt: string;
    project_paths: string | null;
    kind: string;
    status: string;
    created_at: number;
    storyboard_name: string | null;
  };

  // Group by artScene, keeping the first (newest) seen per group.
  const byArtScene = new Map<string, RecentProject>();
  const countByArtScene = new Map<string, number>();

  for (const raw of rs.rows as unknown as Row[]) {
    let artScene: string | null = null;
    let devScene: string | null = null;
    let storyJson: string | null = null;

    // Prefer explicit project_paths (set on primes); fall back to parsing the prompt.
    if (raw.project_paths) {
      try {
        const parsed = JSON.parse(raw.project_paths) as { artScene?: string; devScene?: string; storyJson?: string };
        artScene  = parsed.artScene  ?? null;
        devScene  = parsed.devScene  ?? null;
        storyJson = parsed.storyJson ?? null;
      } catch { /* */ }
    }

    if (!artScene) {
      // Same regex as extractScenePaths in build-manager.ts — duplicated here to
      // avoid a server→server import cycle. Keep in sync if that regex changes.
      const artMatch = raw.prompt.match(/art_scene:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
      if (artMatch) artScene = artMatch[1].trim();
      const devMatch = raw.prompt.match(/dev_scene:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
      if (devMatch) devScene = devMatch[1].trim();
      const sjMatch  = raw.prompt.match(/story_json:\s*["']?([^\n"']+?)["']?\s*(?:\n|$)/);
      if (sjMatch)  storyJson = sjMatch[1].trim();
    }

    if (!artScene) continue; // can't identify the project

    countByArtScene.set(artScene, (countByArtScene.get(artScene) ?? 0) + 1);

    if (byArtScene.has(artScene)) continue; // already kept newest

    byArtScene.set(artScene, {
      artScene,
      devScene,
      storyJson,
      lastBuildId: raw.id,
      lastKind: raw.kind as 'full' | 'prime' | 'continuation' | 'generate',
      lastUpdated: raw.created_at,
      lastStatus: raw.status,
      storyboardName: raw.storyboard_name,
      buildCount: 0,
    });
  }

  // Fill buildCount from the running tally
  for (const proj of byArtScene.values()) {
    proj.buildCount = countByArtScene.get(proj.artScene) ?? 1;
  }

  return Array.from(byArtScene.values())
    .sort((a, b) => b.lastUpdated - a.lastUpdated)
    .slice(0, limit);
}

// ─── Checkpoint helpers ───────────────────────────────────────────────────────

export interface CheckpointData {
  completedObjects?: Record<string, unknown>;
  idMap?: Record<string, number>;
  sceneSnapshot?: string;
}

export async function saveCheckpoint(
  buildId: string,
  stage: string,
  data: CheckpointData
): Promise<void> {
  const entry: NewCheckpoint = {
    build_id: buildId,
    stage,
    completed_objects: data.completedObjects
      ? JSON.stringify(data.completedObjects)
      : null,
    id_map: data.idMap ? JSON.stringify(data.idMap) : null,
    scene_snapshot: data.sceneSnapshot ?? null,
    created_at: Date.now(),
  };
  await db.insert(schema.checkpoints).values(entry);
}

export async function getLatestCheckpoint(buildId: string): Promise<Checkpoint | undefined> {
  const result = await db
    .select()
    .from(schema.checkpoints)
    .where(eq(schema.checkpoints.build_id, buildId))
    .orderBy(desc(schema.checkpoints.created_at))
    .limit(1);
  return result[0];
}

export async function getCheckpointsForBuild(buildId: string): Promise<Checkpoint[]> {
  return db
    .select()
    .from(schema.checkpoints)
    .where(eq(schema.checkpoints.build_id, buildId))
    .orderBy(schema.checkpoints.created_at);
}

// ─── Schema initialisation ────────────────────────────────────────────────────
// Run DDL at startup so the app works without running drizzle-kit migrations

export async function initSchema(): Promise<void> {
  // Step 1: Base tables. Indexes that reference ALTER-added columns CANNOT live
  // here — on a fresh DB the index creation runs before the column exists and
  // SQLite errors out. Indexes go in Step 3, after migrations.
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS builds (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'queued',
      prompt TEXT NOT NULL,
      storyboard_name TEXT,
      stages TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      completed_at INTEGER,
      duration INTEGER,
      error_message TEXT,
      retry_count INTEGER NOT NULL DEFAULT 0,
      artifact_paths TEXT
    );

    CREATE TABLE IF NOT EXISTS logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      build_id TEXT NOT NULL REFERENCES builds(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      stage TEXT,
      tool_name TEXT,
      content TEXT,
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkpoints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      build_id TEXT NOT NULL REFERENCES builds(id) ON DELETE CASCADE,
      stage TEXT NOT NULL,
      completed_objects TEXT,
      id_map TEXT,
      scene_snapshot TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_items (
      id TEXT PRIMARY KEY,
      build_id TEXT NOT NULL REFERENCES builds(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT,
      image_path TEXT,
      metadata TEXT,
      tool_name TEXT,
      stage TEXT,
      timestamp INTEGER NOT NULL
    );
  `);

  // Step 2: Additive column migrations — safe to re-run, ignored if column already exists
  const migrations = [
    `ALTER TABLE builds ADD COLUMN artifact_paths TEXT`,
    `ALTER TABLE builds ADD COLUMN diff_output TEXT`,
    `ALTER TABLE builds ADD COLUMN claude_session_id TEXT`,
    `ALTER TABLE builds ADD COLUMN input_tokens INTEGER`,
    `ALTER TABLE builds ADD COLUMN output_tokens INTEGER`,
    `ALTER TABLE builds ADD COLUMN cache_read_tokens INTEGER`,
    `ALTER TABLE builds ADD COLUMN num_turns INTEGER`,
    `ALTER TABLE builds ADD COLUMN parent_build_id TEXT`,
    `ALTER TABLE builds ADD COLUMN stage_timings TEXT`,
    `ALTER TABLE builds ADD COLUMN kind TEXT NOT NULL DEFAULT 'full'`,
    `ALTER TABLE builds ADD COLUMN project_paths TEXT`,
    `ALTER TABLE builds ADD COLUMN prime_mtimes TEXT`,
  ];
  for (const sql of migrations) {
    try { await client.execute(sql); } catch { /* column already exists */ }
  }

  // Step 3: Indexes — created after all columns exist (including ALTER-added ones).
  // Idempotent via IF NOT EXISTS.
  await client.executeMultiple(`
    CREATE INDEX IF NOT EXISTS idx_logs_build_id ON logs(build_id);
    CREATE INDEX IF NOT EXISTS idx_checkpoints_build_id ON checkpoints(build_id);
    CREATE INDEX IF NOT EXISTS idx_builds_created_at ON builds(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_items_build_id ON activity_items(build_id);
    CREATE INDEX IF NOT EXISTS idx_builds_parent_build_id ON builds(parent_build_id);
  `);
}
