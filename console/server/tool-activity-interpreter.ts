/**
 * Tool Activity Interpreter
 * Translates Claude MCP tool calls + results into human-readable ActivityItems
 * for the Visual Activity Feed on the live build page.
 *
 * Pure functions — no side effects, no imports from build-manager.
 */

import { v4 as uuidv4 } from 'uuid';
import type { ActivityItem, ActivityCategory } from '../lib/types';

// ── Helpers ────────────────────────────────────────────────────────────────────

function item(
  category: ActivityCategory,
  title: string,
  opts: Partial<Omit<ActivityItem, 'id' | 'category' | 'title' | 'timestamp'>> = {}
): ActivityItem {
  return {
    id: uuidv4(),
    category,
    title,
    timestamp: Date.now(),
    ...opts,
  };
}

function basename(p: unknown): string {
  if (typeof p !== 'string') return String(p ?? '');
  return p.split(/[/\\]/).pop() ?? p;
}

function shortPath(p: unknown): string {
  if (typeof p !== 'string') return String(p ?? '');
  // Truncate very long paths to keep cards readable
  if (p.length > 60) return '…' + p.slice(-57);
  return p;
}

// ── Image extraction from MCP content blocks ──────────────────────────────────

/**
 * MCP tool results may return images as structured content arrays:
 * [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: '...' } }]
 * OR as a plain base64 string (some MCP implementations).
 */
export function extractImageFromContent(content: unknown): string | null {
  if (typeof content === 'string') {
    // Check if it looks like a raw base64 image (no JSON wrapping)
    if (content.length > 1000 && !content.startsWith('{') && !content.startsWith('[')) {
      return content;
    }
    return null;
  }

  if (Array.isArray(content)) {
    for (const block of content as Record<string, unknown>[]) {
      if (block.type === 'image') {
        // Anthropic SDK format: { type: 'image', source: { type: 'base64', data: '...' } }
        const source = block.source as Record<string, unknown> | undefined;
        if (source?.type === 'base64' && typeof source.data === 'string') {
          return source.data;
        }
        // Alternative: direct data field
        if (typeof block.data === 'string') return block.data;
      }
    }
  }

  return null;
}

/**
 * Extract text content from MCP content blocks.
 */
function extractTextFromContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    for (const block of content as Record<string, unknown>[]) {
      if (block.type === 'text' && typeof block.text === 'string') {
        return block.text;
      }
    }
  }
  return '';
}

// ── Tool name normalization ───────────────────────────────────────────────────
//
// VrseBuilder MCP renamed the unity-mcp-pro tools with a `unity_` prefix. Map the
// new names back to the legacy labels this interpreter already understands so the
// activity feed keeps rendering cards post-migration. Unknown names pass through
// unchanged (legacy bare names still match directly).
const TOOL_NAME_ALIASES: Record<string, string> = {
  unity_gameobject_create: 'add_gameobject',
  unity_gameobject_duplicate: 'duplicate_gameobject',
  unity_gameobject_reparent: 'move_gameobject',
  unity_gameobject_set_transform: 'set_transform',
  unity_gameobject_delete: 'delete_gameobject',
  unity_component_add: 'add_component',
  unity_execute_menu_item: 'execute_menu_item',
  unity_scene_save: 'save_scene',
  unity_scene_open: 'open_scene',
  unity_search_all_loaded_scenes: 'find_gameobjects',
  unity_gameobject_components: 'get_components',
  unity_get_compilation_errors: 'get_compilation_errors',
  unity_screenshot_inline: 'get_editor_screenshot',
};

/** Strip the MCP server prefix and resolve VrseBuilder MCP aliases to legacy names. */
function normalizeToolName(toolName: string): string {
  const stripped = toolName.replace(/^mcp__[^_]+__/, '').replace(/^mcp__[^_]+_/, '');
  return TOOL_NAME_ALIASES[stripped] ?? stripped;
}

// ── Tool call → activity (fires immediately, before result) ───────────────────

export function interpretToolCall(
  toolName: string,
  toolInput: Record<string, unknown>
): ActivityItem | null {
  // Resolve "mcp__unity-mcp-pro__unity_scene_open" → "open_scene" (alias-aware).
  const name = normalizeToolName(toolName);

  switch (name) {
    // ── Object creation ──
    case 'add_gameobject': {
      const objName = String(toolInput.name ?? toolInput.objectName ?? 'Object');
      const parent  = toolInput.parent_path ?? toolInput.parentPath ?? toolInput.parent;
      return item('object-op', `Creating "${objName}"`, {
        detail: parent ? `Under: ${shortPath(parent)}` : undefined,
        toolName: name,
        metadata: { op: 'create' },
      });
    }

    case 'duplicate_gameobject': {
      const src = toolInput.sourcePath ?? toolInput.path ?? toolInput.name;
      const newName = toolInput.newName ?? toolInput.name;
      return item('object-op', `Duplicated "${basename(src)}"`, {
        detail: newName ? `New name: ${String(newName)}` : undefined,
        toolName: name,
        metadata: { op: 'duplicate' },
      });
    }

    // ── Object manipulation ──
    case 'move_gameobject': {
      const obj    = toolInput.objectPath ?? toolInput.path ?? toolInput.name;
      const parent = toolInput.newParentPath ?? toolInput.parentPath ?? toolInput.newParent;
      return item('object-op', `Moved "${basename(obj)}"`, {
        detail: parent ? `→ ${shortPath(parent)}` : undefined,
        toolName: name,
        metadata: { op: 'move' },
      });
    }

    case 'set_transform': {
      const obj = toolInput.objectPath ?? toolInput.path ?? toolInput.name;
      const pos = toolInput.position ?? toolInput.localPosition;
      return item('object-op', `Positioned "${basename(obj)}"`, {
        detail: pos ? `Pos: ${String(pos)}` : undefined,
        toolName: name,
        metadata: { op: 'transform' },
      });
    }

    case 'rename_gameobject': {
      const obj     = toolInput.objectPath ?? toolInput.path;
      const newName = toolInput.newName ?? toolInput.name;
      return item('object-op', `Renamed → "${String(newName)}"`, {
        detail: obj ? `Was: ${shortPath(obj)}` : undefined,
        toolName: name,
        metadata: { op: 'rename' },
      });
    }

    case 'delete_gameobject': {
      const obj = toolInput.objectPath ?? toolInput.path ?? toolInput.name;
      return item('object-op', `Deleted "${basename(obj)}"`, {
        toolName: name,
        metadata: { op: 'delete' },
      });
    }

    case 'select_gameobject': {
      const obj = toolInput.objectPath ?? toolInput.path ?? toolInput.name;
      return item('object-op', `Selected "${basename(obj)}"`, {
        toolName: name,
        metadata: { op: 'select' },
      });
    }

    // ── Component / script operations ──
    case 'attach_script': {
      const script = toolInput.script_name ?? toolInput.scriptName ?? toolInput.script ?? toolInput.scriptPath;
      const target = toolInput.object_path ?? toolInput.objectPath ?? toolInput.path ?? toolInput.target;
      return item('object-op', `Attached "${basename(script)}"`, {
        detail: target ? `To: ${basename(target)}` : undefined,
        toolName: name,
        metadata: { op: 'attach-script' },
      });
    }

    case 'add_component': {
      const comp   = toolInput.component_type ?? toolInput.componentType ?? toolInput.component ?? toolInput.type;
      const target = toolInput.object_path ?? toolInput.objectPath ?? toolInput.path ?? toolInput.target;
      return item('object-op', `Added component "${String(comp)}"`, {
        detail: target ? `To: ${basename(target)}` : undefined,
        toolName: name,
        metadata: { op: 'add-component' },
      });
    }

    case 'update_component': {
      const comp   = toolInput.componentType ?? toolInput.component;
      const target = toolInput.objectPath ?? toolInput.path;
      return item('object-op', `Updated "${String(comp)}"`, {
        detail: target ? `On: ${basename(target)}` : undefined,
        toolName: name,
        metadata: { op: 'update-component' },
      });
    }

    // ── Menu / VRse conversion ──
    case 'execute_menu_item': {
      // MCP param is snake_case "menu_path" — check both forms
      const menuPath = String(toolInput.menu_path ?? toolInput.menuPath ?? toolInput.menu ?? toolInput.item ?? '');

      // VRse-specific conversion patterns
      const dupSetup = menuPath.match(/^VRseTemp\/DupSetup_(.+)$/);
      if (dupSetup) {
        return item('object-op', `Converting "${dupSetup[1]}" to Grabbable`, {
          detail: 'VRse Grabbable + Rigidbody stack',
          toolName: name,
          metadata: { op: 'vrse-convert', menuPath },
        });
      }

      const dupTouchable = menuPath.match(/^VRseTemp\/DupTouchable_(.+)$/);
      if (dupTouchable) {
        return item('object-op', `Converting "${dupTouchable[1]}" to Touchable`, {
          detail: 'VRse Touchable setup',
          toolName: name,
          metadata: { op: 'vrse-convert', menuPath },
        });
      }

      const dupFromScene = menuPath.match(/^VRseTemp\/DupFromScene_(.+)$/);
      if (dupFromScene) {
        return item('object-op', `Duplicating "${dupFromScene[1]}" from Art Scene`, {
          toolName: name,
          metadata: { op: 'vrse-dup', menuPath },
        });
      }

      const logIDs = menuPath.match(/^VRseTemp\/Log Module GOQ IDs$/);
      if (logIDs) {
        return item('object-op', 'Harvesting GameObject Query IDs', {
          toolName: name,
          metadata: { op: 'id-harvest', menuPath },
        });
      }

      const primitive = menuPath.match(/^GameObject\/3D Object\/(.+)$/);
      if (primitive) {
        return item('object-op', `Creating ${primitive[1]} Primitive`, {
          toolName: name,
          metadata: { op: 'create-primitive', menuPath },
        });
      }

      const goqSetup = menuPath.match(/^VRseTemp\/(.+)$/);
      if (goqSetup) {
        return item('object-op', `VRse: ${goqSetup[1].replace(/_/g, ' ')}`, {
          toolName: name,
          metadata: { op: 'vrse-menu', menuPath },
        });
      }

      // Generic fallback
      return item('object-op', `Menu: ${menuPath.split('/').pop() ?? menuPath}`, {
        detail: menuPath,
        toolName: name,
        metadata: { op: 'menu', menuPath },
      });
    }

    // ── File / script operations ──
    case 'create_script': {
      const path = toolInput.path ?? toolInput.filePath ?? toolInput.scriptPath;
      return item('file-op', `Created ${basename(path)}`, {
        detail: shortPath(path),
        toolName: name,
        metadata: { op: 'create', path },
      });
    }

    case 'edit_script': {
      const path = toolInput.path ?? toolInput.filePath ?? toolInput.scriptPath;
      return item('file-op', `Edited ${basename(path)}`, {
        detail: shortPath(path),
        toolName: name,
        metadata: { op: 'edit', path },
      });
    }

    case 'save_scene': {
      const path = toolInput.scenePath ?? toolInput.path;
      return item('file-op', 'Scene Saved', {
        detail: path ? shortPath(path) : undefined,
        toolName: name,
        metadata: { op: 'save-scene' },
      });
    }

    case 'open_scene': {
      const path = toolInput.scene_path ?? toolInput.scenePath ?? toolInput.path;
      return item('file-op', `Opened Scene`, {
        detail: path ? shortPath(path) : undefined,
        toolName: name,
        metadata: { op: 'open-scene' },
      });
    }

    case 'refresh_asset_db':
      return item('file-op', 'Refreshing Asset Database', {
        toolName: name,
        metadata: { op: 'refresh-assets' },
      });

    // ── SDK built-in file/skill tools (matter for storyboard generation, where there
    //    are no Unity ops — otherwise the activity feed would sit empty all session) ──
    case 'Write': {
      const path = toolInput.file_path ?? toolInput.path ?? toolInput.filePath;
      return item('file-op', `Wrote ${basename(path)}`, {
        detail: shortPath(path),
        toolName: name,
        metadata: { op: 'write', path },
      });
    }

    case 'Edit':
    case 'MultiEdit': {
      const path = toolInput.file_path ?? toolInput.path ?? toolInput.filePath;
      return item('file-op', `Edited ${basename(path)}`, {
        detail: shortPath(path),
        toolName: name,
        metadata: { op: 'edit', path },
      });
    }

    case 'Skill': {
      const skill = toolInput.skill ?? toolInput.name ?? toolInput.command;
      return item('file-op', `Skill: ${String(skill ?? 'skill')}`, {
        toolName: name,
        metadata: { op: 'skill' },
      });
    }

    // ── Wait-for-result tools (handled in interpretToolResult) ──
    case 'get_editor_screenshot':
    case 'get_game_screenshot':
    case 'get_resource_preview':
    case 'get_scene_statistics':
    case 'analyze_scene_complexity':
    case 'find_gameobjects':
    case 'get_compilation_errors':
    case 'get_components':
      return null; // These emit cards on result, not call

    default:
      return null; // Ignore unrecognised tools
  }
}

// ── Tool result → activity (fires after result, has full data) ────────────────

export function interpretToolResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  rawContent: unknown
): ActivityItem | null {
  const name = normalizeToolName(toolName);

  // ── Screenshots ──
  if (name === 'get_editor_screenshot' || name === 'get_game_screenshot') {
    let imageData = extractImageFromContent(rawContent);
    // unity_screenshot_inline returns base64 inside JSON text ({ image, mimeType })
    // rather than an MCP image content block — extract it from the text payload.
    if (!imageData) {
      const text = extractTextFromContent(rawContent);
      if (text) {
        try {
          const root = JSON.parse(text) as { data?: { image?: unknown }; image?: unknown };
          const parsed = root?.data ?? root;
          if (typeof parsed.image === 'string') imageData = parsed.image;
        } catch { /* not JSON — leave null */ }
      }
    }
    const caption   = name === 'get_game_screenshot' ? 'Game View' : 'Scene View';

    // Skip if image is suspiciously large (>800KB base64 ≈ 600KB binary)
    if (imageData && imageData.length > 800_000) {
      return item('screenshot', caption, {
        toolName: name,
        detail: 'Screenshot captured (too large to display inline)',
        metadata: { sizeKb: Math.round(imageData.length / 1024) },
      });
    }

    return item('screenshot', caption, {
      toolName: name,
      imageData: imageData ?? undefined,
      detail: imageData ? undefined : 'Screenshot captured',
    });
  }

  if (name === 'get_resource_preview') {
    const imageData = extractImageFromContent(rawContent);
    const assetPath = String(toolInput.path ?? toolInput.assetPath ?? 'Asset');
    return item('screenshot', `Preview: ${basename(assetPath)}`, {
      toolName: name,
      imageData: imageData ?? undefined,
      detail: shortPath(assetPath),
    });
  }

  // ── Scene statistics ──
  if (name === 'get_scene_statistics') {
    const text = extractTextFromContent(rawContent);
    let stats: Record<string, unknown> = {};
    try { stats = JSON.parse(text) as Record<string, unknown>; } catch { /* */ }

    const objects   = stats.totalObjects ?? stats.gameObjectCount ?? stats.objects ?? '?';
    const tris      = stats.totalTriangles ?? stats.triangles ?? '?';
    const verts     = stats.totalVertices ?? stats.vertices ?? '?';
    const materials = stats.totalMaterials ?? stats.materials ?? '?';

    return item('stats', 'Scene Statistics', {
      toolName: name,
      detail: `${String(objects)} objects · ${String(tris)} triangles`,
      metadata: { objects, triangles: tris, vertices: verts, materials },
    });
  }

  // ── Scene complexity ──
  if (name === 'analyze_scene_complexity') {
    const text = extractTextFromContent(rawContent);
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(text) as Record<string, unknown>; } catch { /* */ }
    const warnings = Array.isArray(data.warnings) ? (data.warnings as string[]).length : 0;

    return item('stats', 'Scene Complexity Analysis', {
      toolName: name,
      detail: warnings > 0 ? `${warnings} performance warning${warnings > 1 ? 's' : ''}` : 'No warnings',
      metadata: data,
    });
  }

  // ── Hierarchy search ──
  if (name === 'find_gameobjects') {
    const text  = extractTextFromContent(rawContent);
    const query = String(toolInput.name_pattern ?? toolInput.query ?? toolInput.name ?? toolInput.filter ?? '');
    let count   = 0;
    try {
      const root = JSON.parse(text);
      // VrseBuilder MCP wraps payloads as { success, data: {...} }; unwrap it.
      const parsed = root?.data ?? root;
      // unity_search_all_loaded_scenes returns { returned, matches: [...] };
      // unity-mcp-pro returned a bare array or { count }.
      count = Array.isArray(parsed) ? parsed.length
            : typeof parsed?.returned === 'number' ? parsed.returned
            : Array.isArray(parsed?.matches) ? parsed.matches.length
            : typeof parsed?.count === 'number' ? parsed.count
            : 0;
    } catch { /* */ }

    return item('search', `Found ${count} object${count !== 1 ? 's' : ''}`, {
      toolName: name,
      detail: query ? `Query: "${query}"` : undefined,
      metadata: { count, query },
    });
  }

  // ── Compilation errors ──
  if (name === 'get_compilation_errors') {
    const text = extractTextFromContent(rawContent);
    let errors: unknown[] = [];
    let count = 0;
    try {
      const root = JSON.parse(text);
      // VrseBuilder MCP wraps payloads as { success, data: {...} }; unwrap it.
      const parsed = root?.data ?? root;
      // unity_get_compilation_errors returns { totalErrors, entries: [...] };
      // unity-mcp-pro returned a bare array.
      errors = Array.isArray(parsed) ? parsed
             : Array.isArray(parsed?.entries) ? parsed.entries
             : [];
      count = typeof parsed?.totalErrors === 'number' ? parsed.totalErrors : errors.length;
    } catch { /* */ }

    if (count === 0) {
      return item('stats', 'Compilation: No Errors', {
        toolName: name,
        detail: 'All scripts compiled successfully',
        metadata: { errors: [] },
      });
    }

    return item('error', `${count} Compilation Error${count > 1 ? 's' : ''}`, {
      toolName: name,
      detail: `Click to expand`,
      metadata: { errors },
    });
  }

  return null;
}
