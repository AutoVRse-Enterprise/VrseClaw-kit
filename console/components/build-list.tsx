'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import type { BuildSummary, BuildStatus } from '@/lib/types';
import BuildCard from '@/components/build-card';

// ─── Status filter config ─────────────────────────────────────────────────────

const STATUS_FILTERS: { value: BuildStatus | 'all'; label: string }[] = [
  { value: 'all',       label: 'All'       },
  { value: 'running',   label: 'Running'   },
  { value: 'queued',    label: 'Queued'    },
  { value: 'completed', label: 'Completed' },
  { value: 'failed',    label: 'Failed'    },
  { value: 'cancelled', label: 'Cancelled' },
];

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:3001';
const POLL_INTERVAL_MS = 10_000;

// ─── Component ────────────────────────────────────────────────────────────────

interface BuildListProps {
  initialBuilds: BuildSummary[];
}

export default function BuildList({ initialBuilds }: BuildListProps) {
  const [builds, setBuilds]       = useState<BuildSummary[]>(initialBuilds);
  const [query, setQuery]         = useState('');
  const [status, setStatus]       = useState<BuildStatus | 'all'>('all');
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [wsLive, setWsLive]       = useState(false);
  const [clearing, setClearing]   = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const wsRef      = useRef<WebSocket | null>(null);
  const mountedRef = useRef(true);
  const pollTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Fetch latest builds ──────────────────────────────────────────────────────
  const fetchBuilds = useCallback(async () => {
    try {
      const res = await fetch('/api/builds?limit=200');
      if (!res.ok) return;
      const data = await res.json() as { builds?: BuildSummary[] };
      if (data.builds && mountedRef.current) {
        setBuilds(data.builds);
        setLastRefresh(new Date());
      }
    } catch {
      // Network error — keep showing existing data
    }
  }, []);

  // ── Fallback poll ────────────────────────────────────────────────────────────
  const schedulePoll = useCallback(() => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    pollTimer.current = setTimeout(async () => {
      await fetchBuilds();
      if (mountedRef.current) schedulePoll();
    }, POLL_INTERVAL_MS);
  }, [fetchBuilds]);

  // ── Global WS ───────────────────────────────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (!mountedRef.current) return;
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsLive(true);
        if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null; }
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        if (!mountedRef.current) return;
        let msg: { type: string; [k: string]: unknown };
        try { msg = JSON.parse(event.data) as typeof msg; } catch { return; }
        if (
          msg.type === 'build_created' ||
          msg.type === 'build_complete' ||
          msg.type === 'build_cancelled'
        ) {
          void fetchBuilds();
        }
      };

      ws.onclose = () => {
        setWsLive(false);
        if (!mountedRef.current) return;
        wsRef.current = null;
        schedulePoll();
        reconnectTimer = setTimeout(() => { if (mountedRef.current) connect(); }, 3000);
      };

      ws.onerror = () => { /* handled by onclose */ };
    }

    connect();
    void fetchBuilds(); // hydrate immediately — don't wait for a WS event

    return () => {
      mountedRef.current = false;
      wsRef.current?.close();
      wsRef.current = null;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Filtering ────────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return builds.filter((b) => {
      if (status !== 'all' && b.status !== status) return false;
      if (q) {
        const name   = (b.storyboard_name ?? '').toLowerCase();
        const prompt = b.prompt.toLowerCase();
        if (!name.includes(q) && !prompt.includes(q)) return false;
      }
      return true;
    });
  }, [builds, query, status]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: builds.length };
    for (const b of builds) { map[b.status] = (map[b.status] ?? 0) + 1; }
    return map;
  }, [builds]);

  const hasFilters = query.trim() !== '' || status !== 'all';

  const handleClear = useCallback(async () => {
    if (!confirmClear) { setConfirmClear(true); return; }
    setClearing(true);
    setConfirmClear(false);
    try {
      await fetch('/api/builds', { method: 'DELETE' });
      await fetchBuilds();
    } finally {
      setClearing(false);
    }
  }, [confirmClear, fetchBuilds]);

  // ── Running count for live indicator ─────────────────────────────────────────
  const runningCount = counts['running'] ?? 0;

  return (
    <div>
      {/* ── Filter bar ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row gap-3 mb-8 items-start sm:items-center">

        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search builds…"
            className="w-full bg-surface-container-low border-none rounded-xl pl-10 pr-9 py-2.5 text-sm text-white placeholder-on-surface-variant/50 focus:outline-none focus:ring-1 focus:ring-primary/40 transition-all font-label"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-white transition-colors"
              aria-label="Clear search"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>

        {/* Segmented filter tabs */}
        <div className="flex items-center bg-surface-container-low rounded-xl p-1 gap-0.5 flex-shrink-0">
          {STATUS_FILTERS.map((f) => {
            const count = counts[f.value] ?? 0;
            if (f.value !== 'all' && count === 0) return null;
            const active = status === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatus(f.value)}
                className={`
                  inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-label font-bold
                  transition-all duration-200
                  ${active
                    ? 'bg-surface-container-high text-white shadow-sm'
                    : 'text-on-surface-variant hover:text-white'}
                `}
              >
                {f.label}
                <span className={`
                  text-[9px] rounded-full w-4 h-4 flex items-center justify-center font-bold
                  ${active ? 'bg-primary/20 text-primary' : 'opacity-40'}
                `}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clear history */}
        {builds.some(b => !['running','queued'].includes(b.status)) && (
          <button
            type="button"
            onClick={() => { void handleClear(); }}
            onBlur={() => setConfirmClear(false)}
            disabled={clearing}
            className={`
              flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-label font-bold
              transition-all duration-200 border
              ${confirmClear
                ? 'bg-error/10 border-error/40 text-error hover:bg-error/20'
                : 'bg-surface-container-low border-white/5 text-on-surface-variant hover:text-white hover:border-white/10'}
              ${clearing ? 'opacity-50 pointer-events-none' : ''}
            `}
          >
            <span className="material-symbols-outlined text-[14px]">
              {clearing ? 'hourglass_empty' : confirmClear ? 'warning' : 'delete_sweep'}
            </span>
            {clearing ? 'Clearing…' : confirmClear ? 'Confirm clear' : 'Clear history'}
          </button>
        )}

        {/* Live indicator */}
        <div className="flex items-center gap-1.5 flex-shrink-0 self-center">
          {runningCount > 0 ? (
            <span className="flex items-center gap-1.5 text-[10px] font-label text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              {runningCount} running
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-[10px] font-label text-on-surface-variant/40">
              <span className={`w-1.5 h-1.5 rounded-full ${wsLive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
              {wsLive
                ? lastRefresh
                  ? `${lastRefresh.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                  : 'Live'
                : 'Polling'}
            </span>
          )}
        </div>
      </div>

      {/* ── Results ─────────────────────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        hasFilters ? (
          <div className="glass-card rounded-2xl p-16 flex flex-col items-center justify-center text-center">
            <span className="material-symbols-outlined text-[40px] text-on-surface-variant/30 mb-4">
              search_off
            </span>
            <p className="text-base font-bold text-white font-headline mb-1">No builds match</p>
            <p className="text-sm text-on-surface-variant font-label mt-1">
              Try adjusting the search or clearing the status filter.
            </p>
            <button
              type="button"
              onClick={() => { setQuery(''); setStatus('all'); }}
              className="mt-6 text-xs font-label text-primary hover:text-primary/80 transition-colors border border-primary/20 rounded-lg px-4 py-2 hover:bg-primary/5"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="glass-card rounded-2xl p-24 flex flex-col items-center justify-center text-center">
            <span className="material-symbols-outlined text-[48px] text-on-surface-variant/20 mb-4">
              deployed_code
            </span>
            <p className="text-xl font-black font-headline text-white mb-2">No builds yet</p>
            <p className="text-sm text-on-surface-variant font-label">
              Kick off your first AI-powered VR module build.
            </p>
            <a
              href="/new"
              className="mt-8 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-primary-dim text-on-primary text-sm font-bold font-headline hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all active:scale-95"
            >
              <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                add
              </span>
              Start a Build
            </a>
          </div>
        )
      ) : (
        <>
          {hasFilters && (
            <p className="text-[10px] font-label text-on-surface-variant/60 mb-4 uppercase tracking-widest">
              {filtered.length} result{filtered.length !== 1 ? 's' : ''}
              {query && <> · &ldquo;{query}&rdquo;</>}
              {status !== 'all' && <> · {status}</>}
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {filtered.map((build) => (
              <BuildCard key={build.id} build={build} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
