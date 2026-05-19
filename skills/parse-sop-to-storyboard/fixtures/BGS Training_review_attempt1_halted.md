# Build Review — BGS Training

**Source storyboard:** `{{SKILLS_HOME}}\parse-sop-to-storyboard\fixtures\philips-bgs-procedure1-storyboard-test_v2.md`
**YAML spec:** `{{SKILLS_HOME}}\parse-sop-to-storyboard\fixtures\philips-bgs-procedure1-yaml-spec_v2.yaml`
**Build started:** 2026-04-26T (in session)
**Build finished:** 2026-04-26T (HALTED — did not finish)
**Status:** ❌ HALTED AT Stage 0 (Art Object Registry — 5 source objects not found)

## Summary
- 🔴 **5 hard failures (build halted at Stage 0)** — all 5 grabbable `[source:]` declarations did not resolve in the art scene
- 🟡 0 review items
- 🔵 0 informational notes

---

## 🔴 Hard failures (Stage 0 — Class 1, per Plan G)

The art scene `Philips_Main.unity` does NOT contain art-scene objects with the names declared in the v2 storyboard. All 5 `[source:]` modifiers reference logical names that don't exist as prefab names in the art scene. The pipeline correctly HALTED before any conversion.

| # | Logical name | Spec `[source:]` | Status | Real art-scene name |
|---|---|---|---|---|
| 1 | AllenKey3mm | `AllenKey3mm` | ZERO matches | `GRB_Allen_Key_No._03` |
| 2 | AllenKey25mm | `AllenKey25mm` | ZERO matches | `GRB_Allen_Key_No._2.5` |
| 3 | BananaCover | `BananaCover` | ZERO matches | `GRB_Banana Cover` |
| 4 | FrontCover | `FrontCover` | ZERO matches | `GRB_Front Cover` |
| 5 | RotationCover | `RotationCover` | ZERO matches | `GRB_Detector Rotation Cover` |

### Root cause

The parser produced the v2 storyboard from the SOP source only (per Phase F Critical Rule 1) and assumed `[source: <logical_name>]` because it had no view into the art scene. The Philips art scene uses a different naming convention:

- `GRB_<name with spaces>` for grabbables
- `PP_<name>` for placepoints
- `TCH_<name>` for touchables

The bridge between logical names and source prefabs is **author-supplied work** — neither the parser nor the pipeline can guess it.

### Resolution paths

Three options, listed in order of cleanliness:

**Option A (preferred): update v2 spec with real source names.**
Edit `philips-bgs-procedure1-storyboard-test_v2.md` `## Objects` section:
```
- AllenKey3mm (grabbable) [source: GRB_Allen_Key_No._03] [shared: true]
- AllenKey25mm (grabbable) [source: GRB_Allen_Key_No._2.5] [shared: true]
- BananaCover (grabbable) [source: GRB_Banana Cover]
- FrontCover (grabbable) [source: GRB_Front Cover]
- RotationCover (grabbable) [source: GRB_Detector Rotation Cover]
```

For source names with spaces (`GRB_Banana Cover`), the storyboard format must support quoted values. If not, Plan G's `[source_parent:]` modifier may be needed to disambiguate within nested paths.

After updating, regenerate the YAML spec via `interpreting-storyboard-specs` Convert-only and re-run the pipeline.

**Option B: bypass v2 spec, use existing TempVRseConverter.cs `VRseTemp/BGS/*` menu items.**
The BGS module has been built before — TempVRseConverter.cs already has correct mappings (lines 407+):
```csharp
DuplicateAndSetupGrabbable("GRB_Allen_Key_No._03", "AllenKey3mm", BGS_GRB, Vector3.zero);
```
Run those menu items manually instead of via the pipeline. **This bypasses Plan G's verification machinery.** Faster, but doesn't validate the framework end-to-end. Not recommended for verification runs.

**Option C: extend the storyboard format to support a logical-to-source mapping table separate from `[source:]`.**
Future framework enhancement. Out of scope for this build.

### What this confirms about Plan G

✅ **Plan G's Class 1 source-zero-matches HALT works correctly.** The pipeline detected the mismatch at the registry-scan stage, before any scene mutation, and refused to proceed. This is the safety floor Plan G was designed to provide.

✅ **No silent failure occurred.** Without Plan G's HALT, the pipeline would have either picked the first art object alphabetically (silently wrong) or substituted a placeholder cube. Plan G's strict rule prevented both.

✅ **Attribution is precise.** The HALT message identifies all 5 missing sources by name, lets the user fix in one pass.

### What this exposes about the framework

⚠️ **The parser's logical-name assumption is wrong for projects with naming conventions.** When the parser doesn't see the art scene, it has to guess source names. The natural guess (logical = source) is wrong here. Plan H's Class 2 downgrade for ambiguity doesn't help — the issue is ZERO matches (Class 1), not multiple matches.

⚠️ **A "logical name → art name" reconciliation step is genuinely needed.** This is the gap the user identified earlier in the discussion: a pre-build step where the user (or the framework) maps logical names to art-scene names before the pipeline runs. Plan H deferred this; the v2 build hitting this exact failure validates that decision needs to be revisited.

---

## 🟡 Review items
_(none — build halted at Stage 0 before any Class 2 events could occur)_

## 🔵 Informational notes
_(none — build halted at Stage 0)_

---

## Next action for user

Pick Option A (above) and update the v2 storyboard's `## Objects` section with real `[source:]` names. Regenerate YAML via Convert-only. Re-invoke the pipeline. Plan G's hard HALT will then PASS verification, and the build will continue to Step 4 (where Plan H's Class 2 events are likely to fire — wrong helper guesses, mesh child fallbacks, etc.).
