# Production Module Patterns

Proven patterns from AZ-AFT production modules (27 chapters, 129 moments). Apply these during module builds.

---

## ~~Pattern 1: Moment Reset~~ (REMOVED)

**Correction:** `AllGrabbablePropertyToggleAction` is NOT used in production modules. The original pattern was incorrect. Individual `GrabbablePropertyChangeAction` calls per object replace it in production.

---

## Pattern 2: Guidance Arrow Lifecycle

Guidance arrows point players toward the current interaction target.

```
onStart:
  TargetGuidanceArrowAction(Override, targetGameObject: "ObjectMesh#$ID")

After grab trigger (onRight actions):
  TargetGuidanceArrowAction(Override, targetGameObject: "PlacePointMesh#$ID")  ← redirect to next target
  OR
  TargetGuidanceArrowAction(Disable)  ← if no next target in this moment

After final trigger (onRight actions):
  TargetGuidanceArrowAction(Disable)
```

**Query is ALWAYS** `"TriggerQueryObjectGuider"` — this is a scene-level system object, not the target.
**The target** goes in Data as `targetGameObject: "Name#$ID"`.

---

## Pattern 3: Checklist Integration

Checklists track multi-step chapter progress.

```
Chapter intro moment (onStart):
  ChecklistUIToggle(Configure, titleText: "Chapter Tasks", toggleInfos: ["Step 1", "Step 2", ...])

Each step's onStart:
  ChecklistUIToggle(Current, index: N)  ← highlight current step (1-based)

Each step's onRight actions (after trigger):
  ChecklistUIToggle(Check, index: N)  ← mark step complete
```

**Index starts at 1**, not 0.

---

## Pattern 4: Role-Based Multi-User

For multi-operator modules, `targetRoleSetId` in Data controls who sees/interacts:

```
// Operator 2 can grab, Operator 1 cannot
GrabbablePropertyChangeAction(ChangeIsGrabbable, isGrabbable: false, targetRoleSetId: 1)
GrabbablePropertyChangeAction(ChangeIsGrabbable, isGrabbable: true, targetRoleSetId: 2)

// Both operators see the VoiceOver
VoiceOver(Play, text: "...", targetRoleSetId: 0)

// Only Operator 2's trigger counts
GrabbableTrigger(Grab, handOption: Any, targetRoleSetId: 2)
```

**Values:** `0` = all/both, `1` = Operator 1, `2` = Operator 2.
**Default:** If omitted, treated as 0 (all operators).

---

## Pattern 5: Ghost Mesh/Highlight Preview

Ghost highlights show where an object should end up (translucent preview at target position).

```
After grab trigger (onRight actions):
  Objects(Spawn, "OpenDoor_GhostHighlight")  ← show target position preview

After completion trigger (onRight actions):
  Objects(Despawn, "OpenDoor_GhostHighlight")  ← hide preview
```

**Scene setup:** Ghost objects are separate GameObjects created via `DuplicateFromArtScene` with transparent material. Named `{ObjectName}_GhostHighlight`.

---

## Pattern 6: Empty onWrong

Production modules use `"onWrong": []` in **most** moments. This is correct — not a bug.

Only add `onWrong` when the storyboard explicitly specifies wrong-interaction feedback (e.g., "If player grabs wrong object, show toast message").

---

## Pattern 7: Tooltip Lifecycle

Tooltips are UI hints that appear near interactables and disappear after interaction.

```
onStart:
  Objects(Spawn, "ObjectName_ToolTip")

After trigger (onRight actions):
  Objects(Despawn, "ObjectName_ToolTip")
```

**Scene setup:** Tooltips are separate GameObjects (usually under `#h3 UI` in type-based hierarchy) placed near the interactable in the scene.

---

## Pattern 8: Scene Hierarchy Organization (TYPE-Based)

Production modules organize objects by **type**, not by chapter:

```
QueryObjects/
  #h1Generated Story Objects/
    #h2 Interactables/
      #h3 Grabbable/        ← ALL grabbable objects (all chapters)
      #h3 Placepoint/       ← ALL placepoints
      #h3 Touchable/        ← ALL touchable objects
      #h3 UI/               ← ALL UI elements (tooltips, panels)
    #h2 Non Interactables/
      #h3 Colliders/        ← trigger zones, collision volumes
      #h3 Objects/           ← static props, ghost highlights, dummies
      #h3 Animations/        ← animated objects
```

**Why type-based, not chapter-based:**
- Objects shared across chapters don't need duplication
- Spawn/Despawn controls visibility per moment — hierarchy position doesn't matter
- Matches production module structure exactly
- Easier to validate (all grabbables in one place)

**System objects** live outside QueryObjects hierarchy:
- `CountDownTimer`, `SFXPlayer`, `VOPlayer` — under FRAMEWORK SYSTEMS
- `TriggerQueryObjectGuider`, `GrabbablePropertyToggler` — scene-level system objects
- `EXPERIENCE PANEL_NEW`, `MCQ EVALUATION PANEL_NEW` — UI system panels

---

## Pattern 9: Variant Generation

Production modules ship 3 variants from the same base:

| Element | Training | PartiallyGuided | Evaluation |
|---------|----------|----------------|------------|
| VoiceOver | Full | **Removed** | **Removed** |
| MetaLayerAction | Shown | **Removed** | **Removed** |
| TargetGuidanceArrowAction | Enabled | **Removed** | **Removed** |
| Tooltip Spawn/Despawn | Present | **Removed** | **Removed** |
| Ghost Highlight Spawn/Despawn | Present | **Removed** | **Removed** |
| onFirstWarning actions | **Empty** | **Empty** | **Empty** |
| onLastWarning actions | **Empty** | **Empty** | **Empty** |
| Triggers | Same | Same | Same |
| Object Spawns (non-tooltip) | Same | Same | Same |
| GrabbablePropertyChange | Same | Same | Same |
| PivotRotateLimiterAction | Same | Same | Same |

> **Note:** `onFirstWarning` and `onLastWarning` are empty in ALL 3 variants in all analyzed production modules. The warning timer system exists in the framework but is currently unused in AZ-AFT modules.

### Stripping Algorithm

1. Build **Training** variant first (full guidance)
2. Deep-copy the entire JSON structure
3. For each moment, remove from `onStart.actions`:
   - Actions where `Name` = `"VoiceOver"`
   - Actions where `Name` = `"MetaLayerAction"`
   - Actions where `Name` = `"TargetGuidanceArrowAction"`
   - Actions where `Name` = `"Objects"` AND `Query` ends with `"_ToolTip"`
   - Actions where `Name` = `"Objects"` AND `Query` ends with `"_GhostHighlight"` (optional — some variants keep ghost)
4. For each triggerActionSet in `onRight`, remove from `actions`:
   - Same action types as step 3
5. Empty `onFirstWarning.actions` and `onLastWarning.actions`
6. Save as `{Module}_TrainingStory_PartiallyGuided.json` and `{Module}_TrainingStory_Evaluation.json`

### File Naming Convention
```
{Module}_TrainingStory.json                    ← Training (full guidance)
{Module}_TrainingStory_PartiallyGuided.json    ← PartiallyGuided
{Module}_TrainingStory_Evaluation.json          ← Evaluation
```

---

## Pattern 10: Compound Object Recipes

### Compound Wrapper (e.g., Tray with removable lid)

**Scene creation:**
1. `DuplicateAndSetupGrabbableFromArt("TrayWrapper")` → outer grabbable
2. `DuplicateAndSetupGrabbableFromArt("TrayLid")` → lid grabbable
3. Move lid INTO wrapper's Mesh container — framework auto-detects nested IGrabbableWrapper
4. `DuplicateFromArtScene("TrayDummy")` → visual placeholder for empty state
5. Create tooltip objects for both wrapper and lid

**Result hierarchy:**
```
TrayWrapper/           ← grabbable (NetworkMetaXRGrabbable prefab)
  Mesh/
    TrayWrapper_Mesh   ← original art mesh
    TrayLid/           ← nested grabbable (auto-detected by framework)
      Mesh/
        TrayLid_Mesh
TrayDummy/             ← static visual (no interactable components)
TrayWrapper_ToolTip/   ← UI tooltip
```

**Story JSON flow:** Spawn wrapper → player grabs wrapper → despawn wrapper, spawn dummy + unlock lid → player grabs lid → player places lid

### Door/Pivot with Ghost States

**Scene creation:**
1. `DuplicateAndSetupGrabbableFromArt("Door")` → pivot grabbable
2. Add `MetaXRPivotRotateLimiter` component
3. `DuplicateFromArtScene("Door_OpenState")` → ghost highlight (transparent mat)

**Result hierarchy:**
```
Door/                        ← grabbable + PivotRotateLimiter
  Mesh/
    Door_Mesh
Door_OpenState_GhostHighlight/  ← visual only, transparent material
```

### PlacePoint with Start Grabbable

**Scene creation:**
1. `FinalizeNetworkPlacePoint("PlacePointName")` → creates placepoint
2. Set `allowedGrabbables` list to accepted objects
3. If object starts already placed: set `startGrabbable` reference

**Story JSON:** PlacePointTrigger references the placepoint; `grabbableName` in Data specifies which object should be placed.

---

## Pattern 11: HMI Operational Structure

Operational modules have an Operator 1 (HMI/screens) + Operator 2 (physical) structure.

**HMI Button Press Moment:**
```
onStart: VoiceOver (targetRoleSetId:0 or 1) + Objects.Spawn(ButtonName)
onRight: UIButtonTrigger(OnClick, targetRoleSetId:1) → Objects.Despawn(ButtonName)
onEnd: Objects.Despawn(CurrentHMIScreen) + Objects.Spawn(NextHMIScreen)
```

**Key characteristics:**
- UIButtonTrigger always has `targetRoleSetId:1` (Op1 clicks the HMI button)
- Button object is Spawned in onStart, Despawned after click trigger
- `onEnd` performs HMI screen swap (Despawn current → Spawn next)
- Screen swap objects are in `waitForCompletion: false` — both happen simultaneously

**Convention:** HMI screen names come from developer-supplied screen map. Use `HMISwap:` in storyboard OnEnd.

---

## Pattern 12: Dual-Role Object Setup

In the same moment's onStart, disable grab for Op1 and enable for Op2 (or vice versa):

```
onStart:
  GrabbablePropertyChangeAction(ChangeIsGrabbable, isGrabbable:false, targetRoleSetId:1)  ← Op1 can't grab
  GrabbablePropertyChangeAction(ChangeIsGrabbable, isGrabbable:true, targetRoleSetId:2)   ← Op2 can grab
```

**Pattern:** These always come as a pair in onStart for any dual-role interactive object.
**MetaLayerAction** (outline/highlight) also uses role-specific `targetRoleSetId` — only the relevant operator sees the highlight.
**GrabbableTrigger** uses matching `targetRoleSetId` — only the enabled operator's grab fires the trigger.

---

## Pattern 13: GrabLock Before Grab

Some objects (e.g., transport trays, containers) need to be locked before the grab trigger fires, so the player can lift and carry them.

```
onStart:
  GrabLockAction(GrabLock, ObjectName)  ← lock the object (player must physically grab it)

onRight:
  GrabbableTrigger(Grab)  ← triggers when player physically grabs the locked object
  → GrabbablePropertyChangeAction(false)  ← disable after completion
```

**Unlock on completion:** Use `GrabLockAction(GrabUnlock, forceRelease:true)` in trigger actions to release the lock after completion.

**Placepoint auto-config (cross-cutting).** If the locked grabbable's `[allows: X]` placepoint exists anywhere in the storyboard, `interpreting-storyboard-specs` Step 5.5 automatically emits `properties.force_place: true, properties.held_place_only: false` on that placepoint in the YAML. The pipeline carries those fields through to `batch_tasks.json`'s `create_placepoint` task as the strings `"true"`/`"false"`, and `VRseBatchSetup.DoCreatePlacePoint` applies them to `MetaXRPlacePointWrapper.ForcePlace` / `HeldPlaceOnly` at scene-build time. Without this, grab-locked tools cannot snap to their return placepoint (default `heldPlaceOnly=true` requires release, which a locked grabbable cannot do).

---

## Pattern 14: Hand-Specific Grab (Type:1)

When a grab must happen with a specific hand, use `Type:1` on the trigger:

```
GrabbableTrigger(Grab, handOption:"Right", targetRoleSetId:2, Type:1)
```

- `Type:0` = any hand (default for all standard grabs)
- `Type:1` = hand-specific (requires `handOption` = "Right" or "Left")

**When to use:** Objects that must be picked up with a specific hand (assembly, tool handoff). Specified in storyboard as `[right hand]` or `[left hand]` modifier on the trigger line.

---

## Pattern 15: Duplicate Art Scene Names (Source Disambiguation)

When the art scene has TWO objects with the **same name** under different parents (e.g., `GRB_SafetyDoor_D` exists under both "Door C" and "Door D"), the generic `DuplicateAndSetupGrabbable` will pick the wrong one or an already-converted copy.

**Real-world example (AZ-AFT Ch 5):**
```
Art scene hierarchy:
  Door D/
    GRB_SafetyDoor_D    ← Door D's safety door
  Door C/
    GRB_SafetyDoor_D    ← Door C's safety door (SAME name, different parent)
```

**Storyboard declaration:**
```
- GRB_SafetyDoor_C (pivot) [source: GRB_SafetyDoor_D] [source_parent: Door C]
```

The logical name (`GRB_SafetyDoor_C`, written before the type) is the dev-scene name. Conversion bridges to art via `[source: GRB_SafetyDoor_D]`; `[source_parent: Door C]` disambiguates the duplicate art-scene match. The pipeline auto-sets `vrse_name = logical name` — no `[vrse_name:]` modifier is needed (it has been removed; see `interpreting-storyboard-specs/storyboard-format.md`).

**Converter code pattern:**
Write a scene-scoped helper that:
1. Searches ONLY the art scene (`go.scene.name == artSceneName`)
2. Filters out already-converted objects (`!IGrabbableWrapper`)
3. Matches parent name to disambiguate (`go.transform.parent?.name == "Door C"`)
4. Renames the duplicate to the logical name during duplication

**Key learnings from this pattern:**
- The generic helper picks the FIRST match across all loaded scenes — it may find an already-converted copy in the dev scene
- The mesh child will be named `VrseName_Mesh` (e.g., `GRB_SafetyDoor_C_Mesh`), NOT `SourceName_Mesh`
- If the mesh child is misnamed, Story JSON `EnableMeshRenderer` lookups will fail at runtime
- **Always run the Art Object Registry scan (Step 0) to detect duplicate names BEFORE writing converter code** — this avoids the 13-minute debugging cycle seen in build c0af0dc8

**Prevention checklist:**
- [ ] Art Object Registry run and checked for duplicate names
- [ ] Each duplicate has `source_parent` specified in spec
- [ ] Converter code uses scene-scoped search, not generic helper
- [ ] Post-conversion: verify mesh child name matches `VrseName_Mesh`
