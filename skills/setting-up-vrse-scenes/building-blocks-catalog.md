# Building Blocks Catalog

Available prefab templates in `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/`.

Use these instead of manually wiring components for complex interaction types.

---

## Forceps_Block

**Use for:** Surgical forceps grab-and-place mechanics (e.g., picking up small items with a tool).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/Forceps_Block.prefab`

**What it provides:**
- Forceps tool with grip mechanics
- Integration with `ForcepsTrigger` in story
- Pre-wired grab + squeeze interactions

**Story JSON trigger:** `ForcepsTrigger` with `Option: "Grab"` or `"Release"`

---

## PivotRotateLimiter_Block

**Use for:** Objects that rotate around a pivot with min/max angle limits (e.g., valves, knobs, doors, levers).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PivotRotateLimiter_Block.prefab`

**What it provides:**
- Pivot point with configurable rotation limits
- Integration with `TransformBoundsTrigger` in story
- Grabbable handle for rotation

**Story JSON trigger:** `TransformBoundsTrigger` with rotation bounds configuration

---

## MetaXRTransformBounds_1Axis_Block

**Use for:** Single-axis sliding or rotating interactions with bounds detection.

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/MetaXRTransformBounds_1Axis_Block.prefab`

**Story JSON trigger:** `TransformBoundsTrigger`

---

## MetaXRTransformBounds_2Axis_Block

**Use for:** Two-axis transform interactions (e.g., 2D sliding panels, joystick-style controls).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/MetaXRTransformBounds_2Axis_Block.prefab`

**Story JSON trigger:** `TransformBoundsTrigger`

---

## PhysicalButton_Block

**Use for:** Physical buttons that depress when pressed by hand (not UI — a 3D button in the scene).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PhysicalButton_Block.prefab`

**What it provides:**
- Button mesh with press animation
- `HandTouchTrigger` or `CollisionTrigger` compatible
- Pre-configured collider and touch detection

**Story JSON trigger:** `HandTouchTrigger` (Touch) or `CollisionTrigger` (Enter)

---

## PlaceAndAnimate_Block

**Use for:** Objects that animate when something is placed in them (e.g., a slot that lights up, a drawer that closes when item is inserted).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PlaceAndAnimate_Block.prefab`

**What it provides:**
- PlacePoint with animation trigger on placement
- Pre-wired animation on place/remove events

**Story JSON trigger:** `PlaceAndAnimateTrigger` with `Data: "{\"pathName\":\"YourPathName\"}"`

### PlaceAndAnimate Animation Path Recipes

After instantiating the prefab, configure animation paths using `PlaceAndAnimateConfigurator.cs` (`Assets/Editor/PlaceAndAnimateConfigurator.cs`).

**MCP sequence for all recipes:**
1. Read the object's current transform: `unity_gameobject_components(path: "TargetObj", component: "Transform")`
2. Create a trigger collider child (if not using an existing one):
   ```json
   { "method": "unity_gameobject_create", "params": { "name": "PAATrigger", "parent": "QueryObjects/.../TargetObj", "type": "Empty" }}
   { "method": "unity_component_add", "params": { "gameObjectPath": "QueryObjects/.../TargetObj/PAATrigger", "componentType": "BoxCollider" }}
   // Then configure the collider:
   { "method": "unity_component_set_property", "params": { "gameObjectPath": "QueryObjects/.../TargetObj/PAATrigger", "componentType": "BoxCollider", "propertyName": "isTrigger", "value": true }}
   { "method": "unity_component_set_property", "params": { "gameObjectPath": "QueryObjects/.../TargetObj/PAATrigger", "componentType": "BoxCollider", "propertyName": "size", "value": {"x": 0.05, "y": 0.05, "z": 0.05} }}
   ```
3. Append a `[MenuItem]` to `TempVRseConverter.cs` calling `PlaceAndAnimateConfigurator.ConfigurePath()` (see recipe templates below)
4. `unity_unity_execute_menu_item("Assets/Refresh")` → wait for compilation
5. `unity_execute_menu_item("VRseTemp/ConfigPAA_YourName")`
6. Verify: `unity_gameobject_components(path: "TargetObj", component: "MetaXRPlaceAndAnimate")`

#### Recipe: Screw Tighten (Clockwise)

**Use when:** storyboard says "tighten", "screw in", "screw clockwise"
**Points:** 2 (start → end), **Key channel:** Rotation only (position/scale unchanged)
**Path logic:** End rotation = start rotation + (0, 0, -90) around local Z

```csharp
[MenuItem("VRseTemp/ConfigPAA_ScrewTightenCW")]
public static void ConfigPAA_ScrewTightenCW() =>
    PlaceAndAnimateConfigurator.ConfigurePath(
        "QueryObjects/.../ScrewObj",        // target object path
        "ScrewTighten",                      // path name (used in PlaceAndAnimateTrigger.Data)
        "QueryObjects/.../ScrewObj/PAATrigger", // trigger collider path
        1.0f,                                // duration in seconds
        new[] {
            new Vector3(POS_X, POS_Y, POS_Z), new Vector3(ROT_X, ROT_Y, ROT_Z), Vector3.one,         // start
            new Vector3(POS_X, POS_Y, POS_Z), new Vector3(ROT_X, ROT_Y, ROT_Z - 90), Vector3.one     // end
        });
```

#### Recipe: Screw Tighten (Counter-Clockwise)

**Use when:** storyboard says "unscrew", "loosen", "screw anti-clockwise", "counter-clockwise"
**Points:** 2, **Key channel:** Rotation only
**Path logic:** End rotation = start rotation + (0, 0, +90)

Same as CW but with `ROT_Z + 90` instead of `ROT_Z - 90`.

#### Recipe: Slide Insert

**Use when:** storyboard says "slide in", "insert", "push in"
**Points:** 2, **Key channel:** Position only (rotation/scale unchanged)
**Path logic:** End position = start position + offset along insertion axis

```csharp
[MenuItem("VRseTemp/ConfigPAA_SlideInsert")]
public static void ConfigPAA_SlideInsert() =>
    PlaceAndAnimateConfigurator.ConfigurePath(
        "QueryObjects/.../PartObj",
        "SlideInsert",
        "QueryObjects/.../PartObj/PAATrigger",
        1.0f,
        new[] {
            new Vector3(POS_X, POS_Y, POS_Z), new Vector3(ROT_X, ROT_Y, ROT_Z), Vector3.one,                    // start
            new Vector3(POS_X + OFFSET_X, POS_Y + OFFSET_Y, POS_Z + OFFSET_Z), new Vector3(ROT_X, ROT_Y, ROT_Z), Vector3.one  // end
        });
```

#### Recipe: Snap Place

**Use when:** storyboard says "place", "put", "snap", "attach"
**Points:** 2, **Key channel:** Position + Rotation
**Path logic:** Start = hover position above target, End = final resting position on surface

```csharp
// Start point is slightly above the final position (approach from above)
// End point is the exact placement position
new Vector3(FINAL_X, FINAL_Y + 0.05f, FINAL_Z), new Vector3(ROT_X, ROT_Y, ROT_Z), Vector3.one,  // hover
new Vector3(FINAL_X, FINAL_Y, FINAL_Z), new Vector3(ROT_X, ROT_Y, ROT_Z), Vector3.one             // placed
```

#### Recipe: Lever Pull

**Use when:** storyboard says "pull lever", "flip switch", "toggle lever"
**Points:** 2, **Key channel:** Rotation only
**Path logic:** End rotation = start rotation + (-45, 0, 0) around local X

Same pattern as Screw but rotating around X axis: `ROT_X - 45`.

#### Recipe: Drawer Open

**Use when:** storyboard says "open drawer", "pull out", "slide out"
**Points:** 2, **Key channel:** Position only
**Path logic:** End position = start position + slide distance along local Z

Same pattern as Slide Insert but typically along Z: `POS_Z + SLIDE_DISTANCE`.

---

## UIButtonWithCanvas_Block

**Use for:** Floating UI buttons in the VR space (e.g., "Next Step", "Confirm", quiz answers).

**Prefab:** `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/UIButtonWithCanvas_Block.prefab`

**What it provides:**
- World-space canvas with a button
- `UIButtonTrigger` compatible
- Pointer-based interaction (ray interactable)

**Story JSON trigger:** `UIButtonTrigger` (OnClick)

---

## When to Use BuildingBlocks vs Manual Setup

| Use BuildingBlock when... | Use manual setup when... |
|---|---|
| Complex multi-component interactions needed | Simple grab, touch, or placepoint |
| Interaction type has a dedicated prefab | Object is a simple prop |
| Standard interaction pattern (valve, button, forceps) | Custom behavior needed |
| You want pre-configured component wiring | You need fine-grained control |

> **Tip:** BuildingBlocks are instantiated via MCP `unity_asset_instantiate_prefab`. After instantiation, parent under `QueryObjects` and verify `GameObjectQuery` component is present. Some blocks may need the component added manually.
