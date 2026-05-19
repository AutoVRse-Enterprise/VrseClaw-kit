# Story JSON v2 Schema

> **CRITICAL FORMAT RULES (verified against JsonClasses.cs):**
> - Chapter and Moment both use `"name"` — **NOT** `"chapterName"` or `"momentName"`. Using wrong field names causes empty names in editor (JsonUtility maps by exact field name).
> - `onWrong` is a **bare** `TriggerActionSet[]` array — **NOT** wrapped in `{"triggerActionSets": []}`.
> - `onRight.mode` goes at the **top level** of `TriggerActionSetsWithMode` alongside `triggerActionSets` — **NOT** inside each array element.
> - `onRight.triggerActionSets[]` elements are `TriggerActionSet` objects with `trigger` and `actions` fields — **NOT** `{ mode, triggerActions: [...] }`.

## Top-Level Structure

```json
{
  "name": "Module Name",
  "formatVersion": 2.0,
  "chapters": [ /* Chapter[] */ ],
  "defaults": ""
}
```

## Chapter

```json
{
  "name": "Chapter Name",
  "chapterIndex": 0,
  "vrseTile": "",
  "moments": [ /* Moment[] */ ],
  "defaults": "",
  "studio": { "id": "" }
}
```

## Moment

```json
{
  "name": "Moment Name",
  "momentIndex": 0,
  "onAwake":        { "actions": [ /* Node[] */ ] },
  "onStart":        { "actions": [ /* Node[] */ ] },
  "onWrong":        [ /* TriggerActionSet[] */ ],
  "onRight":        { "mode": "InOrder", "triggerActionSets": [ /* TriggerActionSet[] */ ] },
  "onFirstWarning": { "actions": [ /* Node[] */ ] },
  "onLastWarning":  { "actions": [ /* Node[] */ ] },
  "onEnd":          { "actions": [ /* Node[] */ ] },
  "defaults": "",
  "studio": { "id": "" }
}
```

## Node (Action or Trigger)

```json
{
  "Name": "VoiceOver",
  "ID": -1,
  "Query": "",
  "Option": "Play",
  "Data": "{\"text\":\"Hello world.\",\"waitForCompletion\":true}",
  "Type": 0
}
```

## ActionSet

```json
{
  "actions": [
    { "Name": "...", "ID": -1, "Query": "", "Option": "...", "Data": "", "Type": 0 }
  ]
}
```

## TriggerActionSet

```json
{
  "trigger": {
    "Name": "GrabbableTrigger",
    "ID": -1,
    "Query": "ObjectName",
    "Option": "Grab",
    "Data": "",
    "Type": 1
  },
  "actions": [
    { "Name": "VoiceOver", "ID": -1, "Query": "", "Option": "Play", "Data": "...", "Type": 0 }
  ]
}
```

## TriggerActionSetsWithMode (onRight only)

```json
{
  "mode": "InOrder",
  "triggerActionSets": [
    {
      "trigger": { /* Node with Type: 1 */ },
      "actions": [ /* Node[] with Type: 0 */ ]
    }
  ]
}
```

Mode values: `"InOrder"` | `"Any"` | `"Random"`

---

## Annotated Example: Touch Interaction Moment

```json
{
  "name": "Touch Trigger",
  "momentIndex": 0,
  "onAwake": {
    "actions": [
      {
        "Name": "Objects",          // Spawn/Despawn container
        "ID": 485368,               // QueryObjectId of container (or -1 for name resolution)
        "Query": "CHAPTER 1 - TOUCH", // Container GameObject name
        "Option": "Spawn",          // "Spawn" or "Despawn"
        "Data": "",                 // First spawn can be empty; subsequent use {"waitForCompletion":true}
        "Type": 0                   // 0 = Action
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "VoiceOver",
        "ID": -1,                   // VoiceOver never targets an object
        "Query": "",                // Always empty for VoiceOver
        "Option": "Play",           // Always "Play"
        "Data": "{\"text\":\"Welcome to the tutorial.\",\"waitForCompletion\":true}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],                    // Empty array if no wrong interactions
  "onRight": {
    "mode": "InOrder",              // Steps must be completed sequentially
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "HandTouchTrigger",
          "ID": 44110,              // QueryObjectId of touchable object
          "Query": "MetaXRBaseItem", // Object name in scene
          "Option": "Touch",        // "Touch" or "Untouch"
          "Data": "",
          "Type": 1                 // 1 = Trigger
        },
        "actions": [
          {
            "Name": "VoiceOver",
            "ID": -1,
            "Query": "",
            "Option": "Play",
            "Data": "{\"text\":\"Touched Successfully.\",\"waitForCompletion\":true}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": {
    "actions": [
      {
        "Name": "VoiceOver",
        "ID": -1,
        "Query": "",
        "Option": "Play",
        "Data": "{\"text\":\"Great job!\",\"waitForCompletion\":true}",
        "Type": 0
      }
    ]
  },
  "defaults": "",
  "studio": { "id": "" }
}
```

## PlacePoint with #$ Reference Example

```json
{
  "trigger": {
    "Name": "PlacePointTrigger",
    "ID": 756807,
    "Query": "MetaXRPlacePoint - Normal",
    "Option": "Place",
    "Data": "{\"grabbableName\":\"MetaXRGrabbable - Cube#$843879\"}",
    "Type": 1
  },
  "actions": [
    {
      "Name": "VoiceOver",
      "ID": -1,
      "Query": "",
      "Option": "Play",
      "Data": "{\"text\":\"Placed successfully.\",\"waitForCompletion\":true}",
      "Type": 0
    }
  ]
}
```

The `#$` separator in `grabbableName` connects the grabbable's display name to its QueryObjectId. Format: `"ObjectName#$ID"`. The framework's `SetupData` method parses this to resolve the reference at runtime.

## Common Patterns

### Moment Transition (Despawn old, Spawn new)
```json
"onAwake": {
  "actions": [
    { "Name": "Objects", "ID": -1, "Query": "CHAPTER 1", "Option": "Despawn", "Data": "{\"waitForCompletion\":true}", "Type": 0 },
    { "Name": "Objects", "ID": -1, "Query": "CHAPTER 2", "Option": "Spawn", "Data": "{\"waitForCompletion\":true}", "Type": 0 }
  ]
}
```

### Sequential Trigger Chain (InOrder)
User must grab, then place, then release — each step triggers feedback.

### Any-of Trigger (Any mode)
User can complete any one of multiple triggers to progress.
