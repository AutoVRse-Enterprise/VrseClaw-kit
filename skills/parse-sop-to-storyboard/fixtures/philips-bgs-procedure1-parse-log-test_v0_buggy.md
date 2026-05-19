# Parse Log — Detector Bodyguard Sensor Replacement (Procedure 1 only)

**Source SOP:** `{{USER_HOME}}/Downloads/Bodyguard_Sensor_Replacement_SOP (1).md`
**Scope:** Procedure 1 only (10 steps). Procedures 2, 3, 4 deliberately skipped per scoped Phase C smoke test (Option A).
**Detected structure level:** Well-structured (numbered procedures, numbered steps, explicit `Actions:` / `Tools:` / `Warnings:` subsections per step, ⚠ Key Risks blocks, tools listed in Layer 1 executive summary)
**Inference posture:** Conservative
**Generated:** 2026-04-25

---

## Procedure → Chapter mapping

| SOP procedure | Chapter | Moments |
|---|---|---|
| Procedure 1: Remove Outer Covers | CHAPTER 1 - REMOVE OUTER COVERS | 10 |

---

## Step → Moment mapping

| SOP step | Chapter.Moment | Template/pattern | Notes |
|---|---|---|---|
| 1.1 Position C-Arm and SID | 1.0 | 2 × Template 5 (`guided-touch-step`) chained `InOrder` | Two button presses, no tool; chained narrative VO between presses |
| 1.2 Remove Banana Cover | 1.1 | Template 14 (`tool-pickup-and-return`) with N=2 collision targets + Template 3 (`guided-grab-and-place-step`) for the cover | Composite: Allen key pickup → 2 screws (Pattern B) → return Allen key → grab + place cover |
| 1.3 Expose Front Cover Fasteners | 1.2 | 2 × Template 5 in `Random` mode | Hand-touch caps; order doesn't matter — used `Random` |
| 1.4 Remove Front Cover Top Screws | 1.3 | Template 14 with N=2 collision targets | Tool reuse — AllenKey3mm already on tray; no new spawn needed |
| 1.5 Remove Front Cover Bottom Screws | 1.4 | Template 14 with N=2 + caution VO for assistant-holding pattern | "Second person must hold" → modeled as warning VO in OnStart, NOT OnWrong (no concrete VR wrong action). Per user direction (Phase B), no NPC primitive used |
| 1.6 Remove Front Cover | 1.5 | Template 3 (`guided-grab-and-place-step`) | Single grab + single place |
| 1.7 Remove Rotation Cover Screws (Left Side) | 1.6 | Template 14 with N=2 + **Template 15 (`procedural-wrong-path-gate`) layered** | Wrong-tool gate: catches `User grabs AllenKey3mm` |
| 1.8 Remove Rotation Cover Screws (Right Side) | 1.7 | Template 14 with N=2 (tool reuse — AllenKey25mm already in hand from Moment 6) + final return-to-tray | No new wrong-path gate (warning text says "None additional") |
| 1.9 Remove Rotation Cover | 1.8 | Template 3 (`guided-grab-and-place-step`) | Single grab + single place |
| 1.10 Shut Down the System | 1.9 | Template 5 (`guided-touch-step`) + CameraFade for room transition + Timer for shutdown wait | Teleport from Detector to ConsoleRoom; passive Timer represents the shutdown wait |

**Total moments emitted:** 10 (1:1 with SOP steps, no collapse per Phase B rule 16).

---

## Tool / object inference

| SOP mention | Storyboard declaration | Confidence |
|---|---|---|
| "3mm Allen key" (Steps 2, 4, 5) | `AllenKey3mm (grabbable)` + `PP_AllenKey3mm (placepoint)`, both `[shared: true]` (used across 3 moments) | High |
| "2.5mm Allen key" (Steps 7, 8) | `AllenKey25mm (grabbable)` + `PP_AllenKey25mm (placepoint)`, both `[shared: true]` (used across 2 moments) | High |
| "control module" + "Park button" | `ControlModuleParkButton (touchable)` | High |
| "SID button" | `SIDButton (touchable)` | High |
| "banana cover (white plastic handle cover)" | `BananaCover (grabbable)` + `PP_BananaCover (placepoint)` | High — descriptive parenthetical confirms |
| "two screws" on banana cover (top + bottom mentioned explicitly) | `BananaCoverScrew_Bottom (simple)`, `BananaCoverScrew_Top (simple)` — `(simple)` because they're collision targets for Allen-key tool, not direct hand touches | High |
| "two screw covers (caps) at the top edge" of front cover | `FrontCoverScrewCap1 (touchable)`, `FrontCoverScrewCap2 (touchable)` — `(touchable)` because hand-popped | High |
| "two screws at the top of the front cover" | `FrontCoverScrew_TR (simple)`, `FrontCoverScrew_TL (simple)` — collision targets | High; positions (TR/TL) inferred from "top" language |
| "two screws at the bottom of the front cover" | `FrontCoverScrew_BR (simple)`, `FrontCoverScrew_BL (simple)` | High |
| "front cover" | `FrontCover (grabbable)` + `PP_FrontCover (placepoint)` | High |
| "two screws on the left side" of rotation cover | `RotationCoverScrew_TL (simple)`, `RotationCoverScrew_BL (simple)` | High |
| "two screws on the right side" of rotation cover | `RotationCoverScrew_TR (simple)`, `RotationCoverScrew_BR (simple)` | High |
| "detector rotation cover" | `RotationCover (grabbable)` + `PP_RotationCover (placepoint)` | High |
| "Right Control Panel (review module)" + "green power button" | `ReviewModulePowerButton (touchable)` | High |
| "trolley" (mentioned as destination across multiple steps) | `Trolley (simple) [shared: true]` | High |

**Net objects declared:** 25 (5 tools+placepoints, 12 screws/caps, 3 covers + their placepoints, 4 control surfaces, 1 trolley).

---

## Warning → OnWrong synthesis

| Source warning | Step | Severity | what_not_to_do | OnWrong generated? | Resolution |
|---|---|---|---|---|---|
| "Ensure all personnel are clear of the C-arm movement path before repositioning" | 1 | warning | null (vague safety instruction) | NO | Folded into OnStart VoiceOver |
| "Secure each screw immediately after removal to prevent loss" | 2 | note | null (no concrete VR wrong-trigger — screws auto-despawn on removal) | NO | Folded into OnStart VoiceOver as guidance |
| (none) | 3 | — | — | NO | — |
| "Ensure screws are fully removed and do not remain partially embedded" | 4 | warning | null (mechanic-side check, not testable in VR) | NO | Skipped silently |
| **"Front cover will become free once these screws are removed. Without someone holding it, the cover will fall and may damage internal components or injure personnel."** | 5 | warning | "remove screws while no one is holding the cover" | **NO** | Per user direction (Phase B): no NPC framework primitive. Modeled as **prominent OnStart caution VO + amber-orange highlight color (`#FFAA00FF`)** to flag the moment as high-attention. Author can later add a `GrabLock`/`ForceRelease` pattern manually if desired |
| "Confirm screws do not fall out of the holes into the equipment interior" | 5 | warning | null | NO | Folded into mid-trigger VO ("Make sure the screw didn't fall into the equipment interior") |
| "Handle gently to avoid damage to surface finish or contact with internal cables" | 6 | note | null (vague handling) | NO | Folded into OnStart VoiceOver |
| **"A common error is selecting the 3mm Allen key for these screws. The rotation cover uses 2.5mm — confirm before engaging."** | 7 | warning | **"grab AllenKey3mm instead of AllenKey25mm"** | **YES** | Generated single-entry OnWrong: `Trigger: User grabs AllenKey3mm` → corrective VO + Haptics 0.5 / 0.5 + ForceRelease. Both Allen keys made grabbable in OnStart so the wrong-grab can fire; on correct grab, AllenKey3mm is `DisableGrabFor`'d to lock out the wrong path |
| "None additional" | 8 | — | — | NO | — |
| "Check that no cables are caught under the cover before pulling" | 9 | warning | null (visual inspection, not testable in VR) | NO | Folded into OnStart VoiceOver |
| "Do not power off or unplug until the screen confirms complete shutdown" | 10 | warning | null (no power-off control to wrong-trigger) | NO | Folded into OnStart VoiceOver + Timer represents the wait |
| "System must be fully powered down before any internal mechanical work in the next procedure" | 10 | warning | null (cross-procedure constraint, enforced by chapter ordering) | NO | Folded into OnEnd VoiceOver |

**Total OnWrong entries generated:** 1 (Step 7 wrong-tool gate). All other warnings either lack a concrete VR wrong-action or were translated into instructional VoiceOvers per the rules in `sop-mapping-rules.md` Section 4.

---

## TODO markers in storyboard

| Storyboard line | Reason |
|---|---|
| `Animation: ScrewRemove_3mm` (Moments 1, 3, 4) | SOP doesn't name an animation clip; inferred name from tool size. Author should confirm with art team that `ScrewRemove_3mm` clip exists or rename to actual clip name |
| `Animation: ScrewRemove_25mm` (Moments 6, 7) | Same — inferred from "2.5mm" tool name |
| `Animation: SystemShutdown` (Moment 9) | Inferred name for the shutdown sequence; verify with art team |

**Total TODO markers:** 3 (all Animation clip names — a single recurring concern).

---

## Self-validation checks (per `sop-mapping-rules.md` Section 7)

| Check | Result |
|---|---|
| Frontmatter complete (module, project, art_scene, dev_scene, story_json) | PASS |
| Chapter count = procedure count (1 = 1) | PASS |
| Moment count = step count (10 = 10) | PASS |
| Every Trigger has at least one response action | PASS |
| Shared object lifecycle: AllenKey3mm spawn (Moment 1) and despawn (chapter container Despawn in Moment 9) | PASS |
| Shared object lifecycle: AllenKey25mm spawn (Moment 6) and despawn (chapter container Despawn in Moment 9) | PASS |
| Shared object lifecycle: Trolley spawn (Moment 0) and despawn (chapter container in Moment 9) | PASS |
| Every OnWrong entry has corrective VoiceOver | PASS (only one entry; specific VO present) |
| All `Highlight:` calls reference declared objects | PASS |
| All `Trigger: User places X into Y` calls reference declared placepoints with matching `allows:` | PASS |
| Container naming convention `CHAPTER 1 - REMOVE OUTER COVERS` | PASS |
| All keywords used appear in `storyboard-format.md` Actions table | PASS |

---

## HALT or ambiguity flags

- **None.** No HALT condition triggered. All required frontmatter was provided in the prompt; SOP had identifiable procedures, steps, and tools throughout.

---

## Notes for the author reviewing this storyboard

1. **Three Animation TODO markers** are the only review items — they're all about clip names. Confirm with art whether `ScrewRemove_3mm`, `ScrewRemove_25mm`, and `SystemShutdown` clips exist or rename.
2. **Moment 4's caution color (`#FFAA00FF` amber-orange)** is a deliberate visual signal that this moment requires a second-person assistant. Author may add a `GrabLock` on `FrontCover` after the bottom screws come out to model "the cover would fall" — currently it's narrative-only via VO.
3. **Moment 9 has a 4-second Timer** representing the shutdown wait. Adjust if a shorter/longer pause better matches the actual VR shutdown animation duration.
4. **Tool reuse pattern** — AllenKey3mm spawns once in Moment 1, persists through Moments 3, 4, 5 (no respawn), and the framework's shared-object lifecycle handles despawn at chapter end. Same for AllenKey25mm (spawns Moment 6, persists into Moment 7, despawns at chapter end). Confirm `[shared: true]` is honored by the downstream pipeline's spawn/despawn logic.
5. **Scope boundary** — this storyboard ends at Procedure 1 Step 10 (system shutdown). Procedures 2, 3, 4 deliberately not parsed in this scoped test. To extend, re-run the parser with the full SOP and `story_json_mode: append` (or `new` to regenerate from scratch).
