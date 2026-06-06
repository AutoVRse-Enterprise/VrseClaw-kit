---
name: setting-up-vrse-scenes
description: "Use for creating or debugging individual scene objects, troubleshooting hierarchy issues, or setting up a scene from scratch outside a full build. Triggers on questions about object recipes, converters, scene structure, or GameObjectQuery. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
---

# Setting Up VRse Scenes

## Execution Sequence

1. **Bootstrap** — run Recipe 0 (FRAMEWORK SYSTEMS + QueryObjects + PlayerSpawnManager)
2. **Chapter containers** — create empty GameObjects under `QueryObjects` named `"CHAPTER N - NAME"`
3. **Each object** — create primitive/prefab → select → convert → add `GameObjectQuery`
4. **Read IDs** — `unity_scene_save` then `unity_gameobject_components("QueryObjectsIdManager")`
5. **Use IDs** — in Story JSON `ID` field or `"Name#$ID"` in Data cross-references

**Full MCP sequences per object type:** `{{SKILLS_HOME}}/setting-up-vrse-scenes/object-recipes.md`
**BuildingBlocks prefab catalog:** `{{SKILLS_HOME}}/setting-up-vrse-scenes/building-blocks-catalog.md`

## Required Scene Structure

### Production layout (TYPE-based — preferred for complex modules)
```
Scene Root
├── FRAMEWORK SYSTEMS          ← Prefab: LevelBuilder, StoryCreator, QueryObjectsIdManager
├── PlayerSpawnManager
│   └── SpawnPoint
└── QueryObjects               ← ALL interactable objects must live here
    └── #h1Generated Story Objects
        ├── #h2 Interactables
        │   ├── #h3 Grabbable/     ← ALL grabbables (all chapters)
        │   ├── #h3 Placepoint/    ← ALL placepoints
        │   ├── #h3 Touchable/     ← ALL touchables
        │   └── #h3 UI/            ← ALL UI (tooltips, panels)
        └── #h2 Non Interactables
            ├── #h3 Colliders/     ← trigger zones
            ├── #h3 Objects/       ← ghost highlights, dummies, static props
            └── #h3 Animations/    ← animated objects
```

Visibility controlled by Story JSON `Objects.Spawn`/`Objects.Despawn`, NOT hierarchy position.

### Simple layout (chapter-based — for small modules)
```
Scene Root
├── FRAMEWORK SYSTEMS
├── PlayerSpawnManager
│   └── SpawnPoint
└── QueryObjects
    ├── CHAPTER 1 - PICKUP     ← Container (Spawn/Despawn by group)
    │   └── FireExtinguisher   ← needs GameObjectQuery
    └── CHAPTER 2 - USE
        └── FirePanel
```

## Object Type → Method

| Object needs to... | Use | Converter method |
|---|---|---|
| Be grabbed with hands | Grabbable | `ConvertToNetworkMetaXRGrabbable()` |
| Be touched/tapped | Touchable | `ConvertToMetaXRTouchable()` |
| Accept placed grabbables | PlacePoint | `CreateNetworkMetaXRPlacePoint()` |
| Forceps tool grab | BuildingBlock: Forceps | instantiate prefab |
| Hinge/pivot rotation | BuildingBlock: PivotRotateLimiter | instantiate prefab |
| Physical press button | BuildingBlock: PhysicalButton | instantiate prefab |
| Animate on place | BuildingBlock: PlaceAndAnimate | instantiate prefab |
| UI button control | BuildingBlock: UIButtonWithCanvas | instantiate prefab |
| Spawn/Despawn only | SimpleVRseObject | `unity_component_add GameObjectQuery` |
| Ghost highlight (translucent preview) | SimpleVRseObject | `DuplicateFromArtScene` + transparent material + GOQ |
| Tooltip (UI hint near object) | SimpleVRseObject | Create under `#h3 UI` + GOQ |

All converters: `VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter`
All converters operate on `Selection.activeGameObject` — **select the object via MCP before invoking**.

## Compound Object Recipes

### Compound Wrapper (grabbable with nested lid)
1. `DuplicateAndSetupGrabbableFromArt("WrapperMesh")` → outer grabbable
2. `DuplicateAndSetupGrabbableFromArt("LidMesh")` → lid grabbable
3. Move lid INTO wrapper's `Mesh/` container — framework auto-detects nested `IGrabbableWrapper`
4. `DuplicateFromArtScene("DummyMesh")` → visual placeholder for unwrapped state (GOQ only)
5. Create tooltip objects for both wrapper and lid

### Door/Pivot with Ghost States
1. `DuplicateAndSetupGrabbableFromArt("DoorMesh")` → pivot grabbable
2. Add `MetaXRPivotRotateLimiter` component via `AddPivotLimiterToDirectChild`
3. `DuplicateFromArtScene("Door_OpenState")` → ghost highlight (transparent material, GOQ only)

### PlacePoint with Start Grabbable
1. `FinalizeNetworkPlacePoint("PlacePointName")` → creates placepoint
2. Set `allowedGrabbables` list to accepted objects
3. If object starts placed: set `startGrabbable` reference on placepoint component

## ID Resolution Flow

1. `QueryObjectsIdManager.InitialiseQueryObjectsList()` runs on Awake automatically
2. Each `GameObjectQuery` gets a unique 6-digit ID
3. `unity_gameobject_components("QueryObjectsIdManager")` → read the query list for IDs
4. Use IDs in Story JSON or use `ID: -1` + `Query: "ObjectName"` for runtime name resolution

**Handoff to Story JSON generation:** Provide a flat map of `objectName → ID (number)` built from `LastGOQIds.json`. The pipeline (Step 5) constructs this as `ID_MAP`. For standalone use, read IDs via `unity_gameobject_components("QueryObjectsIdManager")` on the FRAMEWORK SYSTEMS object.

## Configuring PlaceAndAnimate Animation Paths

After instantiating `PlaceAndAnimate_Block`, configure the animation paths using `PlaceAndAnimateConfigurator.cs` (`Assets/Editor/PlaceAndAnimateConfigurator.cs`).

### When to Use PlaceAndAnimate

| Interaction | Use this | NOT this |
|---|---|---|
| Object placed → slides/rotates into final position | PlaceAndAnimate | Plain PlacePoint |
| Screw tightening, lever pulling, drawer opening | PlaceAndAnimate | ObjectAnimationAction |
| Object just placed in a slot (no motion) | Plain PlacePoint | PlaceAndAnimate |
| Object animates on its own (no user placement) | ObjectAnimationAction | PlaceAndAnimate |

### Step-by-step MCP Sequence

1. **Read current transform** of the target object via `unity_gameobject_components(path: "ObjPath", component: "Transform")`
2. **Detect mechanic type** from storyboard using the decision table below
3. **Look up recipe** in `building-blocks-catalog.md` → "PlaceAndAnimate Animation Path Recipes"
4. **Compute path points** — substitute the object's actual position/rotation/scale into the recipe template
5. **Write a `[MenuItem]`** to `TempVRseConverter.cs` calling `PlaceAndAnimateConfigurator.ConfigurePath()` with the computed values
6. **`unity_execute_menu_item("Assets/Refresh")`** → wait for compilation
7. **`unity_execute_menu_item("VRseTemp/ConfigPAA_YourName")`**
8. **Verify:** `unity_gameobject_components(path: "ObjPath", component: "MetaXRPlaceAndAnimate")` — confirm `_animationPaths` has entries

### Decision Table: Storyboard Keyword to Recipe

| Storyboard says... | Use recipe |
|---|---|
| "tighten", "screw in", "screw clockwise" | Screw tighten (CW) — rot Z - 90 |
| "unscrew", "loosen", "anti-clockwise", "counter-clockwise" | Screw tighten (CCW) — rot Z + 90 |
| "slide in", "insert", "push in" | Slide insert — pos offset along axis |
| "place", "put", "snap", "attach" | Snap place — hover → surface |
| "pull lever", "flip switch", "toggle" | Lever pull — rot X - 45 |
| "open drawer", "pull out", "slide out" | Drawer open — pos along Z |

### Alternative: JSON Config via EditorPrefs

Instead of writing a `[MenuItem]`, you can set the config as JSON in EditorPrefs:
```json
// Set via create_script or a one-liner menu item:
EditorPrefs.SetString("VRse_PlaceAndAnimateConfig", "{\"targetObject\":\"QueryObjects/.../Screw\",\"paths\":[{\"pathName\":\"ScrewTighten\",\"triggerColliderPath\":\"QueryObjects/.../Screw/PAATrigger\",\"curveDuration\":1.0,\"points\":[{\"position\":\"0,1,0\",\"rotation\":\"0,0,0\",\"scale\":\"1,1,1\"},{\"position\":\"0,1,0\",\"rotation\":\"0,0,-90\",\"scale\":\"1,1,1\"}]}]}");
```
Then: `unity_execute_menu_item("VRseTemp/Configure PlaceAndAnimate")`

The `[MenuItem]` approach is preferred (no JSON escaping, more readable in TempVRseConverter.cs).

## Critical Rules

1. **Objects MUST be under `QueryObjects`** — ID manager only scans there.
2. **Converters do NOT add `GameObjectQuery`** — always add it as a separate `unity_component_add` step after conversion.
3. **Never manually add** `MetaXRGrabbableWrapper`, `MetaXRBaseItem`, or `MetaXRPlacePointWrapper` via `unity_component_add` — use converters only. Manual addition produces incomplete wiring and breaks at runtime.
4. **Guard before converting** — run `unity_gameobject_components` first; if `IGrabbableWrapper` / `IBaseItem` / `IPlacePointWrapper` already exists, skip the converter call.
5. **Duplicate names under `QueryObjects`** → new unique ID assigned; avoid duplicates.
6. **Save scene before reading IDs** — map is stale until saved.
7. **Highlighter removal is expected** — all converters call `VRBToolUtility.RemoveDefaultObjectHighlighter()` automatically; do not attempt to restore it.
8. **Chapter containers need `GameObjectQuery`** if referenced by name in Story JSON `Objects` action — add one if so.
