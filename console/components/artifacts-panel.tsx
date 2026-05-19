'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ArtifactFile } from '@/app/api/builds/[id]/artifacts/route';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const EXT_COLOR: Record<string, string> = {
  json:  'bg-amber-900/40 text-amber-300',
  cs:    'bg-purple-900/40 text-purple-300',
  md:    'bg-sky-900/40 text-sky-300',
  yaml:  'bg-teal-900/40 text-teal-300',
  yml:   'bg-teal-900/40 text-teal-300',
  unity: 'bg-green-900/40 text-green-300',
  asset: 'bg-green-900/40 text-green-300',
};

const EXT_ICON: Record<string, string> = {
  json:  '{}',
  cs:    'C#',
  md:    '📝',
  yaml:  '📋',
  yml:   '📋',
  unity: '🎮',
  asset: '🎮',
};

function extBadge(ext: string) {
  const color = EXT_COLOR[ext] ?? 'bg-slate-800 text-slate-400';
  const icon  = EXT_ICON[ext]  ?? ext.toUpperCase();
  return { color, icon };
}

// ─── Single file row ──────────────────────────────────────────────────────────

function ArtifactRow({ file }: { file: ArtifactFile }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const { color, icon } = extBadge(file.ext);

  function copy() {
    if (!file.content) return;
    navigator.clipboard.writeText(file.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  return (
    <div className={`border-b border-slate-800 last:border-b-0 ${!file.exists ? 'opacity-50' : ''}`}>
      {/* Row header */}
      <div
        className="flex items-center gap-3 px-4 py-3 hover:bg-slate-800/40 transition-colors cursor-pointer group"
        onClick={() => file.content && setExpanded((v) => !v)}
      >
        {/* Ext badge */}
        <span className={`flex-shrink-0 w-9 text-center text-[10px] font-bold rounded px-1 py-0.5 ${color}`}>
          {icon}
        </span>

        {/* Filename + path */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-200 truncate">{file.filename}</p>
          <p className="text-xs text-slate-600 truncate font-mono mt-0.5">{file.path}</p>
        </div>

        {/* Size */}
        <span className="flex-shrink-0 text-xs text-slate-600">
          {file.exists ? formatBytes(file.sizeBytes) : 'missing'}
        </span>

        {/* Copy */}
        {file.content && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); copy(); }}
            className="flex-shrink-0 text-xs text-slate-600 hover:text-slate-300 transition-colors px-2 py-1 rounded hover:bg-slate-700 opacity-0 group-hover:opacity-100"
          >
            {copied ? '✓ copied' : 'copy'}
          </button>
        )}

        {/* Expand chevron */}
        {file.content && (
          <svg
            className={`flex-shrink-0 h-3.5 w-3.5 text-slate-600 transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </div>

      {/* Inline viewer */}
      {expanded && file.content && (
        <div className="px-4 pb-4">
          <div className="relative">
            <pre className={`
              text-xs font-mono leading-relaxed rounded-lg p-4 overflow-auto max-h-96
              bg-[#0a0a14] border border-slate-800 text-slate-300 whitespace-pre-wrap
              ${file.ext === 'json' ? 'text-amber-200/80' : ''}
              ${file.ext === 'cs'   ? 'text-purple-200/80' : ''}
            `}>
              {file.content}
            </pre>
            {/* Sticky copy button inside viewer */}
            <button
              type="button"
              onClick={copy}
              className="absolute top-2 right-2 text-xs bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 px-2 py-1 rounded transition-colors"
            >
              {copied ? '✓ copied' : 'copy'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Panel ────────────────────────────────────────────────────────────────────

interface ArtifactsPanelProps {
  buildId: string;
  /** Only fetch when build is in a terminal state */
  terminal: boolean;
}

export default function ArtifactsPanel({ buildId, terminal }: ArtifactsPanelProps) {
  const [artifacts, setArtifacts] = useState<ArtifactFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetched, setFetched] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!terminal || fetched) return;
    setLoading(true);
    fetch(`/api/builds/${encodeURIComponent(buildId)}/artifacts`)
      .then((r) => r.json() as Promise<{ artifacts?: ArtifactFile[]; error?: string }>)
      .then((data) => {
        setArtifacts(data.artifacts ?? []);
        setLoading(false);
        setFetched(true);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
        setFetched(true);
      });
  }, [buildId, terminal, fetched]);

  const downloadZip = useCallback(async () => {
    setDownloading(true);
    try {
      const res = await fetch(`/api/builds/${encodeURIComponent(buildId)}/artifacts/zip`);
      if (!res.ok) {
        const data = await res.json() as { error?: string };
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      // Extract filename from Content-Disposition header
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `build-${buildId.slice(0, 8)}.zip`;

      // Trigger browser download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`Download failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDownloading(false);
    }
  }, [buildId]);

  return (
    <div className="space-y-3">
      {/* Header row */}
      <div className="flex items-center justify-between">
        {!loading && artifacts.filter((f) => f.exists).length > 0 && (
          <button
            type="button"
            onClick={downloadZip}
            disabled={downloading}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-on-surface-variant text-xs hover:text-white hover:border-white/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-label"
          >
            {downloading ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Zipping…
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[14px]">download</span>
                Download ZIP
              </>
            )}
          </button>
        )}
      </div>

      {/* Pending — build not yet terminal */}
      {!terminal && (
        <div className="flex items-center justify-center p-4 border-2 border-dashed border-white/5 rounded-xl">
          <span className="font-label text-[10px] text-on-surface-variant/40 italic">Pending generation...</span>
        </div>
      )}

      {terminal && loading && (
        <div className="flex items-center gap-2 text-xs text-slate-500 p-3 rounded-xl bg-surface-container-low border border-white/5 font-label">
          <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Loading artifacts…
        </div>
      )}

      {terminal && error && (
        <p className="text-xs text-red-400 p-3 rounded-xl bg-red-900/10 border border-red-900/30 font-label">
          {error}
        </p>
      )}

      {terminal && !loading && !error && artifacts.length === 0 && fetched && (
        <p className="text-xs text-slate-600 p-3 rounded-xl bg-surface-container-low border border-white/5 font-label italic">
          No artifacts written.
        </p>
      )}

      {terminal && !loading && !error && artifacts.length > 0 && (
        <div className="space-y-2">
          {artifacts.map((file) => (
            <div
              key={file.path}
              className={`flex items-center justify-between p-2.5 bg-surface-container-low rounded-lg group hover:bg-surface-container-high transition-colors ${!file.exists ? 'opacity-50' : ''}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`material-symbols-outlined text-[18px] flex-shrink-0 ${
                  file.ext === 'json' ? 'text-amber-400' :
                  file.ext === 'cs'   ? 'text-secondary' :
                  'text-primary'
                }`}>description</span>
                <span className="font-label text-xs text-on-surface truncate">{file.filename}</span>
              </div>
              {file.content && (
                <span
                  className="material-symbols-outlined text-[14px] text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-white flex-shrink-0"
                  onClick={() => {
                    navigator.clipboard.writeText(file.content!).catch(() => {});
                  }}
                >
                  content_copy
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
