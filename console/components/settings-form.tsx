'use client';

import { useState, useEffect } from 'react';
import type { SettingsPayload } from '@/app/api/settings/route';

const MODELS = [
  { value: '',                  label: 'Default (Claude decides)' },
  { value: 'claude-opus-4-7',   label: 'Claude Opus 4.7' },
  { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
  { value: 'claude-haiku-4-5',  label: 'Claude Haiku 4.5' },
];

interface Field {
  key: keyof SettingsPayload;
  label: string;
  description: string;
  placeholder: string;
  type?: 'text' | 'number' | 'select';
  options?: { value: string; label: string }[];
  required?: boolean;
  restart?: boolean; // requires server restart
}

const FIELDS: Field[] = [
  {
    key: 'VRSEBOT_CWD',
    label: 'Unity Project Path',
    description: 'Absolute path to the Unity project root. Claude Code runs in this directory. Change this when switching projects.',
    placeholder: 'C:/MyUnityProject',
    required: true,
    restart: true,
  },
  {
    key: 'UNITY_MCP_SERVER_PATH',
    label: 'Unity MCP Server Path',
    description: 'Absolute path to the unity-mcp-pro server index.js file. Required for Claude to control Unity.',
    placeholder: 'C:/Users/you/Downloads/unity-mcp-pro/server/build/index.js',
    restart: true,
  },
  {
    key: 'WS_PORT',
    label: 'WebSocket Port',
    description: 'Port the WebSocket server listens on.',
    placeholder: '3001',
    type: 'number',
    restart: true,
  },
  {
    key: 'NEXT_PUBLIC_WS_URL',
    label: 'WebSocket URL (browser)',
    description: 'WebSocket URL used by the browser to connect to the live event stream.',
    placeholder: 'ws://localhost:3001',
    restart: true,
  },
  {
    key: 'INTERNAL_API_URL',
    label: 'Internal API URL',
    description: 'URL Next.js uses to reach the internal HTTP API (same machine, different port).',
    placeholder: 'http://localhost:3099',
    restart: true,
  },
  {
    key: 'INTERNAL_API_PORT',
    label: 'Internal API Port',
    description: 'Port the internal HTTP API server binds to.',
    placeholder: '3099',
    type: 'number',
    restart: true,
  },
  {
    key: 'CLAUDE_MODEL',
    label: 'Claude Model',
    description: 'Model to use for builds. Leave as Default to let Claude Code choose.',
    placeholder: '',
    type: 'select',
    options: MODELS,
  },
  {
    key: 'MAX_TURNS',
    label: 'Max Turns',
    description: 'Maximum number of conversation turns per build. Increase for complex modules.',
    placeholder: '100',
    type: 'number',
  },
];

export default function SettingsForm() {
  const [values, setValues] = useState<SettingsPayload>({
    VRSEBOT_CWD: '',
    UNITY_MCP_SERVER_PATH: '',
    WS_PORT: '3001',
    NEXT_PUBLIC_WS_URL: 'ws://localhost:3001',
    INTERNAL_API_URL: 'http://localhost:3099',
    INTERNAL_API_PORT: '3099',
    CLAUDE_MODEL: '',
    MAX_TURNS: '100',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json() as Promise<SettingsPayload>)
      .then((data) => { setValues(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  function handleChange(key: keyof SettingsPayload, val: string) {
    setValues((prev) => ({ ...prev, [key]: val }));
    setSaved(false);
    setServerMsg(null);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setServerMsg(null);
    setSaving(true);

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json() as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || data.error) {
        setError(data.error ?? `HTTP ${res.status}`);
      } else {
        setSaved(true);
        setServerMsg(data.message ?? 'Settings saved.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const needsRestart = FIELDS.filter((f) => f.restart).some(
    (f) => values[f.key] !== undefined
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Loading settings…
        </div>
      ) : (
        <>
          {/* ── Path & ports ─────────────────────────────────────────── */}
          <section>
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-4">
              Project &amp; Ports
            </h2>
            <div className="space-y-5">
              {FIELDS.filter((f) => f.restart).map((field) => (
                <FieldRow
                  key={field.key}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(v) => handleChange(field.key, v)}
                />
              ))}
            </div>
          </section>

          {/* ── Claude options ────────────────────────────────────────── */}
          <section>
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-4">
              Claude Options
            </h2>
            <div className="space-y-5">
              {FIELDS.filter((f) => !f.restart).map((field) => (
                <FieldRow
                  key={field.key}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(v) => handleChange(field.key, v)}
                />
              ))}
            </div>
          </section>

          {/* ── Restart warning ───────────────────────────────────────── */}
          {needsRestart && (
            <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-300">
              <svg className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <span>
                Changes to <strong>ports and project path</strong> require restarting the dev server{' '}
                (<code className="bg-amber-900/40 px-1 rounded">Ctrl+C</code> then{' '}
                <code className="bg-amber-900/40 px-1 rounded">npm run dev</code>) to take effect.
              </span>
            </div>
          )}

          {/* ── Error ─────────────────────────────────────────────────── */}
          {error && (
            <div className="p-3 rounded-lg bg-red-900/30 border border-red-800 text-red-300 text-sm">
              {error}
            </div>
          )}

          {/* ── Success ───────────────────────────────────────────────── */}
          {saved && serverMsg && (
            <div className="p-3 rounded-lg bg-green-900/20 border border-green-800/50 text-green-300 text-sm flex items-center gap-2">
              <svg className="h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {serverMsg}
            </div>
          )}

          {/* ── Actions ───────────────────────────────────────────────── */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              {saving ? (
                <>
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Saving…
                </>
              ) : 'Save Settings'}
            </button>
            <a
              href="/"
              className="px-4 py-2.5 rounded-lg border border-slate-700 text-slate-400 text-sm hover:text-slate-200 hover:border-slate-500 transition-colors"
            >
              Cancel
            </a>
          </div>
        </>
      )}
    </form>
  );
}

// ─── Field row ────────────────────────────────────────────────────────────────

function FieldRow({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: string;
  onChange: (v: string) => void;
}) {
  const baseInput = 'w-full bg-[#0d0d1a] border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all';

  return (
    <div>
      <label className="block text-sm font-medium text-slate-300 mb-1.5">
        {field.label}
        {field.required && <span className="text-red-500 ml-1">*</span>}
        {field.restart && (
          <span className="ml-2 text-[10px] font-normal text-amber-500 uppercase tracking-wide">
            restart required
          </span>
        )}
      </label>

      {field.type === 'select' ? (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={baseInput}
        >
          {field.options?.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      ) : (
        <input
          type={field.type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          required={field.required}
          className={baseInput}
        />
      )}

      <p className="mt-1 text-xs text-slate-500">{field.description}</p>
    </div>
  );
}
