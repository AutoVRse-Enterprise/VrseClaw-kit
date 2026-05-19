'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type {
  ClaudeEvent,
  BuildStatus,
  StageMap,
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

export interface UseBuildStreamResult {
  stages: Record<string, StageState>;
  events: ClaudeEvent[];
  activityItems: ActivityItem[];
  status: BuildStatus | 'connecting' | 'disconnected';
  wsStatus: 'connecting' | 'open' | 'closed' | 'error';
  queuePosition: number | null;   // 1-indexed, null if not queued
  queueDepth: number;             // total items in queue
  stats: BuildStats;              // live token + turn counts
  cancel: () => void;
}

export function useBuildStream(buildId: string): UseBuildStreamResult {
  const [stages, setStages] = useState<Record<string, StageState>>({});
  const [events, setEvents] = useState<ClaudeEvent[]>([]);
  const [status, setStatus] = useState<BuildStatus | 'connecting' | 'disconnected'>(
    'connecting'
  );
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed' | 'error'>(
    'connecting'
  );
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [queueDepth, setQueueDepth] = useState<number>(0);
  const [stats, setStats] = useState<BuildStats>({
    inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, numTurns: 0,
  });
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;

    setWsStatus('connecting');

    const ws = new WebSocket(`${WS_URL}?buildId=${encodeURIComponent(buildId)}`);
    wsRef.current = ws;

    // Guard: only the *current* connection should update state.
    // StrictMode double-invokes effects (mount→cleanup→remount), which can leave
    // a stale WS open while a new one starts. Checking wsRef.current === ws
    // ensures stale connections are ignored even if they haven't fully closed yet.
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
          setStatus(msg.status as BuildStatus | 'connecting' | 'disconnected');
          setStages(msg.stages as Record<string, StageState>);
          setEvents(msg.events);
          setActivityItems([]); // clear until activity_replay arrives
          break;
        }

        case 'event': {
          setEvents((prev) => [...prev, msg.event]);
          break;
        }

        case 'stage_update': {
          setStages(msg.stages as Record<string, StageState>);
          break;
        }

        case 'build_complete': {
          setStatus(msg.status);
          if (msg.stages) {
            setStages(msg.stages as Record<string, StageState>);
          }
          // Capture final token counts if included
          if (msg.inputTokens !== undefined) {
            setStats({
              inputTokens:     msg.inputTokens     ?? 0,
              outputTokens:    msg.outputTokens     ?? 0,
              cacheReadTokens: msg.cacheReadTokens  ?? 0,
              numTurns:        msg.numTurns         ?? 0,
            });
          }
          break;
        }

        case 'stats_update': {
          setStats({
            inputTokens:     msg.inputTokens,
            outputTokens:    msg.outputTokens,
            cacheReadTokens: msg.cacheReadTokens,
            numTurns:        msg.numTurns,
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
          // If we got a queue_depth_update and our position is no longer valid, clear it
          if (msg.activeBuildId === buildId) {
            setQueuePosition(null); // we're now active, not queued
          }
          break;
        }

        case 'connected': {
          setQueueDepth(msg.queueDepth ?? 0);
          break;
        }

        case 'activity': {
          setActivityItems((prev) => [...prev, msg.item]);
          break;
        }

        case 'activity_replay': {
          setActivityItems(msg.items);
          break;
        }

        default:
          break;
      }
    };

    ws.onclose = () => {
      // Only handle close if this is still the active connection
      if (!mountedRef.current || wsRef.current !== ws) return;
      setWsStatus('closed');
      wsRef.current = null;

      // Auto-reconnect unless build is terminal
      setStatus((prev) => {
        if (
          prev === 'completed' ||
          prev === 'failed' ||
          prev === 'cancelled'
        ) {
          return prev;
        }
        // Schedule reconnect
        reconnectTimer.current = setTimeout(() => {
          if (mountedRef.current) connect();
        }, RECONNECT_DELAY_MS);
        return 'disconnected';
      });
    };

    ws.onerror = () => {
      if (!isActive()) return;
      setWsStatus('error');
    };
  }, [buildId]);

  useEffect(() => {
    mountedRef.current = true;
    connect();

    return () => {
      mountedRef.current = false;
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
      }
      wsRef.current?.close();
    };
  }, [connect]);

  const cancel = useCallback(() => {
    const ws = wsRef.current;
    if (!ws) return;
    try {
      ws.send(
        JSON.stringify({ action: 'cancel', buildId })
      );
    } catch {
      // ignore
    }
  }, [buildId]);

  return { stages, events, activityItems, status, wsStatus, queuePosition, queueDepth, stats, cancel };
}
