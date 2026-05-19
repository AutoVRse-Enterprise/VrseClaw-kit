// ─── Art Scene Catalog & Naming Conventions ─────────────────────────────────
// Centralizes all VRse naming derivations from art scene object names.
// Single source of truth — all other modules import these helpers.

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ArtSceneObject {
  name: string;
  path: string;
  hasAnimator: boolean;
  childCount: number;
}

export interface ArtSceneCatalog {
  scenePath: string;
  scannedAt: string;
  objects: ArtSceneObject[];
}

// ─── Enhanced Types (deep scan with components + children) ─────────────────

export type ArtObjectPrefix = 'GRB' | 'TCH' | 'SMP' | 'PVT' | 'PP' | 'OTHER';

export interface ArtSceneObjectChild {
  name: string;
  path: string;
  components: string[];
}

export interface ArtSceneObjectEnhanced extends ArtSceneObject {
  prefix: ArtObjectPrefix;
  components: string[];
  children: ArtSceneObjectChild[];
  hasGameObjectQuery: boolean;
  hasGrabbable: boolean;
  hasPlacePoint: boolean;
  hasPivotLimiter: boolean;
  isActive: boolean;
  derivedNames: {
    meshChild: string | null;
    tooltip: string | null;
    ghostHighlight: string | null;
    placePoint: string | null;
  };
}

export interface EnhancedCatalogStats {
  total: number;
  byPrefix: Record<string, number>;
  withAnimator: number;
  withGrabbable: number;
  withPlacePoint: number;
  withPivot: number;
}

export interface EnhancedArtSceneCatalog {
  scenePath: string;
  scannedAt: string;
  scanDurationMs: number;
  objects: ArtSceneObjectEnhanced[];
  stats: EnhancedCatalogStats;
}

/** Detect prefix category from object name */
export function detectPrefix(name: string): ArtObjectPrefix {
  if (name.startsWith('GRB_')) return 'GRB';
  if (name.startsWith('TCH_')) return 'TCH';
  if (name.startsWith('SMP_')) return 'SMP';
  if (name.startsWith('PVT_')) return 'PVT';
  if (name.startsWith('PP_')) return 'PP';
  return 'OTHER';
}

/** Compute catalog stats from enhanced objects */
export function computeCatalogStats(objects: ArtSceneObjectEnhanced[]): EnhancedCatalogStats {
  const byPrefix: Record<string, number> = {};
  let withAnimator = 0;
  let withGrabbable = 0;
  let withPlacePoint = 0;
  let withPivot = 0;

  for (const obj of objects) {
    byPrefix[obj.prefix] = (byPrefix[obj.prefix] ?? 0) + 1;
    if (obj.hasAnimator) withAnimator++;
    if (obj.hasGrabbable) withGrabbable++;
    if (obj.hasPlacePoint) withPlacePoint++;
    if (obj.hasPivotLimiter) withPivot++;
  }

  return { total: objects.length, byPrefix, withAnimator, withGrabbable, withPlacePoint, withPivot };
}

// ─── Naming Helpers ─────────────────────────────────────────────────────────
// All derived names flow from the art scene object name.
// MetaXRInteractableConverter keeps the art name on the wrapper,
// adds _Mesh suffix to the mesh child. Everything else follows convention.

/** Mesh child name after conversion: `ArtName_Mesh` */
export function meshChildName(artName: string): string {
  return `${artName}_Mesh`;
}

/** Tooltip object name: strip underscores + `_ToolTip` */
export function tooltipName(artName: string): string {
  return `${artName.replace(/_/g, '')}_ToolTip`;
}

/** Ghost highlight name: `Open/Close{cleanName}_GhostHighlight` */
export function ghostHighlightName(artName: string, direction: 'open' | 'close'): string {
  const clean = artName.replace(/_/g, '');
  const prefix = direction === 'open' ? 'Open' : 'Close';
  return `${prefix}${clean}_GhostHighlight`;
}

/** Place point name: `ArtName_PlacePoint` */
export function placePointName(artName: string): string {
  return `${artName}_PlacePoint`;
}
