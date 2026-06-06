---
name: writing-vrse-module-specs
description: "Use for reading, editing, or explaining standalone YAML spec files, reviewing spec syntax, or converting a text description to YAML format. Triggers on questions about YAML spec fields, shorthands, or object type definitions. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
allowed-tools: Read, Write, Grep
---

# Writing VRse Module Specs

## Overview

VRse Module Specs are YAML files that describe a VR training module at high level. They map to:
- **`objects`** → scene GameObjects created via MCP (`setting-up-vrse-scenes`)
- **`story`** → Story JSON v2 file (`creating-vrse-story-json`)
- **`custom_scripts`** → C# files written to disk before scene setup

## Execution Sequence

1. Parse the YAML spec — identify objects, chapters, moments, custom scripts
2. Create chapter containers under `QueryObjects`: name format `"CHAPTER N - {CHAPTER_NAME_UPPER}"`
3. Create each object in `objects` using the type → recipe mapping below
4. If `custom_scripts` present: write C# files → `unity_execute_menu_item("Assets/Refresh")` → script attach (sequential, never batched)
5. Save scene → `unity_gameobject_components(gameObjectPath: "QueryObjectsIdManager")` to read ID map
6. Generate Story JSON v2 (story section + resolved IDs), write to file
7. Validate

## YAML Schema

```yaml
module:
  name: "Module Name"
  project: "ProjectName"
  scene_template: "SceneTemplateName"
  hierarchy: type_based              # type_based (production) | chapter_based (simple/legacy)
  variants: [training, partially_guided, evaluation]  # optional — generates 3 Story JSON files

objects:
  - name: "ObjectName"
    type: grabbable|touchable|placepoint|simple|forceps|placeAndAnimate|physicalButton|uiButton|pivot|ghostHighlight|tooltip
    prefab: "Assets/..."          # optional — use prefab instead of primitive
    source_object: "ArtSceneName" # optional — duplicate this existing scene object instead of creating new primitive
    position: [x, y, z]              # optional — if omitted, Step 4.5 auto-computes from scene geometry
    spatial_hint: "on Table"         # optional — natural language hint for auto-placement
    shared: true                     # optional — object used in 2+ chapters, goes under QueryObjects root
    properties:
      hand_type: "Any|Left|Right|Both"           # grabbable/touchable
      allowed_grabbables: ["OtherObjectName"]    # placepoint only

custom_scripts:                   # optional
  - name: "ScriptClassName"
    type: trigger|action
    target: "ObjectName"
    description: "What it does"

story:
  chapters:
    - name: "Chapter Name"
      moments:
        - name: "Moment Name"
          template: guided-grab-step|guided-place-step|guided-grab-and-place-step|guided-pivot-step|guided-touch-step|mcq-question|chapter-intro|chapter-cleanup|teleport-transition
          # ↑ optional — if set, uses moment-templates.md to generate full moment JSON
          role: 0|1|2               # optional — targetRoleSetId (0=all, 1=op1, 2=op2)
          on_awake:
            - reset_all_grabbables: true    # shorthand → AllGrabbablePropertyToggleAction(Disable)
            - action: Objects
              query: "CHAPTER N - NAME"
              option: Spawn|Despawn
              data:
                waitForCompletion: true
          on_start:
            - voiceover: "Text here"
            - guidance_arrow: "ObjectName"  # shorthand → TargetGuidanceArrowAction(Override)
            - tooltip: "ObjectName_ToolTip" # shorthand → Objects(Spawn) for tooltip
            - checklist: configure          # shorthand → ChecklistUIToggle(Configure)
              data:
                titleText: "Task List"
                toggleInfos: ["Step 1", "Step 2"]
            - action: ActionName
              query: "ObjectName"
              option: "OptionName"
              data: {key: value}
              role: 2                       # optional — targetRoleSetId on specific action
          on_right:
            mode: InOrder|Any|Random
            steps:
              - trigger: TriggerName
                query: "ObjectName"
                option: "OptionName"
                data: {key: value}
                role: 2                     # optional — targetRoleSetId on trigger
                then:
                  - voiceover: "..."
                  - guidance_arrow: disable # shorthand → TargetGuidanceArrowAction(Disable)
                  - checklist: check        # shorthand → ChecklistUIToggle(Check)
                    data: {index: 1}
                  - action: ...
          on_wrong:
            - trigger: TriggerName
              query: "ObjectName"
              then:
                - voiceover: "..."
                - action: ToastMessage
          warnings:
            first: "Hint text"
            last: "Final warning text"
          on_end:
            - action: Objects
              query: "CHAPTER N - NAME"
              option: Despawn
```

### YAML Shorthands → Story JSON Expansion

| YAML Shorthand | Expands To |
|---|---|
| `reset_all_grabbables: true` | `AllGrabbablePropertyToggleAction(Disable)` on `"GrabbablePropertyToggler"` |
| `guidance_arrow: "ObjectName"` | `TargetGuidanceArrowAction(Override)` on `"TriggerQueryObjectGuider"`, target=ObjectName |
| `guidance_arrow: disable` | `TargetGuidanceArrowAction(Disable)` |
| `tooltip: "Name_ToolTip"` | `Objects(Spawn, "Name_ToolTip")` |
| `checklist: configure` + data | `ChecklistUIToggle(Configure)` with titleText/toggleInfos |
| `checklist: check` + data | `ChecklistUIToggle(Check, index: N)` |
| `checklist: current` + data | `ChecklistUIToggle(Current, index: N)` |
| `ghost_highlight: "Name"` | `Objects(Spawn, "Name_GhostHighlight")` |
| `role: N` on action/trigger | Adds `targetRoleSetId: N` to Data JSON |
| `template: guided-grab-step` | Uses moment template from `moment-templates.md`, fills with object data |

## Object Type → Scene Recipe

For the full type-to-converter mapping (including `source_object` and `embedded_in` variants), see the pipeline skill's Step 2 table. For MCP call sequences per type, see: `{{SKILLS_HOME}}/setting-up-vrse-scenes/object-recipes.md`

Quick reference: `grabbable` → converter, `touchable` → converter, `placepoint` → converter, `simple` → GOQ only, `pivot` → grabbable + PivotRotateLimiter, `forceps`/`placeAndAnimate`/`physicalButton`/`uiButton` → BuildingBlock prefab instantiation.

## YAML → Story JSON Expansion Rules

- `voiceover: "text"` → `VoiceOver` action, `Option: "Play"`, `Data: {"text":"...","waitForCompletion":true}`
- `warnings.first/last` → `onFirstWarning`/`onLastWarning` ActionSet with `VoiceOver` action
- `on_awake: []` or missing → `{"actions": []}`
- `data.waitForCompletion` in Objects → only required for 2nd+ Spawn/Despawn in same ActionSet
- `grabbableName` in PlacePointTrigger data → expand to `"Name#$ID"` using resolved ID from QueryObjectsIdManager

## Examples

- Simple (grab + place): `{{SKILLS_HOME}}/writing-vrse-module-specs/examples/simple-grab-place.yaml`
- Medium (multi-chapter, warnings, wrong responses): `{{SKILLS_HOME}}/writing-vrse-module-specs/examples/medium-multi-chapter.yaml`
- Complex (forceps, MCQ, custom scripts, evaluation): `{{SKILLS_HOME}}/writing-vrse-module-specs/examples/complex-custom-scripts.yaml`
