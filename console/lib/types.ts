// ─── Shared TypeScript types used by both server and client ───────────────────

export interface StoryboardMeta {
  name: string;        // display name without extension
  filename: string;    // full filename with extension
  ext: string;         // 'md' | 'yaml' | 'yml'
  sizeBytes: number;
  modified: string;    // ISO string
  preview: string;     // first 200 chars of content
}

export const ALL_STAGES = [
  'preflight',
  'parse-spec',
  'scene-setup',
  'conversion',
  'placement',
  'id-harvest',
  'story-json',
  'validation',
  'save',
] as const;

export type Stage = (typeof ALL_STAGES)[number];

export type StageState = 'pending' | 'active' | 'done' | 'error';

export type StageMap = Record<Stage, StageState>;

export type BuildStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ClaudeEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'error' | 'done' | 'stage_change';
  stage?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolResultId?: string;
  content?: string;
  timestamp: number;
}

export interface BuildSummary {
  id: string;
  status: BuildStatus;
  prompt: string;
  storyboard_name: string | null;
  stages: StageMap | Record<string, StageState>;
  created_at: number;
  completed_at: number | null;
  duration: number | null;
  error_message: string | null;
  retry_count: number;
  artifact_paths: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  num_turns: number | null;
  parent_build_id: string | null;
  stage_timings: string | null;    // JSON: Record<stage, { start, end }>
}

export interface BuildDetail extends BuildSummary {
  logs: LogEntry[];
}

export interface LogEntry {
  id: number;
  build_id: string;
  type: ClaudeEvent['type'];
  stage: string | null;
  tool_name: string | null;
  content: string | null;
  timestamp: number;
}

// ─── Visual Activity Feed types ───────────────────────────────────────────────

export type ActivityCategory = 'screenshot' | 'object-op' | 'file-op' | 'stage' | 'stats' | 'error' | 'search';

export interface ActivityItem {
  id: string;
  category: ActivityCategory;
  title: string;
  detail?: string;
  imageData?: string;       // base64 PNG/JPEG — present only for live in-memory items
  imageUrl?: string;        // URL to disk-persisted PNG (set on DB replay)
  metadata?: Record<string, unknown>;
  toolName?: string;
  stage?: string;
  timestamp: number;
}

// ─── WebSocket message shapes ─────────────────────────────────────────────────

export interface WsConnectedMessage {
  type: 'connected';
  buildId: string | null;
  queueDepth: number;
  activeBuildId: string | null;
  timestamp: number;
}

export interface WsReplayMessage {
  type: 'replay';
  buildId: string;
  status: BuildStatus;
  stages: StageMap | Record<string, StageState>;
  events: ClaudeEvent[];
}

export interface WsEventMessage {
  type: 'event';
  buildId: string;
  event: ClaudeEvent;
}

export interface WsStageUpdateMessage {
  type: 'stage_update';
  buildId: string;
  stages: StageMap;
}

export interface WsBuildCompleteMessage {
  type: 'build_complete';
  buildId: string;
  status: BuildStatus;
  stages: StageMap;
  duration?: number | null;
  error?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  numTurns?: number;
}

export interface WsStatsUpdateMessage {
  type: 'stats_update';
  buildId: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  numTurns: number;
}

export interface WsActivityMessage {
  type: 'activity';
  buildId: string;
  item: ActivityItem;
}

export interface WsActivityReplayMessage {
  type: 'activity_replay';
  buildId: string;
  items: ActivityItem[];
}

export interface WsBuildCreatedMessage {
  type: 'build_created';
  buildId: string;
}

export interface WsBuildCancelledMessage {
  type: 'build_cancelled';
  buildId: string;
}

export interface WsErrorMessage {
  type: 'error';
  message: string;
}

export interface WsAckMessage {
  type: 'ack';
  action: string;
  buildId?: string;
}

export interface WsPongMessage {
  type: 'pong';
  timestamp: number;
}

export interface WsQueuePositionMessage {
  type: 'queue_position';
  buildId: string;
  position: number;    // 1-indexed position in queue
  queueDepth: number;  // total items waiting
}

export interface WsQueueDepthUpdateMessage {
  type: 'queue_depth_update';
  queueDepth: number;
  activeBuildId: string | null;
}

export type WsInboundMessage =
  | WsConnectedMessage
  | WsReplayMessage
  | WsEventMessage
  | WsStageUpdateMessage
  | WsBuildCompleteMessage
  | WsBuildCreatedMessage
  | WsBuildCancelledMessage
  | WsErrorMessage
  | WsAckMessage
  | WsPongMessage
  | WsQueuePositionMessage
  | WsQueueDepthUpdateMessage
  | WsStatsUpdateMessage
  | WsActivityMessage
  | WsActivityReplayMessage;
