# Action Catalog

All VRse action types. Use `"Type": 0` for all actions.

> **Source of truth:** `Assets/VRseBuilder/_Core/Runtime/Scripts/Framework/_Constants.cs` (action Name strings) and `Gameplay/Actions.cs` (class definitions). Names below are the **exact strings** the runtime dispatches on.

---

## 1. VoiceOver
Plays TTS narration at runtime. **No Query needed.**

| Field | Value |
|---|---|
| Name | `"VoiceOver"` |
| Query | `""` |
| Option | `"Play"` |
| Data | `{"text":"...", "waitForCompletion":true}` |

```json
{
  "Name": "VoiceOver", "ID": -1, "Query": "",
  "Option": "Play",
  "Data": "{\"text\":\"Pick up the fire extinguisher.\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `text` (string, required), `waitForCompletion` (bool, default false)

---

## 2. Objects
Spawns or Despawns a container GameObject.

| Option | Effect |
|---|---|
| `Spawn` | SetActive(true) on target |
| `Despawn` | SetActive(false) on target |

```json
{
  "Name": "Objects", "ID": -1, "Query": "CHAPTER 1 - PICKUP",
  "Option": "Spawn", "Data": "", "Type": 0
}
```

**Data fields:** `waitForCompletion` (bool) — set `true` for sequential Spawn/Despawn after the first.

> **⚠️ DEPRECATED — `AnimatePosition` on `Objects` is the old format. Use `ObjectAnimationAction` (see §21) for all position/rotation/scale animations.**

### SetComponentProperty option
Sets a serialized property on any component via reflection.

```json
{
  "Name": "Objects", "ID": -1, "Query": "ObjectName",
  "Option": "SetComponentProperty",
  "Data": "{\"component\":\"Grabbable\",\"property\":\"isGrabbable\",\"propertyValue\":\"true\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `component` (string — component type name), `property` (string — field name), `propertyValue` (string — value to set), `waitForCompletion` (bool)

---

## 3. Animation
Controls Animation or Animator components. Class is `AnimationAction`; emitted Name is `"Animation"`.

| Option | Effect |
|---|---|
| `Play` | Play clip from beginning |
| `Stop` | Stop and rewind |
| `Pause` | Freeze at current frame |
| `Resume` | Resume from paused state |

```json
// Targeted (Animator on a specific GameObject)
{
  "Name": "Animation", "ID": -1, "Query": "SampleAnim_Cube",
  "Option": "Play",
  "Data": "{\"_clipName\":\"ScaleInAndOut\",\"waitForCompletion\":true}",
  "Type": 0
}

// Untargeted — `Query: ""` plays on a default Animator if found in the scene
{
  "Name": "Animation", "ID": -1, "Query": "",
  "Option": "Play",
  "Data": "{\"_clipName\":\"GenericClip\",\"waitForCompletion\":false}",
  "Type": 0
}
```

**Data fields:** `_clipName` (string, required — note the underscore prefix), `waitForCompletion` (bool)

---

## 4. Player
Controls player rig behavior.

| Option | Effect |
|---|---|
| `Teleport` | Teleport player to target transform |
| `LockMovement` | Disable player locomotion |
| `UnlockMovement` | Re-enable player locomotion |
| `LockRotation` | Disable player rotation |
| `UnlockRotation` | Re-enable player rotation |
| `CameraFade` | Fade camera in/out/in-out |

```json
// Teleport
{
  "Name": "Player", "ID": -1, "Query": "",
  "Option": "Teleport",
  "Data": "{\"targetTransform\":\"SpawnPoint#$123456\",\"shouldFade\":true,\"fadeDuration\":0.5}",
  "Type": 0
}

// CameraFade
{
  "Name": "Player", "ID": -1, "Query": "",
  "Option": "CameraFade",
  "Data": "{\"fadeType\":\"FadeInOut\",\"fadeDuration\":1.0,\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields (Teleport):** `targetTransform` (string `"Name#$ID"`, required), `shouldFade` (bool), `fadeDuration` (float)
**Data fields (CameraFade):** `fadeType` ("FadeIn"|"FadeOut"|"FadeInOut"), `fadeDuration` (float), `waitForCompletion` (bool)

---

## 5. TimerAction
Controls a countdown timer on the target GameObject. Emitted Name is `"TimerAction"`.

| Option | Effect |
|---|---|
| `Start` | Start countdown for `duration` seconds |
| `Reset` | Reset to initial state |

```json
{
  "Name": "TimerAction", "ID": -1, "Query": "CountDownTimer",
  "Option": "Start",
  "Data": "{\"duration\":30,\"waitForCompletion\":false}",
  "Type": 0
}
```

**Data fields:** `duration` (float, seconds), `waitForCompletion` (bool)

**System object:** the conventional Query is `"CountDownTimer"` (capital D) — the system timer object placed under `#h2 Vrse System` in the dev scene.

---

## 6. SFXPlayer
Controls a SFX audio source on the target GameObject. Class is `SFXPlayerAction`; emitted Name is `"SFXPlayer"`.

| Option | Effect |
|---|---|
| `Play` | Play audio clip once |
| `PlayLoop` | Play audio clip on loop |
| `StopAndSkip` | Stop playback and skip to next |

```json
{
  "Name": "SFXPlayer", "ID": -1, "Query": "AudioObject",
  "Option": "Play",
  "Data": "{\"audioClipName\":\"FireExtinguisher_SFX\",\"waitForCompletion\":true,\"audioRange\":5.0,\"setVolume\":0.8}",
  "Type": 0
}
```

**Data fields:** `audioClipName` (string), `waitForCompletion` (bool), `audioRange` (float), `setVolume` (float 0–1)

---

## 7. ToastMessage
Shows a toast notification overlay. **No Query needed.**

```json
{
  "Name": "ToastMessage", "ID": -1, "Query": "",
  "Option": "",
  "Data": "{\"message\":\"Incorrect! Try again.\",\"messageType\":\"Wrong\",\"duration\":2.5}",
  "Type": 0
}
```

**Data fields:** `message` (string), `messageType` ("Default"|"Wrong"|"Correct"), `duration` (float)

---

## 8. MCQResponseAction
Presents a multiple-choice question panel. Class is `MCQResponseAction`; emitted Name is `"MCQResponseAction"`. **No Query needed.**

```json
{
  "Name": "MCQResponseAction", "ID": -1, "Query": "MCQ EVALUATION PANEL",
  "Option": "",
  "Data": "{\"questionIndex\":1,\"questionText\":\"What is the first step?\",\"optionsList\":[\"Pick it up\",\"Call 911\",\"Run away\"],\"correctOptionIndex\":[0],\"showAnswerDuration\":3,\"answerDescriptionText\":\"Always pick up the extinguisher first.\"}",
  "Type": 0
}
```

**Data fields:** `questionIndex` (int), `questionText` (string), `optionsList` (string[]), `correctOptionIndex` (int[] — array of 0-based indices), `showAnswerDuration` (float), `answerDescriptionText` (string — explanation shown after answer)

> **Note:** Option is an empty string `""` — not a named option.

---

## 9. ChecklistUIToggle
Controls a checklist panel. **Name is `"ChecklistUIToggle"` — NOT `"ChecklistUI"`.**

| Option | Effect |
|---|---|
| `Configure` | Set up checklist with titles and toggles |
| `Check` | Mark item as done |
| `Uncheck` | Mark item as not done |
| `Current` | Highlight item as current step |

> **Index starts from 1**, not 0.

```json
// Configure checklist
{
  "Name": "ChecklistUIToggle", "ID": -1, "Query": "ChecklistPanel",
  "Option": "Configure",
  "Data": "{\"titleText\":\"Safety Steps\",\"toggleInfos\":[\"Step 1: Pick up\",\"Step 2: Aim\",\"Step 3: Squeeze\"],\"waitForCompletion\":true}",
  "Type": 0
}

// Check item (mark complete)
{
  "Name": "ChecklistUIToggle", "ID": -1, "Query": "ChecklistPanel",
  "Option": "Check",
  "Data": "{\"index\":1,\"moveToNext\":true,\"waitForCompletion\":false}",
  "Type": 0
}

// Highlight current step
{
  "Name": "ChecklistUIToggle", "ID": -1, "Query": "ChecklistPanel",
  "Option": "Current",
  "Data": "{\"index\":2,\"waitForCompletion\":false}",
  "Type": 0
}
```

**Data fields:** `index` (int, starts from 1 — for Check/Uncheck/Current), `moveToNext` (bool — auto-advance highlight), `titleText` (string, Configure only), `toggleInfos` (string[], Configure only), `waitForCompletion` (bool)

---

## 10. GrabbablePropertyChangeAction
Modifies a property on a GrabbableObject at runtime.

| Option | Effect |
|---|---|
| `ChangeIsGrabbable` | Enable/disable grabbing |
| `ChangeHandType` | Change which hand can grab |
| `ChangeResetTransformOnRelease` | Toggle position-reset-on-release |
| `ChangeEnableGrabbableAnimated` | Toggle animated grabbable |

> Note: `SetComponentProperty` is **not** an option on this class. Use `Objects.SetComponentProperty` (§2) for generic component property writes.

```json
// Disable grabbing
{
  "Name": "GrabbablePropertyChangeAction", "ID": -1, "Query": "FireExtinguisher",
  "Option": "ChangeIsGrabbable",
  "Data": "{\"isGrabbable\":false}",
  "Type": 0
}
```

**Data fields vary by option** — `isGrabbable` (bool), `resetTransformOnRelease` (bool), `enableGrabbableAnimated` (bool)

---

## 11. MetaLayerAction
Controls visual meta layers: outline, label, highlighter, ghost hand.

| Option | Effect |
|---|---|
| `SetActive` | Enable/disable layers by boolean per-layer |
| `Edit` | Edit visual properties (color, text, etc.) |

### SetActive — toggle layers on/off
Data is a flat object with boolean per layer:
```json
{
  "Name": "MetaLayerAction", "ID": -1, "Query": "FireExtinguisher",
  "Option": "SetActive",
  "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"targetRoleSetId\":0}",
  "Type": 0
}
```

GhostHand layer uses nested structure:
```json
{
  "Name": "MetaLayerAction", "ID": -1, "Query": "ObjectName",
  "Option": "SetActive",
  "Data": "{\"GhostHand\":{\"ghostHandsState\":{\"GhostHandL\":true,\"GhostHandR\":false}}}",
  "Type": 0
}
```

### Edit — modify visual properties
Each layer key contains property overrides:
```json
// Outline with color + width
{
  "Name": "MetaLayerAction", "ID": -1, "Query": "FireExtinguisher",
  "Option": "Edit",
  "Data": "{\"Outline\":{\"setActive\":true,\"outlineColor\":\"#F3E128FF\",\"outlineWidth\":2.0}}",
  "Type": 0
}

// Label with text
{
  "Name": "MetaLayerAction", "ID": -1, "Query": "ObjectName",
  "Option": "Edit",
  "Data": "{\"Label\":{\"setActive\":true,\"labelText\":\"Pick this up\"}}",
  "Type": 0
}

// Highlighter with material
{
  "Name": "MetaLayerAction", "ID": -1, "Query": "ObjectName",
  "Option": "Edit",
  "Data": "{\"Highlighter\":{\"setActive\":true,\"material\":\"HighlightMat\"}}",
  "Type": 0
}
```

**Layer types:** `Outline` (outlineColor, outlineWidth), `Label` (labelText), `Highlighter` (material), `GhostHand` (ghostHandsState with hand booleans)

---

## 12. ScriptableAction
Invokes a custom `ScriptableActionInvoker` component. Framework discovers by reflection.

```json
{
  "Name": "ScriptableAction", "ID": -1, "Query": "CustomActionObject",
  "Option": "", "Data": "", "Type": 0
}
```

The target GameObject must have a component extending `ScriptableActionInvoker`.

---

## 13. VideoMediaAction
Plays/stops a video on a target media player.

| Option | Effect |
|---|---|
| `Enable` | Start video playback |
| `Disable` | Stop video playback |

```json
{
  "Name": "VideoMediaAction", "ID": -1, "Query": "VideoScreen",
  "Option": "Enable",
  "Data": "{\"content\":\"VideoFileName\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `content` (string — video clip path/name), `waitForCompletion` (bool)

> **Removed:** earlier catalog versions listed `MultiMediaPlayer` here. There is no `MultiMediaPlayer` action class in the runtime — `MultiMediaPlayer` is a Unity MonoBehaviour at `Systems/MuliMediaPlayer/Scripts/MultiMediaPlayer.cs`. Use `VideoMediaAction` for video, `ImageMediaAction` for images, `TextMediaAction` for text.

---

## 14. StoryNavigation (DEPRECATED — no action class in runtime)

Earlier catalog versions documented a `StoryNavigation` action. There is **no `StoryNavigation` action class** in `_Constants.cs` or `Actions.cs`. The `StoryNavigationController` MonoBehaviour exists but is not exposed as a Story-JSON-callable action. Story navigation happens implicitly via moment progression.

If you need to trigger a moment skip programmatically, use `ScriptableAction` (§12) with a custom invoker.

---

## 15. ExperiencePanel (DEPRECATED — no action class in runtime)

Earlier catalog versions documented an `ExperiencePanel` action. The `ExperiencePanel` MonoBehaviour exists at `Systems/ExperiencePanel/Scripts/ExperiencePanel.cs` but is not exposed as a Story-JSON-callable action. Use `Objects.Spawn`/`Despawn` against the panel GameObject, or `ScriptableAction` for custom behaviour.

---

## 16. MaterialPropertyChangeAction
Changes material properties on a renderer target. Class is `MaterialPropertyChangeAction`; emitted Name is `"MaterialPropertyChangeAction"`.

| Option | Effect |
|---|---|
| `EnableEmission` | Turn material emission on |
| `DisableEmission` | Turn material emission off |

```json
{
  "Name": "MaterialPropertyChangeAction", "ID": -1, "Query": "TargetObject",
  "Option": "EnableEmission",
  "Data": "{\"waitForCompletion\":false}",
  "Type": 0
}
```

---

## 17. UIPropertyChangeAction
Changes UI element properties at runtime. Class is `UIPropertyChangeAction`; emitted Name is `"UIPropertyChangeAction"`.

| Option | Effect |
|---|---|
| `ChangeText` | Replace UI text |
| `AppendText` | Append to existing UI text |

```json
{
  "Name": "UIPropertyChangeAction", "ID": -1, "Query": "UIPanel",
  "Option": "ChangeText",
  "Data": "{\"text\":\"Step 1 Complete!\",\"waitForCompletion\":false}",
  "Type": 0
}
```

---

## 18. HapticsAction
Controls haptic feedback on VR controllers. **No Query needed** (uses dedicated Haptics handler).

| Option | Effect |
|---|---|
| `Both` | Vibrate both controllers simultaneously |

```json
{
  "Name": "HapticsAction", "ID": -1, "Query": "Haptics",
  "Option": "Both",
  "Data": "{\"hapticIntensity\":0.5,\"hapticDuration\":0.5}",
  "Type": 0
}
```

**Data fields:** `hapticIntensity` (float 0-1), `hapticDuration` (float, seconds), `waitForCompletion` (bool)

---

## 19. GrabLockAction
Locks or unlocks the grab state on a grabbable object. Useful for forcing the object to stay in hand or for forcing a release after placement.

| Option | Effect |
|---|---|
| `GrabLock` | Lock the grab — object stays in player's hand even if release is attempted |
| `GrabUnlock` | Unlock grab; with `forceRelease: true` it force-releases if currently held |

```json
// Lock so the player can't drop the tool mid-task
{
  "Name": "GrabLockAction", "ID": -1, "Query": "AllenKey3mm",
  "Option": "GrabLock",
  "Data": "{\"waitForCompletion\":false}",
  "Type": 0
}

// Unlock and force release
{
  "Name": "GrabLockAction", "ID": -1, "Query": "AllenKey3mm",
  "Option": "GrabUnlock",
  "Data": "{\"forceRelease\":true,\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `forceRelease` (bool — true = force player to release the object on Unlock), `waitForCompletion` (bool)

---

## 20. PivotRotateLimiterAction
Controls pivot rotation limits on objects with `PivotRotateLimiter` component.

| Option | Effect |
|---|---|
| `SetToMin` | Snap to minimum rotation |
| `SetToMax` | Snap to maximum rotation |
| `SetToSpecific` | Snap to a specified angle |
| `LockOnMin` | Lock rotation at minimum |
| `LockOnMax` | Lock rotation at maximum |
| `LockOnSpecific` | Lock rotation at a specified angle |
| `Unlock` | Unlock rotation limits (allow free rotation) |

```json
{
  "Name": "PivotRotateLimiterAction", "ID": -1, "Query": "RotatingObject",
  "Option": "Unlock",
  "Data": "{\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `waitForCompletion` (bool); `SetToSpecific`/`LockOnSpecific` accept additional angle field — verify in the class definition for exact name.

---

## Common Patterns

### Lifecycle defaults
| Slot | Typical Actions |
|---|---|
| `onAwake` | `AllGrabbablePropertyToggleAction` (Disable), `GrabbablePropertyChangeAction` (enable current), `Objects` (Spawn) |
| `onStart` | `VoiceOver`, `MetaLayerAction` (highlight), `TargetGuidanceArrowAction` (Override), tooltip Spawn |
| `onFirstWarning` | `VoiceOver` (reminder) |
| `onLastWarning` | `VoiceOver` (final warning) |
| `onEnd` | `Objects` (Despawn), `MetaLayerAction` (disable highlight), chapter transition |

### waitForCompletion
- `true` → next action waits for this to complete before starting
- `false` → actions run in parallel (fire-and-forget)
- Defaults to `false` if not specified in Data

---

## 21. ObjectAnimationAction
Animates an object's transform (position, rotation, scale) toward a **target transform** (SetPoint marker). This is the **correct, current format** — never use `Objects + AnimatePosition`.

| Option | Animates |
|---|---|
| `Position` | Position only |
| `Rotation` | Rotation only |
| `Scale` | Scale only |
| `PositionRotation` | Position + Rotation (replaces `AnimatePosition`) |
| `PositionScale` | Position + Scale |
| `RotationScale` | Rotation + Scale |
| `PositionRotationScale` | All three |

```json
{
  "Name": "ObjectAnimationAction", "ID": 834429, "Query": "EXPERIENCE PANEL_NEW",
  "Option": "PositionRotation",
  "Data": "{\"targetTransform\":\"PumpHouseAreaEXP_SP#$42968\",\"lerpDuration\":0.001,\"waitForCompletion\":false}",
  "Type": 0
}
```

**Data fields:** `targetTransform` (string `"Name#$ID"`, required — must be a SetPoint/SP marker), `lerpDuration` (float, seconds), `waitForCompletion` (bool)

**Migration from old `Objects + AnimatePosition`:**
| Old | New |
|---|---|
| `"Name": "Objects"` | `"Name": "ObjectAnimationAction"` |
| `"Option": "AnimatePosition"` | `"Option": "PositionRotation"` |
| `"lerpSpeed": N` | `"lerpDuration": N` |

---

## 22. AllGrabbablePropertyToggleAction
Globally enables or disables ALL grabbable objects in the scene. Used in **every** moment's `onAwake` to lock everything before selectively enabling current step's objects.

**Query:** `"GrabbablePropertyToggler"` (system object — must exist in scene)

| Option | Effect |
|---|---|
| `Disable` | Disable grabbing on all grabbables |
| `Enable` | Enable grabbing on all grabbables |

```json
{
  "Name": "AllGrabbablePropertyToggleAction", "ID": -1, "Query": "GrabbablePropertyToggler",
  "Option": "Disable",
  "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
  "Type": 0
}
```

**Data fields:** `waitForCompletion` (bool), `targetRoleSetId` (int, optional)

---

## 23. TargetGuidanceArrowAction
Shows a directional guidance arrow pointing toward a target object. Used in `onStart` to guide the player and updated/disabled after triggers.

**Query:** `"TriggerQueryObjectGuider"` (system object — must exist in scene)

| Option | Effect |
|---|---|
| `Enable` | Enable guidance arrow (uses last target) |
| `Disable` | Hide guidance arrow |
| `Override` | Set new target + enable arrow |

```json
// Point arrow at specific object
{
  "Name": "TargetGuidanceArrowAction", "ID": -1, "Query": "TriggerQueryObjectGuider",
  "Option": "Override",
  "Data": "{\"targetGameObject\":\"SafetyDoor_A_01#$36211\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
  "Type": 0
}

// Disable arrow
{
  "Name": "TargetGuidanceArrowAction", "ID": -1, "Query": "TriggerQueryObjectGuider",
  "Option": "Disable",
  "Data": "{\"waitForCompletion\":false}",
  "Type": 0
}
```

**Data fields (Override):** `targetGameObject` (string `"Name#$ID"`, required), `waitForCompletion` (bool), `targetRoleSetId` (int)
**Data fields (Enable/Disable):** `waitForCompletion` (bool), `targetRoleSetId` (int)

---

## 24. ComponentToggleAction
Enables or disables a specific component on the target GameObject.

| Option | Effect |
|---|---|
| `Enable` | Enable the named component |
| `Disable` | Disable the named component |

```json
{
  "Name": "ComponentToggleAction", "ID": -1, "Query": "TargetObject",
  "Option": "Disable",
  "Data": "{\"componentName\":\"MeshRenderer\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `componentName` (string — type name of the component), `waitForCompletion` (bool)

---

## 25. ForcepsAction
Controls forceps (surgical tool) behavior and properties.

| Option | Effect |
|---|---|
| `SetProperties` | Configure forceps for a specific placepoint + grabbable |
| `ClearProperties` | Reset forceps state |
| `ForcepLock` | Lock forceps (prevent use) |
| `ForcepUnlock` | Unlock forceps |

```json
{
  "Name": "ForcepsAction", "ID": -1, "Query": "Forceps",
  "Option": "SetProperties",
  "Data": "{\"placePointNameGO\":\"SuturePlacePoint\",\"grabbableName\":\"SutureNeedle\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `placePointNameGO` (string), `grabbableName` (string), `waitForCompletion` (bool)

---

## 26. TransformBoundsAction
Controls transform bounds constraints on objects (lock/unlock rotation/position limits).

| Option | Effect |
|---|---|
| `Lock` | Lock transform at current bounds |
| `Unlock` | Unlock transform bounds |
| `Enable` | Enable bounds checking |
| `Disable` | Disable bounds checking |
| `CreateCombination` | Create a named combination of bounds |
| `RemoveCombination` | Remove a named combination |
| `SetThreshold` | Set the trigger threshold |
| `ClearAllConstraints` | Remove all constraints |

```json
{
  "Name": "TransformBoundsAction", "ID": -1, "Query": "RotatingKnob",
  "Option": "Lock",
  "Data": "{\"snapToExactBounds\":true,\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `snapToExactBounds` (bool), `combinationName` (string), `bounds` (array), `lockOnTrigger` (bool), `threshold` (float), `waitForCompletion` (bool)

---

## 27. TransformSwitcherAction (DEPRECATED — no action class in runtime)

Earlier catalog versions documented `TransformSwitcherAction`. There is no such action class in `_Constants.cs` or `Actions.cs`. Use `ObjectAnimationAction` (§21) for transform changes, or `Objects.SetComponentProperty` (§2) for direct field writes.

---

## 28. BroadcastMessageAction
Sends a Unity `BroadcastMessage` to the target GameObject and all children.

```json
{
  "Name": "BroadcastMessageAction", "ID": -1, "Query": "TargetObject",
  "Option": "",
  "Data": "{\"functionName\":\"OnCustomEvent\",\"parameter\":\"value\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `functionName` (string — method name to call), `parameter` (string — optional parameter), `waitForCompletion` (bool)

---

## 29. TextMediaAction
Shows or hides a text media panel on the target.

| Option | Effect |
|---|---|
| `Enable` | Show text content |
| `Disable` | Hide text content |

```json
{
  "Name": "TextMediaAction", "ID": -1, "Query": "TextPanel",
  "Option": "Enable",
  "Data": "{\"content\":\"Important safety information here.\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `content` (string), `waitForCompletion` (bool)

---

## 30. ImageMediaAction
Shows or hides an image media panel on the target.

| Option | Effect |
|---|---|
| `Enable` | Show image content |
| `Disable` | Hide image content |

```json
{
  "Name": "ImageMediaAction", "ID": -1, "Query": "ImagePanel",
  "Option": "Enable",
  "Data": "{\"content\":\"ImageFileName\",\"waitForCompletion\":true}",
  "Type": 0
}
```

**Data fields:** `content` (string — image file name/path), `waitForCompletion` (bool)
