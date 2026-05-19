'use client';

import { useState, useEffect } from 'react';
import type { DiffOutput, FileSummary, FilePatch } from '@/server/git-diff';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<FileSummary['status'], string> = {
  M: 'modified', A: 'added', D: 'deleted', R: 'renamed', '?': 'new file',
};
const STATUS_COLOR: Record<FileSummary['status'], string> = {
  M: 'text-amber-400 bg-amber-900/30',
  A: 'text-green-400 bg-green-900/30',
  D: 'text-red-400 bg-red-900/30',
  R: 'text-sky-400 bg-sky-900/30',
  '?': 'text-green-400 bg-green-900/30',
};

function pluralLines(n: number) {
  return `${n} line${n !== 1 ? 's' : ''}`;
}

// ─── Unified diff line renderer ───────────────────────────────────────────────

function DiffLines({ patch, newContent }: { patch: string; newContent?: string }) {
  // For untracked new files, render as all-additions
  if (!patch && newContent !== undefined) {
    const lines = newContent.split('\n');
    return (
      <div className="text-xs font-mono overflow-auto max-h-96 leading-5">
        {lines.map((line, i) => (
          <div key={i} className="flex bg-green-950/30 hover:bg-green-950/50">
            <span className="w-12 flex-shrink-0 text-right pr-3 text-green-900 select-none border-r border-green-900/30">
              {i + 1}
            </span>
            <span className="pl-3 text-green-300 whitespace-pre-wrap break-all">+ {line}</span>
          </div>
        ))}
      </div>
    );
  }

  if (!patch) return <p className="text-xs text-slate-600 p-3">No diff available.</p>;

  // Parse unified diff into lines
  const lines = patch.split('\n');
  const rendered: { type: 'header' | 'hunk' | 'add' | 'del' | 'ctx'; text: string }[] = [];

  for (const line of lines) {
    if (line.startsWith('diff --git') || line.startsWith('index ') ||
        line.startsWith('--- ') || line.startsWith('+++ ')) {
      rendered.push({ type: 'header', text: line });
    } else if (line.startsWith('@@')) {
      rendered.push({ type: 'hunk', text: line });
    } else if (line.startsWith('+')) {
      rendered.push({ type: 'add', text: line });
    } else if (line.startsWith('-')) {
      rendered.push({ type: 'del', text: line });
    } else {
      rendered.push({ type: 'ctx', text: line });
    }
  }

  return (
    <div className="text-xs font-mono overflow-auto max-h-96 leading-5">
      {rendered.map((l, i) => {
        if (l.type === 'header') return null; // skip diff headers
        if (l.type === 'hunk') {
          return (
            <div key={i} className="bg-sky-950/40 text-sky-400 px-3 py-0.5 select-none">
              {l.text}
            </div>
          );
        }
        if (l.type === 'add') {
          return (
            <div key={i} className="flex bg-green-950/30 hover:bg-green-950/50">
              <span className="w-6 flex-shrink-0 text-center text-green-700 select-none">+</span>
              <span className="pl-2 text-green-300 whitespace-pre-wrap break-all">{l.text.slice(1)}</span>
            </div>
          );
        }
        if (l.type === 'del') {
          return (
            <div key={i} className="flex bg-red-950/30 hover:bg-red-950/50">
              <span className="w-6 flex-shrink-0 text-center text-red-700 select-none">−</span>
              <span className="pl-2 text-red-300 line-through whitespace-pre-wrap break-all">{l.text.slice(1)}</span>
            </div>
          );
        }
        return (
          <div key={i} className="flex text-slate-500 hover:bg-slate-800/20">
            <span className="w-6 flex-shrink-0 text-center select-none"> </span>
            <span className="pl-2 whitespace-pre-wrap break-all">{l.text.slice(1)}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Single file row ──────────────────────────────────────────────────────────

function FileRow({ summary, patch }: { summary: FileSummary; patch: FilePatch }) {
  const [expanded, setExpanded] = useState(false);
  const hasDiff = patch.patch.length > 0 || patch.newContent !== undefined;
  const { additions, deletions, status, file } = summary;
  const filename = file.split('/').pop() ?? file;
  const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';

  return (
    <div className="border-b border-slate-800 last:border-b-0">
      <div
        className={`flex items-center gap-3 px-4 py-3 transition-colors ${hasDiff ? 'cursor-pointer hover:bg-slate-800/30' : ''}`}
        onClick={() => hasDiff && setExpanded((v) => !v)}
      >
        {/* Status badge */}
        <span className={`flex-shrink-0 w-20 text-center text-[10px] font-bold px-1.5 py-0.5 rounded ${STATUS_COLOR[status]}`}>
          {STATUS_LABEL[status]}
        </span>

        {/* File path */}
        <div className="flex-1 min-w-0">
          <span className="text-sm font-medium text-slate-200">{filename}</span>
          {dir && <span className="text-xs text-slate-600 font-mono ml-2">{dir}/</span>}
        </div>

        {/* +/- counts */}
        <div className="flex-shrink-0 flex items-center gap-2 text-xs">
          {additions > 0 && (
            <span className="text-green-400 font-mono">+{additions}</span>
          )}
          {deletions > 0 && (
            <span className="text-red-400 font-mono">-{deletions}</span>
          )}
          {additions === 0 && deletions === 0 && (
            <span className="text-slate-600">no text changes</span>
          )}
        </div>

        {/* Expand chevron */}
        {hasDiff && (
          <svg
            className={`flex-shrink-0 h-3.5 w-3.5 text-slate-600 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </div>

      {expanded && (
        <div className="border-t border-slate-800 bg-[#080810]">
          <DiffLines patch={patch.patch} newContent={patch.newContent} />
        </div>
      )}
    </div>
  );
}

// ─── Summary bar ─────────────────────────────────────────────────────────────

function SummaryBar({ summary }: { summary: FileSummary[] }) {
  const totalAdd = summary.reduce((s, f) => s + f.additions, 0);
  const totalDel = summary.reduce((s, f) => s + f.deletions, 0);
  const modified  = summary.filter((f) => f.status === 'M').length;
  const added     = summary.filter((f) => f.status === 'A' || f.status === '?').length;
  const deleted   = summary.filter((f) => f.status === 'D').length;

  return (
    <div className="flex items-center gap-4 text-xs text-slate-500 px-4 py-2 bg-slate-900/60 border-b border-slate-800">
      {modified > 0  && <span>{modified} modified</span>}
      {added > 0     && <span className="text-green-500">{added} added</span>}
      {deleted > 0   && <span className="text-red-500">{deleted} deleted</span>}
      <span className="ml-auto flex gap-3">
        {totalAdd > 0 && <span className="text-green-400 font-mono">+{pluralLines(totalAdd)}</span>}
        {totalDel > 0 && <span className="text-red-400 font-mono">-{pluralLines(totalDel)}</span>}
      </span>
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface DiffViewProps {
  buildId: string;
  terminal: boolean;
}

export default function DiffView({ buildId, terminal }: DiffViewProps) {
  const [diff, setDiff] = useState<DiffOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(false);

  useEffect(() => {
    if (!terminal || fetched) return;
    setLoading(true);
    fetch(`/api/builds/${encodeURIComponent(buildId)}/diff`)
      .then((r) => r.json() as Promise<{ diff?: DiffOutput | null; error?: string }>)
      .then((data) => {
        setDiff(data.diff ?? null);
        setLoading(false);
        setFetched(true);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
        setFetched(true);
      });
  }, [buildId, terminal, fetched]);

  // Embedded panel container — always renders (shows pending state if not terminal yet)
  return (
    <div className="bg-surface-container-high rounded-xl border border-white/5 flex flex-col overflow-hidden h-full">
      {/* Panel header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-white/5 flex-shrink-0">
        <span className="material-symbols-outlined text-[16px] text-on-surface-variant">history</span>
        <span className="font-label text-[10px] uppercase tracking-wider text-on-surface-variant">Schema Delta</span>
        {diff && diff.summary.length > 0 && (
          <span className="ml-auto font-label text-[10px] text-slate-600">
            {diff.summary.length} file{diff.summary.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {!terminal && (
          <div className="flex items-center justify-center h-full">
            <span className="font-label text-[10px] text-on-surface-variant/40 italic">Pending generation...</span>
          </div>
        )}

        {terminal && loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 p-4 font-label">
            <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            Loading diff…
          </div>
        )}

        {terminal && error && (
          <p className="text-xs text-red-400 p-4 font-label">{error}</p>
        )}

        {terminal && !loading && !error && fetched && (!diff || diff.summary.length === 0) && (
          <p className="text-xs text-slate-600 p-4 font-label italic">
            {diff?.isGitRepo === false
              ? 'Not a git repo — diff unavailable.'
              : 'No file changes detected.'}
          </p>
        )}

        {terminal && !loading && !error && diff && diff.summary.length > 0 && (
          <div className="font-label text-[11px] leading-relaxed">
            <SummaryBar summary={diff.summary} />
            {diff.summary.map((s, i) => {
              const patch = diff.patches[i];
              return patch ? <FileRow key={s.file} summary={s} patch={patch} /> : null;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
