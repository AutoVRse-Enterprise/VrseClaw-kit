'use client';

import { useMemo, useState, useCallback, useRef } from 'react';
import type { StoryboardModel, AliasDecl } from '@/lib/storyboard-parser';
import type { EnhancedArtSceneCatalog, ArtSceneObjectEnhanced } from '@/lib/art-scene-catalog';
import { scoreMatch } from '@/lib/catalog-matcher';

// ─── Source picker ────────────────────────────────────────────────────────────
// Binds each source-requiring storyboard alias to a REAL scanned art object via a
// searchable catalog dropdown — so users never hand-type exact art names (the
// highest-variance, most error-prone step). Selection bubbles to the wizard, which
// upserts `[source: …]` into the storyboard text (the single source of truth) via
// setSourceForAlias() and re-parses. Placepoints/spawnpoints are excluded (created
// from geometry, not sourced from an art mesh).

interface SourcePickerProps {
  model: StoryboardModel;
  catalog: EnhancedArtSceneCatalog | null;
  /** Upsert [source: sceneName] for (chapterIndex, alias); empty sceneName unbinds. */
  onBind: (chapterIndex: number, alias: string, sceneName: string) => void;
}

/** Aliases that must be bound to an art object (everything except placepoint/spawnpoint). */
function sourceRequiringAliases(model: StoryboardModel): AliasDecl[] {
  return Array.from(model.aliases.values())
    .filter(d => d.declaredType !== 'placepoint' && d.declaredType !== 'spawnpoint')
    .sort((a, b) => a.chapterIndex - b.chapterIndex || a.alias.localeCompare(b.alias));
}

const TYPE_COLOR: Record<string, string> = {
  grabbable: 'emerald',
  touchable: 'blue',
  simple: 'slate',
  pivot: 'purple',
  forceps: 'cyan',
};

export default function SourcePicker({ model, catalog, onBind }: SourcePickerProps) {
  const aliases = useMemo(() => sourceRequiringAliases(model), [model]);
  const catalogNames = useMemo(
    () => new Set(catalog?.objects.map(o => o.name) ?? []),
    [catalog],
  );

  const boundCount = aliases.filter(a => a.sceneSource && catalogNames.has(a.sceneSource)).length;
  const allBound = aliases.length > 0 && boundCount === aliases.length;

  if (!catalog) {
    return (
      <div className="glass-card rounded-xl p-5 text-center">
        <span className="material-symbols-outlined text-2xl text-slate-500 block mb-2">link_off</span>
        <p className="text-xs text-slate-400 font-label">
          Scan the art scene first to bind source objects from the catalog.
        </p>
      </div>
    );
  }

  if (aliases.length === 0) {
    return (
      <div className="glass-card rounded-xl p-5 text-center">
        <p className="text-xs text-slate-400 font-label">No source-requiring objects declared yet.</p>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white font-headline">Bind Source Objects</h3>
        <span
          className={`text-[11px] font-bold font-label px-2 py-0.5 rounded-full ${
            allBound ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'
          }`}
        >
          {boundCount} / {aliases.length} bound
        </span>
      </div>
      <p className="text-[11px] text-on-surface-variant font-label">
        Pick the scene object each storyboard object maps to. This writes <code className="text-primary-dim">[source: …]</code> for you — no exact-name typing.
      </p>

      <div className="space-y-1.5 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
        {aliases.map(decl => (
          <SourceRow
            key={`${decl.chapterIndex}:${decl.alias}`}
            decl={decl}
            catalog={catalog}
            bound={decl.sceneSource && catalogNames.has(decl.sceneSource) ? decl.sceneSource : ''}
            staleBinding={!!decl.sceneSource && !catalogNames.has(decl.sceneSource) ? decl.sceneSource : ''}
            onBind={onBind}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Row ────────────────────────────────────────────────────────────────────

function SourceRow({
  decl,
  catalog,
  bound,
  staleBinding,
  onBind,
}: {
  decl: AliasDecl;
  catalog: EnhancedArtSceneCatalog;
  bound: string;
  /** A [source:] value that is NOT in the catalog (typo / stale) — surfaced as a warning. */
  staleBinding: string;
  onBind: (chapterIndex: number, alias: string, sceneName: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matches = useMemo(() => {
    const q = query.trim();
    const ranker = q || decl.alias; // empty input → pre-suggest by alias name
    const ql = ranker.toLowerCase();
    const scored = catalog.objects.map(o => {
      const substr = o.name.toLowerCase().includes(ql) ? 0.5 : 0;
      return { o, s: scoreMatch(ranker, o.name) + substr };
    });
    scored.sort((a, b) => b.s - a.s);
    return scored.filter(x => x.s > 0).slice(0, 10).map(x => x.o);
  }, [query, catalog, decl.alias]);

  const typeColor = TYPE_COLOR[decl.declaredType] ?? 'slate';

  const pick = useCallback((name: string) => {
    onBind(decl.chapterIndex, decl.alias, name);
    setQuery('');
    setOpen(false);
  }, [onBind, decl]);

  return (
    <div className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
      <div className="flex items-center gap-2">
        {/* Alias + type + chapter */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-mono text-slate-200 truncate" title={decl.alias}>{decl.alias}</span>
            <span className={`text-[9px] font-bold font-label uppercase px-1.5 py-0.5 rounded bg-${typeColor}-500/15 text-${typeColor}-400 shrink-0`}>
              {decl.declaredType}
            </span>
            <span className="text-[9px] font-mono text-slate-600 shrink-0">ch{decl.chapterIndex}</span>
          </div>
          {/* Binding status */}
          {bound ? (
            <div className="flex items-center gap-1 mt-0.5">
              <span className="material-symbols-outlined text-[12px] text-emerald-400">check_circle</span>
              <span className="text-[11px] font-mono text-emerald-400 truncate" title={bound}>{bound}</span>
              <button
                onClick={() => onBind(decl.chapterIndex, decl.alias, '')}
                className="text-[10px] text-slate-500 hover:text-red-400 font-label ml-1"
                title="Unbind"
              >
                clear
              </button>
            </div>
          ) : staleBinding ? (
            <div className="flex items-center gap-1 mt-0.5">
              <span className="material-symbols-outlined text-[12px] text-red-400">error</span>
              <span className="text-[11px] font-mono text-red-400 truncate" title={staleBinding}>
                {staleBinding} — not in scene
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-label text-amber-400/80 mt-0.5 inline-block">unbound</span>
          )}
        </div>

        {/* Search box */}
        <div className="relative w-[46%] shrink-0">
          <input
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
            placeholder={bound ? 'Change source…' : 'Search scene objects…'}
            className="w-full bg-surface-container-low border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-primary/50 placeholder:text-slate-600"
          />
          {open && matches.length > 0 && (
            <div
              className="absolute z-20 right-0 mt-1 w-[280px] max-h-[260px] overflow-y-auto custom-scrollbar bg-surface-container border border-white/10 rounded-lg shadow-xl"
              onMouseDown={() => { if (blurTimer.current) clearTimeout(blurTimer.current); }}
            >
              {matches.map(o => (
                <button
                  key={o.path}
                  onClick={() => pick(o.name)}
                  className="w-full text-left px-3 py-1.5 hover:bg-primary/10 transition-colors border-b border-white/[0.03] last:border-b-0"
                  title={o.path}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono text-slate-200 truncate flex-1">{o.name}</span>
                    {o.name === bound && <span className="material-symbols-outlined text-[12px] text-emerald-400">check</span>}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    {hints(o).map(h => (
                      <span key={h.label} className={`text-[8px] font-bold font-label uppercase px-1 py-px rounded bg-${h.color}-500/15 text-${h.color}-400`}>{h.label}</span>
                    ))}
                    <span className="text-[8px] font-mono text-slate-600 truncate">{o.path}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Small disambiguation hints shown per catalog candidate. */
function hints(o: ArtSceneObjectEnhanced): { label: string; color: string }[] {
  const out: { label: string; color: string }[] = [];
  if (o.hasAnimator) out.push({ label: 'anim', color: 'amber' });
  if (o.hasGameObjectQuery) out.push({ label: 'goq', color: 'cyan' });
  if (o.childCount > 0) out.push({ label: `${o.childCount}ch`, color: 'slate' });
  if (!o.isActive) out.push({ label: 'inactive', color: 'red' });
  return out;
}
