'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { McpStatus, McpStatusResponse } from '@/app/api/mcp/status/route';

// ─── Types ────────────────────────────────────────────────────────────────────

type DisplayStatus = McpStatus | 'active' | 'loading';

// ─── Config ───────────────────────────────────────────────────────────────────

const POLL_INTERVAL_MS   = 30_000; // re-check every 30s
const WS_URL = typeof window !== 'undefined'
  ? (process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:3001')
  : 'ws://localhost:3001';

// ─── Dot colours ──────────────────────────────────────────────────────────────

const DOT: Record<DisplayStatus, string> = {
  loading:        'bg-slate-600',
  not_configured: 'bg-red-500',
  file_not_found: 'bg-amber-500',
  ready:          'bg-green-500',
  active:         'bg-green-400 animate-pulse',
};

const LABEL_COLOR: Record<DisplayStatus, string> = {
  loading:        'text-slate-500',
  not_configured: 'text-red-400',
  file_not_found: 'text-amber-400',
  ready:          'text-green-400',
  active:         'text-green-300',
};

const LABEL: Record<DisplayStatus, string> = {
  loading:        'MCP…',
  not_configured: 'MCP not configured',
  file_not_found: 'MCP file missing',
  ready:          'MCP ready',
  active:         'MCP active',
};

// ─── Tooltip detail ───────────────────────────────────────────────────────────

const DETAIL: Record<DisplayStatus, string> = {
  loading:        'Checking Unity MCP server…',
  not_configured: 'Set UNITY_MCP_SERVER_PATH in Settings.',
  file_not_found: 'server/build/index.js not found at configured path.',
  ready:          'Unity MCP Pro server is configured and ready to connect.',
  active:         'Unity MCP Pro is actively running tool calls in a build.',
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function McpStatusBadge() {
  const [baseStatus, setBaseStatus] = useState<McpStatus | 'loading'>('loading');
  const [isActive, setIsActive]     = useState(false);
  const [path, setPath]             = useState<string | null>(null);
  const [showTip, setShowTip]       = useState(false);

  const activeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef       = useRef<WebSocket | null>(null);

  // ── Poll /api/mcp/status ────────────────────────────────────────────────────
  const fetchStatus = useCallback(async () => {
    try {
      const res  = await fetch('/api/mcp/status');
      const data = await res.json() as McpStatusResponse;
      setBaseStatus(data.status);
      setPath(data.path);
    } catch {
      // keep previous status on network error
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const id = setInterval(fetchStatus, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchStatus]);

  // ── Listen to global WS for MCP tool calls ──────────────────────────────────
  useEffect(() => {
    function connect() {
      try {
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onmessage = (evt) => {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const msg = JSON.parse(evt.data as string) as any;

            // Any event where the tool name starts with mcp__vrsebuilder__
            // (current key) or mcp__unity-mcp-pro__ (legacy key, kept for in-flight builds).
            if (
              msg.type === 'event' &&
              msg.event?.type === 'tool_call' &&
              typeof msg.event?.toolName === 'string' &&
              (msg.event.toolName.startsWith('mcp__vrsebuilder__') ||
               msg.event.toolName.startsWith('mcp__unity-mcp-pro__'))
            ) {
              setIsActive(true);

              // Reset "active" back to "ready" 8s after last MCP tool call
              if (activeTimer.current) clearTimeout(activeTimer.current);
              activeTimer.current = setTimeout(() => setIsActive(false), 8_000);
            }
          } catch {
            // ignore parse errors
          }
        };

        ws.onclose = () => {
          // Reconnect after 5s
          setTimeout(connect, 5_000);
        };
      } catch {
        setTimeout(connect, 5_000);
      }
    }

    connect();

    return () => {
      wsRef.current?.close();
      if (activeTimer.current) clearTimeout(activeTimer.current);
    };
  }, []);

  // ── Derived display status ──────────────────────────────────────────────────
  const display: DisplayStatus =
    baseStatus === 'loading' ? 'loading'
    : isActive               ? 'active'
    : baseStatus;

  return (
    <div className="relative">
      {/* Badge button */}
      <button
        type="button"
        onClick={() => setShowTip((v) => !v)}
        onMouseEnter={() => setShowTip(true)}
        onMouseLeave={() => setShowTip(false)}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium transition-colors
          ${display === 'not_configured' || display === 'file_not_found'
            ? 'border-red-800/60 bg-red-950/30 hover:bg-red-900/30'
            : display === 'active'
              ? 'border-green-700/60 bg-green-950/30 hover:bg-green-900/40'
              : display === 'ready'
                ? 'border-green-800/50 bg-green-950/20 hover:bg-green-900/30'
                : 'border-slate-700 bg-slate-900/30 hover:bg-slate-800/40'
          }
        `}
        aria-label={LABEL[display]}
      >
        {/* Status dot */}
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${DOT[display]}`} />

        {/* Label */}
        <span className={LABEL_COLOR[display]}>
          {LABEL[display]}
        </span>

        {/* Unity cube icon */}
        <svg
          className={`h-3 w-3 flex-shrink-0 ${LABEL_COLOR[display]}`}
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      </button>

      {/* Tooltip */}
      {showTip && (
        <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-lg border border-slate-700 bg-[#0d0d1a] shadow-xl p-3 text-xs">
          {/* Header row */}
          <div className="flex items-center gap-2 mb-2">
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DOT[display]}`} />
            <span className={`font-semibold ${LABEL_COLOR[display]}`}>
              {LABEL[display]}
            </span>
          </div>

          {/* Detail text */}
          <p className="text-slate-400 leading-relaxed mb-2">
            {DETAIL[display]}
          </p>

          {/* Path */}
          {path && (
            <div className="mt-2 pt-2 border-t border-slate-800">
              <p className="text-slate-600 mb-0.5">Path</p>
              <p className="text-slate-400 break-all font-mono text-[10px]">{path}</p>
            </div>
          )}

          {/* Configure link */}
          {(display === 'not_configured' || display === 'file_not_found') && (
            <a
              href="/settings"
              className="mt-2 pt-2 border-t border-slate-800 block text-blue-400 hover:text-blue-300 transition-colors"
              onClick={() => setShowTip(false)}
            >
              Open Settings →
            </a>
          )}
        </div>
      )}
    </div>
  );
}
