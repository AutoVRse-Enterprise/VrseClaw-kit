'use client';

import { useState, useEffect } from 'react';
import type { SettingsPayload } from '@/app/api/settings/route';

// Suggestions for the model combo box. Free text is allowed — these are just
// quick-picks. Claude-direct ids work as-is; OpenRouter slugs (vendor/model)
// work when a Provider base URL + key are set below.
const MODEL_SUGGESTIONS = [
  'claude-opus-4-7',
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'anthropic/claude-sonnet-4.5',
  'anthropic/claude-opus-4.1',
  'openai/gpt-5',
  'google/gemini-2.5-pro',
];

// String-valued setting keys (excludes the GET-only ANTHROPIC_AUTH_TOKEN_SET flag).
type FieldKey = Exclude<keyof SettingsPayload, 'ANTHROPIC_AUTH_TOKEN_SET'>;

type SectionId = 'project' | 'provider' | 'model';

interface Field {
  key: FieldKey;
  label: string;
  description: string;
  placeholder: string;
  type?: 'text' | 'number' | 'combo' | 'password';
  section: SectionId;
  required?: boolean;
  restart?: boolean; // requires server restart
}

const SECTIONS: { id: SectionId; title: string }[] = [
  { id: 'project',  title: 'Project & Ports' },
  { id: 'provider', title: 'Provider & Billing' },
  { id: 'model',    title: 'Model' },
];

const FIELDS: Field[] = [
  {
    key: 'VRSEBOT_CWD',
    label: 'Unity Project Path',
    description: 'Absolute path to the Unity project root. The agent runs in this directory. Change this when switching projects.',
    placeholder: 'C:/MyUnityProject',
    section: 'project',
    required: true,
    restart: true,
  },
  {
    key: 'UNITY_MCP_SERVER_PATH',
    label: 'Unity MCP Server Path',
    description: 'Absolute path to the VrseBuilder MCP server src/index.js. Required for the agent to control Unity.',
    placeholder: 'C:/…/vrsebuildersdk-unity-mcp-server/src/index.js',
    section: 'project',
    restart: true,
  },
  {
    key: 'WS_PORT',
    label: 'WebSocket Port',
    description: 'Port the WebSocket server listens on.',
    placeholder: '3001',
    type: 'number',
    section: 'project',
    restart: true,
  },
  {
    key: 'NEXT_PUBLIC_WS_URL',
    label: 'WebSocket URL (browser)',
    description: 'WebSocket URL used by the browser to connect to the live event stream.',
    placeholder: 'ws://localhost:3001',
    section: 'project',
    restart: true,
  },
  {
    key: 'INTERNAL_API_URL',
    label: 'Internal API URL',
    description: 'URL Next.js uses to reach the internal HTTP API (same machine, different port).',
    placeholder: 'http://localhost:3099',
    section: 'project',
    restart: true,
  },
  {
    key: 'INTERNAL_API_PORT',
    label: 'Internal API Port',
    description: 'Port the internal HTTP API server binds to.',
    placeholder: '3099',
    type: 'number',
    section: 'project',
    restart: true,
  },
  {
    key: 'ANTHROPIC_BASE_URL',
    label: 'Provider Base URL',
    description: 'Leave blank for Claude-direct (your Claude Code login). Set to https://openrouter.ai/api/v1 to route builds through OpenRouter, or any other Anthropic-compatible gateway.',
    placeholder: '(blank = Claude-direct)  ·  https://openrouter.ai/api/v1',
    section: 'provider',
    restart: true,
  },
  {
    key: 'ANTHROPIC_AUTH_TOKEN',
    label: 'Provider API Key',
    description: 'API key for the provider above (e.g. an OpenRouter sk-or-… key). Only needed when a Base URL is set. Stored in .env.local. Leave blank to keep the current key.',
    placeholder: 'sk-or-v1-…',
    type: 'password',
    section: 'provider',
    restart: true,
  },
  {
    key: 'CLAUDE_MODEL',
    label: 'Model',
    description: 'Model id. Claude-direct: a Claude id (e.g. claude-opus-4-7). OpenRouter: a slug (e.g. anthropic/claude-sonnet-4.5, openai/gpt-5). Blank = provider default. Applies on the next build.',
    placeholder: 'claude-opus-4-7  or  anthropic/claude-sonnet-4.5',
    type: 'combo',
    section: 'model',
  },
  {
    key: 'MAX_TURNS',
    label: 'Max Turns',
    description: 'Maximum number of conversation turns per build. Increase for complex modules. Applies on the next build.',
    placeholder: '100',
    type: 'number',
    section: 'model',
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
    ANTHROPIC_BASE_URL: '',
    ANTHROPIC_AUTH_TOKEN: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  // Whether a provider key is currently stored (the secret itself is never sent
  // to the browser). Drives the "leave blank to keep current" hint.
  const authTokenSet = values.ANTHROPIC_AUTH_TOKEN_SET === true;

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json() as Promise<SettingsPayload>)
      .then((data) => { setValues(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  function handleChange(key: FieldKey, val: string) {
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
          {/* shared suggestion list for the model combo box */}
          <datalist id="vrse-model-suggestions">
            {MODEL_SUGGESTIONS.map((m) => <option key={m} value={m} />)}
          </datalist>

          {SECTIONS.map((section) => {
            const fields = FIELDS.filter((f) => f.section === section.id);
            if (fields.length === 0) return null;
            return (
              <section key={section.id}>
                <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-4">
                  {section.title}
                </h2>
                <div className="space-y-5">
                  {fields.map((field) => (
                    <FieldRow
                      key={field.key}
                      field={field}
                      value={values[field.key] ?? ''}
                      authTokenSet={authTokenSet}
                      onChange={(v) => handleChange(field.key, v)}
                    />
                  ))}
                </div>
              </section>
            );
          })}

          {/* ── Restart warning ───────────────────────────────────────── */}
          <div className="flex items-start gap-3 p-4 rounded-lg bg-amber-900/20 border border-amber-800/50 text-xs text-amber-300">
            <svg className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span>
              <strong>Project, port, and provider/key</strong> changes need a dev-server restart{' '}
              (<code className="bg-amber-900/40 px-1 rounded">Ctrl+C</code> then{' '}
              <code className="bg-amber-900/40 px-1 rounded">npm run dev</code>) to take effect.{' '}
              Model &amp; max-turns apply on the next build automatically.
            </span>
          </div>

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
  authTokenSet,
  onChange,
}: {
  field: Field;
  value: string;
  authTokenSet: boolean;
  onChange: (v: string) => void;
}) {
  const baseInput = 'w-full bg-[#0d0d1a] border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all';

  // The provider key field never round-trips the secret; show a hint instead.
  const placeholder =
    field.key === 'ANTHROPIC_AUTH_TOKEN' && authTokenSet
      ? '•••••••••••• (a key is set — leave blank to keep it)'
      : field.placeholder;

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

      {field.type === 'combo' ? (
        <input
          type="text"
          list="vrse-model-suggestions"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          className={baseInput}
        />
      ) : field.type === 'password' ? (
        <input
          type="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className={baseInput}
        />
      ) : (
        <input
          type={field.type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={field.required}
          className={baseInput}
        />
      )}

      <p className="mt-1 text-xs text-slate-500">{field.description}</p>
    </div>
  );
}
