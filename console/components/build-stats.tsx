'use client';

import type { BuildStats } from '@/lib/hooks/use-build-stream';
import type { BuildDetail } from '@/lib/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n: number): string {
  if (n === 0) return '—';
  return n.toLocaleString();
}

function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds) return '—';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

// ─── Individual stat tile ──────────────────────────────────────────────────────

function Stat({
  label,
  value,
  sub,
  accent,
  live,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;  // tailwind color class on the value
  live?: boolean;   // show pulsing dot when non-zero and build still running
}) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 rounded-lg bg-[#0d0d1a] border border-slate-800 min-w-[110px]">
      <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-lg font-semibold tabular-nums ${accent ?? 'text-slate-200'}`}>
          {value}
        </span>
        {live && value !== '—' && (
          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse flex-shrink-0 mb-0.5" />
        )}
      </div>
      {sub && (
        <span className="text-[10px] text-slate-600">{sub}</span>
      )}
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface BuildStatsPanelProps {
  /** Live stats from WebSocket (updated per-turn during build) */
  stats: BuildStats;
  /** Build detail from DB — used for duration + final token counts on load */
  buildDetail: BuildDetail | null;
  /** Whether the build is still running */
  isRunning: boolean;
}

export default function BuildStatsPanel({
  stats,
  buildDetail,
  isRunning,
}: BuildStatsPanelProps) {
  // Prefer live WS stats while running; fall back to DB values for completed builds
  const inputTokens     = stats.inputTokens     || (buildDetail?.input_tokens      ?? 0);
  const outputTokens    = stats.outputTokens    || (buildDetail?.output_tokens     ?? 0);
  const cacheReadTokens = stats.cacheReadTokens || (buildDetail?.cache_read_tokens ?? 0);
  const numTurns        = stats.numTurns        || (buildDetail?.num_turns         ?? 0);
  const totalTokens     = inputTokens + outputTokens;

  const duration = buildDetail?.duration ?? null;

  const hasAnyData = inputTokens > 0 || outputTokens > 0 || numTurns > 0 || duration !== null;

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
          <svg className="h-4 w-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Build Stats
        </h2>
        {isRunning && inputTokens > 0 && (
          <span className="text-[10px] text-blue-400 font-medium">live</span>
        )}
      </div>

      {!hasAnyData && isRunning ? (
        <p className="text-xs text-slate-600 italic">Waiting for first token…</p>
      ) : (
        <div className="flex flex-wrap gap-3">

          {/* Duration */}
          <Stat
            label="Duration"
            value={fmtDuration(duration)}
            sub={duration ? 'elapsed' : (isRunning ? 'in progress' : undefined)}
            accent="text-slate-200"
          />

          {/* Turns */}
          <Stat
            label="Turns"
            value={numTurns > 0 ? String(numTurns) : '—'}
            sub="SDK rounds"
            live={isRunning}
          />

          {/* Input tokens */}
          <Stat
            label="Input Tokens"
            value={fmt(inputTokens)}
            sub="prompt + context"
            accent="text-sky-300"
            live={isRunning}
          />

          {/* Output tokens */}
          <Stat
            label="Output Tokens"
            value={fmt(outputTokens)}
            sub="generated"
            accent="text-violet-300"
            live={isRunning}
          />

          {/* Total */}
          <Stat
            label="Total Tokens"
            value={fmt(totalTokens)}
            sub="input + output"
            accent={totalTokens > 50_000 ? 'text-amber-300' : 'text-slate-200'}
            live={isRunning}
          />

          {/* Cache read — only show if non-zero (Pro plan prompt caching) */}
          {cacheReadTokens > 0 && (
            <Stat
              label="Cache Read"
              value={fmt(cacheReadTokens)}
              sub="saved from cache"
              accent="text-green-300"
            />
          )}

        </div>
      )}
    </div>
  );
}
