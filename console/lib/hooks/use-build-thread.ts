'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type {
  ClaudeEvent,
  BuildStatus,
  StageState,
  WsInboundMessage,
  ActivityItem,
} from '../types';

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:3001';

const RECONNECT_DELAY_MS = 2000;

export interface BuildStats {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  numTurns: number;
}

interface ThreadBuild {
  id: string;
  status: BuildStatus;
  prompt: string;
  storyboard_name: string | null;
  stages: Record<string, StageState>;
  claude_session_id: string | null;
  parent_build_id: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  num_turns: number | null;
  duration: number | null;
  created_at: number;
  completed_at: number | null;
  kind: 'full' | 'prime' | 'continuation' | 'generate';
}

interface ThreadResponse {
  rootId: string;
  chain: Array<{
    build: ThreadBuild;
    logs: Array<{
      type: string;
      stage: string | null;
      tool_name: string | null;
      content: string | null;
      timestamp: number;
    }>;
    activity: ActivityItem[];
  }>;
}

export interface UseBuildThreadResult {
  stages: Record<string, StageState>;
  events: ClaudeEvent[];
  activityItems: ActivityItem[];
  status: BuildStatus | 'connecting' | 'disconnected';
  wsStatus: 'connecting' | 'open' | 'closed' | 'error';
  queuePosition: number | null;
  queueDepth: number;
  stats: BuildStats;
  latestBuild: ThreadBuild | null;
  chainLength: number;
  loadError: string | null;
  cancel: () => void;
  sendCorrection: (message: string) => Promise<{ ok: boolean; error?: string }>;
  canCorrect: boolean;
}

const TERMINAL_STATES = new Set(['completed', 'failed', 'cancelled']);

/**
 * Thread-aware build subscription.
 *
 * - On mount: GET /api/builds/{urlBuildId}/thread → seed events/activity from
 *   the entire parent chain so the page reflects every prior turn.
 * - Opens WS to the LAST build in the chain (only one that may still emit
 *   live events). Replay/activity_replay messages from that WS are APPENDED
 *   (deduped), not replaced — so the historical timeline stays visible.
 * - sendCorrection(): POST /continue, then hand off the WS to the new build
 *   without losing in-flight messages from the old one.
 */
export function useBuildThread(urlBuildId: string): UseBuildThreadResult {
  const [stages, setStages] = useState<Record<string, StageState>>({});
  const [events, setEvents] = useState<ClaudeEvent[]>([]);
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [status, setStatus] = useState<BuildStatus | 'connecting' | 'disconnected'>('connecting');
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [queueDepth, setQueueDepth] = useState<number>(0);
  const [stats, setStats] = useState<BuildStats>({
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, numTurns: 0,
  });
  const [latestBuild, setLatestBuild] = useState<ThreadBuild | null>(null);
  const [chainLength, setChainLength] = useState<number>(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const currentBuildIdRef = useRef<string>(urlBuildId);
  const seenEventKeysRef = useRef<Set<string>>(new Set());
  const seenActivityIdsRef = useRef<Set<string>>(new Set());
  const handoffPendingRef = useRef<string | null>(null);

  // dedup helpers
  const eventKey = (e: ClaudeEvent) => `${e.timestamp}|${e.type}|${e.content ?? ''}`;

  const appendEvent = useCallback((e: ClaudeEvent) => {
    const k = eventKey(e);
    if (seenEventKeysRef.current.has(k)) return;
    seenEventKeysRef.current.add(k);
    setEvents((prev) => [...prev, e]);
  }, []);

  const appendActivity = useCallback((item: ActivityItem) => {
    if (seenActivityIdsRef.current.has(item.id)) return;
    seenActivityIdsRef.current.add(item.id);
    setActivityItems((prev) => [...prev, item]);
  }, []);

  const connect = useCallback((targetBuildId: string) => {
    if (!mountedRef.current) return;
    currentBuildIdRef.current = targetBuildId;
    setWsStatus('connecting');

    const ws = new WebSocket(`${WS_URL}?buildId=${encodeURIComponent(targetBuildId)}`);
    wsRef.current = ws;

    const isActive = () => mountedRef.current && wsRef.current === ws;

    ws.onopen = () => {
      if (!isActive()) return;
      setWsStatus('open');
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      if (!isActive()) return;

      let msg: WsInboundMessage;
      try {
        msg = JSON.parse(event.data) as WsInboundMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'replay': {
          // APPEND mode: don't clobber existing thread state — dedup by event key.
          setStatus(msg.status as BuildStatus | 'connecting' | 'disconnected');
          setStages(msg.stages as Record<string, StageState>);
          for (const e of msg.events) appendEvent(e);
          break;
        }
        case 'event': {
          appendEvent(msg.event);
          break;
        }
        case 'stage_update': {
          setStages(msg.stages as Record<string, StageState>);
          break;
        }
        case 'build_complete': {
          setStatus(msg.status);
          if (msg.stages) setStages(msg.stages as Record<string, StageState>);
          if (msg.inputTokens !== undefined) {
            setStats({
              inputTokens: msg.inputTokens ?? 0,
              outputTokens: msg.outputTokens ?? 0,
              cacheReadTokens: msg.cacheReadTokens ?? 0,
              numTurns: msg.numTurns ?? 0,
            });
          }
          break;
        }
        case 'stats_update': {
          setStats({
            inputTokens: msg.inputTokens,
            outputTokens: msg.outputTokens,
            cacheReadTokens: msg.cacheReadTokens,
            numTurns: msg.numTurns,
          });
          break;
        }
        case 'build_cancelled': {
          setStatus('cancelled');
          setQueuePosition(null);
          break;
        }
        case 'queue_position': {
          setQueuePosition(msg.position);
          setQueueDepth(msg.queueDepth);
          break;
        }
        case 'queue_depth_update': {
          setQueueDepth(msg.queueDepth);
          if (msg.activeBuildId === currentBuildIdRef.current) {
            setQueuePosition(null);
          }
          break;
        }
        case 'connected': {
          setQueueDepth(msg.queueDepth ?? 0);
          break;
        }
        case 'activity': {
          appendActivity(msg.item);
          break;
        }
        case 'activity_replay': {
          // APPEND mode: dedup by item.id.
          for (const item of msg.items) appendActivity(item);
          break;
        }
        default:
          break;
      }
    };

    ws.onclose = () => {
      if (!mountedRef.current || wsRef.current !== ws) return;
      setWsStatus('closed');
      wsRef.current = null;

      // If a handoff is pending (correction submitted), connect to the new build.
      const handoffId = handoffPendingRef.current;
      if (handoffId) {
        handoffPendingRef.current = null;
        // Reset status to connecting; the new build's replay will update it.
        setStatus('connecting');
        connect(handoffId);
        return;
      }

      // Otherwise: auto-reconnect unless build is terminal.
      setStatus((prev) => {
        if (prev === 'completed' || prev === 'failed' || prev === 'cancelled') {
          return prev;
        }
        reconnectTimer.current = setTimeout(() => {
          if (mountedRef.current) connect(currentBuildIdRef.current);
        }, RECONNECT_DELAY_MS);
        return 'disconnected';
      });
    };

    ws.onerror = () => {
      if (!isActive()) return;
      setWsStatus('error');
    };
  }, [appendEvent, appendActivity]);

  // Initial thread fetch — seeds state from DB across the full chain, then opens WS.
  useEffect(() => {
    mountedRef.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/builds/${encodeURIComponent(urlBuildId)}/thread`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
        }
        const data = await res.json() as ThreadResponse;
        if (cancelled) return;

        // Flatten the chain into one timeline. Logs → events. Activity passes through.
        const seededEvents: ClaudeEvent[] = [];
        const seededActivity: ActivityItem[] = [];
        for (const node of data.chain) {
          for (const log of node.logs) {
            seededEvents.push({
              type: log.type as ClaudeEvent['type'],
              stage: log.stage ?? undefined,
              toolName: log.tool_name ?? undefined,
              content: log.content ?? undefined,
              timestamp: log.timestamp,
            });
          }
          for (const item of node.activity) {
            seededActivity.push(item);
          }
        }
        seededEvents.sort((a, b) => a.timestamp - b.timestamp);
        seededActivity.sort((a, b) => a.timestamp - b.timestamp);

        // Seed dedup sets so subsequent WS replays don't double-add.
        seenEventKeysRef.current = new Set(seededEvents.map(eventKey));
        seenActivityIdsRef.current = new Set(seededActivity.map((i) => i.id));

        setEvents(seededEvents);
        setActivityItems(seededActivity);
        setChainLength(data.chain.length);

        const latest = data.chain[data.chain.length - 1]?.build ?? null;
        setLatestBuild(latest);
        if (latest) {
          setStages(latest.stages);
          setStatus(latest.status);
          setStats({
            inputTokens: latest.input_tokens ?? 0,
            outputTokens: latest.output_tokens ?? 0,
            cacheReadTokens: latest.cache_read_tokens ?? 0,
            numTurns: latest.num_turns ?? 0,
          });
        }

        // Open WS to the latest build (the only one that may still be running).
        if (latest) {
          connect(latest.id);
        }
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [urlBuildId, connect]);

  const cancel = useCallback(() => {
    const ws = wsRef.current;
    if (!ws) return;
    try {
      ws.send(JSON.stringify({ action: 'cancel', buildId: currentBuildIdRef.current }));
    } catch {
      // ignore
    }
  }, []);

  const sendCorrection = useCallback(async (message: string): Promise<{ ok: boolean; error?: string }> => {
    const latestId = currentBuildIdRef.current;
    if (!latestId) return { ok: false, error: 'No active build in thread' };

    try {
      const res = await fetch(`/api/builds/${encodeURIComponent(latestId)}/continue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim() }),
      });
      const data = await res.json() as { buildId?: string; error?: string };

      if (!data.buildId) {
        return { ok: false, error: data.error ?? `HTTP ${res.status}` };
      }

      // Drop a divider so the user sees the correction in the timeline immediately.
      const divider: ActivityItem = {
        id: `correction-${data.buildId}`,
        category: 'stage',
        title: `Correction sent — ${message.trim().slice(0, 80)}${message.trim().length > 80 ? '…' : ''}`,
        timestamp: Date.now(),
      };
      appendActivity(divider);

      // WS handoff: stash the new build ID, then close old WS. The old socket's
      // onclose handler reads handoffPendingRef and connects to the new build.
      handoffPendingRef.current = data.buildId;
      setChainLength((n) => n + 1);
      const oldWs = wsRef.current;
      if (oldWs && oldWs.readyState === WebSocket.OPEN) {
        oldWs.close();
      } else {
        // No live socket (unusual — terminal builds keep no WS open after close).
        // Connect directly.
        handoffPendingRef.current = null;
        setStatus('connecting');
        connect(data.buildId);
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }, [appendActivity, connect]);

  const canCorrect = TERMINAL_STATES.has(status);

  return {
    stages,
    events,
    activityItems,
    status,
    wsStatus,
    queuePosition,
    queueDepth,
    stats,
    latestBuild,
    chainLength,
    loadError,
    cancel,
    sendCorrection,
    canCorrect,
  };
}
