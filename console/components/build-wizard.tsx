'use client';

import { useState, useCallback, useRef, useEffect, type ChangeEvent, type DragEvent } from 'react';
import { useRouter } from 'next/navigation';
import { parseStoryboard, getUsedSceneSources, setSourceForAlias, type StoryboardModel } from '@/lib/storyboard-parser';
import { validateStoryboard, reportBlocksBuild, type ValidationReport, type ValidationIssue } from '@/lib/mapping-validator';
import { useSceneCatalog } from '@/lib/hooks/use-scene-catalog';
import SceneInventory from './scene-inventory';
import SourcePicker from './source-picker';
import MomentFlowPreview from './moment-flow-preview';
import CoachOverlay, { type CoachStep, useCoachHint } from './coach-overlay';

// ─── Constants ──────────────────────────────────────────────────────────────

const STEPS = [
  { num: 1, label: 'Storyboard', icon: 'description' },
  { num: 2, label: 'Scene Scan', icon: 'search' },
  { num: 3, label: 'Validate & Preview', icon: 'fact_check' },
  { num: 4, label: 'Build', icon: 'bolt' },
] as const;

// Guided "coach" tour for the New-build flow. Help-triggered via the "How it works"
// button. Scoped to the two mode cards for now; extend by appending steps here —
// input-field steps can add `typeDemo` to show a ghost-typed sample in the bubble.
const NEW_BUILD_COACH_STEPS: CoachStep[] = [
  {
    target: null,
    title: 'Two ways to start a build',
    body: 'Pick the card that matches what you already have — here is when to use each one.',
  },
  {
    target: '[data-coach="mode-storyboard"]',
    title: 'Existing VRse Story',
    body: 'Choose this when you already have a finished VRse storyboard. You upload or paste it, we validate it, then run the full build pipeline.',
  },
  {
    target: '[data-coach="mode-sop"]',
    title: 'SOP Generator',
    body: 'Choose this when you only have an SOP or rough doc. The agent first converts it into a VRse storyboard, then you build it.',
  },
];

const ALLOWED_EXTS = new Set(['.md', '.yaml', '.yml', '.txt']);

function getExt(filename: string) {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
}

// Minimal shape of a recent project (from /api/projects/recent) used for scene prefill.
interface RecentProjectLite {
  artScene: string;
  devScene: string | null;
  storyJson: string | null;
  storyboardName: string | null;
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function BuildWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);

  // Step 1: Storyboard
  const [rawText, setRawText] = useState('');
  const [storyboardName, setStoryboardName] = useState('');
  const [model, setModel] = useState<StoryboardModel | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  // Step 1 input mode: an existing VRse storyboard, or a raw SOP to generate from.
  const [mode, setMode] = useState<'storyboard' | 'sop'>('storyboard');
  // Help-triggered coach overlay for the New-build flow (live spotlight tour).
  const [coachOpen, setCoachOpen] = useState(false);
  const { glow: hintGlow, markSeen: markHintSeen } = useCoachHint('new-build');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  // Inline generation tracking (no build-page redirect — runs in the wizard).
  const [genBuildId, setGenBuildId] = useState<string | null>(null);
  const [genName, setGenName] = useState('');
  const [genStatus, setGenStatus] = useState('');
  const [genLog, setGenLog] = useState<string[]>([]);
  const [genElapsed, setGenElapsed] = useState(0);
  const [justGenerated, setJustGenerated] = useState(false);
  // Scene config for generation — injected verbatim into the storyboard frontmatter
  // so the model never invents project paths (and the scan/build use real values).
  const [genProject, setGenProject] = useState('');
  const [genArtScene, setGenArtScene] = useState('');
  const [genDevScene, setGenDevScene] = useState('');
  const [genStoryJson, setGenStoryJson] = useState('');
  const [recentProjects, setRecentProjects] = useState<RecentProjectLite[]>([]);

  // Step 2: Scene Scan
  const sceneCatalog = useSceneCatalog();
  const [sceneSkipped, setSceneSkipped] = useState(false);

  // Step 3: Validate & Preview
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [previewTab, setPreviewTab] = useState<'validation' | 'preview'>('validation');

  // Step 4: Build
  const [additionalPrompt, setAdditionalPrompt] = useState('');
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);

  // ── Load recent projects (for one-click scene-path prefill in SOP mode) ──
  useEffect(() => {
    fetch('/api/projects/recent?limit=12')
      .then(r => r.json() as Promise<{ projects?: RecentProjectLite[] }>)
      .then(data => setRecentProjects(data.projects ?? []))
      .catch(() => { /* non-fatal */ });
  }, []);

  const applyRecentProject = useCallback((p: RecentProjectLite) => {
    setGenArtScene(p.artScene ?? '');
    setGenDevScene(p.devScene ?? '');
    setGenStoryJson(p.storyJson ?? '');
  }, []);

  // Re-run validation whenever the catalog changes (e.g. after a Scan Scene)
  useEffect(() => {
    if (!model) return;
    setReport(validateStoryboard(model, sceneCatalog.catalog ?? null));
  }, [model, sceneCatalog.catalog]);

  // ── Step 1 Handlers ──

  const loadFile = useCallback(async (file: File) => {
    const ext = getExt(file.name);
    if (!ALLOWED_EXTS.has(ext)) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      setRawText(text);
      setStoryboardName(file.name.replace(/\.[^.]+$/, ''));
    };
    reader.readAsText(file, 'utf-8');
  }, []);

  const parseAndProceed = useCallback(() => {
    if (!rawText.trim()) return;
    const m = parseStoryboard(rawText);
    setModel(m);
    setStep(2);
  }, [rawText]);

  // SOP mode: hand the raw doc to a generation session that writes a VRse storyboard
  // to Assets/Storyboards. Runs INLINE — we poll the build status here and load the
  // produced storyboard straight into the editor when done (no build-page redirect).
  const handleGenerate = useCallback(async () => {
    if (!rawText.trim()) return;
    setGenError(null);
    setGenLog([]);
    setGenElapsed(0);
    setGenStatus('');
    setGenerating(true);
    try {
      const res = await fetch('/api/generate-storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sop: rawText,
          name: storyboardName.trim() || undefined,
          project: genProject.trim() || undefined,
          artScene: genArtScene.trim(),
          devScene: genDevScene.trim() || undefined,
          storyJson: genStoryJson.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const b = await res.json() as { error?: string };
        throw new Error(b.error ?? `HTTP ${res.status}`);
      }
      const { buildId, name } = await res.json() as { buildId: string; name: string };
      setGenName(name);
      setGenBuildId(buildId); // kicks off the polling effect below
    } catch (err) {
      setGenError(err instanceof Error ? err.message : String(err));
      setGenerating(false);
    }
  }, [rawText, storyboardName, genProject, genArtScene, genDevScene, genStoryJson]);

  // Poll the generation session; load the storyboard inline on completion.
  useEffect(() => {
    if (!genBuildId) return;
    const started = Date.now();
    const tick = async () => {
      setGenElapsed(Math.round((Date.now() - started) / 1000));
      try {
        const r = await fetch(`/api/builds/${genBuildId}`);
        if (!r.ok) return;
        const d = await r.json() as { status?: string; logs?: { content?: string }[] };
        if (d.status) setGenStatus(d.status);
        if (Array.isArray(d.logs)) {
          setGenLog(
            d.logs.filter(l => l.content).slice(-6).map(l => l.content!.replace(/\s+/g, ' ').slice(0, 120)),
          );
        }
        if (d.status === 'completed') {
          clearInterval(iv);
          try {
            const sres = await fetch(`/api/storyboards/${encodeURIComponent(genName)}`);
            const sd = await sres.json() as { content?: string };
            if (sd.content) {
              setRawText(sd.content);
              setModel(parseStoryboard(sd.content));
              setMode('storyboard');
              setJustGenerated(true);
            } else {
              setGenError('Generation completed but the storyboard file could not be read.');
            }
          } catch {
            setGenError('Generation completed but the storyboard file could not be read.');
          }
          setGenerating(false);
          setGenBuildId(null);
        } else if (d.status === 'failed' || d.status === 'cancelled') {
          clearInterval(iv);
          setGenError(`Generation ${d.status}. Open the build log for details.`);
          setGenerating(false);
          setGenBuildId(null);
        }
      } catch { /* transient — keep polling */ }
    };
    const iv = setInterval(tick, 2500);
    void tick();
    return () => clearInterval(iv);
  }, [genBuildId, genName]);

  const handleCancelGenerate = useCallback(async () => {
    const id = genBuildId;
    setGenBuildId(null); // stops the polling effect
    setGenerating(false);
    setGenStatus('cancelled');
    if (id) {
      try { await fetch(`/api/builds/${id}/cancel`, { method: 'POST' }); } catch { /* best effort */ }
    }
  }, [genBuildId]);

  // ── Step 2 Handlers ──

  const scanScene = useCallback(async () => {
    const pathToScan = model?.artScene?.trim() || undefined;
    // Full (prefix-agnostic) scan so the source picker can list every art mesh,
    // not just VRse-prefixed ones.
    await sceneCatalog.scan(false, pathToScan, true);
  }, [sceneCatalog, model]);

  // Bind a source object chosen in the picker: rewrite the storyboard text in place
  // (single source of truth) and re-parse so validation re-runs.
  const bindSource = useCallback((chapterIndex: number, alias: string, sceneName: string) => {
    setRawText(prev => {
      const next = setSourceForAlias(prev, chapterIndex, alias, sceneName);
      setModel(parseStoryboard(next));
      return next;
    });
  }, []);

  const proceedToValidate = useCallback(() => {
    if (model) setReport(validateStoryboard(model, sceneCatalog.catalog ?? null));
    setStep(3);
  }, [model, sceneCatalog.catalog]);

  const skipScan = useCallback(() => {
    setSceneSkipped(true);
    if (model) setReport(validateStoryboard(model, null));
    setStep(3);
  }, [model]);

  // ── Step 3 Handlers ──

  const proceedToBuild = useCallback(() => {
    setStep(4);
  }, []);

  // ── Step 4 Handlers ──

  const handleBuild = useCallback(async () => {
    setBuildError(null);
    setBuilding(true);

    // Ship only the raw storyboard text — no mapping XML. The skill re-parses
    // from scratch via interpreting-storyboard-specs and is the single source
    // of truth for storyboard interpretation.
    const storyboardXml = `<storyboard_file path="${storyboardName || 'storyboard'}">\n${rawText}\n</storyboard_file>`;
    const defaultInstruction = 'Implement this VRse module using the vrse-module-pipeline skill.';
    const finalPrompt = additionalPrompt.trim()
      ? `${storyboardXml}\n\n${additionalPrompt.trim()}`
      : `${storyboardXml}\n\n${defaultInstruction}`;

    try {
      const res = await fetch('/api/builds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: finalPrompt,
          storyboardName: storyboardName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json() as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const { buildId } = await res.json() as { buildId: string };
      router.push(`/build/${buildId}`);
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : String(err));
      setBuilding(false);
    }
  }, [rawText, storyboardName, additionalPrompt, router]);

  // ── Derived ──
  const usedSources = model ? getUsedSceneSources(model) : undefined;
  const canProceedToBuild = report !== null && !reportBlocksBuild(report);
  const errorCount = report?.errors.length ?? 0;
  const warningCount = report?.warnings.length ?? 0;
  const infoCount = report?.info.length ?? 0;
  const totalMoments = model?.chapters.reduce((sum, c) => sum + c.moments.length, 0) ?? 0;
  const totalRefs = model?.references.length ?? 0;
  const totalAliases = model
    ? Array.from(model.aliases.values()).filter(d => d.declaredType !== 'spawnpoint').length
    : 0;

  // ── Render ──
  return (
    <div className="space-y-8">
      {/* Stepper */}
      <div className="flex gap-0">
        {STEPS.map(({ num, label, icon }) => (
          <div
            key={num}
            className={`flex-1 text-center pb-3 relative cursor-default
              after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[3px] after:rounded
              ${num < step ? 'after:bg-emerald-500' : num === step ? 'after:bg-primary' : 'after:bg-white/10'}`}
          >
            <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold mb-1
              ${num < step ? 'bg-emerald-500 text-white' : num === step ? 'bg-primary text-white' : 'bg-surface-container text-slate-500 border border-white/10'}`}>
              {num < step ? '✓' : <span className="material-symbols-outlined text-[16px]">{icon}</span>}
            </span>
            <span className={`block text-xs font-label ${num === step ? 'text-white' : 'text-slate-500'}`}>{label}</span>
          </div>
        ))}
      </div>

      <CoachOverlay steps={NEW_BUILD_COACH_STEPS} open={coachOpen} onClose={() => setCoachOpen(false)} />

      {/* ═══ STEP 1: Storyboard Upload ═══ */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold font-headline text-white mb-1">
                {mode === 'sop' ? 'Generate from SOP' : 'Upload Storyboard'}
              </h2>
              <p className="text-sm text-on-surface-variant">
                {mode === 'sop'
                  ? 'Paste or upload an SOP / rough doc. It will be converted into a VRse storyboard you can source and build.'
                  : 'Paste, upload, or select a storyboard. It will be validated and previewed before build.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => { markHintSeen(); setCoachOpen(true); }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-surface-container-low text-slate-300 hover:text-primary hover:border-primary/40 transition-colors text-xs font-label ${hintGlow ? 'coach-hint-glow' : ''}`}
              title="Show a quick guided tour of this screen"
            >
              <span className="material-symbols-outlined text-[16px]">help</span>
              How it works
            </button>
          </div>

          {/* Mode selector: two entry blocks — build from an existing VRse storyboard,
              or generate one from an SOP. Replaces the old segmented toggle. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              {
                key: 'storyboard' as const,
                icon: 'menu_book',
                title: 'Existing VRse Story',
                desc: 'Upload or paste a finished VRse storyboard and run it through the build pipeline.',
                primary: true,
              },
              {
                key: 'sop' as const,
                icon: 'auto_awesome',
                title: 'SOP Generator',
                desc: 'Turn a raw SOP or rough doc into a VRse storyboard, then build it.',
                primary: false,
              },
            ]).map(({ key, icon, title, desc, primary }) => {
              const active = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  data-coach={`mode-${key}`}
                  onClick={() => { setMode(key); setGenError(null); setJustGenerated(false); }}
                  className={`group text-left rounded-xl border p-4 transition-all ${
                    active
                      ? primary
                        ? 'border-primary/50 bg-primary/[0.07]'
                        : 'border-tertiary/50 bg-tertiary/[0.07]'
                      : 'border-white/5 bg-surface-container-low hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
                      primary
                        ? 'bg-primary/15 border-primary/30 text-primary'
                        : 'bg-tertiary/15 border-tertiary/30 text-tertiary'
                    }`}>
                      <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: active ? "'FILL' 1" : undefined }}>{icon}</span>
                    </div>
                    <p className={`font-headline font-bold text-sm ${active ? 'text-white' : 'text-slate-200'}`}>{title}</p>
                    {active && (
                      <span className={`material-symbols-outlined text-[18px] ml-auto ${primary ? 'text-primary' : 'text-tertiary'}`}>check_circle</span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant font-label leading-relaxed mt-2">{desc}</p>
                </button>
              );
            })}
          </div>

          {justGenerated && mode === 'storyboard' && (
            <div className="p-3 rounded-lg bg-emerald-900/20 border border-emerald-700/40 text-emerald-300 text-sm flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] mt-0.5">check_circle</span>
              <span>
                Storyboard generated and loaded below{storyboardName ? ` (${storyboardName})` : ''}. Review it, then
                <strong> Parse &amp; Continue</strong> → Scan → Bind Sources. Sources were intentionally left unset — you bind them from the catalog.
              </span>
            </div>
          )}

          {/* Drop zone — drag a file or click to browse */}
          <input ref={fileInputRef} type="file" accept=".md,.yaml,.yml,.txt" className="hidden"
            onChange={(e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ''; }} />
          <div
            ref={dropZoneRef}
            onDragOver={(e: DragEvent) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={(e: DragEvent) => { e.preventDefault(); if (!dropZoneRef.current?.contains(e.relatedTarget as Node)) setIsDragOver(false); }}
            onDrop={(e: DragEvent) => { e.preventDefault(); setIsDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) loadFile(f); }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed cursor-pointer transition-all min-h-[96px] ${
              isDragOver ? 'border-primary bg-primary/10' : 'border-white/10 bg-surface-container-low/50 hover:border-primary/30'}`}
          >
            <span className={`material-symbols-outlined text-[24px] ${isDragOver ? 'text-primary' : 'text-slate-600'}`}>upload_file</span>
            <p className="text-[11px] font-label text-slate-500 uppercase tracking-wider">
              {isDragOver ? 'Drop to attach' : mode === 'sop' ? 'Drop SOP file — .md, .txt, .yaml' : 'Drop storyboard — .md or .yaml'}
            </p>
          </div>

          {/* Raw text area */}
          <textarea
            value={rawText}
            onChange={e => setRawText(e.target.value)}
            className="w-full min-h-[280px] bg-surface-container border border-white/10 rounded-xl p-4 text-sm font-mono text-slate-200 resize-y outline-none focus:border-primary/60 placeholder:text-slate-600"
            placeholder="Or paste raw storyboard text here..."
          />

          {rawText && (
            <p className="text-[10px] font-label text-slate-500">{rawText.length.toLocaleString()} characters loaded</p>
          )}

          {mode === 'sop' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="font-label text-[10px] uppercase tracking-widest text-slate-500 block">
                  Module name (output file)
                </label>
                <input
                  value={storyboardName}
                  onChange={e => setStoryboardName(e.target.value)}
                  disabled={generating}
                  placeholder="e.g. CCM Mould Change"
                  className="w-full max-w-sm bg-surface-container border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none focus:border-primary/60 placeholder:text-slate-600 disabled:opacity-50"
                />
              </div>

              {/* Scene configuration — injected verbatim into the generated frontmatter */}
              {!generating && (
                <div className="space-y-2">
                  <label className="font-label text-[10px] uppercase tracking-widest text-slate-500 block">
                    Scene configuration <span className="text-slate-600 normal-case tracking-normal">(real project paths — the model won&apos;t guess these)</span>
                  </label>
                  {recentProjects.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      <span className="text-[10px] text-slate-600 font-label self-center">Prefill from:</span>
                      {recentProjects.slice(0, 6).map((p, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => applyRecentProject(p)}
                          title={p.artScene}
                          className="px-2.5 py-1 rounded-md bg-surface-container-low border border-white/10 text-[11px] text-slate-300 hover:border-primary/40 hover:text-primary transition-colors font-label truncate max-w-[200px]"
                        >
                          {p.storyboardName || (p.artScene.split(/[\\/]/).pop() ?? p.artScene).replace(/\.unity$/i, '')}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <SceneField label="Project" value={genProject} onChange={setGenProject} placeholder="Philips TwinTrace Pilot" />
                    <SceneField label="Art scene *" value={genArtScene} onChange={setGenArtScene} placeholder="Assets/.../Art.unity" mono />
                    <SceneField label="Dev scene" value={genDevScene} onChange={setGenDevScene} placeholder="Assets/.../Dev.unity" mono />
                    <SceneField label="Story JSON" value={genStoryJson} onChange={setGenStoryJson} placeholder="Assets/.../TrainingStory.json" mono />
                  </div>
                  <p className="text-[10px] text-slate-500 font-label">
                    Written verbatim into the storyboard frontmatter. Paths are relative to the Unity project root.
                    <strong className="text-slate-400"> Art scene is required</strong> (drives the source scan); dev scene + Story JSON are needed for the build.
                  </p>
                </div>
              )}
              {genError && (
                <div className="p-3 rounded-lg bg-red-900/20 border border-red-800/50 text-red-300 text-sm">{genError}</div>
              )}
              {generating ? (
                <div className="glass-card rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    <span className="text-sm font-bold text-white">Generating storyboard…</span>
                    <span className="ml-auto text-[11px] font-mono text-slate-500">{genElapsed}s · {genStatus || 'starting'}</span>
                    <button
                      onClick={handleCancelGenerate}
                      className="text-[11px] font-label text-slate-400 hover:text-red-400 border border-white/10 hover:border-red-500/40 rounded-md px-2 py-1 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-on-surface-variant font-label">
                    The model is writing the full VRse storyboard from your SOP — usually a few minutes for a
                    multi-chapter SOP. It stays right here and loads into the editor automatically when done.
                  </p>
                  {genLog.length > 0 && (
                    <div className="bg-surface-container-low rounded-lg p-2 font-mono text-[10px] text-slate-400 space-y-0.5 max-h-28 overflow-y-auto custom-scrollbar">
                      {genLog.map((l, i) => (<div key={i} className="truncate">{l}</div>))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleGenerate}
                    disabled={!rawText.trim() || !genArtScene.trim()}
                    className="px-6 py-3 bg-gradient-to-r from-violet-700 to-primary text-white text-sm font-bold font-label rounded-lg hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2"
                  >
                    Generate Storyboard
                    <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
                  </button>
                  {rawText.trim() && !genArtScene.trim() && (
                    <span className="text-[11px] text-amber-400 font-label">Set the Art scene path to generate.</span>
                  )}
                </div>
              )}
              {!generating && (
                <p className="text-[11px] text-slate-500 font-label">
                  Converts the SOP into a VRse storyboard right here — when it finishes, the storyboard loads
                  into the editor below for review, then Parse &amp; Continue.
                </p>
              )}
            </div>
          ) : (
            <button
              onClick={parseAndProceed}
              disabled={!rawText.trim()}
              className="px-6 py-3 bg-gradient-to-r from-violet-700 to-primary text-white text-sm font-bold font-label rounded-lg hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Parse & Continue
            </button>
          )}
        </div>
      )}

      {/* ═══ STEP 2: Scene Scan ═══ */}
      {step === 2 && model && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold font-headline text-white mb-1">Scan Art Scene</h2>
            <p className="text-sm text-on-surface-variant">
              Scan the Unity scene to enable full validation against declared <code className="text-primary-dim">[source:]</code> references.
            </p>
          </div>

          {/* Parse summary */}
          <div className="glass-card rounded-xl p-5">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400">
                {model.chapters.length} chapters
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary">
                {totalMoments} moments
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-400">
                {totalAliases} declared aliases
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-400">
                {totalRefs} references
              </span>
            </div>
            {model.parseErrors.length > 0 && (
              <p className="text-[11px] text-amber-400 font-label mt-2">
                {model.parseErrors.filter(e => e.severity === 'error').length} parse errors detected — see validation step.
              </p>
            )}
          </div>

          {/* Scene path + scan */}
          <div className="flex gap-2">
            <div className="flex-1 bg-surface-container border border-white/10 rounded-lg px-4 py-3 text-sm font-mono text-slate-200">
              {model.artScene || <span className="text-slate-600">No art_scene declared in frontmatter</span>}
            </div>
            <button
              onClick={scanScene}
              disabled={sceneCatalog.loading || !model.artScene}
              className="shrink-0 px-5 py-3 bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 text-sm font-bold font-label rounded-lg hover:bg-emerald-600/30 transition-all disabled:opacity-50 disabled:cursor-wait"
            >
              {sceneCatalog.loading ? 'Scanning...' : 'Scan Scene'}
            </button>
          </div>

          {sceneCatalog.error && (
            <p className="text-xs text-red-400 font-label">{sceneCatalog.error}</p>
          )}

          {/* Scene inventory preview — partitions by usedSources so only relevant objects surface */}
          {sceneCatalog.catalog && (
            <SceneInventory
              catalog={sceneCatalog.catalog}
              loading={sceneCatalog.loading}
              error={sceneCatalog.error}
              onScan={(force?: boolean) => sceneCatalog.scan(force, model.artScene?.trim() || undefined, true)}
              onLoadJson={sceneCatalog.loadFromJson}
              usedSources={usedSources}
              compact
            />
          )}

          {/* Source picker — bind each declared object to a real scanned art object */}
          {sceneCatalog.catalog && (
            <SourcePicker model={model} catalog={sceneCatalog.catalog} onBind={bindSource} />
          )}

          <div className="flex gap-3">
            <button onClick={() => setStep(1)} className="px-5 py-2.5 bg-surface-container border border-white/10 text-sm text-slate-300 font-label rounded-lg hover:border-white/20 transition-colors">
              Back
            </button>
            {sceneCatalog.catalog ? (
              <button onClick={proceedToValidate} className="px-6 py-2.5 bg-gradient-to-r from-violet-700 to-primary text-white text-sm font-bold font-label rounded-lg hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all">
                Continue to Validation
              </button>
            ) : (
              <button onClick={skipScan} className="px-6 py-2.5 bg-surface-container-high border border-amber-500/30 text-amber-400 text-sm font-bold font-label rounded-lg hover:bg-amber-500/10 transition-all">
                Skip — Limited Validation
              </button>
            )}
          </div>

          {sceneSkipped && (
            <div className="p-3 rounded-lg bg-amber-900/20 border border-amber-800/30 text-xs text-amber-400 font-label">
              Scene scan skipped. Source names in <code>[source:]</code> annotations cannot be cross-checked against the scene; the build will catch mismatches later.
            </div>
          )}
        </div>
      )}

      {/* ═══ STEP 3: Validate & Preview ═══ */}
      {step === 3 && model && report && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold font-headline text-white mb-1">Validate & Preview</h2>
            <p className="text-sm text-on-surface-variant">
              Review validation issues and the moment flow before starting the build.
            </p>
          </div>

          {/* Tab switcher */}
          <div className="flex gap-0 border-b border-white/10">
            <button
              onClick={() => setPreviewTab('validation')}
              className={`px-4 py-2 text-xs font-bold font-label uppercase tracking-wider border-b-2 transition-all ${
                previewTab === 'validation' ? 'text-white border-primary' : 'text-slate-500 border-transparent hover:text-slate-300'
              }`}
            >
              Validation
              {errorCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[9px] bg-red-500/20 text-red-400">{errorCount}</span>
              )}
              {errorCount === 0 && warningCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[9px] bg-amber-500/20 text-amber-400">{warningCount}</span>
              )}
              {errorCount === 0 && warningCount === 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full text-[9px] bg-emerald-500/20 text-emerald-400">OK</span>
              )}
            </button>
            <button
              onClick={() => setPreviewTab('preview')}
              className={`px-4 py-2 text-xs font-bold font-label uppercase tracking-wider border-b-2 transition-all ${
                previewTab === 'preview' ? 'text-white border-primary' : 'text-slate-500 border-transparent hover:text-slate-300'
              }`}
            >
              Moment Flow
              <span className="ml-2 px-1.5 py-0.5 rounded-full text-[9px] bg-white/10 text-slate-400">{totalMoments}</span>
            </button>
          </div>

          {/* Validation tab */}
          {previewTab === 'validation' && (
            <div className="space-y-4">
              {errorCount === 0 && warningCount === 0 && (
                <div className="glass-card rounded-xl p-5 text-center">
                  <span className="material-symbols-outlined text-3xl text-emerald-400 block mb-2">check_circle</span>
                  <p className="text-sm text-emerald-400 font-label">Storyboard looks good. Ready to build.</p>
                </div>
              )}

              {errorCount > 0 && (
                <IssueGroup title="Errors (block build)" issues={report.errors} color="red" />
              )}
              {warningCount > 0 && (
                <IssueGroup title="Warnings" issues={report.warnings} color="amber" />
              )}
              {infoCount > 0 && (
                <IssueGroup title="Info" issues={report.info} color="slate" />
              )}
            </div>
          )}

          {/* Preview tab */}
          {previewTab === 'preview' && <MomentFlowPreview model={model} />}

          <div className="flex gap-3 items-center">
            <button onClick={() => setStep(2)} className="px-5 py-2.5 bg-surface-container border border-white/10 text-sm text-slate-300 font-label rounded-lg hover:border-white/20 transition-colors">
              Back
            </button>
            <button
              onClick={proceedToBuild}
              disabled={!canProceedToBuild}
              className="px-6 py-2.5 bg-gradient-to-r from-violet-700 to-primary text-white text-sm font-bold font-label rounded-lg hover:shadow-[0_0_20px_rgba(204,151,255,0.3)] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Continue to Build
            </button>
            {!canProceedToBuild && (
              <span className="text-[10px] text-red-400 font-label">
                {errorCount} error{errorCount === 1 ? '' : 's'} must be fixed before building.
              </span>
            )}
          </div>
        </div>
      )}

      {/* ═══ STEP 4: Build ═══ */}
      {step === 4 && model && (
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold font-headline text-white mb-1">Start Build</h2>
            <p className="text-sm text-on-surface-variant">
              The raw storyboard will be handed off to the <code className="text-primary-dim">vrse-module-pipeline</code> skill inside the SDK session.
            </p>
          </div>

          {/* Build summary */}
          <div className="glass-card rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Build Summary</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-white/5 rounded-lg px-3 py-2">
                <span className="text-slate-500">Module</span>
                <p className="text-slate-300 font-mono truncate">{model.module || 'Unnamed'}</p>
              </div>
              <div className="bg-white/5 rounded-lg px-3 py-2">
                <span className="text-slate-500">Art Scene</span>
                <p className="text-slate-300 font-mono truncate">{model.artScene || 'Not specified'}</p>
              </div>
              <div className="bg-white/5 rounded-lg px-3 py-2">
                <span className="text-slate-500">Chapters / Moments</span>
                <p className="text-emerald-400 font-bold">{model.chapters.length} / {totalMoments}</p>
              </div>
              <div className="bg-white/5 rounded-lg px-3 py-2">
                <span className="text-slate-500">Aliases / References</span>
                <p className="text-primary-dim font-bold">{totalAliases} / {totalRefs}</p>
              </div>
            </div>
          </div>

          {/* Additional instructions */}
          <div className="space-y-2">
            <label className="font-label text-[10px] uppercase tracking-widest text-slate-500 block">
              Additional Instructions (optional)
            </label>
            <textarea
              value={additionalPrompt}
              onChange={e => setAdditionalPrompt(e.target.value)}
              placeholder="Any extra instructions for the build agent..."
              rows={3}
              className="w-full bg-surface-container-low border-0 rounded-xl px-5 py-3 text-sm text-slate-200 placeholder-slate-700 focus:outline-none focus:ring-1 focus:ring-primary/50 resize-none font-mono"
              disabled={building}
            />
          </div>

          {/* Build error */}
          {buildError && (
            <div className="p-4 rounded-xl bg-red-900/20 border border-red-800/50 text-red-300 text-sm">
              {buildError}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <button onClick={() => setStep(3)} disabled={building}
              className="px-5 py-2.5 bg-surface-container border border-white/10 text-sm text-slate-300 font-label rounded-lg hover:border-white/20 transition-colors disabled:opacity-40">
              Back
            </button>
            <button
              onClick={handleBuild}
              disabled={building}
              className="flex-1 bg-gradient-to-r from-primary to-primary-dim text-on-primary py-3.5 rounded-xl font-bold font-headline tracking-tight hover:shadow-[0_0_30px_rgba(156,72,234,0.3)] hover:scale-[1.01] active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
            >
              {building ? (
                <>
                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Starting Build...
                </>
              ) : (
                <>
                  <span>Start Build</span>
                  <span className="material-symbols-outlined text-[18px]">bolt</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Scene Field ─────────────────────────────────────────────────────────────

function SceneField({
  label, value, onChange, placeholder, mono = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1">
      <label className="block font-label text-[10px] uppercase tracking-widest text-slate-500">{label}</label>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full bg-surface-container border border-white/10 rounded-lg px-3 py-2 text-xs ${mono ? 'font-mono' : ''} text-slate-200 outline-none focus:border-primary/50 placeholder:text-slate-600`}
      />
    </div>
  );
}

// ─── Issue Group ─────────────────────────────────────────────────────────────

function IssueGroup({ title, issues, color }: { title: string; issues: ValidationIssue[]; color: 'red' | 'amber' | 'slate' }) {
  const colorClass = color === 'red' ? 'border-red-500/30 bg-red-900/10'
    : color === 'amber' ? 'border-amber-500/30 bg-amber-900/10'
    : 'border-white/10 bg-white/[0.02]';
  const textClass = color === 'red' ? 'text-red-400'
    : color === 'amber' ? 'text-amber-400'
    : 'text-slate-400';

  return (
    <div className={`glass-card rounded-xl border ${colorClass}`}>
      <div className="px-4 py-2 border-b border-white/5 flex items-center justify-between">
        <h4 className={`text-xs font-bold font-label uppercase tracking-wider ${textClass}`}>{title}</h4>
        <span className="text-[10px] font-mono text-slate-500">{issues.length}</span>
      </div>
      <div className="divide-y divide-white/5">
        {issues.map((issue, i) => (
          <div key={i} className="px-4 py-2 space-y-1">
            <div className="flex items-start gap-2">
              <span className={`text-[9px] font-bold font-label uppercase px-1.5 py-0.5 rounded bg-${color}-500/15 ${textClass} shrink-0`}>
                {issue.code}
              </span>
              <p className="text-xs text-slate-300 flex-1">{issue.message}</p>
            </div>
            {issue.suggestion && (
              <p className="text-[11px] text-emerald-400 pl-[70px] font-label">{issue.suggestion}</p>
            )}
            {issue.line && (
              <p className="text-[10px] text-slate-600 font-mono pl-[70px] truncate" title={issue.line}>
                {issue.line.trim()}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
