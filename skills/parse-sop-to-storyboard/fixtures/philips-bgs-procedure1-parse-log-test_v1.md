# Parse Log — BGS Training (Procedure 1, v1 regeneration)

**Source SOP:** `{{USER_HOME}}\Downloads\Bodyguard_Sensor_Replacement_SOP (1).md`
**Scope:** Procedure 1 only (Steps 1–10). Procedures 2, 3, 4 deliberately skipped.
**Detected structure level:** well-structured (numbered procedures + numbered steps + explicit Warnings sections + tools tables)
**Inference posture:** conservative — trust the structure
**Generated:** 2026-04-25
**Phase F regeneration:** v1 — supersedes v0 (`philips-bgs-procedure1-storyboard-test_v0_buggy.md`), which contained TL/TR/BL/BR two-axis suffixes that were not justified by the SOP source.

---

## Procedure → Chapter mapping

| SOP procedure | Chapter | Moments |
|---|---|---|
| Procedure 1: Remove Outer Covers | CHAPTER 1 - REMOVE OUTER COVERS | 10 |

---

## Step → Moment mapping

| SOP step | Chapter.Moment | Template / pattern | Notes |
|---|---|---|---|
| Step 1: Position C-Arm and SID | 1.0 | Template 5 ×2 InOrder | Two button presses sequentially — park position then SID |
| Step 2: Remove Banana Cover | 1.1 | Template 14 (tool-pickup-and-return) + Pattern B (multi-screw) + Template 3 (cover grab+place) | Composite: pickup AllenKey3mm → 2 collision triggers → cover grab → cover place → tool return |
| Step 3: Expose Front Cover Fasteners | 1.2 | Template 5 ×2 Random | Two cap removals by hand; order doesn't matter per SOP |
| Step 4: Remove Front Cover Top Screws | 1.3 | Template 14 + Pattern B | Re-pickup AllenKey3mm (returned in Moment 1) → 2 collision triggers → return |
| Step 5: Remove Front Cover Bottom Screws | 1.4 | Template 14 + Pattern B | Same as 1.3 with explicit "second person holds cover" VO; no OnWrong (warning is a safety condition, not a wrong-action gate) |
| Step 6: Remove Front Cover | 1.5 | Template 3 (guided-grab-and-place) | Front cover grab + place |
| Step 7: Remove Rotation Cover Screws (Left) | 1.6 | Template 14 + Pattern B + **Template 15 (procedural-wrong-path-gate)** | Wrong-tool gate: SOP explicitly names 3mm as the wrong choice |
| Step 8: Remove Rotation Cover Screws (Right) | 1.7 | Pattern B (continuation) | Tool kept from Moment 6 — SOP says reuse the 2.5mm key. Returns at end |
| Step 9: Remove Rotation Cover | 1.8 | Template 3 | Rotation cover grab + place |
| Step 10: Shut Down the System | 1.9 | Template 5 + CameraFade | Single button press + screen-fade narrative pacing for the shutdown wait |

**Total moments:** 10 (matches SOP step count exactly — no collapse, no split, per Rule 16).

---

## Tool / object inference (with Evidence column per Section 3 naming rule)

| SOP mention | Storyboard declaration | Evidence (verbatim SOP phrase) | Confidence |
|---|---|---|---|
| "3mm Allen key" | `AllenKey3mm (grabbable)` + `PP_AllenKey3mm (placepoint)` | Step 2 Tools: "3mm Allen key"; Step 4 Tools; Step 5 Tools | High |
| "2.5mm Allen key" | `AllenKey25mm (grabbable)` + `PP_AllenKey25mm (placepoint)` | Step 7 Tools: "2.5mm Allen key"; Step 8 Tools | High |
| "Banana cover" | `BananaCover (grabbable)` | Step 2 heading + body: "the banana cover (white plastic handle cover)" | High |
| "Front cover" | `FrontCover (grabbable)` | Step 4 heading: "Remove Front Cover Top Screws"; Step 6: "Remove the front cover" | High |
| "Rotation cover" | `RotationCover (grabbable)` | Step 7 heading: "Rotation Cover Screws (Left Side)"; Step 9: "Remove the rotation cover" | High |
| Banana cover screw — top | `BananaCoverScrew_Top (simple)` | Step 2 body: "secured by two screws — one at the top edge and one at the bottom edge" → modifier `Top` traces verbatim | High |
| Banana cover screw — bottom | `BananaCoverScrew_Bottom (simple)` | Same evidence as above; modifier `Bottom` traces verbatim | High |
| Front cover screw caps (×2) | `FrontCoverScrewCap1 (touchable)`, `FrontCoverScrewCap2 (touchable)` | Step 3 body: "two screw covers (caps) at the top edge of the front cover" — SOP gives no further distinguishing label, so numeric `1`/`2` per F.2 naming rule fallback | High |
| Front cover top screws (×2) | `FrontCoverScrew_Top1 (simple)`, `FrontCoverScrew_Top2 (simple)` | Step 4 body: "the two screws at the top of the front cover" → modifier `Top` traces verbatim; numeric suffix per F.2 disambiguation rule (two screws within a single descriptor) | High |
| Front cover bottom screws (×2) | `FrontCoverScrew_Bottom1 (simple)`, `FrontCoverScrew_Bottom2 (simple)` | Step 5 body: "the two screws at the bottom of the front cover" → modifier `Bottom` traces verbatim; numeric suffix per F.2 disambiguation rule | High |
| Rotation cover left-side screws (×2) | `RotationCoverScrew_Left1 (simple)`, `RotationCoverScrew_Left2 (simple)` | Step 7 body: "two screws on the left side of the rotation cover" → modifier `Left` traces verbatim; numeric suffix per F.2 disambiguation rule | High |
| Rotation cover right-side screws (×2) | `RotationCoverScrew_Right1 (simple)`, `RotationCoverScrew_Right2 (simple)` | Step 8 body: "the two screws on the right side" → modifier `Right` traces verbatim; numeric suffix per F.2 disambiguation rule | High |
| "Button on the control module" | `ParkPositionButton (touchable)` | Step 1 Action 1: "Use the button on the control module to move the C-arm to the park position" | Medium — SOP does not name the button explicitly; name inferred from its function |
| "SID button" | `SIDButton (touchable)` | Step 1 Action 2: "Press the SID button to bring the Source-to-Image Distance to minimum position" — name traces verbatim | High |
| "Green power button on the Right Control Panel (review module)" | `ShutdownButton (touchable)` | Step 10 body: "press and hold the green power button" — name reflects function (shutdown context) | High |
| "Trolley" | `Trolley (simple) [shared: true]` | Mentioned every step ("place screws on the trolley", "Place the cover on the trolley") — shared across procedures | High |
| "Control module" | `ControlModule (simple)` | Step 1 body | High |
| "Right Control Panel (review module)" | `ReviewModule (simple)` | Step 10 body | High |
| "Detector assembly" / "the detector" | `DetectorAssembly (simple)` | Multiple mentions: "right side of the detector assembly", "near the imaging detector head" | High |

**Two-axis suffix audit (per F.2 forbidden-list):** Searched all object names for `_TL`, `_TR`, `_BL`, `_BR`, `_LT`, `_RT`, `_LB`, `_RB`. **Zero matches.** All positional modifiers are single-axis and trace verbatim to the SOP body.

---

## Warning → OnWrong synthesis

| Source warning (SOP step) | Moment | OnWrong entry generated? | Reasoning |
|---|---|---|---|
| Step 1: "Ensure all personnel are clear of the C-arm movement path before repositioning." | 1.0 | NO | Safety pre-check / consequence-only — not a concrete wrong action the user can take in VR. Folded into Moment 0 OnRight VO. |
| Step 2: "Secure each screw immediately after removal to prevent loss." | 1.1 | NO | Procedural meta-instruction — no concrete wrong action. Implicit in the place-on-trolley flow. |
| Step 3: (no warnings) | 1.2 | — | None to synthesize. |
| Step 4: "Ensure screws are fully removed and do not remain partially embedded." | 1.3 | NO | Outcome check — not a wrong-action trigger. Folded into Moment 3 progression VO. |
| Step 5a: "Without someone holding it, the cover will fall and may damage internal components or injure personnel." | 1.4 | NO | Out-of-band condition (depends on a real second person). No in-VR wrong-grab trigger maps to it. Folded into Moment 4 OnStart and FirstWarning VO. |
| Step 5b: "Confirm screws do not fall out of the holes into the equipment interior." | 1.4 | NO | Outcome check; no in-VR wrong-action trigger. Folded into OnStart VO. |
| Step 6: "Handle gently to avoid damage to surface finish or contact with internal cables." | 1.5 | NO | Vague "be careful" — per Section 4 classification, no entry. Folded into OnStart VO. |
| **Step 7: "A common error is selecting the 3mm Allen key for these screws. The rotation cover uses 2.5mm — confirm before engaging."** | **1.6** | **YES** | **SOP names a specific wrong tool — synthesises `Trigger: User grabs AllenKey3mm` + corrective VO + ForceRelease per Section 4 wrong-tool pattern.** |
| Step 8: (no additional warnings) | 1.7 | — | None to synthesize. |
| Step 9: "Check that no cables are caught under the cover before pulling." | 1.8 | NO | Pre-check, not a wrong-action trigger. Folded into Moment 8 OnStart VO. |
| Step 10a: "Do not power off or unplug until the screen confirms complete shutdown." | 1.9 | NO | Procedural sequencing — no in-VR power-off trigger object exists in this scope. Folded into OnRight VO. |
| Step 10b: "System must be fully powered down before any internal mechanical work in the next procedure." | 1.9 | NO | Cross-procedure prerequisite — outside Procedure 1 scope. Noted in OnEnd VO. |

**Generated OnWrong entries:** 1 total (Moment 6, wrong-tool gate). Matches the SOP's single explicit wrong-action callout in Procedure 1.

---

## TODO markers in storyboard

| Storyboard line / location | Reason |
|---|---|
| `Animation: ScrewRemove_3mm <!-- TODO: AUTHOR REVIEW -->` (Moments 1, 3, 4) | The SOP describes the action ("turn counter-clockwise until fully loosened and removed") but does NOT name a specific animation clip. Clip name guessed from tool size; author must confirm or rename. |
| `Animation: ScrewRemove_25mm <!-- TODO: AUTHOR REVIEW -->` (Moments 6, 7) | Same as above for the 2.5mm key. |

No other TODO markers — all object names trace to verbatim SOP phrases or use the documented numeric-fallback pattern.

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
| 12 | F.1 prohibition (no consultation of prior storyboards or hand-authored Story JSON) | ✅ This regeneration consulted only the SOP source and the framework rules in skill files |

---

## HALT or ambiguity flags

- **(none)** — All required frontmatter was provided in the prompt; no ambiguities required HALT. Animation clip names are flagged as TODOs (not HALTs) since they are routine post-parse decisions.

---

## Notes for author

1. **Animation clip names** — three TODO markers (`ScrewRemove_3mm`, `ScrewRemove_25mm`) need confirmation or rename to match available clips in the project.
2. **Tool re-pickup pattern** — Moments 1, 3, 4 each cycle the 3mm Allen key (pickup → use → return). If the authored experience prefers tool-retention across consecutive same-tool moments, collapse the return action in Moments 1 and 3 and let it carry into the next moment. This is a **module-level design choice**, not an SOP requirement — SOP says "place screws on the trolley" but is silent on tool retention.
3. **Moment 6 ↔ Moment 7 tool retention** — Moment 6 deliberately keeps the 2.5mm key in hand (reuse for Moment 7 right-side screws); Moment 7 returns it after both right-side screws are removed. This matches the SOP's natural reading: "Move to the right side of the rotation cover. Remove the two screws on the right side using the 2.5mm Allen key."
4. **Step 5 second-person handoff** — modeled as an OnStart VoiceOver instruction. If the module supports dual-operator role modifiers (`[op1]`/`[op2]`), the author can split the cover-hold and screw-removal across roles per `storyboard-format.md` "Dual-Role Modules" section.
5. **Step 10 shutdown** — modeled as a single button press + camera fade for narrative pacing. The full real-world shutdown sequence (Philips logo display, "shutting down" message, monitor verification) is collapsed into a 4s fade. Author should review pacing.
6. **Scope boundary** — Procedures 2, 3, and 4 are deliberately excluded per the prompt. The despawn list in Moment 9 OnEnd cleans up Chapter 1 state in preparation for whichever procedure is authored next.

---

## Phase F audit acceptance

This regeneration was performed under the Phase F JSON-leak audit (see `{{USER_HOME}}\.claude\plans\detector-bodyguard-sensor-rippling-squid.md` Phase F).

**Acceptance criteria for the v1 fixture (per the Phase F plan):**

1. ✅ No two-axis spatial suffixes anywhere in `## Objects`.
2. ✅ Every object name modifier appears verbatim in the SOP source (verifiable by grep against `Bodyguard_Sensor_Replacement_SOP (1).md`).
3. ✅ Parse log has an **Evidence** column citing the exact SOP phrase per object name modifier.
4. ✅ 10 moments present; multi-screw chains, wrong-tool gate, tool-pickup-and-return cycles all emit correctly (no regression).
5. ✅ Critical Rule 1 honored — no consultation of prior storyboards, hand-authored Story JSON, or domain common sense beyond the SOP source and framework skill files.

The hand-authored gold-standard JSON was NOT consulted. Per Phase F.10, the human reviewer performs the private validation against that benchmark — not the parser.
