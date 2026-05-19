'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { ActivityItem } from '@/lib/types';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
      onClick={onClose}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Screenshot"
        className="max-w-full max-h-full rounded-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
      <button
        onClick={onClose}
        className="absolute top-4 right-4 text-white/70 hover:text-white bg-white/10 rounded-full w-9 h-9 flex items-center justify-center"
      >
        <span className="material-symbols-outlined text-[20px]">close</span>
      </button>
    </div>
  );
}

// ── Card: Screenshot ──────────────────────────────────────────────────────────

function ScreenshotCard({ item }: { item: ActivityItem }) {
  const [lightbox, setLightbox] = useState(false);

  // Prefer the disk-persisted URL when present (DB replay path); fall back to
  // inline base64 for live in-memory items that haven't been flushed yet.
  const imgSrc = item.imageUrl
    ?? (item.imageData ? `data:image/png;base64,${item.imageData}` : null);

  return (
    <>
      {lightbox && imgSrc && (
        <Lightbox src={imgSrc} onClose={() => setLightbox(false)} />
      )}
      <div className="bg-white/[0.03] border border-white/5 rounded-xl overflow-hidden">
        {imgSrc ? (
          <button
            onClick={() => setLightbox(true)}
            className="w-full block group"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imgSrc}
              alt={item.title}
              className="w-full max-h-48 object-contain bg-black/30 group-hover:opacity-90 transition-opacity"
            />
          </button>
        ) : (
          <div className="h-24 bg-black/20 flex flex-col items-center justify-center gap-1.5 text-slate-500">
            <span className="material-symbols-outlined text-[28px]">photo_camera</span>
            <span className="text-[10px] font-label">{item.detail ?? 'Screenshot captured'}</span>
          </div>
        )}
        <div className="px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary text-[14px]">photo_camera</span>
            <span className="text-xs font-label text-white/80">{item.title}</span>
          </div>
          <span className="text-[10px] text-slate-500 font-label tabular-nums">{fmtTime(item.timestamp)}</span>
        </div>
      </div>
    </>
  );
}

// ── Card: Object Operation ────────────────────────────────────────────────────

const OP_ICON: Record<string, string> = {
  create: 'add_circle',
  duplicate: 'content_copy',
  move: 'drive_file_move',
  delete: 'delete',
  rename: 'edit',
  select: 'ads_click',
  transform: 'open_with',
  'attach-script': 'code',
  'add-component': 'extension',
  'update-component': 'tune',
  'vrse-convert': 'auto_fix_high',
  'vrse-dup': 'file_copy',
  'vrse-menu': 'auto_awesome',
  'id-harvest': 'tag',
  menu: 'menu',
  'create-primitive': 'category',
};

const OP_COLOR: Record<string, string> = {
  create: 'border-emerald-500/40 text-emerald-400',
  duplicate: 'border-blue-500/40 text-blue-400',
  move: 'border-sky-500/40 text-sky-400',
  delete: 'border-red-500/40 text-red-400',
  rename: 'border-amber-500/40 text-amber-400',
  'attach-script': 'border-violet-500/40 text-violet-400',
  'add-component': 'border-violet-500/40 text-violet-400',
  'update-component': 'border-violet-400/40 text-violet-300',
  'vrse-convert': 'border-primary/40 text-primary',
  'vrse-dup': 'border-primary/30 text-primary',
  'vrse-menu': 'border-primary/30 text-primary',
  'id-harvest': 'border-yellow-500/40 text-yellow-400',
  'create-primitive': 'border-emerald-400/40 text-emerald-300',
};

function ObjectOpCard({ item }: { item: ActivityItem }) {
  const op = String(item.metadata?.op ?? 'menu');
  const colorClass = OP_COLOR[op] ?? 'border-white/10 text-slate-400';
  const icon = OP_ICON[op] ?? 'settings';
  const [borderColor, iconColor] = colorClass.split(' ');

  return (
    <div className={`bg-white/[0.03] border-l-[3px] border-y border-r border-white/5 rounded-xl px-3 py-2.5 flex gap-3 items-start ${borderColor}`}>
      <span className={`material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0 ${iconColor}`}
        style={{ fontVariationSettings: "'FILL' 1" }}>
        {icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-white/90 font-label truncate">{item.title}</span>
          <span className="text-[10px] text-slate-500 font-label tabular-nums flex-shrink-0">{fmtTime(item.timestamp)}</span>
        </div>
        {item.detail && (
          <span className="text-[11px] text-slate-400 font-label truncate block mt-0.5">{item.detail}</span>
        )}
      </div>
    </div>
  );
}

// ── Card: File Operation ──────────────────────────────────────────────────────

const FILE_OP_BADGE: Record<string, string> = {
  create: 'bg-emerald-900/40 text-emerald-400',
  edit: 'bg-blue-900/40 text-blue-400',
  'save-scene': 'bg-amber-900/40 text-amber-400',
  'open-scene': 'bg-sky-900/40 text-sky-400',
  'refresh-assets': 'bg-violet-900/40 text-violet-400',
};

const FILE_OP_LABEL: Record<string, string> = {
  create: 'created',
  edit: 'edited',
  'save-scene': 'saved',
  'open-scene': 'opened',
  'refresh-assets': 'refreshed',
};

function FileOpCard({ item }: { item: ActivityItem }) {
  const op = String(item.metadata?.op ?? 'edit');
  const badgeClass = FILE_OP_BADGE[op] ?? 'bg-white/5 text-slate-400';
  const label = FILE_OP_LABEL[op] ?? op;

  return (
    <div className="bg-white/[0.03] border-l-[3px] border-l-amber-500/30 border-y border-r border-white/5 rounded-xl px-3 py-2.5 flex gap-3 items-start">
      <span className="material-symbols-outlined text-[18px] mt-0.5 flex-shrink-0 text-amber-400"
        style={{ fontVariationSettings: "'FILL' 0" }}>
        draft
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-white/90 font-label truncate">{item.title}</span>
          <span className="text-[10px] text-slate-500 font-label tabular-nums flex-shrink-0">{fmtTime(item.timestamp)}</span>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`text-[9px] px-1.5 py-0.5 rounded font-label uppercase tracking-wide ${badgeClass}`}>{label}</span>
          {item.detail && (
            <span className="text-[11px] text-slate-400 font-label font-mono truncate">{item.detail}</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Card: Stage Transition ────────────────────────────────────────────────────

const STAGE_ICON: Record<string, string> = {
  preflight: 'checklist',
  'parse-spec': 'description',
  'scene-setup': 'view_in_ar',
  conversion: 'transform',
  placement: 'open_with',
  'id-harvest': 'tag',
  'story-json': 'data_object',
  validation: 'verified',
  save: 'save',
};

function StageCard({ item }: { item: ActivityItem }) {
  const icon = STAGE_ICON[item.stage ?? ''] ?? 'arrow_forward';
  return (
    <div className="bg-gradient-to-r from-primary/10 to-transparent border border-primary/20 rounded-xl px-4 py-3 flex items-center gap-3">
      <span className="material-symbols-outlined text-primary text-[20px]"
        style={{ fontVariationSettings: "'FILL' 1" }}>
        {icon}
      </span>
      <div className="flex-1">
        <span className="text-sm font-bold text-white font-headline">{item.title}</span>
      </div>
      <span className="text-[10px] text-slate-500 font-label tabular-nums">{fmtTime(item.timestamp)}</span>
    </div>
  );
}

// ── Card: Statistics ──────────────────────────────────────────────────────────

function StatsCard({ item }: { item: ActivityItem }) {
  const m = item.metadata ?? {};
  const allFields: [string, unknown][] = [
    ['Objects', m.objects],
    ['Triangles', m.triangles],
    ['Vertices', m.vertices],
    ['Materials', m.materials],
    ['Warnings', m.warnings !== undefined ? m.warnings : undefined],
  ];
  const fields = allFields.filter(([, v]) => v !== undefined);

  return (
    <div className="bg-white/[0.03] border border-white/5 rounded-xl px-3 py-2.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-sky-400 text-[16px]">bar_chart</span>
          <span className="text-xs font-label text-white/80">{item.title}</span>
        </div>
        <span className="text-[10px] text-slate-500 font-label tabular-nums">{fmtTime(item.timestamp)}</span>
      </div>
      {item.detail && <p className="text-[11px] text-slate-400 font-label mb-2">{item.detail}</p>}
      {fields.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {fields.map(([label, value]) => (
            <div key={label} className="bg-black/20 rounded-lg px-2 py-1.5">
              <span className="text-[9px] text-slate-500 font-label block uppercase tracking-wide">{label}</span>
              <span className="text-sm font-bold text-white tabular-nums">{String(value ?? '?')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Card: Error ───────────────────────────────────────────────────────────────

function ErrorCard({ item }: { item: ActivityItem }) {
  const [expanded, setExpanded] = useState(false);
  const errors = Array.isArray(item.metadata?.errors) ? (item.metadata.errors as unknown[]) : [];

  return (
    <div className="bg-red-900/10 border-l-[3px] border-l-red-500/60 border-y border-r border-red-800/20 rounded-xl px-3 py-2.5">
      <button
        className="w-full flex items-center justify-between gap-3 text-left"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-red-400 text-[16px]"
            style={{ fontVariationSettings: "'FILL' 1" }}>error</span>
          <span className="text-sm font-label text-red-200">{item.title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 font-label tabular-nums">{fmtTime(item.timestamp)}</span>
          <span className="material-symbols-outlined text-slate-500 text-[16px]">
            {expanded ? 'expand_less' : 'expand_more'}
          </span>
        </div>
      </button>
      {expanded && errors.length > 0 && (
        <div className="mt-2 space-y-1 max-h-40 overflow-y-auto custom-scrollbar">
          {errors.map((e, i) => (
            <div key={i} className="text-[11px] text-red-300/80 font-mono bg-black/20 rounded px-2 py-1 truncate">
              {typeof e === 'object' ? JSON.stringify(e) : String(e)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Card: Search ──────────────────────────────────────────────────────────────

function SearchCard({ item }: { item: ActivityItem }) {
  return (
    <div className="bg-white/[0.03] border-l-[3px] border-l-cyan-500/30 border-y border-r border-white/5 rounded-xl px-3 py-2.5 flex items-center gap-3">
      <span className="material-symbols-outlined text-cyan-400 text-[18px] flex-shrink-0">manage_search</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-white/90 font-label">{item.title}</span>
          <span className="text-[10px] text-slate-500 font-label tabular-nums flex-shrink-0">{fmtTime(item.timestamp)}</span>
        </div>
        {item.detail && (
          <span className="text-[11px] text-slate-400 font-label truncate block mt-0.5">{item.detail}</span>
        )}
      </div>
    </div>
  );
}

// ── Card dispatcher ───────────────────────────────────────────────────────────

function ActivityCard({ item }: { item: ActivityItem }) {
  switch (item.category) {
    case 'screenshot': return <ScreenshotCard item={item} />;
    case 'object-op':  return <ObjectOpCard item={item} />;
    case 'file-op':    return <FileOpCard item={item} />;
    case 'stage':      return <StageCard item={item} />;
    case 'stats':      return <StatsCard item={item} />;
    case 'error':      return <ErrorCard item={item} />;
    case 'search':     return <SearchCard item={item} />;
    default:           return null;
  }
}

// ── Main feed ─────────────────────────────────────────────────────────────────

interface VisualActivityFeedProps {
  items: ActivityItem[];
  status: string;
}

export default function VisualActivityFeed({ items, status }: VisualActivityFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isTerminal = status === 'completed' || status === 'failed' || status === 'cancelled';
  const isLive = status === 'running';

  // Auto-scroll: stick to bottom unless user has scrolled up
  const scrollToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const threshold = 120;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    if (nearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [items, scrollToBottom]);

  return (
    <div className="h-full flex flex-col bg-[#0e0e0f] rounded-xl border border-white/5 overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-3 border-b border-white/5 bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[18px]"
            style={{ fontVariationSettings: "'FILL' 1" }}>
            deployed_code
          </span>
          <span className="font-label text-[10px] uppercase tracking-[0.18em] text-on-surface-variant">
            Visual Activity
          </span>
          {items.length > 0 && (
            <span className="text-[10px] text-slate-600 font-label">· {items.length}</span>
          )}
        </div>
        {isLive && (
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-[9px] text-primary font-label uppercase tracking-widest">Live</span>
          </div>
        )}
      </div>

      {/* Feed */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto custom-scrollbar px-3 py-3 space-y-2"
      >
        {items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-600">
            <span className="material-symbols-outlined text-[36px]">deployed_code</span>
            {isTerminal ? (
              <p className="text-[11px] font-label text-center max-w-[200px] leading-relaxed">
                No activity recorded for this build
              </p>
            ) : (
              <p className="text-[11px] font-label animate-pulse">Waiting for build activity…</p>
            )}
          </div>
        ) : (
          <>
            {items.map((item) => (
              <ActivityCard key={item.id} item={item} />
            ))}
            <div ref={bottomRef} />
          </>
        )}
      </div>
    </div>
  );
}
