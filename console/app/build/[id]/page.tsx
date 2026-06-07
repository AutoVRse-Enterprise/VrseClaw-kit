'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import PipelineProgress from '@/components/pipeline-progress';
import LiveLog from '@/components/live-log';
import ArtifactsPanel from '@/components/artifacts-panel';
import VisualActivityFeed from '@/components/visual-activity-feed';
import { ResizeHandle, usePersistentSize } from '@/components/resizable';
import CoachOverlay, { type CoachStep, useCoachHint } from '@/components/coach-overlay';
import { useBuildThread } from '@/lib/hooks/use-build-thread';
import type { BuildDetail } from '@/lib/types';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTokens(n: number): string {
  if (n === 0) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function fmtCacheHit(cache: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((cache / total) * 100)}%`;
}

// ── Stat tile ─────────────────────────────────────────────────────────────────

function StatTile({ label, value, live }: { label: string; value: string; live?: boolean }) {
  return (
    <div className="bg-surface-container-high/40 backdrop-blur-md p-3 rounded-xl border border-white/5">
      <span className="font-label text-[10px] text-on-surface-variant block mb-1">{label}</span>
      <div className="flex items-center gap-1.5">
        <span className="font-headline font-bold text-base text-white tabular-nums">{value}</span>
        {live && value !== '—' && (
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse flex-shrink-0" />
        )}
      </div>
    </div>
  );
}

// ── Status colors ─────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, string> = {
  queued:      'text-slate-400',
  running:     'text-primary',
  completed:   'text-emerald-400',
  failed:      'text-error',
  cancelled:   'text-amber-400',
  connecting:  'text-slate-400',
  disconnected:'text-amber-400',
};

// Help-triggered coach tour for the right column — centered on the correction flow.
const BUILD_COACH_STEPS: CoachStep[] = [
  {
    target: null,
    title: 'Refine a build — no rebuild',
    body: 'Once a build finishes, you iterate right here in this column. Here is what each part does.',
  },
  {
    target: '[data-coach="telemetrics"]',
    title: 'Telemetrics',
    body: 'Live token usage (in / out), cache-hit rate, turn count, and elapsed time for the run.',
  },
  {
    target: '[data-coach="correction-input"]',
    title: 'Correction / Follow-up',
    body: 'After the build completes, type a free-form correction or follow-up. The agent resumes the same session and applies just that change — fast and incremental.',
    typeDemo: { text: 'Shorten the VO on Moment 3 and highlight the red valve' },
  },
  {
    target: '[data-coach="correction-send"]',
    title: 'Send it',
    body: 'Click send — or press Enter (Shift+Enter for a new line). Each correction is an incremental edit, not a full rebuild.',
  },
  {
    target: '[data-coach="build-actions"]',
    title: 'Resume, retry, or move on',
    body: 'Resume an interrupted build, retry it from scratch, or jump back to the dashboard or a new build.',
  },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function BuildDetailPage() {
  const params = useParams();
  const buildId = typeof params.id === 'string' ? params.id : params.id?.[0] ?? '';

  const {
    stages,
    events,
    activityItems,
    status,
    wsStatus,
    queuePosition,
    stats,
    cancel,
    sendCorrection: sendCorrectionViaHook,
    latestBuild,
    chainLength,
    loadError: threadLoadError,
  } = useBuildThread(buildId);
  const [buildDetail, setBuildDetail] = useState<BuildDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [logExpanded, setLogExpanded] = useState(true);
  const [correction, setCorrection] = useState('');
  const [sending, setSending] = useState(false);
  const router = useRouter();

  // Resizable panel sizes (persisted across sessions; double-click a handle to reset).
  // Defaults mirror the previous fixed values: w-72=288, w-80=320, h-52=208.
  const [leftWidth,  nudgeLeft,  setLeftWidth]  = usePersistentSize('vrse.build.leftW',  288, 200, 460);
  const [rightWidth, nudgeRight, setRightWidth] = usePersistentSize('vrse.build.rightW', 320, 260, 560);
  const [logHeight,  nudgeLog,   setLogHeight]  = usePersistentSize('vrse.build.logH',   208,  96, 560);
  const [coachOpen, setCoachOpen] = useState(false);
  const { glow: hintGlow, markSeen: markHintSeen } = useCoachHint('build-correction');

  const retry = useCallback(async () => {
    setRetrying(true);
    try {
      const res = await fetch(`/api/builds/${buildId}/retry`, { method: 'POST' });
      const data = await res.json() as { buildId?: string; error?: string };
      if (data.buildId) router.push(`/build/${data.buildId}`);
      else setRetrying(false);
    } catch { setRetrying(false); }
  }, [buildId, router]);

  const resume = useCallback(async () => {
    setResuming(true);
    try {
      const res = await fetch(`/api/builds/${buildId}/resume`, { method: 'POST' });
      const data = await res.json() as { buildId?: string; error?: string };
      if (data.buildId) router.push(`/build/${data.buildId}`);
      else setResuming(false);
    } catch { setResuming(false); }
  }, [buildId, router]);

  const sendCorrection = useCallback(async () => {
    if (!correction.trim() || sending) return;
    setSending(true);
    const result = await sendCorrectionViaHook(correction);
    if (result.ok) {
      setCorrection('');
    }
    setSending(false);
  }, [correction, sending, sendCorrectionViaHook]);

  const canResume = Boolean(
    latestBuild?.claude_session_id
    ?? (buildDetail as (BuildDetail & { claude_session_id?: string }) | null)?.claude_session_id
  );

  useEffect(() => {
    if (!buildId) return;
    fetch(`/api/builds/${buildId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<BuildDetail>;
      })
      .then(setBuildDetail)
      .catch((err: Error) => setLoadError(err.message));
  }, [buildId]);

  const isTerminal = status === 'completed' || status === 'failed' || status === 'cancelled';
  const isRunning  = status === 'running';

  // ── Derived telemetry (prefer latest build in chain, fall back to URL-bound build) ──

  const inputTokens     = stats.inputTokens     || (latestBuild?.input_tokens      ?? buildDetail?.input_tokens      ?? 0);
  const outputTokens    = stats.outputTokens    || (latestBuild?.output_tokens     ?? buildDetail?.output_tokens     ?? 0);
  const cacheReadTokens = stats.cacheReadTokens || (latestBuild?.cache_read_tokens ?? buildDetail?.cache_read_tokens ?? 0);
  const numTurns        = stats.numTurns        || (latestBuild?.num_turns         ?? buildDetail?.num_turns         ?? 0);
  const totalTokens     = inputTokens + outputTokens;
  const duration        = latestBuild?.duration ?? buildDetail?.duration ?? null;

  // Prime + generate builds have no 9-stage pipeline — show a different header label.
  const isPrime = latestBuild?.kind === 'prime';
  const isGenerate = latestBuild?.kind === 'generate';
  const isNonPipeline = isPrime || isGenerate;

  // Active stage label for header
  const activeStageKey = Object.entries(stages).find(([, v]) => v === 'active')?.[0];
  const stageNum = activeStageKey
    ? ['preflight','parse-spec','scene-setup','conversion','placement','id-harvest','story-json','validation','save'].indexOf(activeStageKey) + 1
    : null;
  const activeStageLabel = isNonPipeline
    ? (isGenerate
        ? (isRunning ? 'Generating…' : isTerminal ? 'Storyboard ready' : null)
        : (isRunning ? 'Priming…' : isTerminal ? 'Project ready' : null))
    : (stageNum ? `Stage ${stageNum}/9` : null);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-[100] bg-[#0e0e0f] text-white flex flex-col overflow-hidden">

      {/* ── Top nav bar ── */}
      <header className="flex-shrink-0 h-16 flex justify-between items-center px-6
                         bg-[#0e0e0f]/80 backdrop-blur-xl border-b border-white/5 relative z-10">

        {/* Left: logo */}
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="VRseClaw" className="w-6 h-6 object-contain drop-shadow-[0_0_8px_rgba(204,151,255,0.5)]" />
            <span className="text-lg font-bold tracking-tighter text-white font-headline">VRseClaw</span>
          </div>
          <span className="font-label text-[10px] uppercase tracking-widest text-primary pl-8">AI Engine Active</span>
        </div>

        {/* Center: nav */}
        <nav className="hidden md:flex items-center gap-6">
          <a href="/dashboard"
            className="text-white border-b border-primary/40 pb-0.5 font-label text-sm transition-colors hover:text-primary">
            Dashboard
          </a>
          <a href="/settings"
            className="text-slate-400 hover:text-white font-label text-sm transition-colors">
            Settings
          </a>
        </nav>

        {/* Right: build status + WS + MCP */}
        <div className="flex items-center gap-4">
          {buildDetail && (
            <div className="flex flex-col items-end mr-2">
              <div className="flex items-center gap-2">
                {isRunning && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                  </span>
                )}
                <span className={`font-label text-xs font-medium ${STATUS_COLOR[status] ?? 'text-slate-400'}`}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                  {buildDetail.storyboard_name ? ` — ${buildDetail.storyboard_name}` : ''}
                </span>
              </div>
              {activeStageLabel && (
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-tighter">
                  {activeStageLabel}
                </span>
              )}
              {status === 'queued' && queuePosition !== null && (
                <span className="font-label text-[10px] text-slate-500">
                  #{queuePosition} in queue
                </span>
              )}
            </div>
          )}

          {/* WS status */}
          <span className={`flex items-center gap-1.5 text-xs font-label ${
            wsStatus === 'open' ? 'text-emerald-400' : 'text-slate-500'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
              wsStatus === 'open' ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
            }`} />
            {wsStatus === 'open' ? 'Live' : 'Offline'}
          </span>

          {/* MCP icon */}
          <div className="h-8 w-8 rounded-full bg-surface-container-high flex items-center justify-center text-primary border border-white/5">
            <span className="material-symbols-outlined text-[18px]">plug_connect</span>
          </div>
        </div>

        {/* Bottom border glow */}
        <div className="absolute bottom-0 left-0 bg-gradient-to-r from-transparent via-primary/20 to-transparent h-[1px] w-full" />
      </header>

      {/* ── Body: 3-column ── */}
      <div className="flex-1 flex overflow-hidden">

        {/* ── Left sidebar: pipeline ── */}
        <aside style={{ width: leftWidth }} className="flex-shrink-0 overflow-y-auto custom-scrollbar bg-[#0e0e0f]">
          <PipelineProgress stages={stages} kind={latestBuild?.kind} status={status} />
        </aside>

        {/* Drag to resize the pipeline column */}
        <ResizeHandle axis="x" onDelta={nudgeLeft} onReset={() => setLeftWidth(288)} />

        {/* ── Center: activity feed + collapsible log ── */}
        <main className="flex-1 flex flex-col overflow-hidden p-6 gap-4 min-w-0">

          {(loadError || threadLoadError) && (
            <div className="flex-shrink-0 p-3 rounded-lg bg-red-900/30 border border-red-800 text-red-300 text-xs font-label">
              Failed to load build details: {loadError ?? threadLoadError}
            </div>
          )}

          {chainLength > 1 && (
            <div className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary/90 text-[10px] font-label uppercase tracking-widest">
              Thread · {chainLength} turns
            </div>
          )}

          {/* Visual Activity Feed — primary, takes all remaining space */}
          <div className="flex-1 min-h-0">
            <VisualActivityFeed items={activityItems} status={status} />
          </div>

          {/* Drag to resize the log vs. the activity feed */}
          {logExpanded && (
            <ResizeHandle axis="y" className="-my-1.5" onDelta={(d) => nudgeLog(-d)} onReset={() => setLogHeight(208)} />
          )}

          {/* Collapsible Internal Neural Stream */}
          <div className="flex-shrink-0">
            <button
              onClick={() => setLogExpanded((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-white/[0.03] border border-white/5 rounded-t-xl hover:bg-white/[0.05] transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-slate-500 text-[14px]">terminal</span>
                <span className="font-label text-[10px] uppercase tracking-wider text-slate-500">
                  Internal Neural Stream
                </span>
                <span className="text-[10px] text-slate-600 font-label">· {events.length} entries</span>
              </div>
              <span className="material-symbols-outlined text-slate-600 text-[16px]">
                {logExpanded ? 'expand_more' : 'expand_less'}
              </span>
            </button>
            {logExpanded && (
              <div style={{ height: logHeight }} className="border-x border-b border-white/5 rounded-b-xl overflow-hidden">
                <LiveLog events={events} status={status} />
              </div>
            )}
          </div>

        </main>

        <CoachOverlay steps={BUILD_COACH_STEPS} open={coachOpen} onClose={() => setCoachOpen(false)} />

        {/* Drag to resize the telemetrics column */}
        <ResizeHandle axis="x" onDelta={(d) => nudgeRight(-d)} onReset={() => setRightWidth(320)} />

        {/* ── Right sidebar: telemetrics + artifacts + actions ── */}
        <aside style={{ width: rightWidth }} className="flex-shrink-0 overflow-y-auto custom-scrollbar bg-[#0e0e0f] p-6 flex flex-col gap-6">

          {/* Telemetrics */}
          <section data-coach="telemetrics">
            <h2 className="font-label text-[10px] uppercase tracking-[0.2em] text-on-surface-variant mb-4">
              Telemetrics
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <StatTile
                label="Tokens I/O"
                value={`${fmtTokens(inputTokens)} / ${fmtTokens(outputTokens)}`}
                live={isRunning}
              />
              <StatTile
                label="Cache Hit"
                value={fmtCacheHit(cacheReadTokens, totalTokens)}
              />
              <StatTile
                label="Turns"
                value={numTurns > 0 ? String(numTurns) : '—'}
                live={isRunning}
              />
              <StatTile
                label="Elapsed"
                value={fmtDuration(duration)}
              />
            </div>
          </section>

          {/* Artifacts */}
          <section>
            <h2 className="font-label text-[10px] uppercase tracking-[0.2em] text-on-surface-variant mb-4">
              Generated Artifacts
            </h2>
            <ArtifactsPanel buildId={buildId} terminal={isTerminal} />
          </section>

          {/* Correction input */}
          <section className="pt-4 border-t border-white/5">
            <div className="flex items-center justify-between mb-2">
              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant/50">
                Correction / Follow-up
              </p>
              <button
                type="button"
                onClick={() => { markHintSeen(); setCoachOpen(true); }}
                title="How this works"
                aria-label="How corrections work"
                className={`rounded-md text-on-surface-variant/50 hover:text-primary transition-colors ${hintGlow ? 'coach-hint-glow' : ''}`}
              >
                <span className="material-symbols-outlined text-[16px]">help</span>
              </button>
            </div>
            <div className="flex gap-2">
              <textarea
                data-coach="correction-input"
                value={correction}
                onChange={(e) => setCorrection(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && isTerminal) {
                    e.preventDefault();
                    void sendCorrection();
                  }
                }}
                disabled={!isTerminal || sending}
                placeholder={isTerminal ? 'Type a correction or follow-up… (Enter to send)' : 'Available after build completes…'}
                rows={3}
                className="flex-1 bg-surface-container-high border border-white/10 rounded-xl px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/30 resize-none focus:outline-none focus:border-primary/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              />
              <button
                onClick={() => void sendCorrection()}
                data-coach="correction-send"
                disabled={!isTerminal || !correction.trim() || sending}
                className="self-end bg-primary/20 hover:bg-primary/30 border border-primary/30 text-primary rounded-xl px-3 py-2 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                title="Send correction (Enter)"
              >
                {sending ? (
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                ) : (
                  <span className="material-symbols-outlined text-[18px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}>send</span>
                )}
              </button>
            </div>
          </section>

          {/* Actions */}
          <section data-coach="build-actions" className="mt-auto space-y-3 pt-4 border-t border-white/5">

            {/* Resume — primary gradient */}
            {isTerminal && status !== 'completed' && canResume && (
              <button
                onClick={resume}
                disabled={resuming}
                className="w-full bg-gradient-to-r from-primary to-primary-dim text-on-primary font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed font-headline"
              >
                {resuming ? (
                  <>
                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    Resuming…
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[20px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}>
                      play_arrow
                    </span>
                    Resume Build
                  </>
                )}
              </button>
            )}

            {/* Retry + Cancel grid */}
            <div className="grid grid-cols-2 gap-3">
              {isTerminal && status !== 'completed' && (
                <button
                  onClick={retry}
                  disabled={retrying}
                  className="bg-surface-container-high hover:bg-white/5 text-on-surface py-2.5 rounded-xl text-xs font-label border border-white/5 transition-all disabled:opacity-50"
                >
                  {retrying ? 'Retrying…' : 'Retry Build'}
                </button>
              )}

              {!isTerminal && (
                <button
                  onClick={cancel}
                  className="col-span-2 bg-surface-container-high hover:bg-error/10 hover:text-error text-on-surface-variant py-2.5 rounded-xl text-xs font-label border border-white/5 transition-all"
                >
                  Cancel Build
                </button>
              )}

              {isTerminal && (
                <a
                  href="/dashboard"
                  className="bg-surface-container-high hover:bg-error/10 hover:text-error text-on-surface-variant py-2.5 rounded-xl text-xs font-label border border-white/5 transition-all text-center"
                >
                  ← Dashboard
                </a>
              )}
            </div>

            <a
              href="/new"
              className="block text-center text-on-surface-variant/60 hover:text-white text-[10px] font-label uppercase tracking-widest pt-2 transition-colors"
            >
              + New Build
            </a>
          </section>

        </aside>
      </div>
    </div>
  );
}
