# Trigger Catalog

All VRse trigger types. Use `"Type": 1` for all triggers (in `onRight` and `onWrong` TriggerActionSets).

> **Source of truth:** `Assets/VRseBuilder/_Core/Runtime/Scripts/Framework/_Constants.cs` (trigger Name strings) and `Gameplay/Triggers.cs` (class definitions). Names below are the **exact strings** the runtime dispatches on.

---

## 1. HandTouchTrigger
Fires when a hand touches (or un-touches) the target object. Target must have `HandTouchDetectable` or `IBaseItem` component.

| Option | Effect |
|---|---|
| `Touch` | Fires on contact begin |
| `Untouch` | Fires on contact end |

```json
{
  "Name": "HandTouchTrigger", "ID": -1, "Query": "ButtonObject",
  "Option": "Touch",
  "Data": "{\"handOption\":\"Any\"}",
  "Type": 1
}
```

**Data fields:** `handOption` ("Any"|"Left"|"Right"|"Both", default "Any")  
**Data can be empty** if handOption is Any.

---

## 2. GrabbableTrigger
Fires when a grabbable object is grabbed, released, or used (squeezed). Target must have `IGrabbableWrapper` component.

| Option | Effect |
|---|---|
| `Grab` | Fires when player grabs object |
| `Release` | Fires when player releases object |
| `Used` | Fires when player squeezes trigger while holding |

```json
{
  "Name": "GrabbableTrigger", "ID": -1, "Query": "FireExtinguisher",
  "Option": "Grab",
  "Data": "{\"handOption\":\"Any\"}",
  "Type": 1
}
```

**Data fields:** `handOption` ("Any"|"Left"|"Right"|"Both", default "Any")

---

## 3. PlacePointTrigger
Fires when a grabbable is placed into (or removed from) a place point. Target must have `IPlacePointWrapper` component.

| Option | Effect |
|---|---|
| `Place` | Any item placed in the placepoint |
| `Remove` | Any item removed from the placepoint |
| `CorrectPlace` | Correct item placed (per placepoint's allowed list) |
| `WrongPlace` | Wrong item placed |
| `CorrectRemove` | Correct item removed |
| `WrongRemove` | Wrong item removed |

```json
{
  "Name": "PlacePointTrigger", "ID": -1, "Query": "ExtinguisherHolder",
  "Option": "CorrectPlace",
  "Data": "{\"grabbableName\":\"FireExtinguisher#$843879\",\"enableGrab\":true,\"disableGrabOnPlace\":false,\"createGhostMesh\":true,\"deleteGhostMeshOnPlace\":true}",
  "Type": 1
}
```

**Data fields:**
- `grabbableName` (string `"Name#$ID"`, required — the specific grabbable to watch for)
- `enableGrab` (bool, default true — keep object grabbable while waiting)
- `disableGrabOnPlace` (bool, default false — lock object after placing)
- `createGhostMesh` (bool, default true — show ghost outline in placepoint)
- `deleteGhostMeshOnPlace` (bool, default true — remove ghost after placement)

> **Use `CorrectPlace` not `Place`** when you want a specific item. `Place` triggers for ANY object.

---

## 4. CollisionTrigger
Fires when the target object collides/overlaps with another object.

| Option | Effect |
|---|---|
| `Enter` | Fires on collision begin |
| `Stay` | Fires after staying for `stayTime` seconds |
| `Exit` | Fires on collision end |
| `StayAndUse` | Fires when target stays in contact while a "use" input (controller trigger squeeze) is active |

```json
{
  "Name": "CollisionTrigger", "ID": -1, "Query": "PlayerZone",
  "Option": "Enter",
  "Data": "{\"targetCollisionGameObject\":\"Player\",\"isTrigger\":true,\"stayTime\":0.0}",
  "Type": 1
}
```

**Data fields:** `targetCollisionGameObject` (string, the other colliding object's name), `isTrigger` (bool — true=trigger zone, false=solid collision), `stayTime` (float, seconds for Stay option)

---

## 5. AnyTrigger
Fires when any one of multiple objects is interacted with.

```json
{
  "Name": "AnyTrigger", "ID": -1, "Query": "ObjectA,ObjectB,ObjectC",
  "Option": "Touch",
  "Data": "{\"triggerFrom\":\"Any\",\"triggerOnce\":true,\"ignoreOnRightTriggers\":false}",
  "Type": 1
}
```

**Data fields:** `triggerFrom` ("Any"|"All"), `triggerOnce` (bool), `triggerInterval` (float), `ignoreOnRightTriggers` (bool)

---

## 6. MCQResponseTrigger
Fires when the player submits an MCQ answer. Target must have `MCQEvaluationHandler` component.

| Option | Effect |
|---|---|
| `AnyResponse` | Fires on any MCQ answer (correct or wrong) |
| `CorrectResponse` | Fires only on correct answer |
| `WrongResponse` | Fires only on wrong answer |

```json
{
  "Name": "MCQResponseTrigger", "ID": -1, "Query": "MCQ EVALUATION PANEL_NEW",
  "Option": "AnyResponse", "Data": "", "Type": 1
}
```

Usually paired with `MCQResponseAction` that sets up the question panel first.

---

## 7. ScriptableTrigger
Waits for a custom `ScriptableTriggerInvoker` component to complete. Framework discovers by reflection.

```json
{
  "Name": "ScriptableTrigger", "ID": -1, "Query": "CustomTriggerObject",
  "Option": "", "Data": "", "Type": 1
}
```

The target GameObject must have a component extending `ScriptableTriggerInvoker`.

---

## 8. UIButtonTrigger
Fires when a UI Button is clicked. Target must have a `Button` (UnityUI) component.

| Option | Effect |
|---|---|
| `OnClick` | Fires on button click |

```json
{
  "Name": "UIButtonTrigger", "ID": -1, "Query": "ConfirmButton",
  "Option": "OnClick",
  "Data": "{\"waitForCompletion\":false}",
  "Type": 1
}
```

---

## 9. CollisionAndUseTrigger
Fires when the player is holding a grabbable AND that grabbable collides with a target object while the trigger button is squeezed.

| Option | Effect |
|---|---|
| `StayAndUse` | Grababble stays in contact while being used |

```json
{
  "Name": "CollisionAndUseTrigger", "ID": -1, "Query": "FireExtinguisher",
  "Option": "StayAndUse",
  "Data": "{\"targetCollisionGameObject\":\"FirePanel\",\"isTrigger\":true}",
  "Type": 1
}
```

**Data fields:** `targetCollisionGameObject` (string), `isTrigger` (bool)

---

## 10. ForcepsTrigger
Fires when forceps (surgical tool) grabs or releases a specific object at a specific placepoint.

| Option | Effect |
|---|---|
| `Grab` | Forceps grabs the target |
| `Release` | Forceps releases the target |

```json
{
  "Name": "ForcepsTrigger", "ID": -1, "Query": "Forceps",
  "Option": "Grab",
  "Data": "{\"placePointNameGO\":\"SuturePlacePoint\",\"grabbableName\":\"SutureNeedle\",\"clearAfterTrigger\":false}",
  "Type": 1
}
```

**Data fields:** `placePointNameGO` (string), `grabbableName` (string), `clearAfterTrigger` (bool)

---

## 11. TransformBoundsTrigger
Fires when a transform's position/rotation reaches specific bounds.

| Option | Effect |
|---|---|
| `Single` | Fires when a single bound condition is met |
| `Combination` | Fires when a named combination of bounds is met |
| `CustomCombination` | Fires when an inline-specified combination of bounds is met |
| `Repetition` | Fires after a bound condition is met N times |
| `CustomRepetition` | Fires after an inline-specified bound condition is met N times |

```json
// Single (bound type)
{
  "Name": "TransformBoundsTrigger", "ID": -1, "Query": "LockoutCoverA",
  "Option": "Single",
  "Data": "{\"boundType\":\"RotationMaxX\",\"lockOnReach\":true,\"snapToExactBounds\":true}",
  "Type": 1
}
```

**Data fields (Single):** `boundType` (string — e.g. "RotationMaxX", "RotationMinX"), `lockOnReach` (bool), `snapToExactBounds` (bool)

> **Removed:** earlier catalog versions documented a `RotationBounds` option. That option is **not** in `_Constants.cs` canonical list. Use `Single` with `boundType: "RotationMaxX"` / `"RotationMinY"` etc. for axis-bounded rotation.

---

## 12. PivotRotateLimiterTrigger
Fires when a pivot-rotating object reaches its minimum, maximum, or a specific rotation limit. Target must have `PivotRotateLimiter` component.

| Option | Effect |
|---|---|
| `Min` | Fires when rotation reaches minimum bound |
| `Max` | Fires when rotation reaches maximum bound |
| `Specific` | Fires when rotation reaches a specified angle (specified in Data) |

```json
{
  "Name": "PivotRotateLimiterTrigger", "ID": -1, "Query": "GateValveWheel",
  "Option": "Min",
  "Data": "{\"lockOnReach\":true,\"snapToExactBounds\":true}",
  "Type": 1
}
```

**Data fields:** `lockOnReach` (bool — lock rotation at the limit), `snapToExactBounds` (bool — snap to exact angle)

---

## 13. PhysicalButtonTrigger
Fires when a physical button (3D object with `PhysicalButton` component) is pressed, unpressed, or held.

| Option | Effect |
|---|---|
| `Press` | Fires on button press |
| `Unpress` | Fires on button release |
| `Hold` | Fires after holding for `holdDuration` seconds |

```json
{
  "Name": "PhysicalButtonTrigger", "ID": -1, "Query": "EmergencyStopButton",
  "Option": "Press",
  "Data": "{\"enableHaptics\":true,\"hapticAmplitude\":0.5,\"enableSfx\":true,\"sfxPath\":\"ButtonClick\"}",
  "Type": 1
}

// Hold variant
{
  "Name": "PhysicalButtonTrigger", "ID": -1, "Query": "ResetButton",
  "Option": "Hold",
  "Data": "{\"holdDuration\":2.0,\"enableProgressBar\":true,\"enableHaptics\":true,\"hapticAmplitude\":0.3}",
  "Type": 1
}
```

**Data fields:** `holdDuration` (float, seconds — for Hold), `enableHaptics` (bool), `hapticAmplitude` (float 0-1), `enableSfx` (bool), `sfxPath` (string — audio clip name), `enableProgressBar` (bool — show hold progress), `progressBar` (string — progress bar object ref)

---

## 14. RayPointerTrigger
Fires when a ray pointer (laser) interacts with a target object. Target must have ray-interactable components.

| Option | Effect |
|---|---|
| `Hover` | Fires when ray hovers over target |
| `Unhover` | Fires when ray leaves target |
| `Select` | Fires when ray selects (clicks) target |
| `Unselect` | Fires when ray deselects target |
| `Hold` | Fires after holding ray on target for duration |

```json
{
  "Name": "RayPointerTrigger", "ID": -1, "Query": "UIPanel",
  "Option": "Select",
  "Data": "",
  "Type": 1
}

// Hold variant
{
  "Name": "RayPointerTrigger", "ID": -1, "Query": "ConfirmZone",
  "Option": "Hold",
  "Data": "{\"holdDuration\":1.5,\"enableHaptics\":true,\"hapticAmplitude\":0.3,\"enableProgressBar\":true}",
  "Type": 1
}
```

**Data fields (Hold):** same as PhysicalButtonTrigger Hold fields. Other options: Data can be empty.

---

## 15. PlaceAndAnimateTrigger
Fires when a place-and-animate sequence completes (object placed and animation finishes).

```json
{
  "Name": "PlaceAndAnimateTrigger", "ID": -1, "Query": "AnimatedPlacePoint",
  "Option": "",
  "Data": "{\"pathName\":\"InsertPath\"}",
  "Type": 1
}
```

**Data fields:** `pathName` (string — the animation path name)

---

## Quick Selection Guide

| Interaction | Use This Trigger |
|---|---|
| Player touches an object | `HandTouchTrigger` (Touch) |
| Player grabs an object | `GrabbableTrigger` (Grab) |
| Player places object in holder | `PlacePointTrigger` (CorrectPlace) |
| Player enters a zone | `CollisionTrigger` (Enter) |
| Player presses a UI button | `UIButtonTrigger` (OnClick) |
| Player presses a 3D physical button | `PhysicalButtonTrigger` (Press) |
| Player points ray/laser at target | `RayPointerTrigger` (Select/Hold) |
| Any of several objects touched | `AnyTrigger` |
| Custom user-defined condition | `ScriptableTrigger` |
| MCQ answer submitted | `MCQResponseTrigger` (AnyResponse) |
| Forceps surgical grab | `ForcepsTrigger` |
| Spray/squirt while in contact | `CollisionAndUseTrigger` (StayAndUse) |
| Place + animated insertion | `PlaceAndAnimateTrigger` |
| Rotation reaches min/max limit | `PivotRotateLimiterTrigger` (Min/Max) |
| Transform reaches specific bounds | `TransformBoundsTrigger` (Single/RotationBounds) |
