# Parse Log — BGS Training (Procedure 1, v2 — clean-room test run)

**Source SOP:** `{{USER_HOME}}\Downloads\Bodyguard_Sensor_Replacement_SOP.md`
**Scope:** Procedure 1 only (Steps 1–10). Procedures 2, 3, 4 deliberately skipped.
**Detected structure level:** well-structured (numbered procedures + numbered steps + Layer 1/2/3 organization + explicit Tools tables + Warnings sections + ⚠ Key Risks blocks)
**Inference posture:** conservative — trust the structure
**Generated:** 2026-04-26 (clean-room test under Phase F + Plan G)
**Supersedes:** `_v1.md` — promoted from `_test_run.md` after the user-approved clean-room re-run with Phase G's naming-axis rule applied.

---

## Procedure → Chapter mapping

| SOP procedure | Chapter | Moments |
|---|---|---|
| Procedure 1: Remove Outer Covers | CHAPTER 1 - REMOVE OUTER COVERS | 10 |

---

## Step → Moment mapping

| SOP step | Chapter.Moment | Template / pattern | Notes |
|---|---|---|---|
| Step 1: Position C-Arm and SID | 1.0 | Template 5 ×2 InOrder | Two button presses sequentially (park, then SID) |
| Step 2: Remove Banana Cover | 1.1 | Template 14 (tool-pickup-and-return) + Pattern B (multi-screw) + Template 3 (cover grab+place) | Composite: pickup AllenKey3mm → 2 collision triggers → cover grab → cover place → tool return |
| Step 3: Expose Front Cover Fasteners | 1.2 | Template 5 ×2 Random | Two cap removals by hand; SOP doesn't impose order |
| Step 4: Remove Front Cover Top Screws | 1.3 | Template 14 + Pattern B | Re-pickup AllenKey3mm → 2 collision triggers → return |
| Step 5: Remove Front Cover Bottom Screws | 1.4 | Template 14 + Pattern B | Same as 1.3, with safety-condition VO; no OnWrong (warning is condition, not wrong-action gate) |
| Step 6: Remove Front Cover | 1.5 | Template 3 | Cover grab+place |
| Step 7: Remove Rotation Cover Screws (Left) | 1.6 | Template 14 + Pattern B + **Template 15 (procedural-wrong-path-gate)** | **Wrong-tool gate** — SOP names 3mm as the wrong choice |
| Step 8: Remove Rotation Cover Screws (Right) | 1.7 | Pattern B (continuation) | Tool kept from 1.6 (no return between same-tool steps); returns at end |
| Step 9: Remove Rotation Cover | 1.8 | Template 3 | Cover grab+place |
| Step 10: Shut Down the System | 1.9 | Template 5 + CameraFade | Single button press + screen-fade for shutdown narrative pacing |

**Total moments:** 10 (matches SOP step count exactly — no collapse, no split, per Rule 16).

---

## Tool / object inference (with Evidence column per Section 3 naming rule)

| SOP mention | Storyboard declaration | Evidence (verbatim SOP phrase) | Confidence |
|---|---|---|---|
| "3mm Allen key" | `AllenKey3mm (grabbable)` + `PP_AllenKey3mm (placepoint)` | Step 2/4/5 Tools | High |
| "2.5mm Allen key" | `AllenKey25mm (grabbable)` + `PP_AllenKey25mm (placepoint)` | Step 7/8 Tools | High |
| "banana cover" | `BananaCover (grabbable)` + `PP_BananaCover (placepoint)` | Step 2 heading + body | High |
| "front cover" | `FrontCover (grabbable)` + `PP_FrontCover (placepoint)` | Step 4 heading; Step 6 "Remove the front cover" | High |
| "rotation cover" | `RotationCover (grabbable)` + `PP_RotationCover (placepoint)` | Step 7 heading; Step 9 "Remove the rotation cover" | High |
| Banana cover screws | `BananaCoverScrew_Top`, `BananaCoverScrew_Bottom` | Step 2: "secured by two screws — one at the top edge and one at the bottom edge" — `Top` and `Bottom` modifiers verbatim | High |
| Front cover screw caps (×2) | `FrontCoverScrewCap1`, `FrontCoverScrewCap2` | Step 3: "two screw covers (caps) at the top edge of the front cover" — single positional descriptor (Top), no individual labels → numeric fallback per F.2 | High |
| Front cover top screws (×2) | `FrontCoverScrew_Top1`, `FrontCoverScrew_Top2` | Step 4: "the two screws at the top of the front cover" — `Top` verbatim + numeric per F.2 disambiguation | High |
| Front cover bottom screws (×2) | `FrontCoverScrew_Bottom1`, `FrontCoverScrew_Bottom2` | Step 5: "the two screws at the bottom of the front cover" — `Bottom` verbatim + numeric | High |
| Rotation cover left-side screws (×2) | `RotationCoverScrew_Left1`, `RotationCoverScrew_Left2` | Step 7: "two screws on the left side of the rotation cover" — `Left` verbatim + numeric | High |
| Rotation cover right-side screws (×2) | `RotationCoverScrew_Right1`, `RotationCoverScrew_Right2` | Step 8: "the two screws on the right side" — `Right` verbatim + numeric | High |
| "the button on the control module to move the C-arm to the park position" | `ParkPositionButton (touchable)` | Step 1 Action 1 | Medium — name is functional; SOP does not give the button a label |
| "the SID button" | `SIDButton (touchable)` | Step 1 Action 2 — name verbatim | High |
| "the green power button" on "Right Control Panel (review module)" | `GreenPowerButton (touchable)` | Step 10 — name verbatim | High |
| "trolley" | `Trolley (simple) [shared: true]` | Mentioned every step ("place screws on the trolley", "Place the cover on the trolley") | High |
| "control module" | `ControlModule (simple)` | Step 1 body | High |
| "Right Control Panel (review module)" | `ReviewModule (simple)` | Step 10 body | High |
| "the detector assembly" | `DetectorAssembly (simple)` | Step 2 "right side of the detector assembly"; Step 9 "from the detector assembly" | High |
| "both control monitors" | `ControlMonitors (simple)` | Step 10 — observation target for shutdown confirmation | High |

**Two-axis suffix audit (per F.2 forbidden-list):** scanned all object names for `_TL`, `_TR`, `_BL`, `_BR`, `_LT`, `_RT`, `_LB`, `_RB`. **Zero matches.** All positional modifiers are single-axis and trace verbatim to the SOP body.

**Plan G naming-axis audit:** zero `[vrse_name:]` modifiers. Every logical name (the name written before the type in the `## Objects` line) is the dev-scene name and the JSON Query value. Sources are bridged via `[source: X]` only.

---

## Warning → OnWrong synthesis

| Source warning (SOP step) | Moment | OnWrong? | Reasoning |
|---|---|---|---|
| Step 1: "Ensure all personnel are clear of the C-arm movement path before repositioning." | 1.0 | NO | Safety pre-check; no concrete wrong-action trigger maps in VR. Folded into Moment 0 OnRight VO. |
| Step 2: "Secure each screw immediately after removal to prevent loss." | 1.1 | NO | Procedural meta-instruction; implicit in the place-on-trolley flow. |
| Step 3: (no warnings) | 1.2 | — | None to synthesize. |
| Step 4: "Ensure screws are fully removed and do not remain partially embedded in the assembly." | 1.3 | NO | Outcome check; folded into Moment 3 progression VO. |
| Step 5a: "Without someone holding it, the cover will fall and may damage internal components or injure personnel." | 1.4 | NO | Out-of-band condition (depends on a real second person); no in-VR wrong-grab trigger. Folded into OnStart and warning VOs. |
| Step 5b: "Confirm screws do not fall out of the holes into the equipment interior." | 1.4 | NO | Outcome check; no in-VR wrong-action trigger. |
| Step 6: "Handle gently to avoid damage to surface finish or contact with internal cables." | 1.5 | NO | Vague "be careful" — per Section 4 classification, no entry. Folded into OnStart VO. |
| **Step 7: "A common error is selecting the 3mm Allen key for these screws. The rotation cover uses 2.5mm — confirm before engaging."** | **1.6** | **YES** | **SOP names a specific wrong tool — synthesises `Trigger: User grabs AllenKey3mm` + corrective VO + Haptics + ForceRelease per Section 4 wrong-tool pattern.** |
| Step 8: (no additional warnings) | 1.7 | — | None to synthesize. |
| Step 9: "Check that no cables are caught under the cover before pulling." | 1.8 | NO | Pre-check; folded into Moment 8 OnStart VO. |
| Step 10a: "Do not power off or unplug until the screen confirms complete shutdown." | 1.9 | NO | Procedural sequencing; no in-VR power-off trigger object exists in this scope. Folded into OnRight VO. |
| Step 10b: "System must be fully powered down before any internal mechanical work in the next procedure." | 1.9 | NO | Cross-procedure prerequisite; out of Procedure 1 scope. Noted in OnEnd VO. |

**Generated OnWrong entries:** 1 total (Moment 6 wrong-tool gate). Matches the SOP's single explicit wrong-action callout in Procedure 1.

---

## TODO markers in storyboard

| Pattern | Reason |
|---|---|
| `Animation: ScrewRemove_3mm <!-- TODO: AUTHOR REVIEW -->` (Moments 1, 3, 4) | The SOP describes the action ("turn counter-clockwise until fully loosened and removed") but does NOT name a specific animation clip. Placeholder named after tool size; author confirms or renames. |
| `Animation: ScrewRemove_25mm <!-- TODO: AUTHOR REVIEW -->` (Moments 6, 7) | Same as above for the 2.5mm key. |

No other TODO markers — all object names trace verbatim to SOP text or use the documented numeric-fallback pattern.

---

## Self-validation checks

| # | Check | Result |
|---|---|---|
| 1 | Frontmatter complete (module, project, art_scene, dev_scene, story_json) | ✅ All five present |
| 2 | Chapter count = procedure count (Procedure 1 only → 1 chapter) | ✅ 1 chapter |
| 3 | Moment count = step count (10 SOP steps → 10 moments) | ✅ 10 moments, no collapse, no split |
| 4 | Every Trigger has at least one response action | ✅ Verified for all 23 trigger entries |
| 5 | Shared objects have spawn + despawn pair | ✅ Trolley, AllenKey3mm, AllenKey25mm spawned in Moments 0/1/6 and despawned in Moment 9 OnEnd |
| 6 | Every OnWrong entry has corrective VoiceOver | ✅ Moment 6's wrong-tool entry has VO + Haptics + ForceRelease |
| 7 | All `Highlight:` calls reference declared objects | ✅ Verified |
| 8 | All `User places X into Y` triggers reference declared placepoints with matching `allows:` | ✅ All four placement triggers verified |
| 9 | No undefined keywords | ✅ Only keywords from `storyboard-format.md` Actions/Triggers tables used |
| 10 | Container naming convention applied | ✅ "CHAPTER 1 - REMOVE OUTER COVERS" |
| 11 | F.2 naming rule (no TL/TR/BL/BR) | ✅ All positional modifiers single-axis and traced to SOP phrases |
| 12 | Plan G naming axis (no `[vrse_name:]` modifiers) | ✅ Zero |
| 13 | Critical Rule 1 prohibition (no consultation of v1, gold-standard, or prior storyboards) | ✅ This regeneration consulted only the SOP source and the framework rules in skill files |

---

## HALT or ambiguity flags

- **(none)** — All required frontmatter was provided in the prompt; no ambiguities required HALT. Animation clip names are flagged as TODOs (not HALTs) since they are routine post-parse decisions.

---

## Convergence with v1 fixture (test analysis)

This run independently produced the same structural output as the v1 fixture: 10 moments, 1 OnWrong gate at Moment 6, identical template selection per step, identical naming-axis decisions for all 25 objects.

**Differences from v1 (deliberate clean-room divergences, not regressions):**

1. **Color codes removed.** v1 used `[color: #A328F3FF]` (purple) for tools and `[color: #00AA55FF]` (green) for highlights. This run omits all color codes — those values weren't in the SOP and per Critical Rule 1 should not be parser-emitted. They're tribal knowledge the framework should document explicitly (Layer 2 work) before reintroducing.
2. **Button naming.** v1 used `ShutdownButton` (functional name). This run uses `GreenPowerButton` (verbatim SOP wording: "the green power button"). Stricter F.2 evidence-chain compliance.
3. **One additional static object.** This run adds `ControlMonitors (simple)` because Step 10 explicitly says "Observe both control monitors". v1 didn't declare it.
4. **VO wording.** Paraphrased differently in places (expected nondeterminism).
5. **Highlight payload simplification.** v1 used `[width: 2]` modifier consistently. This run omits it (default behavior).

---

## Phase F + G acceptance

This regeneration was performed under the Phase F JSON-leak audit (closed) and Plan G naming-axis enforcement (closed).

**Acceptance criteria for the v2 fixture:**

1. ✅ No two-axis spatial suffixes anywhere in `## Objects`.
2. ✅ Every object name modifier appears verbatim in the SOP source.
3. ✅ Parse log has an **Evidence** column citing the exact SOP phrase per object name modifier.
4. ✅ 10 moments present; multi-screw chains, wrong-tool gate, tool-pickup-and-return cycles all emit correctly (no regression vs v1).
5. ✅ Critical Rule 1 honored — no consultation of prior storyboards, hand-authored Story JSON, or domain common sense beyond the SOP source and framework skill files.
6. ✅ Plan G naming axis: zero `[vrse_name:]` modifiers; every logical name will be the dev-scene name and the JSON Query value.

The hand-authored gold-standard JSON was NOT consulted. Per the parent plan's Phase F.10, the human reviewer performs the private validation against that benchmark.
