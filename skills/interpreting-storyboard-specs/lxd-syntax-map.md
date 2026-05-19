# LXD Syntax Map

When the file is in **LXD format**, use this table to translate each line to its YAML equivalent. Apply during Steps 1–2 parsing.

## LXD Object Registry → YAML objects list

The LXD `## Object Registry` table is a **global** object list (not per-chapter). Columns: `Name | Type | Shared | Source Object | Chapter | Notes`

- `Shared: yes` → `shared: true`, place under `QueryObjects` root
- `Shared: no`, `Chapter: N` → chapter-exclusive, goes in that chapter's container
- `Source Object: X` (non-empty) → `source_object: "X"`
- `Source Object: —` → no `source_object` field
- `Chapter: —` → shared, no chapter assignment
- `placepoint` rows: parse `allowed_grabbables` from Notes column (e.g. `allowed_grabbables: [LockoutCover]`)

## LXD Spawn Points → YAML spawn_points

The LXD `## Spawn Points` table is **global** (not per-chapter). Columns: `Name | Description`
Map directly to `spawn_points` list entries.

## LXD Action Syntax → YAML actions

| LXD line | YAML action / option / data |
|---|---|
| `PlayerTeleport: [Name#$ID]` | `action: Player, option: Teleport, data: {targetTransform: "Name#$ID"}` |
| `Objects,Spawn: [Name]` | `action: Objects, query: "Name", option: Spawn` |
| `Objects,Despawn: [Name]` | `action: Objects, query: "Name", option: Despawn, data: {waitForCompletion: true}` (if followed by Spawn) |
| `Objects,Despawn: [Name] → waitForCompletion: true` | `action: Objects, query: "Name", option: Despawn, data: {waitForCompletion: true}` |
| `Objects,AnimatePosition: [X] → lerpSpeed: N, target: Y#$ID` | `action: ObjectAnimationAction, query: "X", option: PositionRotation, data: {lerpDuration: N, targetTransform: "Y#$ID"}` |
| `MetaLayer,Edit: [X] → Label: "T", Outline: #hex, outlineWidth: N` | `action: MetaLayerAction, query: "X", option: Edit, data: {Label: {labelText: "T"}, Outline: {outlineColor: "#hex", outlineWidth: N}}` |
| `MetaLayer,SetActive: [X] → Outline: on` | `action: MetaLayerAction, query: "X", option: SetActive, data: {Outline: true}` |
| `MetaLayer,SetActive: [X] → Outline: off` | `action: MetaLayerAction, query: "X", option: SetActive, data: {Outline: false}` |
| `MetaLayer,SetActive: [X] → Outline: on, Label: on` | `data: {Outline: true, Label: true}` |
| `MetaLayer,SetActive: [X] → Outline: off, Label: off` | `data: {Outline: false, Label: false}` |
| `GrabbableProperty: [X] → isGrabbable: true` | `action: GrabbablePropertyChangeAction, query: "X", option: ChangeIsGrabbable, data: {isGrabbable: true}` |
| `GrabbableProperty: [X] → isGrabbable: false` | `action: GrabbablePropertyChangeAction, query: "X", option: ChangeIsGrabbable, data: {isGrabbable: false}` |
| `GrabLock,Unlock: [X] → forceRelease: true` | `action: GrabLockAction, query: "X", option: GrabUnlock, data: {forceRelease: true}` |
| `GrabLock,Unlock: [X]` | `action: GrabLockAction, query: "X", option: GrabUnlock, data: {waitForCompletion: true}` |
| `PivotRotateLimiterAction,Unlock: [X]` | `action: PivotRotateLimiterAction, query: "X", option: Unlock, data: {waitForCompletion: true}` |
| `TimerAction: Ns, waitForCompletion: true` | `action: TimerAction, query: "CountdownTimer", option: Start, data: {duration: N, waitForCompletion: true}` |
| `TimerAction: N secs, waitForCompletion: true` | same as above — strip "secs"/"sec" to get N |
| `Animation,Play: [X] → clip: "Y" \| waitForCompletion: true` | `action: Animation, query: "X", option: Play, data: {_clipName: "Y", waitForCompletion: true}` |
| `Haptics: Both \| intensity: N \| duration: N` | `action: HapticsAction, option: Both, data: {hapticIntensity: N, hapticDuration: N}` |
| `SFX: "path" \| volume: N` | `action: SFXPlayer, option: Play, data: {audioClipName: "path", setVolume: N}` |
| `MCQResponse: [X]` block with indented fields | `action: MCQResponseAction, query: "X", option: "", data: {questionIndex, questionText, optionsList, correctOptionIndex, showAnswerDuration, answerDescriptionText}` |

**MCQResponse field mapping (LXD → YAML data):**
- `questionIndex: N` → `questionIndex: N`
- `questionText: "..."` → `questionText: "..."`
- `options: [...]` → `optionsList: [...]`
- `correctOption: [N]` → `correctOptionIndex: [N]`
- `showAnswerDuration: N secs` → `showAnswerDuration: N`
- `answerDescriptionText: "..."` → `answerDescriptionText: "..."`

## LXD Trigger Syntax → YAML triggers

| LXD trigger line | YAML trigger / option / data |
|---|---|
| `Trigger: GrabbableTrigger [X] → Grab, handOption: Any` | `trigger: GrabbableTrigger, query: "X", option: Grab, data: {handOption: "Any"}` |
| `Trigger: GrabbableTrigger [X] → Release, handOption: Any` | `trigger: GrabbableTrigger, query: "X", option: Release, data: {handOption: "Any"}` |
| `Trigger: PlacePointTrigger [X] → CorrectPlace \| grabbableName: Y#$ID \| disableGrabOnPlace: true \| disableRigidbodyOnPlace: true` | `trigger: PlacePointTrigger, query: "X", option: CorrectPlace, data: {grabbableName: "Y#$ID", disableGrabOnPlace: true, disableRigidbodyOnPlace: true}` |
| `Trigger: PlacePointTrigger [X] → CorrectPlace \| grabbableName: Y#$ID \| disableGrabOnPlace: true` | same, without `disableRigidbodyOnPlace` |
| `Trigger: HandTouchTrigger [X] → Touch` | `trigger: HandTouchTrigger, query: "X", option: Touch` |
| `Trigger: CollisionTrigger [Zone] → Enter \| targetCollisionGameObject: Player \| isTrigger: true` | `trigger: CollisionTrigger, query: "Zone", option: Enter, data: {targetCollisionGameObject: "Player", isTrigger: true}` |
| `Trigger: CollisionTrigger [Zone] → Enter \| targetCollisionGameObject: ToolName#$ID \| isTrigger: true` | `trigger: CollisionTrigger, query: "Zone", option: Enter, data: {targetCollisionGameObject: "ToolName#$ID", isTrigger: true}` |
| `Trigger: PivotRotateLimiterTrigger [X] → Min, lockOnReach: true` | `trigger: PivotRotateLimiterTrigger, query: "X", option: Min, data: {lockOnReach: true}` |
| `Trigger: PivotRotateLimiterTrigger [X] → Max, lockOnReach: true` | `trigger: PivotRotateLimiterTrigger, query: "X", option: Max, data: {lockOnReach: true}` |
| `Trigger: TransformBoundsTrigger [X] → RotationMaxX \| lockOnReach: true \| snapToExactBounds: true` | `trigger: TransformBoundsTrigger, query: "X", option: Single, data: {boundType: "RotationMaxX", lockOnReach: true, snapToExactBounds: true}` |
| `Trigger: TransformBoundsTrigger [X] → RotationMinX \| lockOnReach: true \| snapToExactBounds: true` | `trigger: TransformBoundsTrigger, query: "X", option: Single, data: {boundType: "RotationMinX", lockOnReach: true, snapToExactBounds: true}` |
| `Trigger: MCQResponseTrigger [X] → AnyResponse` | `trigger: MCQResponseTrigger, query: "X", option: AnyResponse` |

## LXD Special Lines

| LXD line | Meaning |
|---|---|
| `- (no steps — progresses automatically)` | `on_right: {mode: Random, steps: []}` — auto-advance moment |
| `- (no then actions)` | `then: []` — trigger fires but no response actions |
| `*(chapterIndex: N)*` under chapter heading | Use N as `chapterIndex` |
| `*(momentIndex: N \| firstWarningTimer: Xs \| lastWarningTimer: Ys)*` | Use N as `momentIndex`; X/Y as warning timers for that moment |
