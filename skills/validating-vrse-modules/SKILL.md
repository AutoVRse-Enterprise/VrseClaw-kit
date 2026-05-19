---
name: validating-vrse-modules
description: "Use for standalone validation runs, pre-APK-build checks, or diagnosing validation failures reported by QA. Triggers on questions about validation checklists, missing references, or compilation errors. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
allowed-tools: Read, Grep, Bash(cat *)
---

# Validating VRse Modules

## Execution Sequence

**Step 1: Run batch sweep** (one call — save + all checks)
```json
{ "method": "batch_execute", "params": { "commands": [
  { "method": "save_scene" },
  { "method": "get_compilation_errors" },
  { "method": "find_missing_references" },
  { "method": "get_hierarchy" },
  { "method": "get_editor_screenshot" }
]}}
```

**Step 2: Read the Story JSON file** and check each item below.

## When to Validate

- After completing scene object creation
- After writing Story JSON file
- Before each dev lead checkpoint
- Before building APK

## Validation Checklist

### Scene (from `get_hierarchy`)

| Check | Fix if failing |
|---|---|
| `FRAMEWORK SYSTEMS` exists in scene root | `instantiate_prefab` with `Assets/VRseBuilder/_Core/Runtime/Prefabs/FRAMEWORK SYSTEMS.prefab` |
| `PlayerSpawnManager` exists with ≥1 `SpawnPoint` | `add_gameobject` empty "PlayerSpawnManager" + child "SpawnPoint" |
| `QueryObjects` container exists | `add_gameobject` empty "QueryObjects" at root |
| All interactable objects are children of `QueryObjects` | `set_parent` to reparent under correct `QueryObjects/...` path |
| All interactable objects have `GameObjectQuery` component | `add_component { component: "GameObjectQuery" }` → `save_scene` |
| Chapter containers exist with correct children | `add_gameobject` empty "CHAPTER N - NAME" under `QueryObjects` |

### Story JSON (read the file)

| Check | Fix if failing |
|---|---|
| `formatVersion: 2.0` | Edit JSON, set `"formatVersion": "2.0"` at top level |
| No `targetGameObject` fields (except inside TargetGuidanceArrowAction Data) | Delete the `targetGameObject` field from the JSON |
| All `Query` fields match scene object names (case-sensitive) | Run `find_gameobjects` to get exact name, update the Query value |
| All Data cross-references use `"Name#$ID"` format | Add `#$` before the ID number in the reference string |
| `chapterIndex` / `momentIndex` sequential from 0 | Renumber sequentially in the JSON |
| Every moment has `onStart` content and `onRight` with ≥1 triggerActionSet | Add missing lifecycle slot content |
| `onAwake` Spawns precede `onEnd` Despawns | Reorder: Spawns in onAwake, Despawns in onEnd |
| `studio: {"id": ""}` present on all chapters and moments | Add the field to any chapter/moment missing it |
| `ChecklistUIToggle` Name used (NOT `ChecklistUI`) — index from 1 | Replace `ChecklistUI` with `ChecklistUIToggle` in Query fields |
| `targetRoleSetId` values are only 0, 1, or 2 | Fix to valid value (0=all, 1=Op1, 2=Op2) |
| Every `TargetGuidanceArrowAction` has matching Disable downstream | Add `TargetGuidanceArrowAction` with option `Disable` in the appropriate later slot |
| `AllGrabbablePropertyToggleAction` queries `"GrabbablePropertyToggler"` | Set Query to `"GrabbablePropertyToggler"` (not empty string) |
| Ghost highlight objects have matching Spawn/Despawn pairs | Add missing Spawn or Despawn for each ghost highlight |
| Tooltip objects have matching Spawn/Despawn pairs | Add missing Spawn or Despawn for each tooltip |
| If variants exist, all 3 files share identical structure and trigger counts | Diff the files, align structure — only guidance actions should differ |

### Components (from `find_missing_references`)

| Check | Fix if failing |
|---|---|
| 0 missing references | Re-assign broken references via `set_component_property` or re-run converter |
| `LevelBuilder` has valid `storyCreator` reference | Wire via `set_component_property` on LevelBuilder |
| `StoryCreator` has correct `_fileName` and `filePath` | `set_component_property` with correct story file path |

### Scripts (from `get_compilation_errors`)

| Check | Fix if failing |
|---|---|
| 0 compilation errors | Read error details, fix the C# source, `refresh_asset_db` |
| All `attach_script` operations succeeded | Re-run failed `attach_script` after fixing compilation |

### Visual (from `get_editor_screenshot`)
- [ ] Objects at expected positions — if wrong, use `set_transform` to fix
- [ ] No overlapping colliders or z-fighting — adjust positions or collider sizes

## Critical Rules

1. Always `save_scene` before validating — IDs and hierarchy may be stale
2. `Query` field is case-sensitive — "fireExtinguisher" ≠ "FireExtinguisher"
3. Validate after scene setup AND after writing Story JSON — errors compound
