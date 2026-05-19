// ─── Storyboard Validator ────────────────────────────────────────────────────
// Pre-build validation for a parsed StoryboardModel.
// Catches typos, missing [source:] annotations, undeclared aliases, and
// source names that don't exist in the scanned scene catalog — BEFORE spending
// 10+ minutes on an actual build.

import type { ArtSceneObjectEnhanced, EnhancedArtSceneCatalog } from './art-scene-catalog';
import type { StoryboardModel, AliasDecl, ParseError } from './storyboard-parser';
import { findBestCatalogMatch } from './catalog-matcher';

// ─── Types ──────────────────────────────────────────────────────────────────

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  severity: ValidationSeverity;
  code: string;
  message: string;
  /** Storyboard alias the issue is about, when applicable. */
  alias?: string;
  /** "Did you mean X?" suggestion from fuzzy-matching. */
  suggestion?: string;
  chapterIndex?: number;
  momentIndex?: number;
  /** The raw line from the storyboard that triggered the issue. */
  line?: string;
}

export interface ValidationReport {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  info: ValidationIssue[];
  checkedAt: string;
}

// ─── Main entry point ───────────────────────────────────────────────────────

export function validateStoryboard(
  model: StoryboardModel,
  catalog: EnhancedArtSceneCatalog | null,
): ValidationReport {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const info: ValidationIssue[] = [];

  // ── Promote ParseErrors from the model ──
  for (const pe of model.parseErrors) {
    const issue = parseErrorToIssue(pe);
    if (issue.severity === 'error') errors.push(issue);
    else if (issue.severity === 'warning') warnings.push(issue);
    else info.push(issue);
  }

  // ── Cross-check every [source:] against the scene catalog ──
  if (catalog) {
    const catalogNames = new Set(catalog.objects.map(o => o.name));
    for (const decl of model.aliases.values()) {
      if (decl.declaredType === 'spawnpoint' || decl.declaredType === 'placepoint') continue;
      if (!decl.sceneSource) continue; // already reported as MISSING_SOURCE in phase 1

      if (catalogNames.has(decl.sceneSource)) continue; // exact match, good

      // No match → find closest suggestion
      const best = findBestCatalogMatch(decl.sceneSource, catalog, 0.3);
      errors.push({
        severity: 'error',
        code: 'SOURCE_NOT_IN_SCENE',
        message: `Scene object "${decl.sceneSource}" (alias ${decl.alias}) not found in the art scene catalog.`,
        alias: decl.alias,
        chapterIndex: decl.chapterIndex,
        suggestion: best && best.score > 0.4 ? `Did you mean "${best.name}"?` : undefined,
        line: decl.rawLine,
      });
    }
  } else {
    info.push({
      severity: 'info',
      code: 'CATALOG_NOT_SCANNED',
      message: 'Scene catalog not scanned — [source: …] values cannot be validated against the scene. Click "Scan Scene" to enable full validation.',
    });
  }

  // ── Warn on aliases declared but never referenced in any moment ──
  const referencedAliases = new Set(model.references.map(r => r.alias));
  for (const decl of model.aliases.values()) {
    if (decl.declaredType === 'spawnpoint' || decl.declaredType === 'placepoint') continue;
    if (referencedAliases.has(decl.alias)) continue;
    warnings.push({
      severity: 'warning',
      code: 'UNREFERENCED_ALIAS',
      message: `Alias "${decl.alias}" is declared in chapter "${decl.chapterName}" but never referenced by any moment.`,
      alias: decl.alias,
      chapterIndex: decl.chapterIndex,
      line: decl.rawLine,
    });
  }

  // ── Summary info ──
  const sourceRequiringAliases = Array.from(model.aliases.values())
    .filter(d => d.declaredType !== 'spawnpoint' && d.declaredType !== 'placepoint');
  const prefixedCatalogCount = catalog
    ? catalog.objects.filter(o => isVrsePrefixed(o.name)).length
    : 0;
  const usedSources = new Set(sourceRequiringAliases.map(d => d.sceneSource).filter(Boolean));
  const sceneOnlyCount = catalog
    ? catalog.objects.filter(o => isVrsePrefixed(o.name) && !usedSources.has(o.name)).length
    : 0;

  info.push({
    severity: 'info',
    code: 'SUMMARY',
    message:
      `${sourceRequiringAliases.length} aliases declared, ` +
      `${model.references.length} references across ${model.chapters.length} chapters` +
      (catalog ? `, ${prefixedCatalogCount} VRse-prefixed catalog objects (${sceneOnlyCount} scene-only)` : ''),
  });

  return {
    errors,
    warnings,
    info,
    checkedAt: new Date().toISOString(),
  };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function parseErrorToIssue(pe: ParseError): ValidationIssue {
  return {
    severity: pe.severity === 'error' ? 'error' : 'warning',
    code: pe.code,
    message: pe.message,
    alias: pe.alias,
    chapterIndex: pe.chapterIndex,
    momentIndex: pe.momentIndex,
    line: pe.line,
  };
}

const VRSE_PREFIXES = ['GRB_', 'TCH_', 'SMP_', 'PVT_', 'PP_'];

function isVrsePrefixed(name: string): boolean {
  return VRSE_PREFIXES.some(p => name.startsWith(p));
}

// ─── Back-compat helper used by the wizard ──────────────────────────────────

/**
 * Convenience: a report is "valid for build" iff it has no errors.
 * Warnings and info are non-blocking.
 */
export function reportBlocksBuild(report: ValidationReport): boolean {
  return report.errors.length > 0;
}
