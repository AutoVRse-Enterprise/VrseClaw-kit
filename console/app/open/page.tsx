'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import CoachOverlay, { type CoachStep, useCoachHint } from '@/components/coach-overlay';

interface RecentProject {
  artScene: string;
  devScene: string | null;
  storyJson: string | null;
  lastBuildId: string;
  lastKind: 'full' | 'prime' | 'continuation' | 'generate';
  lastUpdated: number;
  lastStatus: string;
  storyboardName: string | null;
  buildCount: number;
}

function basename(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

function timeAgo(ts: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

// Help-triggered coach tour for filling out the manual-entry fields.
const OPEN_COACH_STEPS: CoachStep[] = [
  {
    target: null,
    title: 'Open an existing project',
    body: 'Two ways in: pick a Recent project to reopen it instantly, or fill in the scene paths below. Here is what each field needs.',
  },
  {
    target: '[data-coach="open-art"]',
    title: 'Art scene (required)',
    body: 'The Unity scene that holds your source art objects — this drives the scan. Paste its project-relative path.',
    typeDemo: { text: 'Assets/StudioProjects/MyModule/Art.unity' },
  },
  {
    target: '[data-coach="open-dev"]',
    title: 'Dev scene',
    body: 'The scene where the module is assembled. Optional to load, but needed when you want the agent to edit it.',
    typeDemo: { text: 'Assets/StudioProjects/MyModule/Dev.unity' },
  },
  {
    target: '[data-coach="open-story"]',
    title: 'Story JSON',
    body: 'The compiled training story. Optional, but it lets the agent read and edit moments directly.',
    typeDemo: { text: 'Assets/StudioProjects/MyModule/TrainingStory.json' },
  },
  {
    target: '[data-coach="open-submit"]',
    title: 'Load the project',
    body: 'Hit Open Project — the agent primes with the current state, then you iterate with free-form corrections.',
  },
];

export default function OpenProjectPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<RecentProject[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [artScene, setArtScene]   = useState('');
  const [devScene, setDevScene]   = useState('');
  const [storyJson, setStoryJson] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);
  const { glow: hintGlow, markSeen: markHintSeen } = useCoachHint('open-project');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/projects/recent?limit=12');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json() as { projects: RecentProject[] };
        if (!cancelled) setProjects(data.projects ?? []);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const prime = useCallback(async (paths: { artScene: string; devScene?: string; storyJson?: string }) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/projects/prime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paths),
      });
      const data = await res.json() as { buildId?: string; error?: string };
      if (!data.buildId) {
        setSubmitError(data.error ?? `HTTP ${res.status}`);
        setSubmitting(false);
        return;
      }
      router.push(`/build/${data.buildId}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }, [router]);

  const submitManual = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!artScene.trim()) return;
    void prime({
      artScene: artScene.trim(),
      devScene:  devScene.trim()  || undefined,
      storyJson: storyJson.trim() || undefined,
    });
  }, [artScene, devScene, storyJson, prime]);

  return (
    <div className="px-8 py-10 min-h-screen relative">
      <div className="fixed top-1/4 right-0 w-[500px] h-[500px] bg-primary/5 blur-[120px] rounded-full pointer-events-none -z-0" />
      <div className="fixed bottom-0 left-64 w-[300px] h-[300px] bg-tertiary/5 blur-[100px] rounded-full pointer-events-none -z-0" />

      <div className="relative z-10 max-w-5xl mx-auto">
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={() => { markHintSeen(); setCoachOpen(true); }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.02] text-slate-300 hover:text-primary hover:border-primary/40 transition-colors text-xs font-label ${hintGlow ? 'coach-hint-glow' : ''}`}
            title="Show a quick guided tour of this screen"
          >
            <span className="material-symbols-outlined text-[16px]">help</span>
            How it works
          </button>
        </div>

        <CoachOverlay steps={OPEN_COACH_STEPS} open={coachOpen} onClose={() => setCoachOpen(false)} />

        <header className="mb-10 text-center">
          <p className="font-label text-xs text-primary tracking-[0.3em] uppercase mb-3">
            System / Project / Open
          </p>
          <h1 className="text-4xl md:text-5xl font-extrabold font-headline tracking-tighter text-white mb-4">
            Open Existing Project
          </h1>
          <p className="text-on-surface-variant max-w-xl mx-auto text-sm leading-relaxed">
            Load a project&apos;s current state into a fresh agent session, then iterate via corrections —
            no full rebuild needed.
          </p>
        </header>

        {/* Recent projects */}
        <section className="mb-10">
          <h2 className="font-label text-[10px] uppercase tracking-[0.25em] text-on-surface-variant mb-4">
            Recent projects
          </h2>

          {loading ? (
            <div className="text-on-surface-variant text-xs font-label animate-pulse py-6 text-center">
              Loading…
            </div>
          ) : loadError ? (
            <div className="p-3 rounded-lg bg-red-900/30 border border-red-800 text-red-300 text-xs font-label">
              Failed to load recent projects: {loadError}
            </div>
          ) : projects.length === 0 ? (
            <div className="p-6 rounded-xl bg-white/[0.02] border border-white/5 text-center">
              <p className="text-on-surface-variant text-xs font-label">
                No recent projects. Use the form below to open one by path.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {projects.map((p) => (
                <button
                  key={p.artScene}
                  onClick={() => void prime({
                    artScene: p.artScene,
                    devScene: p.devScene ?? undefined,
                    storyJson: p.storyJson ?? undefined,
                  })}
                  disabled={submitting}
                  className="text-left p-4 rounded-xl bg-white/[0.03] hover:bg-white/[0.05] border border-white/5 hover:border-primary/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed group"
                >
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <span className="font-headline font-bold text-sm text-white truncate">
                      {p.storyboardName || basename(p.artScene).replace(/\.unity$/i, '')}
                    </span>
                    <span className="text-[10px] text-slate-500 font-label flex-shrink-0">
                      {timeAgo(p.lastUpdated)}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant font-label truncate font-mono">
                    {p.artScene}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500 font-label">
                    <span>{p.buildCount} build{p.buildCount !== 1 ? 's' : ''}</span>
                    <span className="opacity-40">·</span>
                    <span className="uppercase tracking-wider">{p.lastKind}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Manual entry */}
        <section>
          <h2 className="font-label text-[10px] uppercase tracking-[0.25em] text-on-surface-variant mb-4">
            Or open by path
          </h2>

          <form onSubmit={submitManual} className="p-5 rounded-xl bg-white/[0.02] border border-white/5 space-y-3">
            <div data-coach="open-art">
              <label className="block font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1.5">
                Art scene <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={artScene}
                onChange={(e) => setArtScene(e.target.value)}
                placeholder="Assets/StudioProjects/.../Art.unity"
                className="w-full bg-surface-container-high border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-on-surface-variant/30 focus:outline-none focus:border-primary/50"
                required
              />
            </div>
            <div data-coach="open-dev">
              <label className="block font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1.5">
                Dev scene
              </label>
              <input
                type="text"
                value={devScene}
                onChange={(e) => setDevScene(e.target.value)}
                placeholder="Assets/StudioProjects/.../Dev.unity"
                className="w-full bg-surface-container-high border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-on-surface-variant/30 focus:outline-none focus:border-primary/50"
              />
            </div>
            <div data-coach="open-story">
              <label className="block font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-1.5">
                Story JSON
              </label>
              <input
                type="text"
                value={storyJson}
                onChange={(e) => setStoryJson(e.target.value)}
                placeholder="Assets/StudioProjects/.../TrainingStory.json"
                className="w-full bg-surface-container-high border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-on-surface placeholder:text-on-surface-variant/30 focus:outline-none focus:border-primary/50"
              />
            </div>

            {submitError && (
              <div className="p-2.5 rounded-lg bg-red-900/30 border border-red-800 text-red-300 text-xs font-label">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              data-coach="open-submit"
              disabled={!artScene.trim() || submitting}
              className="w-full bg-primary/20 hover:bg-primary/30 border border-primary/30 text-primary rounded-lg px-4 py-2.5 transition-all disabled:opacity-30 disabled:cursor-not-allowed font-label text-xs uppercase tracking-wider"
            >
              {submitting ? 'Priming…' : 'Open Project'}
            </button>

            <p className="text-[10px] text-slate-500 font-label">
              Paths are relative to the VRseBot project root (VRSEBOT_CWD).
              Afterwards you can iterate via corrections.
            </p>
          </form>
        </section>
      </div>
    </div>
  );
}
