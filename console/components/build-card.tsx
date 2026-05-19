'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { BuildSummary, StageState } from '@/lib/types';

// ── Helpers ───────────────────────────────────────────────────────────────────

const ALL_STAGES = [
  'preflight', 'parse-spec', 'scene-setup', 'conversion',
  'placement', 'id-harvest', 'story-json', 'validation', 'save',
];

const ACTIVE_STAGE_LABELS: Record<string, string> = {
  'preflight':   'Pre-flight Check',
  'parse-spec':  'Parse Storyboard',
  'scene-setup': 'Scene Objects',
  'conversion':  'VRse Conversion',
  'placement':   'Hierarchy Placement',
  'id-harvest':  'ID Harvest',
  'story-json':  'Story JSON',
  'validation':  'Validation',
  'save':        'Save Scene',
};

function fmtTokens(n: number | null): string {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function cacheHit(cache: number | null, input: number | null, output: number | null): string {
  if (!cache || !input) return '—';
  const total = (input ?? 0) + (output ?? 0);
  if (total === 0) return '—';
  return `${Math.round((cache / total) * 100)}%`;
}

function fmtDuration(seconds: number | null): string {
  if (!seconds) return '—';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function shortId(id: string): string {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

// ── Pipeline bar ──────────────────────────────────────────────────────────────

function StageBar({ stages, buildStatus }: {
  stages: BuildSummary['stages'];
  buildStatus: string;
}) {
  return (
    <div className="flex gap-1" title="Pipeline stage progress">
      {ALL_STAGES.map((key) => {
        const state = (stages as Record<string, string>)[key] ?? 'pending';

        if (state === 'done') {
          const color = buildStatus === 'completed' ? 'bg-emerald-500/60' : 'bg-primary';
          return <div key={key} className={`h-1.5 flex-1 rounded-full ${color}`} />;
        }
        if (state === 'active') {
          return (
            <div key={key} className="h-1.5 flex-1 rounded-full bg-primary/40 overflow-hidden relative">
              <div className="absolute inset-0 w-1/2 bg-primary/70 animate-pulse" />
            </div>
          );
        }
        if (state === 'error') {
          return <div key={key} className="h-1.5 flex-1 rounded-full bg-error/80" />;
        }
        // pending
        return <div key={key} className="h-1.5 flex-1 rounded-full bg-surface-container-highest" />;
      })}
    </div>
  );
}

// ── Token mini-tiles ──────────────────────────────────────────────────────────

function TokenTiles({ build }: { build: BuildSummary }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="bg-surface-container-low p-2 rounded-lg border border-white/5">
        <span className="block text-[10px] font-label text-on-surface-variant">Input</span>
        <span className="text-xs font-label text-white font-bold">
          {fmtTokens(build.input_tokens)}
        </span>
      </div>
      <div className="bg-surface-container-low p-2 rounded-lg border border-white/5">
        <span className="block text-[10px] font-label text-on-surface-variant">Output</span>
        <span className="text-xs font-label text-white font-bold">
          {fmtTokens(build.output_tokens)}
        </span>
      </div>
      <div className="bg-surface-container-low p-2 rounded-lg border border-white/5">
        <span className="block text-[10px] font-label text-on-surface-variant">Cache</span>
        <span className="text-xs font-label text-white font-bold">
          {cacheHit(build.cache_read_tokens, build.input_tokens, build.output_tokens)}
        </span>
      </div>
    </div>
  );
}

// ── Status badge config ───────────────────────────────────────────────────────

const BADGE_STYLE: Record<string, { bg: string; border: string; text: string; dot: string; glow?: string }> = {
  running:   { bg: 'bg-primary/10',    border: 'border-primary/20',    text: 'text-primary',    dot: 'bg-primary animate-pulse',  glow: 'shadow-[0_0_15px_rgba(204,151,255,0.4)]' },
  queued:    { bg: 'bg-slate-800/60',  border: 'border-white/10',      text: 'text-slate-400',  dot: 'bg-slate-500' },
  completed: { bg: 'bg-emerald-500/10',border: 'border-emerald-500/20',text: 'text-emerald-500',dot: 'bg-emerald-500' },
  failed:    { bg: 'bg-error/10',      border: 'border-error/20',      text: 'text-error',      dot: 'bg-error' },
  cancelled: { bg: 'bg-amber-500/10',  border: 'border-amber-500/20',  text: 'text-amber-400',  dot: 'bg-amber-400' },
};

// ── Card ──────────────────────────────────────────────────────────────────────

export default function BuildCard({ build }: { build: BuildSummary }) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRetrying(true);
    try {
      const res = await fetch(`/api/builds/${build.id}/retry`, { method: 'POST' });
      const data = await res.json() as { buildId?: string };
      if (data.buildId) router.push(`/build/${data.buildId}`);
      else setRetrying(false);
    } catch { setRetrying(false); }
  }, [build.id, router]);

  const badge = BADGE_STYLE[build.status] ?? BADGE_STYLE.queued;
  const name = build.storyboard_name ?? build.prompt.slice(0, 40);

  // Derive active stage label for running builds
  const activeKey = Object.entries(build.stages as Record<string, string>).find(([, v]) => v === 'active')?.[0];
  const activeLabel = activeKey ? ACTIVE_STAGE_LABELS[activeKey] : null;

  // Derive error stage index for failed builds
  const errorKey = Object.entries(build.stages as Record<string, string>).find(([, v]) => v === 'error')?.[0];
  const errorIdx  = errorKey ? ALL_STAGES.indexOf(errorKey) + 1 : null;

  return (
    <a
      href={`/build/${build.id}`}
      className="glass-card rounded-2xl p-6 flex flex-col relative overflow-hidden group hover:bg-white/[0.06] transition-all duration-300 block"
      style={{ textDecoration: 'none' }}
    >
      {/* ── Status badge (top-right) ── */}
      <div className="absolute top-0 right-0 p-6">
        <div className={`flex items-center gap-2 px-2 py-1 rounded-full border ${badge.bg} ${badge.border} ${badge.glow ?? ''}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
          <span className={`text-[10px] font-label font-bold uppercase tracking-tighter ${badge.text}`}>
            {build.status}
          </span>
        </div>
      </div>

      {/* ── Title + meta ── */}
      <h3 className="text-xl font-bold text-white font-headline group-hover:text-primary transition-colors pr-24 truncate">
        {name}
      </h3>
      <p className="text-xs font-label text-on-surface-variant mt-1">
        {fmtDate(build.created_at)} · {shortId(build.id)}
        {build.retry_count > 0 && (
          <span className="ml-2 text-amber-400/70">↺ retry #{build.retry_count}</span>
        )}
      </p>

      {/* ── Pipeline bar ── */}
      <div className="mt-6">
        <div className="flex justify-between items-end mb-2">
          <span className="text-[10px] font-label text-on-surface-variant uppercase tracking-widest">
            9-Stage Pipeline
          </span>
          {build.status === 'running' && activeLabel && (
            <span className="text-[10px] font-label text-primary">
              {activeLabel}
            </span>
          )}
          {build.status === 'completed' && (
            <span className="text-[10px] font-label text-emerald-500">All Stages Verified</span>
          )}
          {build.status === 'failed' && errorIdx && (
            <span className="text-[10px] font-label text-error">Error @ Stage {errorIdx}</span>
          )}
        </div>
        <StageBar stages={build.stages} buildStatus={build.status} />
      </div>

      {/* ── Body content ── */}
      <div className="mt-6 flex flex-col gap-4 flex-1">

        {/* Error message for failed builds */}
        {build.status === 'failed' && build.error_message && (
          <div className="bg-error/5 p-3 rounded-xl border border-error/20">
            <div className="flex gap-2">
              <span className="material-symbols-outlined text-error text-[18px] flex-shrink-0">warning</span>
              <p className="text-[10px] font-body text-on-surface-variant leading-relaxed line-clamp-3">
                {build.error_message}
              </p>
            </div>
          </div>
        )}

        {/* Token stats — show if we have any data */}
        {(build.input_tokens || build.output_tokens) && (
          <TokenTiles build={build} />
        )}

        {/* Prompt preview for queued/no-name builds */}
        {!build.storyboard_name && build.status !== 'running' && (
          <p className="text-xs font-body text-on-surface-variant line-clamp-2 leading-relaxed">
            {build.prompt.slice(0, 120)}{build.prompt.length > 120 ? '…' : ''}
          </p>
        )}

        {/* ── Footer row ── */}
        <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-auto">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-on-surface-variant">schedule</span>
            <span className="text-xs font-label text-on-surface-variant">
              {build.status === 'running'
                ? 'Running…'
                : build.duration
                  ? `Duration: ${fmtDuration(build.duration)}`
                  : fmtDate(build.created_at)
              }
            </span>
          </div>

          {/* CTA */}
          {build.status === 'running' && (
            <span className="text-primary text-xs font-label font-bold group-hover:underline">
              View Live Console →
            </span>
          )}
          {build.status === 'completed' && (
            <span className="text-secondary text-xs font-label font-bold flex items-center gap-1 group-hover:underline">
              <span className="material-symbols-outlined text-[14px]">deployed_code</span>
              Open Assets
            </span>
          )}
          {(build.status === 'failed' || build.status === 'cancelled') && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="bg-surface-container-high px-3 py-1.5 text-on-surface text-[10px] font-label font-bold rounded-lg hover:bg-surface-bright transition-colors disabled:opacity-50"
            >
              {retrying ? 'Retrying…' : 'Retry Build'}
            </button>
          )}
          {build.status === 'queued' && (
            <span className="text-slate-500 text-xs font-label">Queued →</span>
          )}
        </div>

      </div>
    </a>
  );
}
