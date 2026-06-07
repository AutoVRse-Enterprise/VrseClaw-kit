import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const builds = sqliteTable('builds', {
  id: text('id').primaryKey(),
  status: text('status', {
    enum: ['queued', 'running', 'completed', 'failed', 'cancelled'],
  })
    .notNull()
    .default('queued'),
  prompt: text('prompt').notNull(),
  storyboard_name: text('storyboard_name'),
  stages: text('stages').notNull().default('{}'), // JSON blob of stage states
  created_at: integer('created_at').notNull(), // unix timestamp ms
  completed_at: integer('completed_at'), // unix timestamp ms, nullable
  duration: integer('duration'), // seconds, nullable
  error_message: text('error_message'),
  retry_count: integer('retry_count').notNull().default(0),
  artifact_paths: text('artifact_paths'), // JSON blob, nullable
  diff_output: text('diff_output'),       // JSON blob: { summary, patches }, nullable
  claude_session_id: text('claude_session_id'), // Claude SDK session ID for resume
  input_tokens: integer('input_tokens'),        // cumulative input tokens
  output_tokens: integer('output_tokens'),       // cumulative output tokens
  cache_read_tokens: integer('cache_read_tokens'), // cache read tokens (Pro plan)
  num_turns: integer('num_turns'),              // number of SDK turns
  parent_build_id: text('parent_build_id'),     // source build ID for continue/resume builds
  stage_timings: text('stage_timings'),         // JSON: per-stage duration data
  kind: text('kind', { enum: ['full', 'prime', 'continuation', 'generate'] }).notNull().default('full'),
  project_paths: text('project_paths'),         // JSON: { artScene, devScene, storyJson } — set on prime builds
  prime_mtimes: text('prime_mtimes'),           // JSON: { [relPath]: mtimeMs } captured at end of a prime
});

export const logs = sqliteTable('logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  build_id: text('build_id')
    .notNull()
    .references(() => builds.id, { onDelete: 'cascade' }),
  type: text('type', {
    enum: ['text', 'tool_call', 'tool_result', 'error', 'done', 'stage_change'],
  }).notNull(),
  stage: text('stage'),
  tool_name: text('tool_name'),
  content: text('content'),
  timestamp: integer('timestamp').notNull(), // unix timestamp ms
});

export const checkpoints = sqliteTable('checkpoints', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  build_id: text('build_id')
    .notNull()
    .references(() => builds.id, { onDelete: 'cascade' }),
  stage: text('stage').notNull(),
  completed_objects: text('completed_objects'), // JSON, nullable
  id_map: text('id_map'), // JSON, nullable
  scene_snapshot: text('scene_snapshot'), // nullable
  created_at: integer('created_at').notNull(), // unix timestamp ms
});

export const activityItems = sqliteTable('activity_items', {
  id: text('id').primaryKey(),                 // UUID from ActivityItem.id
  build_id: text('build_id')
    .notNull()
    .references(() => builds.id, { onDelete: 'cascade' }),
  category: text('category').notNull(),
  title: text('title').notNull(),
  detail: text('detail'),
  image_path: text('image_path'),              // relative path under data/, nullable
  metadata: text('metadata'),                  // JSON, nullable
  tool_name: text('tool_name'),
  stage: text('stage'),
  timestamp: integer('timestamp').notNull(),   // unix timestamp ms
});

export type Build = typeof builds.$inferSelect;
export type NewBuild = typeof builds.$inferInsert;
export type Log = typeof logs.$inferSelect;
export type NewLog = typeof logs.$inferInsert;
export type Checkpoint = typeof checkpoints.$inferSelect;
export type NewCheckpoint = typeof checkpoints.$inferInsert;
export type ActivityItemRow = typeof activityItems.$inferSelect;
export type NewActivityItemRow = typeof activityItems.$inferInsert;
