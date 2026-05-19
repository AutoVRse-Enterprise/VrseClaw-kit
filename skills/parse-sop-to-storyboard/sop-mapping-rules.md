# SOP → Storyboard Mapping Rules

The detailed mapping table consulted during the `parse-sop-to-storyboard` skill's Step 4 (moment composition) and Step 5 (OnWrong synthesis). Read this when you need to know how a specific SOP element transforms.

---

## Section 1 — Structural mapping

### SOP procedure → storyboard chapter

| SOP element | Storyboard element | Convention |
|---|---|---|
| `# Procedure 1` (or `## Procedure 1`, `**Procedure 1:**`, etc.) | `# Chapter 1 - <NAME>` | Chapter index = procedure index. Naming: `CHAPTER {N+1} - {PROCEDURE NAME UPPERCASED}` |
| Procedure name (e.g. "Remove Outer Covers") | Chapter name in container reference | Convert to UPPERCASE for the container name; preserve original case in `# Chapter` heading |
| Procedure overview/intro paragraph | First moment's `OnStart` VoiceOver | Trim, paraphrase for VR delivery |

If the SOP has only one procedure with no top-level grouping, generate one chapter named `CHAPTER 1 - <MODULE NAME>`.

### SOP step → storyboard moment

Per Phase B rule 16, **every numbered step becomes one moment**. No collapse.

| SOP element | Storyboard element |
|---|---|
| `### Step 1`, `1.`, `Step 1:`, `(1)`, etc. | `### Moment 1 - <NAME>` |
| Step heading or first sentence | Moment name (≤8 words, verb-phrase) |
| Step body prose | Distributed across `OnStart` (instruction VO), `OnRight` (interaction triggers), `OnEnd` (completion VO) |
| Step's "what to do" sentences | `OnStart` VoiceOver and Highlight calls |
| Step's "what happens" sentences | `OnRight` trigger response actions |
| Step's "what to watch out for" sentences | `OnWrong` entries (Section 4 below) and warning VOs |

If the SOP step has no explicit number but is identifiable as a discrete action (imperative verb at sentence/paragraph start), assign sequential indices: 0, 1, 2, ...

### Sub-step inference

| SOP shape | Treatment |
|---|---|
| Step body lists "first... then..." or numbered sub-actions | Each sub-action becomes a trigger-action set in the moment's `OnRight (InOrder)` |
| Step body says "remove all four screws" | Multi-screw-batch composition — one trigger-action set per inferred screw, all in `InOrder` |
| Step body has only one action | Single trigger-action set; choose template per Section 2 |

---

## Section 2 — Step → template/pattern selection

For each parsed step, decide which Phase B template/pattern composes it. Rules apply in order — first match wins.

| SOP step shape | Template/pattern | Output structure |
|---|---|---|
| "Pick up the X" / "Grab the X" (single object) | Template 1 `guided-grab-step` | One GrabbableTrigger.Grab in OnRight |
| "Place the X on/in Y" (single object) | Template 2 `guided-place-step` | One PlacePointTrigger.CorrectPlace in OnRight |
| "Pick up X and place it on Y" (one moment) | Template 3 `guided-grab-and-place-step` | Grab trigger + Place trigger, InOrder |
| "Open/Close door X" / "Turn valve X" / "Rotate X" | Template 4 `guided-pivot-step` | PivotRotateLimiterTrigger.Min/Max in OnRight |
| "Touch X" / "Press X" (UI button or physical button) | Template 5 `guided-touch-step` | HandTouchTrigger.Touch or UIButtonTrigger.OnClick |
| "Answer the question..." / quiz / decision | Template 6 `mcq-question` | MCQResponseAction in OnStart, MCQResponseTrigger in OnRight |
| "Use tool T on target Z" (one tool, one target) | Template 13 `guided-tool-collision-step` | CollisionTrigger.Enter on Z with `targetCollisionGameObject: T#$ID` |
| "Use tool T to remove/install N targets, then put T back on the trolley" | Template 14 `tool-pickup-and-return` | Composite: grab T → N collision triggers → place T into PP_T |
| "Use tool T on N similar targets in a row" | Pattern B `multi-screw-batch-removal` | N × CollisionTrigger.Enter chained InOrder, mid-trigger reveal of next target |
| "Click button X to navigate to screen Y" | Template 10 `hmi-button-press` | UIButtonTrigger.OnClick + HMI screen swap in OnEnd |
| **Any step with explicit warnings / sequence rules / prerequisite gates** | **Layer Template 15 `procedural-wrong-path-gate`** onto the base template chosen above | Adds `OnWrong: TriggerActionSet[]` to the moment |
| Step doesn't match any of the above | Custom moment composed from `action-catalog.md` + `trigger-catalog.md`. Add a parse log note. | Bespoke triggers/actions |

**Composition note:** Template 14 (tool-pickup-and-return) is a wrapper around Template 1 + N × Template 13 + Template 2. When the step says "use tool T on multiple targets and return to trolley," prefer Template 14 over a flat composition — it bakes in the `GrabLock`/`GrabUnlock` lifecycle and the placepoint return.

---

## Section 3 — Object inference from SOP prose

### Tool inference

A "tool" is anything the operator picks up and uses *on* something else. Mentions usually appear in step bodies as:
- "Use the X to ..."
- "Pick up the X"
- "With the X, ..."
- "Apply the X"

| SOP mention | Inferred declaration | Notes |
|---|---|---|
| "3mm Allen key" | `AllenKey3mm (grabbable) [source: AllenKey3mm]` | Strip articles; PascalCase compact form |
| "2.5mm Allen key" | `AllenKey25mm (grabbable)` | Use digits; no decimal point in vrse_name |
| "SPAX screwdriver" | `SPAXScrewdriver (grabbable)` | Preserve capitalisation of branded terms |
| "Loctite bottle" / "Loctite applicator" | `Loctite (grabbable)` | Coalesce variants of the same physical tool |
| "the appropriate wrench" (no specific size) | `<!-- TODO: AUTHOR REVIEW: SOP says 'appropriate wrench' but does not specify size or type -->` | HALT-adjacent — log and require author input |

Always declare a corresponding placepoint for tool return: `PP_<ToolVrseName> (placepoint) [allows: <ToolVrseName>]`.

### Component inference

A "component" is a part of the equipment being removed, installed, manipulated, or inspected.

| SOP mention | Inferred declaration |
|---|---|
| "Banana cover" / "the curved plastic handle cover" | `BananaCover (grabbable) [source: BananaCover]` |
| "Front cover" | `FrontCover (grabbable)` |
| "Anti-scatter grid" | `AntiScatterGrid (grabbable)` |
| "Screw 1, 2, 3, 4" (referring to N screws of a cover) | `<CoverName>Screw1 (touchable)`, `<CoverName>Screw2 (touchable)`, ... |
| "Screw cap" / decorative cap covering a screw | `<CoverName>ScrewCap1 (touchable)` |

### Naming rule (evidence-chain requirement)

Every positional or descriptive modifier in an inferred object name **must trace to a specific phrase in the SOP step body**. Use ONLY single-axis descriptors that appear verbatim (or near-verbatim) in the SOP — `Top`, `Bottom`, `Left`, `Right`, `Front`, `Back`, or numeric `1` / `2` / `3` / `4`.

**Forbidden:** combined two-axis suffixes (`TL`, `TR`, `BL`, `BR`, `LT`, `RT`, `LB`, `RB`, etc.) — UNLESS the SOP explicitly identifies all four corners by name (e.g., "screw 1 at top-left, screw 2 at top-right, screw 3 at bottom-left, screw 4 at bottom-right").

**Disambiguating two objects within a single descriptor:** if the SOP says "two screws at the top" without further distinguishing them, emit `<Cover>Screw_Top1` and `<Cover>Screw_Top2` — preserving the SOP's word and appending a sequence number. Do not synthesize a second axis. The author refines names post-parse if physical labels are needed.

| SOP phrase | Justified object name | Forbidden |
|---|---|---|
| "one screw at the top edge and one at the bottom edge" | `CoverScrew_Top`, `CoverScrew_Bottom` | `CoverScrew_TL`, `CoverScrew_TR` |
| "two screws at the top of the front cover" | `FrontCoverScrew_Top1`, `FrontCoverScrew_Top2` | `FrontCoverScrew_TL`, `FrontCoverScrew_TR` |
| "two screws on the left side" | `RotationCoverScrew_Left1`, `RotationCoverScrew_Left2` | `RotationCoverScrew_TL`, `RotationCoverScrew_BL` |
| SOP gives no position at all | `CoverScrew1`, `CoverScrew2` + `<!-- TODO: AUTHOR REVIEW -->` | any positional suffix |

**Parse log evidence column:** the "Tool / object inference" table MUST include an **Evidence** column citing the exact SOP phrase (quote + step number) from which each name modifier was derived. If no exact phrase exists, the name uses generic `1`/`2`/`3`/`4` numbering with a TODO marker.

### Placepoint inference

Placepoints are inferred whenever a step says "place X on/in Y" or "set X aside on Y."

| SOP mention | Inferred declaration |
|---|---|
| "Place the cover on the trolley" | `PP_<CoverName> (placepoint) [allows: <CoverName>]` |
| "Set the tool back on the tool tray" | `PP_<ToolName>` — already declared per tool inference rule |
| "Insert the grid into its slot" | `<GridName>Slot (placepoint) [allows: <GridName>]` |

### Static/system objects

| SOP mention | Inferred declaration |
|---|---|
| "Trolley", "tool tray" | `Trolley (simple) [shared: true]` — shared across procedures |
| "Service display", "console" (referenced but not interacted with) | `Console (simple)` |
| "Patient table" | `PatientTable (simple)` |

### Cross-procedure shared objects

If the same object is referenced in 2+ procedures (same or different chapters), tag with `[shared: true]` and declare it ONCE under the chapter where it first appears. The pipeline handles spawn/despawn lifecycle automatically.

Examples from a typical SOP:
- The trolley itself
- The Allen key set (if used across multiple procedures)
- The detector / equipment housing being serviced

---

## Section 4 — Warning → OnWrong synthesis

This is the parser's most subtle decision. Warnings translate into OnWrong entries **only when concrete**.

### Warning classification

For each `warnings[]` entry in the IR, classify by what the warning specifies:

| Warning shape | Has "what not to do"? | OnWrong entry generated? |
|---|---|---|
| "Do not use [Tool A] — [Tool B] is required for this step" (specific wrong tool named) | YES — wrong tool named | YES |
| "First X, then Y" / "Always perform [Action] in [specified order]" (explicit sequence rule) | YES — sequence specified | YES (one entry per "out-of-sequence target at this step") |
| "Apply [Material/Step] BEFORE [the main action]" (explicit prerequisite gate) | YES — prerequisite gate | YES (one entry per "object grabbed before prerequisite") |
| "Wrong order may damage the equipment" (consequence-only) | NO | NO — convert to OnStart VoiceOver instead |
| "Be careful with the cable — it is sensitive" (vague) | NO | NO OnWrong synthesized — emit `<ModuleName>_review.md` entry with severity 🔵 ("Vague warning at SOP step N — no OnWrong gate generated; author may add manually if a concrete wrong action exists.") and a `<!-- TODO: AUTHOR REVIEW -->` marker on the moment's OnStart VO referencing the warning text |
| "Risk of injury if power is on" (safety prerequisite) | YES — prerequisite (power must be off) | YES if power state is modeled, otherwise OnStart VO |
| "Always wear PPE" (procedural meta) | NO | NO — flag in parse log; not actionable in VR |

### OnWrong entry shape

Per Template 15 (procedural-wrong-path-gate):

```markdown
**OnWrong**
- Trigger: <wrong-action description>
  - VoiceOver: "<corrective text derived from warning>"
  - Haptics: 0.5, <duration>
  - ForceRelease: <wrongly-grabbed object>   # only if wrong path involved a grab
```

### Wrong-action trigger inference

| Warning specifies | Generated trigger |
|---|---|
| Wrong tool grabbed | `Trigger: User grabs <WrongTool>` |
| Wrong target hit by tool | `Trigger: <Tool> enters <WrongTarget> [isTrigger]` |
| Wrong object placed in placepoint | `Trigger: User places <WrongObject> into <PlacePoint>` (or use `WrongPlace` option) |
| Wrong button clicked | `Trigger: User clicks <WrongButton>` |
| Object grabbed before prerequisite step | `Trigger: User grabs <Object>` (in moments where the prerequisite hasn't been satisfied yet) |

### Corrective VoiceOver text

Take the warning text from the SOP, lightly rephrase for VR delivery:
- Convert third-person to second-person ("the operator must" → "you must")
- Remove redundant cautionary phrases ("CAUTION:" prefix)
- Make imperative ("Do not use the wrong tool" → "Stop. Use the [correct tool name from SOP] instead.")
- Keep technical terms exact (don't substitute "screw" for "fastener" if SOP says "fastener")

### Haptics intensity guidelines

| Severity | Intensity | Duration |
|---|---|---|
| Minor mistake (wrong tool, wrong order) | 0.5 | 0.4–0.5s |
| Prerequisite violation (skipped a step) | 0.5–0.7 | 0.6–0.8s |
| Safety-critical violation (high consequence) | 0.7–0.9 | 0.8–1.0s |

---

## Section 5 — Lifecycle slot defaults

When the SOP step doesn't specify what to put in each lifecycle slot, use these defaults.

### OnAwake (default actions)

- `Teleport: <SP_Name>` — only if step requires the operator to be at a specific spawn point. Usually only the chapter's first moment teleports.
- `Spawn: <ChapterContainer>` — only in the chapter's FIRST moment. Per format rules.
- `Spawn: <object>` — for chapter-shared objects on first use, or for objects this moment introduces.

### OnStart (default actions)

- `VoiceOver: "<step instruction>"` — paraphrased from SOP step body, imperative second-person.
- `Highlight: <primary target>` — the object the user should interact with first.
- `EnableGrabFor: <grabbable>` — for any grabbable that becomes interactive in this step.

### OnRight (composed per template — see Section 2)

### OnWrong (synthesized per Section 4)

### FirstWarning (default)

- `Haptics: 0.25, 0.25`
- `VoiceOver: "<concrete reminder of what to do this step>"` — derived from the SOP step's instruction text, e.g. "Pick up the [tool name] and use it on the [target objects]."

### LastWarning (default)

- `Haptics: 0.25, 0.25`
- `VoiceOver: "<firmer, more specific reminder>"` — derived from the SOP step text with stronger directive phrasing, e.g. "You need the [tool name]. Move it from the tool tray into the [target] now."

**Do NOT** leave warnings as empty `{actions: []}` for the SOP-parser output — the SOP gives us enough text to author specific reminders. Per Phase B rule 17.

### OnEnd (default actions)

- `VoiceOver: "<step completion confirmation>"` — derived from the SOP step's outcome, e.g. "[Component] removed and secured on the [destination]."
- `Timer: 2s` — pause before next moment for narrative pacing.
- `Despawn: <ChapterContainer>` — only in the chapter's LAST moment.
- `ForceRelease: <Tool>` — if a tool was held during this step and isn't carried into the next moment.

---

## Section 6 — Edge cases

### Edge case A — SOP has a "before you begin" preamble

If the SOP starts with a section like "Tools required:", "Prerequisites:", "Safety equipment:", treat as **frontmatter context** rather than a step. Use it to:
- Pre-populate the `## Objects` section with all tools mentioned (saves later inference work)
- Add a `Chapter 0` intro moment with a high-level VoiceOver listing the procedure overview

### Edge case B — SOP step has no clear interaction (just observation)

Example: "Verify the cable is undamaged" or "Check that the indicator light is green."

Map to:
- `Highlight: <inspection target>` in OnStart
- `Trigger: User touches <inspection target>` (HandTouchTrigger) — represents the visual confirmation
- VoiceOver: "Confirmed — <observation result>"

### Edge case C — SOP step requires waiting / passive time

Example: "Allow the system to boot for 30 seconds" or "Wait for shutdown to complete."

Map to:
- `OnStart`: `Timer: 30s` (or appropriate duration)
- `OnEnd`: VoiceOver confirming the wait completed

No OnRight trigger needed — moment auto-advances after the timer.

### Edge case D — SOP step is a software/UI navigation chain

Example: "Navigate to System → Calibration → Bodyguard Sensors."

This becomes a multi-trigger InOrder moment with N HMI button clicks. Use Template 10 `hmi-button-press` per click, chained.

If the SOP says "system" but doesn't model what "System" is in the VR scene, log a TODO marker requiring the author to wire up HMI screen prefabs.

### Edge case E — SOP has dual-operator references ("second person holds X")

Per user direction (Phase B), these are MODULE-SPECIFIC compositions, not framework primitives. Treat them as:
- `GrabLock: <object>` — to lock the object in a "held" state
- `VoiceOver: "Caution: ensure your assistant is holding <object> before proceeding"`
- After the step completes: `ForceRelease: <object>` if appropriate

Do NOT generate an `NPC:` keyword (no such framework primitive). Do NOT generate `[op1]`/`[op2]` modifiers unless the SOP explicitly designates two roles in the VR experience.

### Edge case F — SOP references undefined objects ("place it back where you got it")

Common phrasing trap. Resolve to the last-mentioned object/location in the SOP context. If still ambiguous, log a TODO marker.

### Edge case G — User offers a prior storyboard or Story JSON as a "reference"

Per Critical Rule 1 (`SKILL.md`), the parser MUST NOT consult any prior storyboards, hand-authored Story JSON files, or external "quality benchmarks" for naming, template selection, or warning synthesis. If the user supplies one anyway, treat it as out-of-band context the parser is not authorized to use. Generate the storyboard from the SOP source and the framework rules in skill files only. Log the user's offer in the parse log under "HALT or ambiguity flags" so the author can disambiguate later.

---

## Section 7 — Self-check before emission

Before writing the storyboard `.md`, the parser self-validates:

1. **Frontmatter complete** — all five required fields (module, project, art_scene, dev_scene, story_json) present
2. **Chapter count = procedure count** — no procedures dropped, no spurious chapters
3. **Moment count = step count** — no steps collapsed, no moments duplicated
4. **Every Trigger has at least one response action**
5. **Every shared object has spawn + despawn pair** (in first/last using moment)
6. **Every OnWrong entry has corrective VoiceOver** (not empty)
7. **All `Highlight:` calls reference declared objects**
8. **All `Trigger: User places X into Y` calls reference declared placepoints with matching `allows:`**
9. **No undefined keywords** — every action keyword in the storyboard appears in `storyboard-format.md`'s Actions table
10. **Container naming convention** — `CHAPTER {N+1} - {NAME UPPER}` exactly

If any check fails, fix or HALT before writing. Log the check results in the parse log's "Validation" section.
