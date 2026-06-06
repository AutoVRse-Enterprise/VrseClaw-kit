# Object Recipes

MCP call sequences for each object type. All objects must be parented under the correct node in the template hierarchy.

> **CRITICAL: Always start from the template scene.**
> New dev scenes MUST be created by duplicating `Assets/VRseBuilder/_Core/Runtime/Scenes/TemplateScene/VrseBuilderTemplateScene.unity`.
> The template provides the full `#h1/#h2/#h3/#h4` hierarchy. Never create a blank scene and build from scratch.

**Object placement quick reference:**

| Type | Chapter-exclusive parent | Shared parent |
|---|---|---|
| Grabbable | `#h3 Grabbable/#h4 Chapter N` | `#h3 Grabbable/#h4 Common` |
| Touchable | `#h3 Touchable/#h4 Chapter N` | `#h3 Touchable/#h4 Common` |
| Placepoint | `#h3 Placepoint/#h4 Chapter N` | `#h3 Placepoint/#h4 Common` |
| Custom Interaction | `#h3 Custom Interaction/#h4 Chapter N` | `#h3 Custom Interaction/#h4 Common` |
| Props (non-interactable) | `#h3 Props/#h4 Chapter N` | `#h3 Props/#h4 Common` |
| VFX | `#h3 VFX/#h4 Chapter N` | `#h3 VFX/#h4 Common` |
| Animation | `#h3 Animation/#h4 Chapter N` | `#h3 Animation/#h4 Common` |
| Collision Trigger | `#h3 Collission Trigger/#h4 Chapter N` | `#h3 Collission Trigger/#h4 Common` |
| Spawnpoints | `#h3 Spawnpoints/#h4 Chapter N` | `#h3 Spawnpoints/#h4 Common` |
| MCQ UI | `#h3 MCQ UI/#h4 Chapter N` | `#h3 MCQ UI/#h4 Common` |
| Checklist UI | `#h3 Checklist UI/#h4 Chapter N` | `#h3 Checklist UI/#h4 Common` |
| Other UI | `#h3 Other UI/#h4 Chapter N` | `#h3 Other UI/#h4 Common` |

Template provides `#h4 Common`, `#h4 Chapter 1`, and `#h4 Chapter 2` under each type. Add `#h4 Chapter 3+` manually if the spec has more chapters.

---

## IMPORTANT: Environment Notes (C:/VrseBot)

- `unity_execute_code` is **broken** (Windows path-too-long error). Use `unity_execute_menu_item` instead.
- `unity_gameobject_create` with `type: primitive` does **not** create mesh components. Use `unity_execute_menu_item("GameObject/3D Object/Cube")` for real geometry.
- `unity_gameobject_set_transform` position/rotation/scale must be **strings** `"x,y,z"` not arrays.
- `unity_component_add` params are `path` and `component` (NOT `gameObject`/`componentType`).
- `unity_gameobject_components` param is `path` (NOT `gameObject`).
- `unity_gameobject_reparent` is unreliable for parents with spaces in name — embed reparent in a C# helper menu item instead.
- **Pre-write** `Assets/Editor/TempVRseConverter.cs` before opening the scene to avoid mid-session domain reloads. Existing script at that path includes all converters.

---

## Recipe 0: Scene Bootstrap

**DO NOT create a blank scene.** Instead:
1. Open `Assets/VRseBuilder/_Core/Runtime/Scenes/TemplateScene/VrseBuilderTemplateScene.unity`
2. **File → Save As** → save to your project's Scenes folder with a new name

The template provides the full hierarchy (`#h1`, `#h2`, `#h3`, `#h4` nodes), all system prefabs (FRAMEWORK SYSTEMS, Camera Rig, etc.), and pre-wired Default Query Objects (CountDownTimer ID:24501, SFXPlayer ID:89495, VOPlayer ID:891093, Haptics ID:750767).

**If spec has 3+ chapters**, add extra `#h4 Chapter N` nodes under each needed type:
```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "#h4 Chapter 3", "parent": "#h3 Grabbable" } },
  { "method": "unity_component_add", "params": { "path": "#h3 Grabbable/#h4 Chapter 3", "componentType": "GameObjectQuery" } },
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "#h4 Chapter 3", "parent": "#h3 Touchable" } },
  { "method": "unity_component_add", "params": { "path": "#h3 Touchable/#h4 Chapter 3", "componentType": "GameObjectQuery" } }
]}}
```
Only add nodes for type categories that the spec actually uses in that chapter.

---

## Recipe 1: SimpleVRseObject (queryable, no interaction)

Place under the appropriate Non Interactable type (Props, VFX, Animation, etc.):
```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "MyObject", "parent": "#h3 Props/#h4 Chapter N" } },
  { "method": "unity_component_add", "params": { "path": "#h3 Props/#h4 Chapter N/MyObject", "componentType": "GameObjectQuery" } }
]}}
```
For shared objects: use `"#h3 Props/#h4 Common"` as parent.

---

## Recipe 2: Grabbable Object

**Always use the converter — never manually add grabbable components.**

The converter **adds `GameObjectQuery` automatically**. Do NOT add it separately.

> **What the converter does:** Instantiates `NetworkMetaXRGrabbable.prefab` as a **sibling** of the selected object (same parent), renames it to the original object name, moves the original inside as `<name>_Mesh` under a `Mesh/` child.

**Step 1: Create a real cube (has MeshFilter + MeshRenderer)**
```json
{ "method": "unity_execute_menu_item", "params": { "menuPath": "GameObject/3D Object/Cube" }}
{ "method": "rename_gameobject", "params": { "path": "Cube", "new_name": "MyObject" }}
```

**Step 2: Add a one-liner menu item to `Assets/Editor/TempVRseConverter.cs`**

The `SetupGrabbable` helper (already in that file) handles reparent + position + convert atomically — use it to avoid unreliable `unity_gameobject_reparent` calls:
```csharp
[MenuItem("VRseTemp/Setup MyObject")]
public static void SetupMyObject() =>
    SetupGrabbable("MyObject", "#h3 Grabbable/#h4 Chapter N", new Vector3(x, y, z));
// For shared: "#h3 Grabbable/#h4 Common"
```

**Step 3: Refresh + run**
```json
{ "method": "unity_execute_menu_item("Assets/Refresh")" }
// wait for domain reload reconnect, then:
{ "method": "unity_execute_menu_item", "params": { "menuPath": "VRseTemp/Setup MyObject" }}
```

**Step 4: Verify**
```json
{ "method": "unity_gameobject_components", "params": { "path": "MyObject" }}
```
Expect: `MetaXRGrabbableWrapper`, `NetworkGrabbableWrapper`, `GameObjectQuery` present.

> **Guard check:** If `MetaXRGrabbableWrapper` already present, skip Steps 2–3.

---

## Recipe 2b: Grabbable from Art Scene (`source_object`)

Use when YAML spec has `source_object` field — duplicates an existing scene object (from art scene loaded additively) into QueryObjects, preserving full mesh/materials/children hierarchy.

> **Art scene MUST be loaded additively** before running these steps. If the source object is not found, `DuplicateFromScene` will log an error and abort — it will NOT silently create a placeholder.

**Two-phase approach:** Duplicate first (preserving mesh), convert second.

**Step 1: Add a one-liner menu item to `Assets/Editor/TempVRseConverter.cs`**

The `DuplicateAndSetupGrabbable` helper (already in that file) handles: find source in any loaded scene → `Object.Instantiate` (full hierarchy copy) → reparent → verify mesh → convert to grabbable — all atomically:

```csharp
[MenuItem("VRseTemp/DupSetup MyObject")]
public static void DupSetupMyObject() =>
    DuplicateAndSetupGrabbable("MyArtObject_Prop", "MyObject", "#h3 Grabbable/#h4 Chapter 1", new Vector3(0.5f, 1.0f, 1.5f));
// For shared: "#h3 Grabbable/#h4 Common"
```

Parameters: `(sourceName, vrseName, parentName, localPosition)`
- `sourceName`: exact name of the object in the art scene
- `vrseName`: desired name for the duplicate in the dev scene
- `parentName`: chapter container name (or `"QueryObjects"` for shared objects)
- `localPosition`: legacy parameter (ignored) — world transform is now always preserved from the art scene source object

**For touchable objects, use `DuplicateAndSetupTouchable` instead:**
```csharp
[MenuItem("VRseTemp/DupSetup MyTouchable")]
public static void DupSetupMyTouchable() =>
    DuplicateAndSetupTouchable("MyArtObject_Prop", "MyTouchable", "#h3 Touchable/#h4 Chapter 1", new Vector3(0,1,1.5f));
// For shared: "#h3 Touchable/#h4 Common"
```

**For pivot objects from an art scene (`type: pivot`):**
Pivot objects (like valves, wheels, and levers) MUST BE GRABBABLE so the player can actuate them. DO NOT just duplicate the art mesh without conversion. Instead, use the `PivotRotateLimiter_Block` building block to provide the interaction logic, and child the art mesh to it:

1. Instantiate `Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PivotRotateLimiter_Block.prefab`.
2. Disable or delete the default primitive mesh on the block's `Handle`.
3. Use `DuplicateFromScene` to copy the art mesh from the art scene.
4. Parent the duplicated art mesh under the block's `Handle`.

Example:
```csharp
[MenuItem("VRseTemp/Setup Wheel")]
public static void SetupWheel()
{
    // 1. Instantiate the Block
    var prefab = AssetDatabase.LoadAssetAtPath<GameObject>("Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PivotRotateLimiter_Block.prefab");
    var block = PrefabUtility.InstantiatePrefab(prefab) as GameObject;
    block.name = "Wheel";
    
    // 2. Parent under QueryObjects
    var qo = GameObject.Find("QueryObjects");
    block.transform.SetParent(qo.transform);
    block.transform.localPosition = new Vector3(0, 1, 1.5f);
    
    // 3. Duplicate Art Mesh and parent to Handle
    DuplicateFromArtScene("GateValveWheel", "Wheel_Mesh", "Wheel/Handle", Vector3.zero);
    
    // 4. (Optional) Disable default block mesh if any
}
```
```json
{ "method": "unity_execute_menu_item("Assets/Refresh")" }
// wait for domain reload reconnect, then:
{ "method": "unity_execute_menu_item", "params": { "menuPath": "VRseTemp/DupSetup MyObject" }}
```

**Step 3: Verify mesh + components**
```json
{ "method": "unity_gameobject_components", "params": { "path": "MyObject" }}
```
Expect: `MeshFilter` or `SkinnedMeshRenderer` in hierarchy (mesh preserved from art scene), plus `MetaXRGrabbableWrapper`, `NetworkGrabbableWrapper`, `GameObjectQuery`.

> **Important:** Full world transform (position, rotation, scale) from the art scene object is PRESERVED. The `localPosition` parameter is ignored — the source object's world position is used instead. For grabbables, the converter wrapper also receives the correct rotation (previously only position was transferred).

> **Guard check:** Run `unity_gameobject_components` on the source object before duplicating — if it already has `VRseInteractableMarker`, read `vrseName`/`interactableType`/`chapterHint` from it to fill the parameters automatically.

---

## Recipe 3: Touchable Object

**Always use the converter — never manually add touchable components.**

**Step 1: Create and position the object**
```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "TouchButton", "parent": "#h3 Touchable/#h4 Chapter N" } },
  { "method": "unity_component_add", "params": { "path": "#h3 Touchable/#h4 Chapter N/TouchButton", "componentType": "GameObjectQuery" } }
]}}
```

Or create a real cube and convert (same as Recipe 2 but call `ConvertToMetaXRTouchable`).

**Step 2: Select and convert via TempVRseConverter menu**
```json
{ "method": "unity_selection_set", "params": { "path": "TouchButton" }}
{ "method": "unity_execute_menu_item", "params": { "menuPath": "VRseTemp/Convert To Touchable" }}
```

**Step 3: Add GameObjectQuery**
```json
{ "method": "unity_component_add", "params": { "path": "TouchButton", "componentType": "GameObjectQuery" }}
```

> **Guard check:** If `IBaseItem` already exists, skip conversion.

---

## Recipe 4: PlacePoint

**Always use the converter — never manually add PlacePoint components.**

> **Critical behavior:** `CreateNetworkMetaXRPlacePoint()` creates a NEW GameObject named `"NetworkPlacePoint"` as a **sibling** of the selected object (not a child). It does NOT add `GameObjectQuery`. After creation, rename it and add `GameObjectQuery` manually.

**Step 1: Create a placeholder empty at the desired position**
```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "PlaceholderForPlacePoint", "parent": "#h3 Placepoint/#h4 Chapter N" } },
  { "method": "unity_gameobject_set_transform", "params": { "path": "#h3 Placepoint/#h4 Chapter N/PlaceholderForPlacePoint", "position": "x,y,z" } }
]}}
```

**Step 2: Select placeholder and convert**
```json
{ "method": "unity_selection_set", "params": { "path": "PlaceholderForPlacePoint" }}
{ "method": "unity_execute_menu_item", "params": { "menuPath": "VRseTemp/Convert To PlacePoint" }}
```
This creates `NetworkPlacePoint` as a sibling with full component stack.

**Step 3: Delete placeholder, rename NetworkPlacePoint, add GameObjectQuery**
```json
{ "method": "unity_gameobject_delete", "params": { "path": "PlaceholderForPlacePoint" }}
{ "method": "rename_gameobject", "params": { "path": "NetworkPlacePoint", "new_name": "MyPlacePoint" }}
{ "method": "unity_component_add", "params": { "path": "MyPlacePoint", "componentType": "GameObjectQuery" }}
```

**Step 4: Verify**
```json
{ "method": "unity_gameobject_components", "params": { "path": "MyPlacePoint" }}
```
Expect: `MetaXRPlacePointWrapper`, `NetworkPlacePointWrapper`, `GameObjectQuery` present.

> **Guard check:** If `IPlacePointWrapper` already exists, skip Step 2.

---

## Recipe 5: Chapter Container (#h4 nodes)

Chapter containers for Spawn/Despawn are the `#h4 Chapter N` nodes under each type category. The template provides `#h4 Chapter 1` and `#h4 Chapter 2` under each `#h3`. Add `#h4 Chapter 3+` if needed.

> **Note:** Multiple nodes share the name `#h4 Chapter N` (one per type). Spawn/Despawn always uses the ID, not the name. Collect all IDs for `#h4 Chapter N` nodes from the ID_MAP and spawn each that has objects at chapter start.

**Adding a missing chapter node (e.g., Chapter 3):**
```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "#h4 Chapter 3", "parent": "#h3 Grabbable" } },
  { "method": "unity_component_add", "params": { "path": "#h3 Grabbable/#h4 Chapter 3", "componentType": "GameObjectQuery" } }
]}}
```
Repeat for each `#h3` type that has objects in Chapter 3.

---

## Recipe 6: BuildingBlock Prefab

```json
{ "method": "unity_asset_instantiate_prefab", "params": {
  "prefabPath": "Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/Forceps_Block.prefab",
  "parent": "QueryObjects"
}}
```

Verify and add `GameObjectQuery` if missing:
```json
{ "method": "unity_gameobject_components", "params": { "path": "Forceps_Block" }}
{ "method": "unity_component_add", "params": { "path": "Forceps_Block", "componentType": "GameObjectQuery" }}
```

---

## Recipe 7: Custom Script Object

```
1. Write .cs file to disk (Write tool)
2. { "method": "unity_execute_menu_item("Assets/Refresh")" }          ← triggers domain reload + disconnect, wait for reconnect
3. { "method": "unity_get_compilation_errors" }    ← confirm 0 errors before proceeding
4. { "method": "unity_component_add", "params": { "gameObjectPath": "MyObject", "componentType": "MyCustomAction" }}
```

---

## Post-Setup: Read ID Map

```json
{ "method": "unity_scene_save" }
{ "method": "unity_gameobject_components", "params": { "path": "GameObjectQuery", "componentType": "GameObjectQuery" }}
```

Or per-object:
```json
{ "method": "unity_gameobject_components", "params": { "path": "MyObject", "componentType": "GameObjectQuery" }}
```

Read `_ID` from the result. Use in Story JSON as `"ID": <value>` or `"Name#$<value>"` in Data cross-references.

> **Always save before reading IDs** — IDs are stale until saved.
> **Always read IDs after the final save** — domain reloads can reset `_ID` to -1.
