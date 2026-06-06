# Story JSON Skeleton — Moment-Type Pattern Guide

Companion to `full-module-skeleton.json`. For each moment in the YAML spec, identify the matching pattern below and paste its JSON block into the skeleton's `chapters[].moments[]` array. Replace `{{PLACEHOLDER}}` tokens with values from the YAML spec and `LastGOQIds.json`.

---

## 🛑 Storyboard Action → JSON Action Translation Table

**Use this table BEFORE writing any moment.** Every storyboard action keyword has a single canonical JSON shape. Walk every `OnAwake`, `OnStart`, `OnRight`, `OnWrong`, `FirstWarning`, `LastWarning`, `OnEnd` block of every storyboard moment, translate each action line via this table, and emit the resulting JSON action into the matching slot in the skeleton's moment.

**The previous build dropped all `Highlight:` / `EnableGrab:` / `GrabLock:` / `Teleport:` actions because this table was unread. Don't repeat that.**

| Storyboard line | JSON action shape (drop into the moment's lifecycle slot) |
|---|---|
| `VoiceOver: "text"` | `{"Name":"VoiceOver","ID":-1,"Query":"","Option":"Play","Data":"{\"text\":\"text\",\"waitForCompletion\":true}","Type":0}` |
| `Spawn: X` | `{"Name":"Objects","ID":-1,"Query":"X","Option":"Spawn","Data":"","Type":0}` |
| `Despawn: X` | `{"Name":"Objects","ID":-1,"Query":"X","Option":"Despawn","Data":"","Type":0}` |
| `Highlight: X` | `{"Name":"MetaLayerAction","ID":-1,"Query":"X","Option":"SetActive","Data":"{\"Outline\":true}","Type":0}` |
| `Highlight: X [color: #hex] [width: N]` | `{"Name":"MetaLayerAction","ID":-1,"Query":"X","Option":"Edit","Data":"{\"Outline\":{\"setActive\":true,\"outlineColor\":\"#hex\",\"outlineWidth\":N}}","Type":0}` |
| `Highlight: X [label: "text"]` | `{"Name":"MetaLayerAction","ID":-1,"Query":"X","Option":"Edit","Data":"{\"Outline\":{\"setActive\":true},\"Label\":{\"setActive\":true,\"labelText\":\"text\"}}","Type":0}` |
| `Highlight: [X1, X2, X3]` (multi-target) | Emit ONE `MetaLayerAction` per target — three actions, identical Data, different Query values |
| `Unhighlight: X` | `{"Name":"MetaLayerAction","ID":-1,"Query":"X","Option":"SetActive","Data":"{\"Outline\":false}","Type":0}` |
| `EnableGrab: X` | `{"Name":"Objects","ID":-1,"Query":"X","Option":"SetComponentProperty","Data":"{\"component\":\"Grabbable\",\"property\":\"isGrabbable\",\"propertyValue\":\"true\"}","Type":0}` |
| `DisableGrab: X` | Same, `propertyValue: "false"` |
| `EnableGrabFor: X [op2]` | `{"Name":"GrabbablePropertyChangeAction","ID":-1,"Query":"X","Option":"ChangeIsGrabbable","Data":"{\"isGrabbable\":true,\"targetRoleSetId\":2}","Type":0}` |
| `GrabLock: X` | `{"Name":"GrabLockAction","ID":-1,"Query":"X","Option":"GrabLock","Data":"{\"waitForCompletion\":false}","Type":0}` |
| `GrabUnlock: X` | `{"Name":"GrabLockAction","ID":-1,"Query":"X","Option":"GrabUnlock","Data":"{\"waitForCompletion\":false}","Type":0}` |
| `GrabUnlock: X [forceRelease]` | `{"Name":"GrabLockAction","ID":-1,"Query":"X","Option":"GrabUnlock","Data":"{\"forceRelease\":true}","Type":0}` |
| `ForceRelease: X` | `{"Name":"Objects","ID":-1,"Query":"X","Option":"SetComponentProperty","Data":"{\"component\":\"Grabbable\",\"property\":\"isGrabbable\",\"propertyValue\":\"true\",\"forceRelease\":true}","Type":0}` |
| `Teleport: SP_Name` | `{"Name":"Player","ID":-1,"Query":"","Option":"Teleport","Data":"{\"targetTransform\":\"SP_Name#$<ID>\"}","Type":0}` (resolve `<ID>` from `LastGOQIds.json`) |
| `Animation: clip on X` | `{"Name":"Animation","ID":-1,"Query":"X","Option":"Play","Data":"{\"_clipName\":\"clip\",\"waitForCompletion\":true}","Type":0}` |
| `Animation: clip` (no `on Object`) | Same, `Query: ""` |
| `Haptics: I, D` (e.g., `0.5, 0.4`) | `{"Name":"HapticsAction","ID":-1,"Query":"","Option":"Both","Data":"{\"hapticIntensity\":I,\"hapticDuration\":D}","Type":0}` |
| `Timer: Ns` | `{"Name":"TimerAction","ID":-1,"Query":"CountDownTimer#$<ID>","Option":"Start","Data":"{\"duration\":N,\"waitForCompletion\":true}","Type":0}` |
| `SFX: clip_name` | `{"Name":"SFXPlayer","ID":-1,"Query":"SFXPlayer#$<ID>","Option":"Play","Data":"{\"audioClipName\":\"clip_name\"}","Type":0}` |
| `UnlockRotation: X` | `{"Name":"PivotRotateLimiterAction","ID":-1,"Query":"X","Option":"Unlock","Data":"{\"waitForCompletion\":false}","Type":0}` |
| `GuidanceArrow: X` | `{"Name":"TargetGuidanceArrowAction","ID":-1,"Query":"TriggerQueryObjectGuider","Option":"Override","Data":"{\"targetGameObject\":\"X#$<ID>\",\"waitForCompletion\":true}","Type":0}` |
| `GuidanceArrow: disable` | `{"Name":"TargetGuidanceArrowAction","ID":-1,"Query":"TriggerQueryObjectGuider","Option":"Disable","Data":"{\"waitForCompletion\":false}","Type":0}` |
| `LockMovement` | `{"Name":"Player","ID":-1,"Query":"","Option":"LockMovement","Data":"","Type":0}` |
| `UnlockMovement` | `{"Name":"Player","ID":-1,"Query":"","Option":"UnlockMovement","Data":"","Type":0}` |
| `CameraFade: in/out/inout` | `{"Name":"Player","ID":-1,"Query":"","Option":"CameraFade","Data":"{\"fadeType\":\"<value>\",\"fadeDuration\":1,\"waitForCompletion\":true}","Type":0}` |
| `ToastMessage: "text"` | `{"Name":"ToastMessage","ID":-1,"Query":"","Option":"Show","Data":"{\"message\":\"text\",\"messageType\":0}","Type":0}` |
| `HMISwap: ScreenA → ScreenB` | TWO actions: `Despawn ScreenA` + `Spawn ScreenB` (both `waitForCompletion:false`) — emit them in OnEnd, in that order |

### Trigger keywords (used inside OnRight / OnWrong only)

| Storyboard line | JSON trigger shape |
|---|---|
| `Trigger: User grabs X` | `{"Name":"GrabbableTrigger","ID":-1,"Query":"X","Option":"Grab","Data":"{\"handOption\":\"Any\",\"targetRoleSetId\":0}","Type":0}` |
| `Trigger: User grabs X [right hand]` | `{"Name":"GrabbableTrigger","ID":-1,"Query":"X","Option":"Grab","Data":"{\"handOption\":\"Right\",\"targetRoleSetId\":0}","Type":1}` |
| `Trigger: User grabs X [op2]` | `{"Name":"GrabbableTrigger","ID":-1,"Query":"X","Option":"Grab","Data":"{\"handOption\":\"Any\",\"targetRoleSetId\":2}","Type":0}` |
| `Trigger: User releases X` | `{"Name":"GrabbableTrigger","ID":-1,"Query":"X","Option":"Release","Data":"{\"handOption\":\"Any\"}","Type":0}` |
| `Trigger: User touches X` | `{"Name":"HandTouchTrigger","ID":-1,"Query":"X","Option":"Touch","Data":"","Type":0}` |
| `Trigger: User places X into PP_Y` | `{"Name":"PlacePointTrigger","ID":-1,"Query":"PP_Y","Option":"Place","Data":"{\"grabbableName\":\"X#$<ID>\"}","Type":1}` (the `grabbableName` reference is what binds the trigger to the specific grabbable; `Option: "CorrectPlace"` is NOT a valid runtime value — use `"Place"`) |
| `Trigger: User places X into PP_Y [disableGrabOnPlace]` | Same, `Data: {"grabbableName":"X#$<ID>","disableGrabOnPlace":true}` |
| `Trigger: User clicks ButtonName` | `{"Name":"UIButtonTrigger","ID":-1,"Query":"ButtonName","Option":"OnClick","Data":"","Type":0}` |
| `Trigger: User enters ZoneName` | `{"Name":"CollisionTrigger","ID":-1,"Query":"ZoneName","Option":"Enter","Data":"{\"targetCollisionGameObject\":\"Player\",\"isTrigger\":true}","Type":0}` |
| `Trigger: ToolName enters TargetName [isTrigger]` | `{"Name":"CollisionTrigger","ID":-1,"Query":"TargetName","Option":"Enter","Data":"{\"targetCollisionGameObject\":\"ToolName#$<ID>\",\"isTrigger\":true}","Type":0}` |
| `Trigger: User rotates X to max [lockOnReach]` | `{"Name":"PivotRotateLimiterTrigger","ID":-1,"Query":"X","Option":"Max","Data":"{\"lockOnReach\":true}","Type":0}` |
| `Trigger: User answers MCQ` | `{"Name":"MCQResponseTrigger","ID":-1,"Query":"","Option":"AnyResponse","Data":"","Type":0}` |
| `Trigger: Timer Ns elapsed` | `{"Name":"Timer","ID":-1,"Query":"CountDownTimer","Option":"Elapsed","Data":"{\"duration\":N}","Type":1}` |

### Translation completeness check (run mentally before writing each moment)

For every storyboard line in every lifecycle slot, ask: *"Did I emit a JSON action / trigger for this line?"* If you can't point at a JSON node for a storyboard line, the moment is incomplete. Common omissions to watch for:
- `Highlight:` and `Unhighlight:` (forgotten because they look "decorative")
- `EnableGrab:` / `GrabLock:` (forgotten because the trigger fires anyway)
- `Teleport:` (forgotten because the user can walk in VR)
- `Haptics:` in `FirstWarning` / `LastWarning` (forgotten because warnings rarely fire in dev testing)

---

**Placeholder reference:**
- `{{OBJECT_QUERY}}` — the dev-scene object name (matches `vrse_name` in the YAML spec)
- `{{ID}}` — numeric ID from `LastGOQIds.json` (omit on triggers — leave `"ID": -1`, the runtime resolves by `Query`)
- `{{VOICEOVER_TEXT}}` — VO text from spec's `on_start` or `vo` field
- `{{RESPONSE_TEXT}}` — VO text confirming the user's correct action
- `{{CONTAINER_QUERY}}` — chapter container name (e.g. `CHAPTER 1 - REMOVE OUTER COVERS`) for group spawn/despawn
- `{{NEXT_MOMENT}}` / `{{PREV_MOMENT}}` — moment names for branching

**Default lifecycle pattern (applies to every moment unless overridden):**
- `onAwake` → spawn the objects this moment uses (or skip if shared object spawned earlier)
- `onStart` → play VO, set outline highlight on the target object
- `onRight` → defines the trigger and the success actions (clear outline, play response VO)
- `onEnd` → despawn objects this moment used (or skip if shared and used by later moments)
- `onWrong` always `[]` (bare array — NOT `{"actions": []}`)

---

## Pattern 1 — Timer (auto-advance)

Use when the moment has no user trigger; advances after a duration. Common for intro VO, between-step pauses, "watch and wait" moments.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {"actions": []},
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "Timer", "ID": -1, "Query": "CountDownTimer", "Option": "Elapsed", "Data": "{\"duration\":{{DURATION_SECONDS}}}", "Type": 1},
        "actions": []
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {"actions": []}
}
```

---

## Pattern 2 — Grabbable (pick up an object)

User must grab the named object with either hand. The most common interaction.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "GrabbableTrigger", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Grab", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {"actions": []}
}
```

---

## Pattern 3 — Hand-touch (button press / surface touch)

User must touch the target object with either hand. Used for buttons, panels, sensors.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "HandTouchTrigger", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Touch", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Despawn", "Data": "", "Type": 0}
    ]
  }
}
```

---

## Pattern 4 — Place-point (place a held object at a target)

User holds a grabbable object (from a prior moment) and places it onto a placepoint. The grabbable should already be spawned.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{PLACEPOINT_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{PLACEPOINT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "PlacePointTrigger", "ID": -1, "Query": "{{PLACEPOINT_QUERY}}", "Option": "Place", "Data": "{\"grabbableName\":\"{{HELD_OBJECT_QUERY}}#${{HELD_OBJECT_ID}}\"}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{PLACEPOINT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{PLACEPOINT_QUERY}}", "Option": "Despawn", "Data": "", "Type": 0}
    ]
  }
}
```

---

## Pattern 5 — Sequenced touch (multi-step in order)

User must touch N objects in a defined order. Use `mode: "InOrder"` on `onRight` and one `triggerActionSet` per step.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{STEP1_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0},
      {"Name": "Objects", "ID": -1, "Query": "{{STEP2_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{STEP1_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "HandTouchTrigger", "ID": -1, "Query": "{{STEP1_QUERY}}", "Option": "Touch", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{STEP1_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{STEP2_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
        ]
      },
      {
        "trigger": {"Name": "HandTouchTrigger", "ID": -1, "Query": "{{STEP2_QUERY}}", "Option": "Touch", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{STEP2_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{STEP1_QUERY}}", "Option": "Despawn", "Data": "", "Type": 0},
      {"Name": "Objects", "ID": -1, "Query": "{{STEP2_QUERY}}", "Option": "Despawn", "Data": "", "Type": 0}
    ]
  }
}
```

For N > 2 steps, append more `triggerActionSets` entries and matching Spawn/Despawn pairs.

---

## Pattern 6 — Pivot/rotate (e.g., turning a wheel, opening a door)

Used when the object is a `pivot` type. Trigger fires when rotation reaches a threshold. Requires `MetaXRPivotRotateLimiter` on the object (added via `unity_component_add` post-batch).

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{PIVOT_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{PIVOT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0},
      {"Name": "PivotRotateLimiter", "ID": -1, "Query": "{{PIVOT_QUERY}}", "Option": "Unlock", "Data": "", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "PivotRotateLimiterTrigger", "ID": -1, "Query": "{{PIVOT_QUERY}}", "Option": "ReachedTarget", "Data": "{\"lockOnReach\":true}", "Type": 1},
        "actions": [
          {"Name": "MetaLayerAction", "ID": -1, "Query": "{{PIVOT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":false}", "Type": 0},
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {"actions": []}
}
```

---

## Pattern 7 — Hint-then-trigger (delayed hint VO before trigger)

User must perform an action; if they hesitate, a hint VO plays. Encoded via `onFirstWarning`.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "{\"firstWarningTimer\":15}",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "GrabbableTrigger", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "Grab", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{RESPONSE_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{HINT_TEXT}}\",\"waitForCompletion\":true}", "Type": 0},
      {"Name": "MetaLayerAction", "ID": -1, "Query": "{{OBJECT_QUERY}}", "Option": "SetActive", "Data": "{\"Outline\":true}", "Type": 0}
    ]
  },
  "onLastWarning": {"actions": []},
  "onEnd": {"actions": []}
}
```

---

## Pattern 8 — Conditional branch (choice → next moment)

Two paths from a single moment based on which trigger fires first. The `onRight.triggerActionSets` is parallel (`mode: "Any"`); each sets a flag or directly transitions.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{CHOICE_A_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0},
      {"Name": "Objects", "ID": -1, "Query": "{{CHOICE_B_QUERY}}", "Option": "Spawn", "Data": "", "Type": 0}
    ]
  },
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{VOICEOVER_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "Any",
    "triggerActionSets": [
      {
        "trigger": {"Name": "HandTouchTrigger", "ID": -1, "Query": "{{CHOICE_A_QUERY}}", "Option": "Touch", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MomentJump", "ID": -1, "Query": "", "Option": "JumpTo", "Data": "{\"momentName\":\"{{NEXT_MOMENT_A}}\"}", "Type": 0}
        ]
      },
      {
        "trigger": {"Name": "HandTouchTrigger", "ID": -1, "Query": "{{CHOICE_B_QUERY}}", "Option": "Touch", "Data": "{\"handOption\":\"Any\"}", "Type": 1},
        "actions": [
          {"Name": "MomentJump", "ID": -1, "Query": "", "Option": "JumpTo", "Data": "{\"momentName\":\"{{NEXT_MOMENT_B}}\"}", "Type": 0}
        ]
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {"actions": []}
}
```

---

## Pattern 9 — End-chapter (final moment with chapter summary)

Last moment in a chapter. VO plays a closing message, then a Timer auto-advances. Despawn anything chapter-scoped.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": {{MOMENT_INDEX}},
  "studio": {"id": ""},
  "defaults": "",
  "onAwake": {"actions": []},
  "onStart": {
    "actions": [
      {"Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "{\"text\":\"{{CLOSING_VO_TEXT}}\",\"waitForCompletion\":true}", "Type": 0}
    ]
  },
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {"Name": "Timer", "ID": -1, "Query": "CountDownTimer", "Option": "Elapsed", "Data": "{\"duration\":2}", "Type": 1},
        "actions": []
      }
    ]
  },
  "onWrong": [],
  "onFirstWarning": {"actions": []},
  "onLastWarning": {"actions": []},
  "onEnd": {
    "actions": [
      {"Name": "Objects", "ID": -1, "Query": "{{CHAPTER_CONTAINER}}", "Option": "Despawn", "Data": "", "Type": 0}
    ]
  }
}
```

---

## Composing patterns

For complex moments that mix patterns (e.g., touch a button to unlock a placepoint, then place an object), nest `triggerActionSets` and add the inner trigger's actions to the outer's success block. Or split into two consecutive moments with a deterministic transition.

## Spawn/Despawn ledger

Maintain a per-object table while filling moments:

| Object | First spawn (onAwake of) | Last despawn (onEnd of) |
|---|---|---|
| AllenKey3mm | M1 | M9 |
| BananaCover | M3 | M9 |
| PP_BananaCover | M3 | M3 |

Every Spawn must have a matching Despawn somewhere in the module's lifecycle. Pre-build's spawn/despawn balance check (Step 7) catches imbalances; verify your filled skeleton against the ledger before writing.

## Format reminders (already enforced by skeleton, but verify on output)

- `"name"` for chapters/moments — never `"chapterName"`
- `onWrong`: bare array `[]` — NOT `{"actions": []}`
- All other lifecycle slots: `{"actions": []}` — NOT bare array
- `onRight`: `{"mode": "InOrder" | "Any", "triggerActionSets": [...]}`
- `defaults` is a JSON string (escaped) — `"{\"firstWarningTimer\":30}"` not `{"firstWarningTimer":30}`
- `studio: {"id": ""}` on every chapter and moment
- IDs on triggers/actions: `-1` (runtime resolves by `Query`). Only set numeric IDs if the spec explicitly requires it.
