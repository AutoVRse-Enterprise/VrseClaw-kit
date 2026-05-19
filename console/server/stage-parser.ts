// ─── Pipeline stages (in order) ───────────────────────────────────────────────

export const ALL_STAGES = [
  'preflight',    // 0 – scene/source-object readiness checks
  'parse-spec',   // 1 – reading storyboard / YAML spec
  'scene-setup',  // 2 – adding GameObjects to scene
  'conversion',   // 3 – attaching VRse scripts / converting prefabs
  'placement',    // 4 – reparenting into hierarchy
  'id-harvest',   // 5 – reading QueryObject instance IDs
  'story-json',   // 6 – writing Story JSON chapters/moments
  'validation',   // 7 – running validation checks
  'save',         // 8 – saving scene to disk
] as const;

export type Stage = (typeof ALL_STAGES)[number];
export type StageState = 'pending' | 'active' | 'done' | 'error';
export type StageMap = Record<Stage, StageState>;

export function makeInitialStageMap(): StageMap {
  return Object.fromEntries(
    ALL_STAGES.map((s) => [s, 'pending' as StageState])
  ) as StageMap;
}

export function stageIndex(s: Stage): number {
  return ALL_STAGES.indexOf(s);
}

// ─── Tool → Stage mapping ─────────────────────────────────────────────────────
// Only UNAMBIGUOUS tools are listed here.
// Ambiguous tools (Read, Bash, get_hierarchy, find_gameobjects) fire in every
// stage and are deliberately excluded to prevent false regressions.

const TOOL_STAGE_MAP: [RegExp, Stage][] = [
  // scene-setup
  [/^(add_gameobject|create_scene|instantiate_prefab|create_prefab|duplicate_gameobject)$/, 'scene-setup'],

  // conversion
  [/^attach_script$/, 'conversion'],

  // placement
  [/^(set_transform|set_rect_transform|move_gameobject|rename_gameobject)$/, 'placement'],

  // id-harvest — get_components fires constantly (PP verify, component checks) so excluded;
  // only explicit ID tools are safe to map here
  [/^(inspect_runtime|monitor_properties)$/, 'id-harvest'],

  // validation
  [/^(run_tests|get_test_report|assert_node_state|assert_screen_text)$/, 'validation'],

  // save_scene is called throughout the entire pipeline (after every conversion, after PP sync,
  // after ID harvest) so it CANNOT be mapped here — only the final save at Step 8 should
  // trigger this stage, detected via text inference ("Step 8" / "◈ save" / "final save").
];

/**
 * Infer stage from tool name alone (no input context).
 * Strips MCP prefix: "mcp__unity-mcp-pro__add_gameobject" → "add_gameobject"
 */
export function inferStageFromTool(toolName: string): Stage | undefined {
  const normalized = toolName.includes('__')
    ? (toolName.split('__').pop() ?? toolName)
    : toolName;

  for (const [pattern, stage] of TOOL_STAGE_MAP) {
    if (pattern.test(normalized)) return stage;
  }
  return undefined;
}

/**
 * Infer stage from tool name + input object.
 * Extends inferStageFromTool with input-aware rules for Write, Edit,
 * execute_menu_item, and call_method.
 */
export function inferStageFromToolWithInput(
  toolName: string,
  input: Record<string, unknown>
): Stage | undefined {
  const normalized = toolName.includes('__')
    ? (toolName.split('__').pop() ?? toolName)
    : toolName;

  // execute_menu_item — inspect the menu path
  // NOTE: Unity MCP Pro uses "menu_path" as the parameter name (not menuItem/item/path)
  if (normalized === 'execute_menu_item') {
    const path = String(input.menu_path ?? input.menuItem ?? input.item ?? input.path ?? '').toLowerCase();
    if (
      path.includes('tempvrseconverter') ||
      path.includes('vrsetemp') ||          // VRseTemp/DupSetup_*, VRseTemp/DupTouchable_*, etc.
      path.includes('vrsebuilder') ||
      path.includes('grabbable') ||
      path.includes('touchable') ||
      path.includes('interactable') ||
      path.includes('convert') ||
      path.includes('dupsetup') ||          // VRseTemp/DupSetup_ObjectName
      path.includes('duptouchable') ||      // VRseTemp/DupTouchable_ObjectName
      path.includes('dupfromscene') ||      // VRseTemp/DupFromScene_ObjectName
      path.includes('duplicateandsetup') ||
      path.includes('duplicatefromscene')
    ) {
      return 'conversion';
    }
    if (
      path.includes('sync pp') ||           // VRseTemp/Sync PP Transforms → id-harvest adjacent
      path.includes('log module goq') ||    // VRseTemp/Log Module GOQ IDs
      path.includes('goq id')
    ) {
      return 'id-harvest';
    }
    if (path.includes('3d object') || path.includes('gameobject/create')) {
      return 'scene-setup';
    }
    return undefined;
  }

  // Write / Edit — inspect the file path
  if (normalized === 'Write' || normalized === 'Edit') {
    const filePath = String(
      input.file_path ?? input.path ?? input.filePath ?? ''
    ).toLowerCase();

    // Story JSON files
    if (
      filePath.endsWith('.json') &&
      (filePath.includes('story') ||
        filePath.includes('chapter') ||
        filePath.includes('module') ||
        filePath.includes('storyboards') ||
        filePath.includes('stuprojects') ||
        filePath.includes('studioprojects') ||
        filePath.includes('training'))
    ) {
      return 'story-json';
    }

    // C# editor scripts → conversion work
    if (filePath.endsWith('.cs') && filePath.includes('editor')) {
      return 'conversion';
    }

    return undefined;
  }

  // call_method — look for ID-related method names
  if (normalized === 'call_method') {
    const method = String(input.method ?? input.methodName ?? '').toLowerCase();
    if (method.includes('getinstanceid') || method.includes('instanceid')) {
      return 'id-harvest';
    }
  }

  return inferStageFromTool(toolName);
}

// ─── Text → Stage mapping ─────────────────────────────────────────────────────

interface TextRule {
  pattern: RegExp;
  stage: Stage;
  weight: number; // 3=explicit marker, 2=phrase, 1=keyword fallback
}

const TEXT_RULES: TextRule[] = [
  // ── Explicit step numbers (weight 3) ─────────────────────────────────────
  { pattern: /\bstep\s*0\b/i,  stage: 'preflight',   weight: 3 },
  { pattern: /\bstep\s*1\b/i,  stage: 'parse-spec',  weight: 3 },
  { pattern: /\bstep\s*2\b/i,  stage: 'scene-setup', weight: 3 },
  { pattern: /\bstep\s*3\b/i,  stage: 'conversion',  weight: 3 },
  { pattern: /\bstep\s*4\b/i,  stage: 'placement',   weight: 3 },
  { pattern: /\bstep\s*5\b/i,  stage: 'id-harvest',  weight: 3 },
  { pattern: /\bstep\s*6\b/i,  stage: 'story-json',  weight: 3 },
  { pattern: /\bstep\s*7\b/i,  stage: 'validation',  weight: 3 },
  { pattern: /\bstep\s*8\b/i,  stage: 'save',        weight: 3 },

  // ── Pipeline ◈ section markers (weight 3) ────────────────────────────────
  { pattern: /◈.*pre[\s-]?flight/i,                       stage: 'preflight',   weight: 3 },
  { pattern: /◈.*(parse|spec|storyboard)/i,                stage: 'parse-spec',  weight: 3 },
  { pattern: /◈.*(scene[\s-]?setup|creat.*object)/i,       stage: 'scene-setup', weight: 3 },
  { pattern: /◈.*conver/i,                                 stage: 'conversion',  weight: 3 },
  { pattern: /◈.*(place|reparent|hierarch)/i,              stage: 'placement',   weight: 3 },
  { pattern: /◈.*(id[\s-]?harvest|id[\s-]?map)/i,          stage: 'id-harvest',  weight: 3 },
  { pattern: /◈.*(story[\s-]?json|json|chapter)/i,         stage: 'story-json',  weight: 3 },
  { pattern: /◈.*validat/i,                                stage: 'validation',  weight: 3 },
  { pattern: /◈.*save/i,                                   stage: 'save',        weight: 3 },

  // ── Feature-flag markers from vrse-module-pipeline skill (weight 3) ───────
  { pattern: /\bF1:/,   stage: 'preflight',  weight: 3 },
  { pattern: /\bF2:/,   stage: 'id-harvest', weight: 3 },
  { pattern: /\bF3:/,   stage: 'story-json', weight: 3 },
  { pattern: /\bF4:/,   stage: 'story-json', weight: 3 },
  { pattern: /\bF5:/,   stage: 'conversion', weight: 3 },
  { pattern: /\bF6:/,   stage: 'validation', weight: 3 },
  { pattern: /pre[\s-]?flight check|source.*object.*exist/i, stage: 'preflight',  weight: 3 },
  { pattern: /ID_MAP reconcil|building.*ID_MAP/i,            stage: 'id-harvest', weight: 3 },
  { pattern: /TempVRseConverter/,                            stage: 'conversion', weight: 3 },

  // ── Descriptive phrases (weight 2) ───────────────────────────────────────
  { pattern: /pre[\s-]?flight|checking.*scene|verif.*source/i,                    stage: 'preflight',   weight: 2 },
  { pattern: /reading.*storyboard|parsing.*spec|interpreting.*storyboard|reading.*yaml/i, stage: 'parse-spec', weight: 2 },
  { pattern: /scene.*setup|creating.*object|adding.*object|setting.*up.*scene/i,  stage: 'scene-setup', weight: 2 },
  { pattern: /convert.*vrse|vrse.*convert|DuplicateAndSetup|attach.*vrse|Grabbable|Touchable/, stage: 'conversion', weight: 2 },
  { pattern: /reparent|placing.*under|moving.*to.*hierarchy|hierarchy.*organis/i, stage: 'placement',   weight: 2 },
  { pattern: /harvest.*id|id.*harvest|GetInstanceID|collecting.*id/i,             stage: 'id-harvest',  weight: 2 },
  { pattern: /writing.*story.*json|generating.*story.*json|chapter.*moment|TrainingStory\.json/i, stage: 'story-json', weight: 2 },
  { pattern: /running.*validat|validat.*module|checking.*json|verify.*spawn/i,    stage: 'validation',  weight: 2 },
  { pattern: /saving.*scene|scene.*saved/i,                                       stage: 'save',        weight: 2 },

  // ── Keyword fallbacks (weight 1) ─────────────────────────────────────────
  { pattern: /pre[\s-]?flight/i,           stage: 'preflight',   weight: 1 },
  { pattern: /storyboard|spec.*file/i,     stage: 'parse-spec',  weight: 1 },
  { pattern: /scene.*object/i,             stage: 'scene-setup', weight: 1 },
  { pattern: /\bconver[st]\b/i,            stage: 'conversion',  weight: 1 },
  { pattern: /\bplacement\b|\breparent\b/i, stage: 'placement',  weight: 1 },
  { pattern: /instance.*id|\bid.*map\b/i,  stage: 'id-harvest',  weight: 1 },
  { pattern: /TrainingStory\.json|json.*chapter/i, stage: 'story-json',  weight: 1 },
  { pattern: /\bvalidat/i,                 stage: 'validation',  weight: 1 },
  { pattern: /save.*scene/i,               stage: 'save',        weight: 1 },
];

/**
 * Infer stage from free-form assistant text.
 * Returns the highest-weight match, or undefined if below minWeight.
 */
export function inferStageFromText(
  text: string,
  minWeight = 1
): Stage | undefined {
  let bestStage: Stage | undefined;
  let bestWeight = 0;

  for (const rule of TEXT_RULES) {
    if (rule.weight >= minWeight && rule.pattern.test(text)) {
      if (rule.weight > bestWeight) {
        bestWeight = rule.weight;
        bestStage = rule.stage;
      }
    }
  }

  return bestStage;
}

// ─── Stage map helpers ────────────────────────────────────────────────────────

/**
 * Advance the stage map to newStage.
 * Rules:
 *   - Never regresses — if newStage index ≤ current highest done/active index, no-op
 *   - Marks all stages before newStage as 'done'
 *   - Marks newStage as 'active'
 *   - Leaves later stages as 'pending'
 */
export function advanceStageMap(
  current: StageMap,
  newStage: Stage
): { map: StageMap; changed: boolean } {
  const newIdx = stageIndex(newStage);

  // Find the highest index that is active or done
  let highestReached = -1;
  for (let i = 0; i < ALL_STAGES.length; i++) {
    const state = current[ALL_STAGES[i]];
    if (state === 'active' || state === 'done') {
      highestReached = i;
    }
  }

  // No regression and no re-activating already-done stages
  if (newIdx <= highestReached) {
    return { map: current, changed: false };
  }

  const updated = { ...current };
  for (let i = 0; i < ALL_STAGES.length; i++) {
    const s = ALL_STAGES[i];
    if (i < newIdx) {
      if (updated[s] === 'pending' || updated[s] === 'active') updated[s] = 'done';
    } else if (i === newIdx) {
      updated[s] = 'active';
    }
    // i > newIdx: leave as-is
  }

  return { map: updated, changed: true };
}

/**
 * Mark all active stages as done/error (call on build completion or failure).
 */
export function finalizeStageMap(current: StageMap, success: boolean): StageMap {
  const updated = { ...current };
  for (const s of ALL_STAGES) {
    if (updated[s] === 'active') {
      updated[s] = success ? 'done' : 'error';
    }
  }
  return updated;
}

/**
 * Extract artifact file path from a tool call if it writes a file.
 * Returns null if the tool doesn't write a file.
 */
export function extractArtifactPath(
  toolName: string,
  input: Record<string, unknown>
): string | null {
  const normalized = toolName.includes('__')
    ? (toolName.split('__').pop() ?? toolName)
    : toolName;

  if (normalized === 'Write' || normalized === 'Edit') {
    const p = String(input.file_path ?? input.path ?? input.filePath ?? '');
    return p || null;
  }

  return null;
}
