// ─── Storyboard Parser ───────────────────────────────────────────────────────
// Structural extractor. Reads frontmatter, chapter Objects blocks, and walks
// each moment body for alias references. NO verb inference, NO template
// selection, NO fuzzy matching. The build path (via the interpreting-storyboard-
// specs skill inside the SDK session) is the single source of truth for
// semantic interpretation — this parser only produces data for pre-flight
// validation and plain-language moment previews.

// ─── Types ───────────────────────────────────────────────────────────────────

export type DeclaredType =
  | 'grabbable'
  | 'touchable'
  | 'simple'
  | 'pivot'
  | 'placepoint'
  | 'forceps'
  | 'spawnpoint';

export interface AliasDecl {
  alias: string;
  /** Scene GameObject name from `[source: X]`. Empty string for spawnpoints (scene-derived) or when missing (which is a MISSING_SOURCE error). */
  sceneSource: string;
  declaredType: DeclaredType;
  /** From `[allows: X]` — placepoint target grabbable alias */
  allows?: string;
  /** From `[at: description]` — spatial hint */
  at?: string;
  /** From `[position: x, y, z]` */
  position?: [number, number, number];
  chapterIndex: number;
  chapterName: string;
  rawLine: string;
}

export interface AliasReference {
  alias: string;
  chapterIndex: number;
  chapterName: string;
  momentIndex: number;
  momentName: string;
  rawLine: string;
}

export type ParseErrorCode =
  | 'MISSING_FRONTMATTER'
  | 'MISSING_OBJECTS_BLOCK'
  | 'UNDECLARED_ALIAS'
  | 'MISSING_SOURCE'
  | 'DUPLICATE_ALIAS'
  | 'BAD_ALLOWS_REFERENCE'
  | 'NO_CHAPTERS'
  | 'NO_MODULE_NAME';

export interface ParseError {
  severity: 'error' | 'warning';
  code: ParseErrorCode;
  message: string;
  chapterIndex?: number;
  momentIndex?: number;
  alias?: string;
  line?: string;
}

export interface ParsedMoment {
  index: number;
  name: string;
  /** Raw body lines between this moment's `###` heading and the next heading. Used by MomentFlowPreview. */
  rawLines: string[];
}

export interface ParsedChapter {
  index: number;
  name: string;
  moments: ParsedMoment[];
}

export interface StoryboardModel {
  module: string;
  project?: string;
  artScene?: string;
  devScene?: string;
  storyJson?: string;
  storyJsonMode?: string;
  chapters: ParsedChapter[];
  /** Keyed by `${chapterIndex}:${alias}` to allow per-chapter redeclaration (e.g. AllenKey3mm in chapters 0, 2, 3) */
  aliases: Map<string, AliasDecl>;
  references: AliasReference[];
  parseErrors: ParseError[];
}

// ─── Reserved section names (not chapter headings) ──────────────────────────

const SECTION_NAMES = new Set([
  'Objects',
  'Object Registry',
  'Spawn Points',
  'Spawn Point Registry',
]);

// Action lines that contribute alias references. Each entry is a line prefix
// (case-insensitive, with or without the leading `- `).
const REFERENCE_LINE_PREFIXES = [
  'Trigger:',
  'Highlight:',
  'Unhighlight:',
  'Spawn:',
  'Despawn:',
  'GuidanceArrow:',
  'Animation',
  'GrabUnlock:',
  'GrabLock:',
  'UnlockRotation:',
  'LockRotation:',
  'HMISwap:',
  'Teleport:',
  'DisableGrabFor:',
  'EnableGrabFor:',
  'CameraFade:',
];

// Lines to explicitly skip even if they contain alias-looking tokens.
// VoiceOver prose often mentions aliases narratively but they're not functional references.
const SKIP_LINE_PREFIXES = [
  'VoiceOver:',
  'VO:',
  'Voice Over:',
  'Voice-Over:',
  'Haptics:',
  'SFX:',
  'Timer:',
];

// ─── Parser ──────────────────────────────────────────────────────────────────

export function parseStoryboard(text: string): StoryboardModel {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const model: StoryboardModel = {
    module: '',
    chapters: [],
    aliases: new Map(),
    references: [],
    parseErrors: [],
  };

  // ── Phase 1: frontmatter ──
  const fmMatch = normalized.match(/^---\s*\n([\s\S]*?)\n---/);
  let bodyStartLine = 0;
  if (fmMatch) {
    const fm = fmMatch[1];
    const fmLineCount = fmMatch[0].split('\n').length;
    bodyStartLine = fmLineCount;
    const get = (key: string): string => {
      const m = fm.match(new RegExp(`^\\s*${key}\\s*:\\s*"?([^"\\n]+?)"?\\s*$`, 'm'));
      return m ? m[1].trim() : '';
    };
    if (get('module')) model.module = get('module');
    if (get('project')) model.project = get('project');
    if (get('art_scene')) model.artScene = get('art_scene');
    if (get('dev_scene')) model.devScene = get('dev_scene');
    if (get('story_json')) model.storyJson = get('story_json');
    if (get('story_json_mode')) model.storyJsonMode = get('story_json_mode');
  }

  // ── Phase 2: walk body, build chapter/moment structure + Objects blocks ──
  type Section = 'none' | 'objects' | 'spawn_points' | 'other';
  let currentChapter: ParsedChapter | null = null;
  let currentMoment: ParsedMoment | null = null;
  let currentSection: Section = 'none';

  for (let i = bodyStartLine; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) {
      // preserve blank line in current moment's rawLines for rendering
      if (currentMoment) currentMoment.rawLines.push('');
      continue;
    }

    // ── Headings ──

    // ### moment
    const momentMatch = line.match(/^###\s+(?:Step|Moment|M)?\s*(\d+)?\s*[-—.:]?\s*(.+)/i);
    if (momentMatch) {
      if (!currentChapter) {
        model.parseErrors.push({
          severity: 'warning',
          code: 'NO_CHAPTERS',
          message: `Moment "${momentMatch[2].trim()}" appears before any chapter heading.`,
          line,
        });
        continue;
      }
      currentMoment = {
        index: momentMatch[1] !== undefined ? parseInt(momentMatch[1]) : currentChapter.moments.length,
        name: momentMatch[2].trim(),
        rawLines: [],
      };
      currentChapter.moments.push(currentMoment);
      currentSection = 'none';
      continue;
    }

    // ## section or chapter (double-hash heading)
    const doubleHashMatch = line.match(/^##\s+(?!#)(.+)/);
    if (doubleHashMatch) {
      const heading = doubleHashMatch[1].trim();
      if (isReservedSection(heading)) {
        currentSection = heading.toLowerCase().startsWith('object') ? 'objects'
          : heading.toLowerCase().startsWith('spawn') ? 'spawn_points'
          : 'other';
        currentMoment = null;
        continue;
      }
      // Grouping comment INSIDE an Objects/Spawn section (e.g. "## Hand tools") — ignore it,
      // stay in the section. Without this, such lines reset the section and silently drop
      // every object/spawn line that follows.
      if ((currentSection === 'objects' || currentSection === 'spawn_points') && !looksLikeChapter(heading)) {
        continue;
      }
      // Not a reserved section → treat as a chapter heading (normalization case).
      currentChapter = makeChapter(heading, model.chapters.length);
      model.chapters.push(currentChapter);
      currentMoment = null;
      currentSection = 'none';
      continue;
    }

    // # chapter (single-hash heading). If module name not yet set and this is the first
    // heading, it's the module; otherwise it's a chapter.
    const singleHashMatch = line.match(/^#\s+(?!#)(.+)/);
    if (singleHashMatch) {
      const heading = singleHashMatch[1].trim();
      // Grouping comment INSIDE an Objects/Spawn section (e.g. "# Hand tools") — ignore it
      // rather than misreading it as a chapter (which would drop the objects under it).
      if ((currentSection === 'objects' || currentSection === 'spawn_points') && !looksLikeChapter(heading)) {
        continue;
      }
      if (!model.module && !looksLikeChapter(heading)) {
        model.module = heading;
      } else {
        currentChapter = makeChapter(heading, model.chapters.length);
        model.chapters.push(currentChapter);
        currentMoment = null;
        currentSection = 'none';
      }
      continue;
    }

    // ── Body content ──
    if (currentMoment) {
      currentMoment.rawLines.push(rawLine);
      continue;
    }

    if (currentChapter && currentSection === 'objects') {
      const decl = parseObjectDeclLine(rawLine, currentChapter.index, currentChapter.name);
      if (decl) {
        const key = aliasKey(currentChapter.index, decl.alias);
        if (model.aliases.has(key)) {
          model.parseErrors.push({
            severity: 'warning',
            code: 'DUPLICATE_ALIAS',
            message: `Alias "${decl.alias}" declared twice in chapter "${currentChapter.name}".`,
            chapterIndex: currentChapter.index,
            alias: decl.alias,
            line: rawLine,
          });
        }
        model.aliases.set(key, decl);
        // MISSING_SOURCE applies only to types that map to an existing art-scene GameObject.
        // Placepoints are created from scratch at a spatial location (via [at:] + [allows:]),
        // spawnpoints are scene-derived by convention. Neither requires [source:].
        if (!requiresSource(decl.declaredType)) {
          // No check needed
        } else if (!decl.sceneSource) {
          model.parseErrors.push({
            severity: 'error',
            code: 'MISSING_SOURCE',
            message: `Object "${decl.alias}" (${decl.declaredType}) in chapter "${currentChapter.name}" has no [source: …] annotation. Add [source: <scene name>] to the ## Objects block and re-paste.`,
            chapterIndex: currentChapter.index,
            alias: decl.alias,
            line: rawLine,
          });
        }
      }
      continue;
    }

    if (currentChapter && currentSection === 'spawn_points') {
      const sp = parseSpawnPointLine(rawLine, currentChapter.index, currentChapter.name);
      if (sp) {
        const key = aliasKey(currentChapter.index, sp.alias);
        if (!model.aliases.has(key)) model.aliases.set(key, sp);
      }
      continue;
    }
  }

  // ── Phase 3: walk each moment body for alias references ──
  // Build a fast lookup of alias names that are valid in a given chapter:
  // per-chapter aliases + cross-chapter globally merged (so AllenKey3mm declared
  // in Ch0 can be referenced in Ch2's moments if redeclared there).
  for (const ch of model.chapters) {
    const validAliases = collectAliasesForChapter(model.aliases, ch.index);
    for (const m of ch.moments) {
      for (const rawLine of m.rawLines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (!isReferenceLine(line)) continue;
        const foundAliases = extractAliasTokens(line, validAliases);
        for (const alias of foundAliases) {
          model.references.push({
            alias,
            chapterIndex: ch.index,
            chapterName: ch.name,
            momentIndex: m.index,
            momentName: m.name,
            rawLine: line,
          });
        }
      }
    }
  }

  // ── Phase 4: structural consistency checks ──
  if (!model.module) {
    model.parseErrors.push({
      severity: 'error',
      code: 'NO_MODULE_NAME',
      message: 'Storyboard is missing a module name. Add `module: "..."` to the frontmatter.',
    });
  }
  if (model.chapters.length === 0) {
    model.parseErrors.push({
      severity: 'error',
      code: 'NO_CHAPTERS',
      message: 'Storyboard contains no chapter headings. Use `# Chapter N - Name` or `## Chapter N - Name` to declare chapters.',
    });
  }

  // BAD_ALLOWS_REFERENCE: [allows: X] where X isn't a declared grabbable in the same chapter (or cross-chapter)
  for (const decl of model.aliases.values()) {
    if (decl.declaredType === 'placepoint' && decl.allows) {
      const validInChapter = collectAliasesForChapter(model.aliases, decl.chapterIndex);
      const target = validInChapter.get(decl.allows);
      if (!target) {
        model.parseErrors.push({
          severity: 'error',
          code: 'BAD_ALLOWS_REFERENCE',
          message: `Placepoint "${decl.alias}" references [allows: ${decl.allows}] which is not declared as a grabbable.`,
          chapterIndex: decl.chapterIndex,
          alias: decl.alias,
          line: decl.rawLine,
        });
      } else if (target.declaredType !== 'grabbable') {
        model.parseErrors.push({
          severity: 'warning',
          code: 'BAD_ALLOWS_REFERENCE',
          message: `Placepoint "${decl.alias}" [allows: ${decl.allows}] points at a "${target.declaredType}", expected "grabbable".`,
          chapterIndex: decl.chapterIndex,
          alias: decl.alias,
          line: decl.rawLine,
        });
      }
    }
  }

  return model;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function aliasKey(chapterIndex: number, alias: string): string {
  return `${chapterIndex}:${alias}`;
}

/** Does a declared type require a `[source: X]` annotation pointing at an art-scene GameObject? */
function requiresSource(type: DeclaredType): boolean {
  switch (type) {
    case 'placepoint':   // created from scratch at a spatial location
    case 'spawnpoint':   // scene-derived by convention
      return false;
    default:
      return true;
  }
}

function isReservedSection(heading: string): boolean {
  const norm = heading.replace(/\s+/g, ' ').trim();
  for (const name of SECTION_NAMES) if (name.toLowerCase() === norm.toLowerCase()) return true;
  return false;
}

function looksLikeChapter(heading: string): boolean {
  return /^(?:Chapter\s+\d+|\d+\s*[-—.:])/i.test(heading);
}

function makeChapter(headingText: string, fallbackIndex: number): ParsedChapter {
  // Strip "Chapter N -" or "N -" prefix to get the clean chapter name.
  const m = headingText.match(/^(?:Chapter\s+)?(\d+)?\s*[-—.:]?\s*(.+)/i);
  const index = m?.[1] !== undefined ? parseInt(m[1]) : fallbackIndex;
  const name = m?.[2]?.trim() || headingText;
  return { index, name, moments: [] };
}

function parseObjectDeclLine(rawLine: string, chapterIndex: number, chapterName: string): AliasDecl | null {
  const line = rawLine.trim();
  // `- Alias (type) [source: X] [allows: Y] [position: x,y,z] [at: description]`
  // Alias may contain spaces (e.g. "Allen key 3mm") — capture everything up to the `(type)`.
  const m = line.match(/^[-*]\s+(.+?)\s*\(\s*(grabbable|touchable|simple|pivot|placepoint|forceps)\s*\)(.*)$/i);
  if (!m) return null;
  const alias = m[1].trim();
  const declaredType = m[2].toLowerCase() as DeclaredType;
  const trailing = m[3];

  const sourceMatch = trailing.match(/\[source:\s*([^\]]+?)\s*\]/i);
  const allowsMatch = trailing.match(/\[allows:\s*([^\]]+?)\s*\]/i);
  const atMatch = trailing.match(/\[at:\s*([^\]]+?)\s*\]/i);
  const positionMatch = trailing.match(/\[position:\s*([^\]]+?)\s*\]/i);

  let position: [number, number, number] | undefined;
  if (positionMatch) {
    const parts = positionMatch[1].split(',').map(s => parseFloat(s.trim()));
    if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
      position = [parts[0], parts[1], parts[2]];
    }
  }

  return {
    alias,
    sceneSource: sourceMatch ? sourceMatch[1].trim() : '',
    declaredType,
    allows: allowsMatch ? allowsMatch[1].trim() : undefined,
    at: atMatch ? atMatch[1].trim() : undefined,
    position,
    chapterIndex,
    chapterName,
    rawLine,
  };
}

function parseSpawnPointLine(rawLine: string, chapterIndex: number, chapterName: string): AliasDecl | null {
  const line = rawLine.trim();

  // Form A (generated): `- Name (spawn point) [near: X] [at: ...]` — name may contain spaces.
  const typed = line.match(/^[-*]\s+(.+?)\s*\(\s*spawn\s*point\s*\)(.*)$/i);
  if (typed) {
    const alias = typed[1].trim();
    const trailing = typed[2];
    const nearMatch = trailing.match(/\[near:\s*([^\]]+?)\s*\]/i);
    const atMatch = trailing.match(/\[at:\s*([^\]]+?)\s*\]/i);
    return {
      alias,
      sceneSource: alias,
      declaredType: 'spawnpoint',
      at: atMatch ? atMatch[1].trim() : (nearMatch ? `near ${nearMatch[1].trim()}` : undefined),
      chapterIndex,
      chapterName,
      rawLine,
    };
  }

  // Form B (legacy): `- SpawnPointName: Description` — name may contain spaces.
  const m = line.match(/^[-*]\s+(.+?)\s*:\s*(.*)$/);
  if (!m) return null;
  return {
    alias: m[1].trim(),
    sceneSource: m[1].trim(),
    declaredType: 'spawnpoint',
    at: m[2]?.trim() || undefined,
    chapterIndex,
    chapterName,
    rawLine,
  };
}

function collectAliasesForChapter(all: Map<string, AliasDecl>, chapterIndex: number): Map<string, AliasDecl> {
  // Priority: this chapter's aliases, then a global merge (first-declared wins)
  // so cross-chapter references (e.g. shared tools) still resolve.
  const out = new Map<string, AliasDecl>();
  // First pass: this chapter wins
  for (const [key, decl] of all.entries()) {
    if (decl.chapterIndex === chapterIndex) out.set(decl.alias, decl);
  }
  // Second pass: fill in from other chapters if not already present
  for (const [key, decl] of all.entries()) {
    if (decl.chapterIndex !== chapterIndex && !out.has(decl.alias)) {
      out.set(decl.alias, decl);
    }
  }
  return out;
}

function isReferenceLine(line: string): boolean {
  // Strip leading bullet and whitespace
  const stripped = line.replace(/^[-*]\s*/, '');
  // Skip explicitly-ignored line types
  for (const prefix of SKIP_LINE_PREFIXES) {
    if (stripped.toLowerCase().startsWith(prefix.toLowerCase())) return false;
  }
  for (const prefix of REFERENCE_LINE_PREFIXES) {
    if (stripped.toLowerCase().startsWith(prefix.toLowerCase())) return true;
  }
  return false;
}

function extractAliasTokens(line: string, validAliases: Map<string, AliasDecl>): string[] {
  // Single-word aliases (PascalCase, the canonical form) → exact word-token match.
  // Multi-word aliases (e.g. "Allen key 3mm") → case-insensitive phrase substring match.
  const tokenSet = new Set(line.match(/[A-Za-z_][\w]*/g) || []);
  const lower = line.toLowerCase();
  const found: string[] = [];
  for (const alias of validAliases.keys()) {
    const matched = /\s/.test(alias)
      ? lower.includes(alias.toLowerCase())
      : tokenSet.has(alias);
    if (matched) found.push(alias);
  }
  // Drop an alias that is wholly contained in another matched alias on this line
  // (e.g. "Front cover" when "Front cover screw top left" also matched) to avoid
  // counting the shorter name as a separate reference.
  return found.filter(a => !found.some(b => b !== a && b.toLowerCase().includes(a.toLowerCase())));
}

// ─── Convenience selectors (used by validator and preview) ──────────────────

export function aliasesForChapter(model: StoryboardModel, chapterIndex: number): AliasDecl[] {
  return Array.from(model.aliases.values()).filter(d => d.chapterIndex === chapterIndex);
}

export function referencesForMoment(
  model: StoryboardModel,
  chapterIndex: number,
  momentIndex: number
): AliasReference[] {
  return model.references.filter(r => r.chapterIndex === chapterIndex && r.momentIndex === momentIndex);
}

export function getReferencingMoments(model: StoryboardModel, alias: string): AliasReference[] {
  return model.references.filter(r => r.alias === alias);
}

/** All unique scene source names referenced by the storyboard's aliases (skips empty + non-source types). */
export function getUsedSceneSources(model: StoryboardModel): Set<string> {
  const out = new Set<string>();
  for (const decl of model.aliases.values()) {
    if (!requiresSource(decl.declaredType)) continue;
    if (decl.sceneSource) out.add(decl.sceneSource);
  }
  return out;
}

// ─── Source upsert (used by the catalog source picker) ───────────────────────

/**
 * Upsert `[source: sceneName]` onto the `## Objects` declaration line for `alias`
 * in the chapter at `chapterIndex`, returning the new storyboard text. If an empty
 * `sceneName` is passed, any existing `[source: …]` on that line is removed (lets
 * the picker "unbind" a source). Returns the text unchanged if the declaration
 * can't be located.
 *
 * The storyboard text stays the single source of truth — the build re-parses it —
 * so binding sources via the picker just rewrites these lines in place. Chapter
 * tracking mirrors parseStoryboard()'s Phase-2 heading walk exactly so the
 * computed chapterIndex aligns with AliasDecl.chapterIndex.
 */
export function setSourceForAlias(
  text: string,
  chapterIndex: number,
  alias: string,
  sceneName: string,
): string {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  // Skip the frontmatter block so its `---` / keys aren't mistaken for headings.
  const fmMatch = normalized.match(/^---\s*\n([\s\S]*?)\n---/);
  const bodyStart = fmMatch ? fmMatch[0].split('\n').length : 0;
  let moduleSet = !!(fmMatch && /^\s*module\s*:/m.test(fmMatch[1]));

  let curChapterIndex = -1;
  let chapterCount = 0;
  let inObjects = false;

  for (let i = bodyStart; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) continue;

    if (/^###\s+/.test(line)) { inObjects = false; continue; }

    const doubleHash = line.match(/^##\s+(?!#)(.+)/);
    if (doubleHash) {
      const heading = doubleHash[1].trim();
      if (isReservedSection(heading)) {
        inObjects = heading.toLowerCase().startsWith('object');
      } else if (inObjects && !looksLikeChapter(heading)) {
        // grouping comment inside Objects — ignore (mirrors parseStoryboard)
      } else {
        curChapterIndex = makeChapter(heading, chapterCount).index;
        chapterCount++;
        inObjects = false;
      }
      continue;
    }

    const singleHash = line.match(/^#\s+(?!#)(.+)/);
    if (singleHash) {
      const heading = singleHash[1].trim();
      if (inObjects && !looksLikeChapter(heading)) {
        // grouping comment inside Objects (e.g. "# Hand tools") — ignore, stay in section
        continue;
      }
      if (!moduleSet && !looksLikeChapter(heading)) {
        moduleSet = true; // first bare heading is the module name, not a chapter
      } else {
        curChapterIndex = makeChapter(heading, chapterCount).index;
        chapterCount++;
      }
      inObjects = false;
      continue;
    }

    if (inObjects && curChapterIndex === chapterIndex) {
      const decl = parseObjectDeclLine(raw, curChapterIndex, '');
      if (decl && decl.alias === alias) {
        lines[i] = upsertSourceModifier(raw, sceneName);
        return lines.join('\n');
      }
    }
  }

  return normalized; // declaration not found → unchanged
}

/** Insert/replace/remove the `[source: …]` modifier on a single object-decl line, preserving indentation and other modifiers. */
function upsertSourceModifier(rawLine: string, sceneName: string): string {
  const trimmedEnd = (s: string) => s.replace(/\s+$/, '');

  // Empty sceneName → remove an existing [source: …] (and tidy double spaces).
  if (!sceneName) {
    return trimmedEnd(rawLine.replace(/\s*\[source:\s*[^\]]*\]/i, '')).replace(/[ \t]{2,}/g, ' ');
  }

  const src = `[source: ${sceneName}]`;
  if (/\[source:\s*[^\]]*\]/i.test(rawLine)) {
    return rawLine.replace(/\[source:\s*[^\]]*\]/i, src);
  }

  // Insert right after the `(type)` group, before any other modifiers.
  // Name may contain spaces, so capture up to the first `(...)` group non-greedily.
  const m = rawLine.match(/^(\s*[-*]\s+.+?\s*\([^)]*\))(.*)$/);
  if (m) {
    return trimmedEnd(`${m[1]} ${src}${m[2]}`);
  }
  return `${trimmedEnd(rawLine)} ${src}`;
}
