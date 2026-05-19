'use client';

import { useState, useMemo, useCallback, useRef, type ChangeEvent } from 'react';
import type {
  ArtSceneObjectEnhanced,
  ArtObjectPrefix,
  EnhancedArtSceneCatalog,
} from '@/lib/art-scene-catalog';

// ─── Types ──────────────────────────────────────────────────────────────────

interface SceneInventoryProps {
  catalog: EnhancedArtSceneCatalog | null;
  loading: boolean;
  error: string | null;
  onScan: (force?: boolean) => Promise<unknown>;
  onLoadJson?: (data: unknown) => void;
  onSelect?: (object: ArtSceneObjectEnhanced) => void;
  selectable?: boolean;
  compact?: boolean;
  /** Scene object names referenced by the storyboard. When supplied, the
   * panel shows a "Scene-only" group for catalog objects not referenced by
   * any storyboard alias (filtered to VRse-prefixed objects only). */
  usedSources?: Set<string>;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const PREFIX_META: Record<ArtObjectPrefix, { label: string; color: string; icon: string }> = {
  GRB: { label: 'Grabbable', color: 'emerald', icon: 'pan_tool' },
  TCH: { label: 'Touchable', color: 'blue', icon: 'touch_app' },
  PP:  { label: 'PlacePoint', color: 'amber', icon: 'place' },
  PVT: { label: 'Pivot', color: 'purple', icon: 'rotate_right' },
  SMP: { label: 'Simple', color: 'slate', icon: 'category' },
  OTHER: { label: 'Other', color: 'slate', icon: 'help_outline' },
};

const PREFIX_ORDER: ArtObjectPrefix[] = ['GRB', 'TCH', 'PP', 'PVT', 'SMP', 'OTHER'];

type ComponentFilter = 'any' | 'animator' | 'grabbable' | 'placepoint' | 'pivot' | 'goq';

// ─── Component Badges ───────────────────────────────────────────────────────

function ComponentBadge({ label, color }: { label: string; color: string }) {
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold font-label uppercase tracking-wider bg-${color}-500/15 text-${color}-400 border border-${color}-500/20`}>
      {label}
    </span>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function SceneInventory({
  catalog,
  loading,
  error,
  onScan,
  onLoadJson,
  onSelect,
  selectable = false,
  compact = false,
  usedSources,
}: SceneInventoryProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ArtObjectPrefix | 'ALL'>('ALL');
  const [componentFilter, setComponentFilter] = useState<ComponentFilter>('any');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['GRB', 'TCH', 'PP', 'PVT']));
  const [expandedObjects, setExpandedObjects] = useState<Set<string>>(new Set());
  const jsonInputRef = useRef<HTMLInputElement>(null);

  // ── Filtering ──

  const filtered = useMemo(() => {
    if (!catalog) return [];

    let objects = catalog.objects;

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase();
      objects = objects.filter(o =>
        o.name.toLowerCase().includes(q) ||
        o.children.some(c => c.name.toLowerCase().includes(q))
      );
    }

    // Category filter
    if (categoryFilter !== 'ALL') {
      objects = objects.filter(o => o.prefix === categoryFilter);
    }

    // Component filter
    if (componentFilter !== 'any') {
      objects = objects.filter(o => {
        switch (componentFilter) {
          case 'animator': return o.hasAnimator;
          case 'grabbable': return o.hasGrabbable;
          case 'placepoint': return o.hasPlacePoint;
          case 'pivot': return o.hasPivotLimiter;
          case 'goq': return o.hasGameObjectQuery;
          default: return true;
        }
      });
    }

    return objects;
  }, [catalog, search, categoryFilter, componentFilter]);

  // Group by prefix
  const grouped = useMemo(() => {
    const groups = new Map<ArtObjectPrefix, ArtSceneObjectEnhanced[]>();
    for (const obj of filtered) {
      if (!groups.has(obj.prefix)) groups.set(obj.prefix, []);
      groups.get(obj.prefix)!.push(obj);
    }
    return groups;
  }, [filtered]);

  // Partitioning against usedSources — only meaningful when the caller supplies a reference set.
  // "Scene-only" counts VRse-prefixed catalog objects (GRB/TCH/PVT/PP/SMP) that the storyboard
  // does not reference. Scenery/decoration (OTHER) is excluded so this isn't noise.
  const sceneOnlyCount = useMemo(() => {
    if (!catalog || !usedSources) return null;
    let count = 0;
    for (const obj of catalog.objects) {
      if (obj.prefix === 'OTHER') continue;
      if (!usedSources.has(obj.name)) count++;
    }
    return count;
  }, [catalog, usedSources]);

  const referencedCount = useMemo(() => {
    if (!catalog || !usedSources) return null;
    let count = 0;
    for (const obj of catalog.objects) {
      if (usedSources.has(obj.name)) count++;
    }
    return count;
  }, [catalog, usedSources]);

  // ── Handlers ──

  const toggleGroup = useCallback((prefix: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(prefix)) next.delete(prefix); else next.add(prefix);
      return next;
    });
  }, []);

  const toggleObject = useCallback((path: string) => {
    setExpandedObjects(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });
  }, []);

  const handleJsonUpload = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onLoadJson) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        onLoadJson(data);
      } catch { /* ignore bad JSON */ }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, [onLoadJson]);

  // ── Render helpers ──

  function renderBadges(obj: ArtSceneObjectEnhanced) {
    const badges: { label: string; color: string }[] = [];
    if (obj.hasAnimator) badges.push({ label: 'Animator', color: 'amber' });
    if (obj.hasGrabbable) badges.push({ label: 'Grabbable', color: 'emerald' });
    if (obj.hasPlacePoint) badges.push({ label: 'PlacePoint', color: 'blue' });
    if (obj.hasPivotLimiter) badges.push({ label: 'Pivot', color: 'purple' });
    if (obj.hasGameObjectQuery) badges.push({ label: 'GOQ', color: 'cyan' });
    if (!obj.isActive) badges.push({ label: 'Inactive', color: 'red' });
    return badges;
  }

  // ── Empty / Loading states ──

  if (!catalog && !loading && !error) {
    return (
      <div className="glass-card rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white font-headline">Scene Inventory</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onScan(false)}
              disabled={loading}
              className="px-3 py-1.5 bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold font-label rounded-lg hover:bg-emerald-600/30 cursor-pointer transition-all disabled:opacity-50"
            >
              Scan Scene
            </button>
            {onLoadJson && (
              <label className="px-3 py-1.5 bg-blue-600/20 border border-blue-500/30 text-blue-400 text-[11px] font-bold font-label rounded-lg hover:bg-blue-600/30 cursor-pointer transition-all">
                Upload JSON
                <input ref={jsonInputRef} type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
              </label>
            )}
          </div>
        </div>
        <div className="text-center py-8 text-slate-500">
          <span className="material-symbols-outlined text-3xl mb-2 block">inventory_2</span>
          <p className="text-xs font-label">No scene data loaded.</p>
          <p className="text-[10px] font-label text-slate-600 mt-1">Scan the Unity scene or upload a JSON catalog.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-xl p-5 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-bold text-white font-headline shrink-0">Scene Inventory</h3>
          {catalog && (
            <span className="text-[10px] font-mono text-emerald-400 shrink-0">
              {catalog.stats.total} objects
            </span>
          )}
          {catalog && referencedCount !== null && (
            <span className="text-[10px] font-mono text-primary shrink-0" title="Catalog objects referenced by the storyboard">
              {referencedCount} referenced
            </span>
          )}
          {catalog && sceneOnlyCount !== null && sceneOnlyCount > 0 && (
            <span className="text-[10px] font-mono text-amber-400 shrink-0" title="VRse-prefixed catalog objects NOT referenced by any storyboard alias">
              {sceneOnlyCount} scene-only
            </span>
          )}
          {catalog && (
            <span className="text-[10px] font-mono text-slate-600 shrink-0">
              {Math.round(catalog.scanDurationMs / 1000)}s scan
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onScan(true)}
            disabled={loading}
            className="px-3 py-1.5 bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold font-label rounded-lg hover:bg-emerald-600/30 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-wait"
          >
            {loading ? 'Scanning...' : 'Refresh'}
          </button>
          {onLoadJson && (
            <label className="px-3 py-1.5 bg-blue-600/20 border border-blue-500/30 text-blue-400 text-[11px] font-bold font-label rounded-lg hover:bg-blue-600/30 cursor-pointer transition-all">
              JSON
              <input ref={jsonInputRef} type="file" accept=".json" className="hidden" onChange={handleJsonUpload} />
            </label>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="text-xs text-red-400 font-label bg-red-900/20 border border-red-800/30 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && !catalog && (
        <div className="flex items-center gap-2 justify-center py-6 text-slate-500">
          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          <span className="text-xs font-label">Scanning Unity scene...</span>
        </div>
      )}

      {/* Filters */}
      {catalog && (
        <div className={`flex flex-wrap gap-2 ${compact ? '' : 'pb-1'}`}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search objects..."
            className="flex-1 min-w-[140px] bg-surface-container-low border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 outline-none focus:border-primary/50 placeholder:text-slate-600"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ArtObjectPrefix | 'ALL')}
            className="bg-surface-container-low border border-white/10 rounded-lg px-2 py-1.5 text-xs font-label text-slate-300 outline-none focus:border-primary/50"
          >
            <option value="ALL">All Categories</option>
            {PREFIX_ORDER.map(p => (
              <option key={p} value={p}>{PREFIX_META[p].label} ({catalog.stats.byPrefix[p] ?? 0})</option>
            ))}
          </select>
          <select
            value={componentFilter}
            onChange={(e) => setComponentFilter(e.target.value as ComponentFilter)}
            className="bg-surface-container-low border border-white/10 rounded-lg px-2 py-1.5 text-xs font-label text-slate-300 outline-none focus:border-primary/50"
          >
            <option value="any">Any Component</option>
            <option value="animator">Has Animator</option>
            <option value="grabbable">Has Grabbable</option>
            <option value="placepoint">Has PlacePoint</option>
            <option value="pivot">Has Pivot</option>
            <option value="goq">Has GOQ</option>
          </select>
        </div>
      )}

      {/* Object Groups */}
      {catalog && (
        <div className={`space-y-1 ${compact ? 'max-h-[320px]' : 'max-h-[500px]'} overflow-y-auto custom-scrollbar`}>
          {filtered.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-4 font-label">No objects match filters.</p>
          )}

          {PREFIX_ORDER.filter(p => grouped.has(p)).map(prefix => {
            const objects = grouped.get(prefix)!;
            const meta = PREFIX_META[prefix];
            const isExpanded = expandedGroups.has(prefix);

            return (
              <div key={prefix} className="border border-white/5 rounded-lg overflow-hidden">
                {/* Group header */}
                <button
                  onClick={() => toggleGroup(prefix)}
                  className="w-full flex items-center gap-2 px-3 py-2 bg-white/[0.02] hover:bg-white/[0.04] transition-colors text-left"
                >
                  <span className="material-symbols-outlined text-[14px] text-slate-500 transition-transform" style={{ transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                    chevron_right
                  </span>
                  <span className={`material-symbols-outlined text-[16px] text-${meta.color}-400`}>
                    {meta.icon}
                  </span>
                  <span className="text-[11px] font-bold font-label text-slate-300 uppercase tracking-wider">
                    {meta.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    ({prefix}_)
                  </span>
                  <span className={`ml-auto text-[10px] font-mono text-${meta.color}-400`}>
                    {objects.length}
                  </span>
                </button>

                {/* Object list */}
                {isExpanded && (
                  <div className="border-t border-white/5">
                    {objects.map(obj => {
                      const isObjExpanded = expandedObjects.has(obj.path);
                      const badges = renderBadges(obj);

                      return (
                        <div key={obj.path} className="border-b border-white/[0.03] last:border-b-0">
                          {/* Object row */}
                          <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-white/[0.03] transition-colors group">
                            <button
                              onClick={() => toggleObject(obj.path)}
                              className="shrink-0 text-slate-600 hover:text-slate-400"
                            >
                              <span className="material-symbols-outlined text-[12px] transition-transform" style={{ transform: isObjExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                                chevron_right
                              </span>
                            </button>

                            <span className="text-xs font-mono text-slate-200 truncate flex-1" title={obj.path}>
                              {obj.name}
                            </span>

                            {/* Inline badges (compact: only show icons) */}
                            {!compact && (
                              <div className="flex items-center gap-1 shrink-0">
                                {badges.slice(0, 3).map(b => (
                                  <ComponentBadge key={b.label} label={b.label} color={b.color} />
                                ))}
                                {badges.length > 3 && (
                                  <span className="text-[9px] text-slate-500">+{badges.length - 3}</span>
                                )}
                              </div>
                            )}

                            {/* Derived names indicators */}
                            <div className="flex items-center gap-0.5 shrink-0">
                              {obj.derivedNames.meshChild && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title={`Mesh: ${obj.derivedNames.meshChild}`} />
                              )}
                              {obj.derivedNames.placePoint && (
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title={`PlacePoint: ${obj.derivedNames.placePoint}`} />
                              )}
                              {obj.derivedNames.tooltip && (
                                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" title={`Tooltip: ${obj.derivedNames.tooltip}`} />
                              )}
                              {obj.derivedNames.ghostHighlight && (
                                <span className="w-1.5 h-1.5 rounded-full bg-purple-400" title={`Ghost: ${obj.derivedNames.ghostHighlight}`} />
                              )}
                            </div>

                            {/* Select button */}
                            {selectable && onSelect && (
                              <button
                                onClick={(e) => { e.stopPropagation(); onSelect(obj); }}
                                className="shrink-0 px-2 py-0.5 bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold font-label rounded hover:bg-primary/20 transition-all opacity-0 group-hover:opacity-100"
                              >
                                Select
                              </button>
                            )}
                          </div>

                          {/* Expanded details */}
                          {isObjExpanded && (
                            <div className="px-8 py-2 bg-white/[0.01] border-t border-white/[0.03] space-y-2">
                              {/* Path */}
                              <div className="text-[10px] text-slate-600 font-mono truncate" title={obj.path}>
                                {obj.path}
                              </div>

                              {/* Component badges */}
                              {badges.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {badges.map(b => (
                                    <ComponentBadge key={b.label} label={b.label} color={b.color} />
                                  ))}
                                </div>
                              )}

                              {/* Derived names */}
                              {(obj.derivedNames.meshChild || obj.derivedNames.placePoint || obj.derivedNames.tooltip || obj.derivedNames.ghostHighlight) && (
                                <div className="space-y-0.5">
                                  <p className="text-[9px] font-label text-slate-500 uppercase tracking-wider">Derived Children</p>
                                  {obj.derivedNames.meshChild && (
                                    <p className="text-[10px] font-mono text-emerald-400/80">Mesh: {obj.derivedNames.meshChild}</p>
                                  )}
                                  {obj.derivedNames.placePoint && (
                                    <p className="text-[10px] font-mono text-amber-400/80">PlacePoint: {obj.derivedNames.placePoint}</p>
                                  )}
                                  {obj.derivedNames.tooltip && (
                                    <p className="text-[10px] font-mono text-cyan-400/80">Tooltip: {obj.derivedNames.tooltip}</p>
                                  )}
                                  {obj.derivedNames.ghostHighlight && (
                                    <p className="text-[10px] font-mono text-purple-400/80">Ghost: {obj.derivedNames.ghostHighlight}</p>
                                  )}
                                </div>
                              )}

                              {/* Children list */}
                              {obj.children.length > 0 && (
                                <div className="space-y-0.5">
                                  <p className="text-[9px] font-label text-slate-500 uppercase tracking-wider">
                                    Children ({obj.children.length})
                                  </p>
                                  {obj.children.map(child => (
                                    <p key={child.path} className="text-[10px] font-mono text-slate-400 pl-2 border-l border-white/5">
                                      {child.name}
                                      {child.components.length > 0 && (
                                        <span className="text-slate-600 ml-1">
                                          [{child.components.join(', ')}]
                                        </span>
                                      )}
                                    </p>
                                  ))}
                                </div>
                              )}

                              {/* Raw components */}
                              {obj.components.length > 0 && (
                                <div className="space-y-0.5">
                                  <p className="text-[9px] font-label text-slate-500 uppercase tracking-wider">
                                    All Components ({obj.components.length})
                                  </p>
                                  <p className="text-[10px] font-mono text-slate-500">
                                    {obj.components.join(', ')}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
