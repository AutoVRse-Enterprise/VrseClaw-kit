# VRse Storyboard Format Specification

Standard format for authoring VRse training storyboards. The `interpreting-storyboard-specs` skill parses this format into YAML specs, which the `vrse-module-pipeline` implements as Unity scenes + Story JSON.

---

## Document Structure

```
---                              ← YAML frontmatter (metadata)
module: "Module Name"
project: "ProjectName"
defaults:
  firstWarningTimer: 30
  lastWarningTimer: 20
---

# Chapter N - Chapter Name       ← H1 = chapter (chapterIndex = N)

## Objects                        ← Objects declared for this chapter
## Spawn Points                   ← Teleport destinations for this chapter

### Moment N - Moment Name        ← H3 = moment (momentIndex = N)

**OnAwake**                       ← Lifecycle section (bold marker)
**OnStart**
**OnRight** (InOrder|Random)
**OnWrong**
**FirstWarning**
**LastWarning**
**OnEnd**
```

---

## Metadata Header

YAML frontmatter between `---` delimiters at the top of the file:

```yaml
---
module: "Lockout Tagout Training"
project: "LOTO"
formatVersion: 2.0                                     # optional — defaults to 2.0; emits into Story JSON top-level
art_scene: "Assets/Scenes/Art/LOTO_Art.unity"          # loaded additively — contains meshes
dev_scene: "Assets/Scenes/Dev/LOTO_Dev.unity"          # VRse framework scene
story_json: "Assets/StreamingAssets/Story Files/LOTO/LockoutTagout.json"
story_json_mode: new    # new | append
defaults:
  firstWarningTimer: 30          # seconds before onFirstWarning fires
  lastWarningTimer: 20           # seconds before onLastWarning fires
---
```

All four scene/JSON fields are required. The pipeline reads them directly from this frontmatter — no separate `<scene>` block needed when using the storyboard-first flow.

`formatVersion` defaults to `2.0` if omitted. Setting it lower (e.g. `1.0`) triggers the runtime v1 migration that restructures `onRight` — only set explicitly if you know the target runtime expects v1.

---

## Objects Section

Declared under `## Objects` per chapter. Each line:

```
- ObjectName (type) [optional modifiers]
```

**Types:** `grabbable`, `placepoint`, `touchable`, `simple`, `pivot`, `forceps`

**Modifiers:**
- `[source: ArtScenePropName]` — duplicate from art scene. **Optional in the storyboard.** When present it MUST match the EXACT art scene object name (check the Art Object Registry / scene scan). When omitted, the object is *unsourced* — the VRseBot console's catalog **source picker** binds it to a real scanned art object before the build (writing `[source:]` for you). The art scene does **not** need GRB_/TCH_/PP_/SP_ prefixes — sourcing is by exact name + the `(type)` declaration, not by naming convention.
- `[source_parent: ParentName]` — disambiguate when art scene has multiple objects with the same `source` name under different parents (e.g., `[source_parent: Door C]`). **Required** by the Stage 0 preflight whenever `source` matches more than one art object.
- `[position: x, y, z]` — explicit world position (optional — if omitted, pipeline auto-computes from scene geometry)
- `[at: description]` — spatial placement hint (e.g., `[at: on Table rack]`, `[at: near GateValve]`, `[at: on lower shelf]`). Guides auto-placement when no explicit position is given
- `[allows: GrabbableName]` — for placepoints: which grabbable fits
- `[on: SurfaceName]` *(placepoint only)* — opts the placepoint into **spatial inference** with no `_PP` marker required. The pipeline raycasts onto the named surface's top to compute the snap pose and sizes the trigger collider from the `[allows:]` grabbable's bounds × 1.15 (clamped to 0.1–1.0 m per axis). Author specifies only the surface; position, rotation, and collider size are all auto-derived. Marker still wins if present.

> **Auto-rule (grab-lock + placepoint):** if a placepoint's `[allows: X]` grabbable is `GrabLock`-ed anywhere in the storyboard, the spec interpreter automatically emits `properties.force_place: true, properties.held_place_only: false` on the placepoint object in the YAML spec (and downstream `batch_tasks.json`). This is necessary because grab-locked grabbables cannot be released — the default `MetaXRPlacePointWrapper` settings (`forcePlace=false, heldPlaceOnly=true`) require a release gesture to snap, which fails. The auto-rule routes the snap through `OnTriggerStay`, which fires while the locked object is in the trigger volume regardless of held state. No storyboard modifier is needed; detection is automatic. To opt out for a specific placepoint (rare), edit the generated YAML and set `properties.force_place: false` before handing off to the pipeline.

> **Note on naming:** `[vrse_name:]` is no longer a user-facing modifier. The pipeline enforces a single naming axis: **logical name = vrse_name = dev-scene name = JSON Query value**. The duplicate produced by conversion is always renamed to the logical name (the name written before the type in the `## Objects` line). If your art prefab has a different name, declare it via `[source: ArtName]` — conversion bridges the gap by renaming. This eliminates an entire class of silent runtime "object not found" failures.

**Examples:**
```
- GateValveWheel (pivot)
- LockoutCover (grabbable) [source: LOTO_Cover_Prop]
- LockoutCoverPP (placepoint) [allows: LockoutCover]
- PP_AllenKey3mm (placepoint) [allows: AllenKey3mm] [on: ToolTray]    # spatial inference — no _PP marker needed
- WaterGaugeButton (touchable) [position: 2.0, 1.5, 3.0]
- StatusPanel (simple)
- GRB_SafetyDoor_C (pivot) [source: GRB_SafetyDoor_D] [source_parent: Door C]   # logical = dev-scene name; source bridges to art
```

> **Important:** When a `source` modifier IS present it must be the EXACT name as it appears in the art scene; a non-matching `source` HALTs at preflight. When in doubt, **leave `source` off** — an unsourced object is valid, and the console source picker (or the Art Object Registry scan) binds it to a real scanned object before the build. Do not invent or guess exact art names; prefer binding from the catalog. Art-scene naming prefixes (GRB_/TCH_/…) are **not** required.

---

## Spawn Points Section

Declared under `## Spawn Points` per chapter:

```
- SP_Name: Description of location [optional modifiers]
```

**Modifiers:**
- `[near: ObjectA, ObjectB, ...]` — CSV of interactable names the player should stand near. **Enables spatial inference** — the pipeline computes position, rotation, standing distance, and approach direction automatically from the listed objects' bounds and the surrounding scene geometry. No art-scene marker required.

**Resolution priority** (the pipeline tries these in order):
1. Art-scene marker GameObject matching the SP name (e.g., `GateValve_SP`).
2. Name-prefix match (`GateValve_SP` → `GateValve`).
3. `[near: ...]` spatial inference.
4. **HALT** — author must add a marker or a `[near:]` hint.

**The author never specifies distance, yaw, or hand approach.** The system computes them from the `near` targets' bounds and the floor geometry:
- Standing distance = cluster horizontal extent + ~0.5m, clamped to a comfortable arm-reach range.
- Yaw = level rotation (no pitch/roll) facing the centroid of the `near` targets.
- Approach direction = ring-search picks the candidate with the best floor planarity, line-of-sight to the targets, and footprint clearance.

**Examples:**
```
- GateValve_SP: Near gate valve station                                    # legacy — needs GateValve_SP marker in art scene
- MCQ_SP: MCQ evaluation area                                              # legacy — needs MCQ_SP marker
- ToolArea_SP: Pickup area for tools  [near: GRB_Allen_Key_03, GRB_Allen_Key_25]   # spatial inference
- Console_SP: In front of the cover   [near: GRB_Front Cover, GRB_Banana Cover]    # spatial inference
- ControlRoom_SP: At the power button [near: TCH_On Button]                        # spatial inference
```

Referenced by `Teleport: SP_Name` in lifecycle sections regardless of how the SP was placed — the runtime sees only the resolved GameObjectQuery ID.

**Verification:** after the pipeline runs, `VRseBatch/Validate Teleport Reachability` checks every spatial-inference spawn point — for each `near` target it confirms the player can reach (≤1.4m) and see (head-height line-of-sight) the target from the spawn point. Failures halt the build at pipeline Step 6.6.

---

## Lifecycle Sections

Each moment has these sections (all optional — omit if empty):

| Section | When it fires | Contains |
|---|---|---|
| **OnAwake** | Moment loads | Actions only (Spawn, Teleport) |
| **OnStart** | After OnAwake | Actions only (VoiceOver, Highlight, Timer, MCQ) |
| **OnRight** | User does correct action | Trigger + response actions |
| **OnWrong** | User does wrong action | Trigger + consequence actions |
| **FirstWarning** | Timer (default 30s) | Actions only (Haptics, VoiceOver) |
| **LastWarning** | Timer (default 20s) | Actions only (Haptics, VoiceOver) |
| **OnEnd** | Moment completes | Actions only (Despawn, Timer) |

---

## Action Keywords

Use these in any lifecycle section. Each on its own line starting with `- `.

| Keyword | VRse Action | Option | Data |
|---|---|---|---|
| `VoiceOver: "text"` | VoiceOver | Play | `{text, waitForCompletion: true}` |
| `Spawn: ContainerName` | Objects | Spawn | `{waitForCompletion}` |
| `Despawn: ContainerName` | Objects | Despawn | `{waitForCompletion}` |
| `Teleport: SpawnPointName` | Player | Teleport | `{targetTransform: "Name#$ID"}` |
| `Timer: Ns` | TimerAction | Start | `{duration: N, waitForCompletion: true}` |
| `Highlight: ObjectName` | MetaLayerAction | SetActive | `{Outline: true}` |
| `Highlight: ObjectName [op1\|op2\|all]` | MetaLayerAction | SetActive | `{Outline: true, targetRoleSetId: N}` |
| `Highlight: ObjectName [label: "text"] [color: #hex] [width: N]` | MetaLayerAction | Edit + SetActive | `{Outline: {outlineColor, outlineWidth, setActive}, Label: {labelText, setActive}}` |
| `Unhighlight: ObjectName` | MetaLayerAction | SetActive | `{Outline: false}` |
| `Unhighlight: ObjectName [op1\|op2\|all]` | MetaLayerAction | SetActive | `{Outline: false, targetRoleSetId: N}` |
| `SFX: clip_name` | SFXPlayer | Play | `{audioClipName}` |
| `SFX: clip_name [volume: N] [range: N]` | SFXPlayer | Play | `{audioClipName, setVolume, audioRange}` |
| `Animation: clip_name on ObjectName` | Animation | Play | `{_clipName, waitForCompletion}` |
| `Animation: clip_name` *(no `on Object` — emits with `Query: "", ID: -1`)* | Animation | Play | `{_clipName, waitForCompletion}` |
| `Haptics: intensity, duration` | HapticsAction | Both | `{hapticIntensity: I, hapticDuration: D}` |
| `GrabUnlock: ObjectName` | GrabLockAction | GrabUnlock | `{waitForCompletion}` |
| `GrabUnlock: ObjectName [forceRelease]` | GrabLockAction | GrabUnlock | `{forceRelease: true}` |
| `GrabUnlock: ObjectName [forceRelease] [op1\|op2]` | GrabLockAction | GrabUnlock | `{forceRelease: true, targetRoleSetId: N}` |
| `UnlockRotation: ObjectName` | PivotRotateLimiterAction | Unlock | `{waitForCompletion}` |
| `MoveObject: ObjectName to TargetName [speed: N]` | Objects | AnimatePosition | `{lerpSpeed, targetTransform}` |
| `EnableGrab: ObjectName` | Objects | SetComponentProperty | `{component: "Grabbable", property: "isGrabbable", propertyValue: "true"}` |
| `DisableGrab: ObjectName` | Objects | SetComponentProperty | `{component: "Grabbable", property: "isGrabbable", propertyValue: "false"}` |
| `EnableGrabFor: ObjectName [op1\|op2\|all]` | GrabbablePropertyChangeAction | ChangeIsGrabbable | `{isGrabbable: true, targetRoleSetId: N}` |
| `DisableGrabFor: ObjectName [op1\|op2\|all]` | GrabbablePropertyChangeAction | ChangeIsGrabbable | `{isGrabbable: false, targetRoleSetId: N}` |
| `SetProperty: ObjectName.ComponentName.fieldName = value` | Objects | SetComponentProperty | `{component: "ComponentName", property: "fieldName", propertyValue: "value"}` |
| `ForceRelease: ObjectName` | Objects | SetComponentProperty | `{component: "Grabbable", property: "isGrabbable", propertyValue: "true", forceRelease: true}` |
| `GuidanceArrow: ObjectName` | TargetGuidanceArrowAction | Override | `{targetGameObject: "Name#$ID", waitForCompletion: true}` |
| `GuidanceArrow: disable` | TargetGuidanceArrowAction | Disable | `{waitForCompletion: false}` |
| `GrabLock: ObjectName` | GrabLockAction | GrabLock | `{waitForCompletion: false}` |
| `HMISwap: ScreenA → ScreenB` | Objects (Despawn ScreenA) + Objects (Spawn ScreenB) | — | `{waitForCompletion: false}` each |
| `Highlight: [X1, X2, X3]` *(multi-target shorthand)* | MetaLayerAction × N (one per target) | SetActive or Edit | one full Data payload per target — modifiers `[label/color/width]` apply to all listed targets |
| `LockMovement` | Player | LockMovement | — |
| `UnlockMovement` | Player | UnlockMovement | — |
| `CameraFade: in/out/inout` | Player | CameraFade | `{fadeType, fadeDuration, waitForCompletion}` |
| `ToastMessage: "text"` | ToastMessage | Show | `{message, messageType}` |
| `ChecklistUIToggle: ["item1", "item2"]` | ChecklistUIToggle | Configure | `{toggleInfos}` |
| `ChecklistUIToggle.Check: N` | ChecklistUIToggle | Check | `{index: N}` |
| `UIText: "text" on PanelName` | UIPropertyChange | SetText | `{text}` |
| `VFX: effect_name` | ScriptableAction | *(custom)* | CUSTOM REQUIRED |

**Role modifier mapping:** `[op1]` → `targetRoleSetId: 1`, `[op2]` → `targetRoleSetId: 2`, `[all]` → `targetRoleSetId: 0`

### MCQ Action

Multi-line block format:

```markdown
- MCQ:
  question: "What is the purpose of LOTO?"
  options: ["Testing", "Tagging", "Numbering", "Pegging"]
  correct: [1]
  showDuration: 5
  answerDescription: "Explanation text"
```

Maps to: `MCQResponseAction`, Option: `""`, Data: `{questionIndex, questionText, optionsList, correctOptionIndex, showAnswerDuration, answerDescriptionText}`

---

## Trigger Keywords

Used **only** inside `**OnRight**` and `**OnWrong**` sections. Each trigger starts with `- Trigger:` and response actions are indented under it.

| Keyword | VRse Trigger | Option | Data |
|---|---|---|---|
| `Trigger: User grabs ObjectName` | GrabbableTrigger | Grab | `{handOption: "Any", targetRoleSetId: 0, Type: 0}` |
| `Trigger: User grabs ObjectName [op1\|op2]` | GrabbableTrigger | Grab | `{handOption: "Any", targetRoleSetId: N, Type: 0}` |
| `Trigger: User grabs ObjectName [right hand]` | GrabbableTrigger | Grab | `{handOption: "Right", targetRoleSetId: 0, Type: 1}` |
| `Trigger: User grabs ObjectName [left hand]` | GrabbableTrigger | Grab | `{handOption: "Left", targetRoleSetId: 0, Type: 1}` |
| `Trigger: User grabs ObjectName [right hand] [op2]` | GrabbableTrigger | Grab | `{handOption: "Right", targetRoleSetId: 2, Type: 1}` |
| `Trigger: User releases ObjectName` | GrabbableTrigger | Release | `{handOption: "Any"}` |
| `Trigger: User touches ObjectName` | HandTouchTrigger | Touch | — |
| `Trigger: User places ObjectName into PlacePointName` | PlacePointTrigger | CorrectPlace | `{grabbableName: "Name#$ID"}` |
| `Trigger: User places ObjectName into PlacePointName [disableGrabOnPlace]` | PlacePointTrigger | CorrectPlace | `{disableGrabOnPlace: true}` |
| `Trigger: User places ObjectName into PlacePointName [disableGrabOnPlace] [disablePlacePointOnPlace]` | PlacePointTrigger | CorrectPlace | Both flags |
| `Trigger: User clicks ButtonName` | UIButtonTrigger | OnClick | — |
| `Trigger: User clicks ButtonName [op1]` | UIButtonTrigger | OnClick | `{targetRoleSetId: 1}` |
| `Trigger: User enters ZoneName` | CollisionTrigger | Enter | `{targetCollisionGameObject: "Player", isTrigger: true}` |
| `Trigger: ObjectName enters ZoneName [isTrigger]` | CollisionTrigger | Enter | `{targetCollisionGameObject: "ObjectName#$ID", isTrigger: true}` |
| `Trigger: User rotates ObjectName to min` | PivotRotateLimiterTrigger | Min | — |
| `Trigger: User rotates ObjectName to min [lockOnReach]` | PivotRotateLimiterTrigger | Min | `{lockOnReach: true}` |
| `Trigger: User rotates ObjectName to max` | PivotRotateLimiterTrigger | Max | — |
| `Trigger: User rotates ObjectName to max [lockOnReach]` | PivotRotateLimiterTrigger | Max | `{lockOnReach: true}` |
| `Trigger: User rotates ObjectName to max [lockOnReach] [op2]` | PivotRotateLimiterTrigger | Max | `{lockOnReach: true, targetRoleSetId: 2}` |
| `Trigger: ObjectName reaches bounds [boundType: rotation]` | TransformBoundsTrigger | Single | `{boundType, lockOnReach}` |
| `Trigger: User answers MCQ` | MCQResponseTrigger | AnyResponse | — |
| `Trigger: Any of [Obj1, Obj2, Obj3] touched` | AnyTrigger | Touch | `{triggerFrom: "Any"}` |
| `Trigger: Custom — description` | ScriptableTrigger | — | CUSTOM REQUIRED |

**Note on Type field:** `Type: 0` = any hand (default for all grabs), `Type: 1` = hand-specific (requires `handOption` set to `"Right"` or `"Left"`). All existing grabs without a hand modifier use `Type: 0`.

### Trigger Response Actions

Actions under a trigger are indented with 2 spaces:

```markdown
- Trigger: User grabs LockoutCover
  - GrabUnlock: LockoutCover [forceRelease]
  - Haptics: 0.5, 0.5
  - SFX: grab_sound
  - VoiceOver: "Good, now place it."
  - Unhighlight: LockoutCover
  - Highlight: LockoutCoverPP
```

### Multi-step OnRight

When a moment has multiple sequential triggers, list them in order:

```markdown
**OnRight** (InOrder)
- Trigger: User grabs ObjectA
  - VoiceOver: "Now place it."
  - Highlight: PlacePointA
- Trigger: User places ObjectA into PlacePointA
  - VoiceOver: "Perfect!"
  - Unhighlight: PlacePointA
```

Use `(Random)` when any trigger can fire first:

```markdown
**OnRight** (Random)
- Trigger: User touches ButtonA
  - VoiceOver: "Button A pressed."
- Trigger: User touches ButtonB
  - VoiceOver: "Button B pressed."
```

---

## Dual-Role Modules

Some modules involve two operators working together. Use `[op1]` and `[op2]` modifiers to assign interactions to specific operators.

### Operator Convention

| Operator | Role | Typical Tasks |
|---|---|---|
| `[op1]` | Operator 1 | HMI / screen interactions (clicks buttons) |
| `[op2]` | Operator 2 | Physical interactions (grabs objects, turns valves) |

### Role Modifier Syntax

Append `[op1]` or `[op2]` to any action or trigger line:

```markdown
- EnableGrabFor: SafetyDoor_A [op2]        ← Only Op2 can grab
- DisableGrabFor: SafetyDoor_A [op1]       ← Disable for Op1
- Highlight: SafetyDoor_A_01 [op2]         ← Outline visible to Op2
- VoiceOver: "Operator two, open guard."   ← Plays for all (omit modifier)
- Trigger: User grabs SafetyDoor_A [op2]   ← Only Op2's grab counts
- Trigger: User clicks ButtonName [op1]    ← Only Op1's click counts
```

### Hand Specificity

When an object must be grabbed with a specific hand:

```markdown
- Trigger: User grabs ObjectName [right hand] [op2]
- Trigger: User grabs ObjectName [left hand] [op1]
```

This sets `handOption: "Right"/"Left"` and `Type: 1` on the trigger.

### HMI Screen Transitions

Use `HMISwap:` in OnEnd to transition between HMI screens:

```markdown
**OnEnd**
- HMISwap: DefaultHMIScreen1 → StartTurretScreen
```

Expands to: `Objects.Despawn(DefaultHMIScreen1)` + `Objects.Spawn(StartTurretScreen)` (both `waitForCompletion: false`).

### Complete Dual-Role Moment Example

```markdown
### Moment 1 - Open the Safety Door A

**OnStart**
- Spawn: SafetyDoorA_ToolTip
- Highlight: SafetyDoor_A_01 [op2]
- VoiceOver: "Operator two, open guard A."
- DisableGrabFor: SafetyDoor_A [op1]
- EnableGrabFor: SafetyDoor_A [op2]
- UnlockRotation: SafetyDoor_A
- GuidanceArrow: SafetyDoor_A_01

**OnRight** (InOrder)
- Trigger: User grabs SafetyDoor_A [op2]
  - Unhighlight: SafetyDoor_A_01
  - Spawn: OpenSafetyGlassA_GhostHighlight
  - Despawn: SafetyDoorA_ToolTip
  - GuidanceArrow: disable
- Trigger: User rotates SafetyDoor_A to max [lockOnReach] [op2]
  - Despawn: OpenSafetyGlassA_GhostHighlight
  - DisableGrabFor: SafetyDoor_A [all]
```

---

## Rules for Storyboard Authors

1. **Chapter = `#`**, Moment = `###`** — one level of nesting
2. **Trigger:** always starts with `Trigger:` — never use bare action descriptions for interactions
3. **Response actions** under a trigger are indented with 2 spaces (`  - action`)
4. **Objects persist across moments** within the same chapter — only Despawn at chapter end
5. **Spawn** the chapter container in the first moment's OnAwake
6. **Despawn** in the last moment's OnEnd
7. **Container naming**: `CHAPTER {N+1} - {CHAPTER_NAME_UPPER}` (e.g., chapter 0 → `CHAPTER 1 - ...`)
8. **VFX** is always custom — flag it but developers implement the C# class
9. **Haptics** uses two numbers: `intensity, duration` (both 0-1 range for intensity, seconds for duration)
10. **MCQ** uses the multi-line block format with question/options/correct/showDuration
11. **Role modifiers** `[op1]`/`[op2]` can be added to any action or trigger line — maps to `targetRoleSetId: 1` or `2`
12. **Hand modifiers** `[right hand]`/`[left hand]` on grab triggers set `handOption + Type: 1`
13. **HMISwap:** is OnEnd-only — expands to paired Despawn + Spawn
14. **GuidanceArrow target** is the mesh object (`ObjectName_01`), not the grabbable — the system object queried is always `TriggerQueryObjectGuider`
15. **Tool-to-target collision** — when a held tool (grabbable) must physically contact a target (e.g., Allen key into screw), use `Trigger: ToolName enters ZoneName [isTrigger]` instead of `User touches`. The zone object is `(simple)` with a `Box Collider (Is Trigger)` in the art scene. The trigger Query is the zone, and `targetCollisionGameObject` is the tool. Gate with `Trigger: User grabs ToolName` + `GrabLock: ToolName` first so the tool stays in hand
16. **Moment granularity** — do NOT collapse SOP sub-steps into one moment to "reduce slop". Every operator decision and every tool handoff is its own moment. A 5-step SOP procedure becomes 5 moments, not 1. Collapsed moments lose training-grade decision points and degrade the OnWrong-gate signal. Author intent is canonical — the framework should not auto-collapse. Each moment is a memory-formation event: the learner encodes a decision, an action, and a consequence. Collapsing two operator decisions into one moment halves the feedback opportunities and degrades the OnWrong gate's diagnostic specificity.
17. **Custom warning VO per moment** — author each moment's `**FirstWarning**` and `**LastWarning**` with VO text **specific to that moment's expected action**. Generic frontmatter-default warnings ("you are stuck") are useless to the learner. Specific warnings ("Pick up the 3mm Allen key from the trolley") guide the user back on track.
18. **`Spawn:` and `Despawn:` accept any named object** — not just chapter containers. Authors can spawn individual objects (placepoints, ghost meshes, tooltips) at any lifecycle slot, including inside trigger response actions (mid-trigger reveal pattern, see Patterns section).

---

## Authoring Patterns

These are recurring patterns across reference storyboards. Compose from existing keywords; no new framework support required.

### Pattern A — Tool pickup, use, and return-to-trolley

For every tool the operator must use (Allen keys, screwdrivers, applicators), follow a consistent pickup → use → return cycle. The placepoint return is **not cosmetic** — it gates the next moment's tool selection and reinforces tool-handling discipline.

```markdown
### Moment - Use Tool X to Operate on Targets

**OnAwake**
- Spawn: ToolX
- Spawn: PP_ToolX               # placepoint where tool returns

**OnStart**
- Highlight: ToolX [color: #00FF00]
- VoiceOver: "Pick up the X tool."
- EnableGrabFor: ToolX

**OnRight** (InOrder)
- Trigger: User grabs ToolX
  - GrabLock: ToolX             # locks the tool in hand
  - Unhighlight: ToolX
  - Highlight: Target1
- Trigger: ToolX enters Target1 [isTrigger]
  - (response per Pattern B below)
- Trigger: ToolX enters TargetN [isTrigger]
  - (final target response)
  - VoiceOver: "All targets cleared. Place the tool back on the trolley."
  - Highlight: PP_ToolX
- Trigger: User places ToolX into PP_ToolX
  - Unhighlight: PP_ToolX
  - GrabUnlock: ToolX [forceRelease]
```

### Pattern B — Multi-screw batch removal with mid-trigger reveal

Each individual target action is a discrete skill-building event: the trainee must locate, approach, and operate on each screw independently. Chaining them in a single moment preserves the full procedural sequence in the learner's muscle-memory formation while keeping the instructor's chapter map legible.

For N similar targets cleared sequentially with the same tool, chain N collision triggers in `**OnRight** (InOrder)`. Inside each trigger's response actions, **highlight the next target** so the operator always knows what's next. The last trigger highlights the next moment's grabbable (e.g., the cover that's now free).

```markdown
**OnRight** (InOrder)
- Trigger: AllenKey3mm enters Screw1 [isTrigger]
  - Animation: ScrewRemove_3mm
  - Despawn: Screw1
  - Highlight: Screw2          # reveal next target
- Trigger: AllenKey3mm enters Screw2 [isTrigger]
  - Animation: ScrewRemove_3mm
  - Despawn: Screw2
  - Highlight: Screw3
- Trigger: AllenKey3mm enters Screw3 [isTrigger]
  - Animation: ScrewRemove_3mm
  - Despawn: Screw3
  - Highlight: CoverGrabbable  # reveal what's now accessible
  - EnableGrabFor: CoverGrabbable
```

Spawning works the same way — `Spawn: NextObject` placed inside a trigger's response makes the next interactable appear at the right moment.

### Pattern C — Multi-entry OnWrong as a procedural-correctness gate

When a moment has multiple wrong paths (wrong tool, wrong order, wrong sequencing), declare each as a **separate** trigger entry under `**OnWrong**`. Each entry corrects with a specific VO. **Do not collapse multiple wrong paths into one generic OnWrong** — the specificity is the training value.

```markdown
**OnWrong**
- Trigger: User grabs WrongAllenKey25mm
  - VoiceOver: "That's the 2.5mm — wrong size. Use the 3mm Allen key."
  - Haptics: 0.5, 0.4
- Trigger: User grabs WrongAllenKey4mm
  - VoiceOver: "That's the 4mm — too large. Use the 3mm Allen key."
  - Haptics: 0.5, 0.4
- Trigger: User grabs CoverBeforeLoctite
  - VoiceOver: "Apply Loctite to the screw threads BEFORE installing the cover."
  - Haptics: 0.5, 0.4
  - ForceRelease: CoverBeforeLoctite
```

For sequence enforcement (e.g., diagonal screw tightening order), each "wrong screw at this step" is its own OnWrong entry pointing at the correct next screw.

### Pattern D — `Highlight:` payload variations

The `Highlight:` keyword emits `MetaLayerAction`. The framework supports the runtime's full sub-component payload — Outline, Label, Highlighter, GhostHand, Arrow.

| Author syntax | Emits |
|---|---|
| `Highlight: X` | `MetaLayerAction.SetActive` with `{Outline: true, Label: false, Highlighter: false, GhostHand: {ghostHandsState: ""}, targetRoleSetId: 0}` |
| `Highlight: X [color: #hex] [width: N]` | `MetaLayerAction.Edit` with `{Outline: {setActive: true, outlineColor, outlineWidth}, Label: false, Highlighter: false, GhostHand: ...}` |
| `Highlight: X [label: "text"]` | `MetaLayerAction.Edit` with `{Outline: {setActive: true}, Label: {setActive: true, labelText}, ...}` |
| `Highlight: X [label: "text"] [color: #hex] [width: N]` | `MetaLayerAction.Edit` with both Outline and Label populated |
| `Highlight: [X1, X2, X3] [color: #hex]` | One full `MetaLayerAction` per target, all with same modifiers |
| `Unhighlight: X` | `MetaLayerAction.SetActive` with `{Outline: false, Label: false, Highlighter: false, GhostHand: ...}` |

For controlling the `Highlighter` sub-component (a separate Unity MonoBehaviour for a "currently active" glow), include `[highlighter: on/off]` modifier — emitter writes `Highlighter: {setActive, material}` into the Edit payload. **Do NOT emit `"Name": "ObjectHighlighter"` as a top-level action** — that's not a runtime action class; the runtime uses `MetaLayerAction.Edit` with a `Highlighter` sub-component payload.

### Pattern E — Mid-trigger object lifecycle

Both `Spawn:` and `Despawn:` work inside trigger response actions, not just `OnAwake`/`OnEnd`. This lets the author reveal the next interactable exactly when the previous one resolves, without splitting the moment.

```markdown
- Trigger: AllenKey3mm enters LastScrew [isTrigger]
  - Despawn: LastScrew
  - Spawn: PP_CoverReturn       # placepoint appears now, not in a separate moment
  - Spawn: GhostHighlight_Cover # ghost reveal of where the cover will go
  - Highlight: CoverGrabbable
  - EnableGrabFor: CoverGrabbable
```

### Pattern F — `SetProperty:` and `ForceRelease:` for component state

`SetProperty:` is the generic property writer; `ForceRelease:` is sugar for the most common case (releasing a held grabbable from the player's hand).

```markdown
- SetProperty: Detector.RotationHandler.isLocked = false   # unlock rotation
- SetProperty: SafetyDoor.HingeJoint.useMotor = true       # arbitrary component property
- ForceRelease: AllenKey3mm                                # force the player to drop the tool
```

Use `EnableGrab:` / `DisableGrab:` for the `Grabbable.isGrabbable` shorthand on its own; use `SetProperty:` for any other component field.
