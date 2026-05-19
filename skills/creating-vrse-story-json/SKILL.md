---
name: creating-vrse-story-json
description: "Use for targeted Story JSON editing, debugging story loading errors, adding moments to existing chapters, or looking up action/trigger types and lifecycle slots. Triggers on questions about Story JSON structure, action catalog, or trigger syntax. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
allowed-tools: Read, Write, Grep
---

# Creating VRse Story JSON

**ID input format:** Expects a map of `objectName → ID (number)` from the pipeline's `ID_MAP` (built from `LastGOQIds.json`). Use numeric IDs when available for direct resolution. Use `ID: -1` with `Query: "objectName"` as fallback for runtime name resolution (slower but always works).

## Execution Sequence

1. Identify chapters and moments from the spec or task description
2. For each moment: write `onAwake` (Spawn) → `onStart` (VoiceOver + highlights) → `onRight` (triggers + actions) → `onEnd` (Despawn)
3. Use `ID: -1` + object name in `Query` for most nodes; only `Data` cross-references need `"Name#$ID"` format
4. Write JSON directly to file (no MCP needed)

**Full action catalog (27 types):** `{{SKILLS_HOME}}/creating-vrse-story-json/action-catalog.md`
**Full trigger catalog (15 types):** `{{SKILLS_HOME}}/creating-vrse-story-json/trigger-catalog.md`
**Schema + annotated example:** `{{SKILLS_HOME}}/creating-vrse-story-json/story-schema.md`

## Mandatory Fields

- `formatVersion: 2.0` — without it, v1 migration runs and restructures `onRight`
- `studio: {"id": ""}` on every chapter and moment
- **Never include** `targetGameObject` — runtime Unity reference, stripped on save, errors on load
- `Type: 0` = Action, `Type: 1` = Trigger (always)

## Most-Used Patterns (inline — no file read needed)

### VoiceOver (onStart)
```json
{"Name":"VoiceOver","ID":-1,"Query":"","Option":"Play","Data":"{\"text\":\"Your instruction here.\",\"waitForCompletion\":true}","Type":0}
```

### Spawn Container (onAwake — first spawn: empty Data)
```json
{"Name":"Objects","ID":-1,"Query":"CHAPTER 1 - NAME","Option":"Spawn","Data":"","Type":0}
```

### Despawn Container (onEnd — always add waitForCompletion if followed by another Spawn)
```json
{"Name":"Objects","ID":-1,"Query":"CHAPTER 1 - NAME","Option":"Despawn","Data":"{\"waitForCompletion\":true}","Type":0}
```

### GrabbableTrigger (onRight trigger)
```json
{"Name":"GrabbableTrigger","ID":-1,"Query":"ObjectName","Option":"Grab","Data":"{\"handOption\":\"Any\"}","Type":1}
```

### PlacePointTrigger (onRight trigger — use CorrectPlace, not Place)
```json
{"Name":"PlacePointTrigger","ID":-1,"Query":"HolderName","Option":"CorrectPlace","Data":"{\"grabbableName\":\"ObjectName#$123456\",\"enableGrab\":true,\"createGhostMesh\":true,\"deleteGhostMeshOnPlace\":true}","Type":1}
```

### MetaLayerAction — enable outline highlight
```json
{"Name":"MetaLayerAction","ID":-1,"Query":"ObjectName","Option":"SetActive","Data":"{\"Outline\":true}","Type":0}
```

## Lifecycle Slot Guide

| Slot | What goes here |
|------|----------------|
| `onAwake` | `Objects` Spawn |
| `onStart` | `VoiceOver`, `MetaLayerAction` (highlight on) |
| `onRight` | Triggers with response actions |
| `onWrong` | Wrong-interaction triggers + feedback (`VoiceOver`, `ToastMessage`) |
| `onFirstWarning` | `VoiceOver` hint |
| `onLastWarning` | `VoiceOver` final warning |
| `onEnd` | `Objects` Despawn, `MetaLayerAction` (highlight off) |

## targetRoleSetId (Multi-User / Role-Based)

Any action or trigger can include `targetRoleSetId` in its Data JSON to target a specific operator:
- `0` = all operators / single player (default — omit if single-player)
- `1` = Operator 1 only
- `2` = Operator 2 only

```json
"Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":2}"
```

Parsed by the framework's `Playable.cs` base class — works on every action and trigger type.

## Moment Templates

For production-grade module builds, use pre-composed templates instead of assembling moments from atoms:
**Full template catalog:** `{{SKILLS_HOME}}/creating-vrse-story-json/moment-templates.md`

## Common Mistakes

1. `formatVersion` missing/wrong → v1 migration breaks `onRight` structure
2. `targetGameObject` present → runtime error on load
3. **Wrong slot**: Spawn → `onAwake`, VoiceOver → `onStart` (not swapped)
4. Missing `#$` in `PlacePointTrigger.grabbableName` → runtime resolution fails
5. `Place` vs `CorrectPlace`: use `CorrectPlace` for a specific expected item; `Place` fires for any object
6. Sequential Despawn then Spawn (transition): first needs `waitForCompletion: true`
7. `Type` field: `0`=Action, `1`=Trigger — some canonical examples have this wrong; always follow the rule
