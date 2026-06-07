'use client';

import type { StageState } from '@/lib/types';

interface StageMeta {
  key: string;
  label: string;
  icon: string;   // Material Symbol name
}

const STAGE_META: StageMeta[] = [
  { key: 'preflight',   label: 'Pre-flight',          icon: 'search'       },
  { key: 'parse-spec',  label: 'Parse Storyboard',    icon: 'description'  },
  { key: 'scene-setup', label: 'Scene Objects',        icon: 'view_in_ar'   },
  { key: 'conversion',  label: 'VRse Conversion',      icon: 'settings'     },
  { key: 'placement',   label: 'Hierarchy Placement',  icon: 'account_tree' },
  { key: 'id-harvest',  label: 'ID Harvest',           icon: 'fingerprint'  },
  { key: 'story-json',  label: 'Story JSON',           icon: 'data_object'  },
  { key: 'validation',  label: 'Validation',           icon: 'fact_check'   },
  { key: 'save',        label: 'Save Scene',           icon: 'cloud_upload' },
];

interface PipelineProgressProps {
  stages: Record<string, StageState | string>;
  /** Build kind from the latest build in the thread. Prime/generate render a single row (no 9 stages). */
  kind?: 'full' | 'prime' | 'continuation' | 'generate';
  /** Used by prime/generate mode to pick the visual state of the single row. */
  status?: string;
}

export default function PipelineProgress({ stages, kind, status }: PipelineProgressProps) {
  if (kind === 'prime' || kind === 'generate') {
    const isGenerate = kind === 'generate';
    const isRunning = status === 'running' || status === 'queued' || status === 'connecting';
    const isDone    = status === 'completed';
    const isError   = status === 'failed' || status === 'cancelled';

    return (
      <div className="flex flex-col h-full p-6 pt-6">
        <h2 className="font-label text-[10px] uppercase tracking-[0.2em] text-on-surface-variant mb-6">
          {isGenerate ? 'Storyboard Generation' : 'Project Load'}
        </h2>
        <div className="flex items-center gap-4 py-3">
          {isDone ? (
            <div className="z-10 w-8 h-8 rounded-full bg-surface-container-highest border border-white/10 flex items-center justify-center text-emerald-400 flex-shrink-0">
              <span className="material-symbols-outlined text-[16px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                check_circle
              </span>
            </div>
          ) : isError ? (
            <div className="z-10 w-8 h-8 rounded-full bg-red-900/40 border border-red-500 flex items-center justify-center text-red-400 flex-shrink-0">
              <span className="material-symbols-outlined text-[16px]">cancel</span>
            </div>
          ) : (
            <div className="z-10 w-8 h-8 rounded-full bg-primary/20 border border-primary flex items-center justify-center text-primary flex-shrink-0"
              style={{ boxShadow: '0 0 15px rgba(204, 151, 255, 0.3)' }}>
              <span className={`material-symbols-outlined text-[16px] ${isRunning ? 'animate-pulse' : ''}`}>
                downloading
              </span>
            </div>
          )}
          <div className="flex flex-col">
            <span className="font-label text-xs text-on-surface font-bold">
              {isGenerate ? 'Generating storyboard' : 'Loading project'}
            </span>
            <span className="text-[9px] text-primary uppercase font-bold tracking-tighter font-label">
              {isGenerate
                ? (isDone ? 'Storyboard ready' : isError ? 'Failed' : isRunning ? 'Parsing SOP…' : 'Waiting')
                : (isDone ? 'Ready for corrections' : isError ? 'Failed' : isRunning ? 'Reading state…' : 'Waiting')}
            </span>
          </div>
        </div>
        <p className="text-[10px] text-on-surface-variant font-label mt-4 leading-relaxed">
          {isGenerate
            ? 'Converts the SOP into a VRse storyboard written to Assets/Storyboards. No scene changes. When done, return to the wizard to pick it, scan, and bind sources.'
            : 'Reads story JSON, ID map, and current scene state into the agent’s session. No build artifacts are modified. Type a correction once loading completes.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full p-6 pt-6">
      <h2 className="font-label text-[10px] uppercase tracking-[0.2em] text-on-surface-variant mb-6">
        Pipeline Infrastructure
      </h2>

      <div className="flex flex-col gap-1 relative flex-1">
        {/* Vertical connecting line */}
        <div className="absolute left-[15px] top-4 bottom-4 w-[1px] bg-white/5" />

        {STAGE_META.map((meta) => {
          const state = (stages[meta.key] as StageState) ?? 'pending';

          if (state === 'done') {
            return (
              <div key={meta.key} className="relative flex items-center gap-4 py-3 opacity-60">
                <div className="z-10 w-8 h-8 rounded-full bg-surface-container-highest border border-white/10 flex items-center justify-center text-emerald-400 flex-shrink-0">
                  <span className="material-symbols-outlined text-[16px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}>
                    check_circle
                  </span>
                </div>
                <span className="font-label text-xs text-on-surface-variant">{meta.label}</span>
              </div>
            );
          }

          if (state === 'active') {
            return (
              <div key={meta.key} className="relative flex items-center gap-4 py-3">
                <div className="z-10 w-8 h-8 rounded-full bg-primary/20 border border-primary flex items-center justify-center text-primary flex-shrink-0"
                  style={{ boxShadow: '0 0 15px rgba(204, 151, 255, 0.3)' }}>
                  <span className="material-symbols-outlined text-[16px] animate-pulse">
                    {meta.icon}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label text-xs text-on-surface font-bold">{meta.label}</span>
                  <span className="text-[9px] text-primary uppercase font-bold tracking-tighter font-label">
                    Processing...
                  </span>
                </div>
              </div>
            );
          }

          if (state === 'error') {
            return (
              <div key={meta.key} className="relative flex items-center gap-4 py-3">
                <div className="z-10 w-8 h-8 rounded-full bg-red-900/40 border border-red-500 flex items-center justify-center text-red-400 flex-shrink-0">
                  <span className="material-symbols-outlined text-[16px]">cancel</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label text-xs text-red-300 font-bold">{meta.label}</span>
                  <span className="text-[9px] text-red-400 uppercase font-bold tracking-tighter font-label">Error</span>
                </div>
              </div>
            );
          }

          // pending
          return (
            <div key={meta.key} className="relative flex items-center gap-4 py-3 opacity-30">
              <div className="z-10 w-8 h-8 rounded-full bg-surface-container-low border border-white/5 flex items-center justify-center text-on-surface-variant flex-shrink-0">
                <span className="material-symbols-outlined text-[16px]">{meta.icon}</span>
              </div>
              <span className="font-label text-xs text-on-surface-variant">{meta.label}</span>
            </div>
          );
        })}
      </div>

      {/* Bottom help link */}
      <div className="mt-6 pt-6 border-t border-white/5">
        <a href="/dashboard"
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-500 hover:bg-white/5 hover:text-violet-200 transition-all duration-200 font-label text-xs"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Back to Dashboard
        </a>
      </div>
    </div>
  );
}
