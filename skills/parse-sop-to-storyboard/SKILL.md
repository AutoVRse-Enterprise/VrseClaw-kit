---
name: parse-sop-to-storyboard
description: "Use when given a Standard Operating Procedure (SOP) document — converts the SOP into a VRse storyboard markdown file ready to be fed into interpreting-storyboard-specs. Triggers on '<sop_file>' tags, 'parse this SOP', 'turn this SOP into a storyboard', or any prompt where the input is a procedure document and the desired output is a storyboard."
user-invocable: true
effort: high
allowed-tools: Read, Grep, Glob, Write, Bash(cat *), Bash(ls *)
---

# Parse SOP to Storyboard

Converts an arbitrary Standard Operating Procedure document into a VRse storyboard `.md` file consumable by `interpreting-storyboard-specs`. Designed to handle SOPs at any structure level — well-structured (numbered procedures with explicit steps and warnings), semi-structured (sectioned but prose-heavy), or pure prose.

## Output Contract

For every successful invocation, this skill produces **two files**:

1. **`<output_path>/<ModuleName>.md`** — the generated storyboard, ready for `interpreting-storyboard-specs`. Conforms to `{{SKILLS_HOME}}/interpreting-storyboard-specs/storyboard-format.md`.
2. **`<output_path>/<ModuleName>_parse_log.md`** — documents every inference decision: which SOP elements mapped to which storyboard elements, ambiguities flagged, warnings translated, tools inferred. The author reviews this to catch parse errors before running the pipeline.

The generated storyboard MAY contain `<!-- TODO: AUTHOR REVIEW -->` markers wherever inference was uncertain. These are deliberate — the author resolves them before downstream pipeline use.

## Inputs

User provides any of:
- `<sop_file>path/to/sop.md</sop_file>` — file path
- `<sop>raw markdown content</sop>` — inline content
- A pasted SOP body in the prompt

User SHOULD also provide (or skill must ask for):
- **Module name** — used in storyboard frontmatter and output filenames
- **Project name** — used in storyboard frontmatter (e.g. `"Philips TwinTrace Pilot"`)
- **Art scene path** — Unity art scene path
- **Dev scene path** — Unity dev scene path
- **Story JSON path** — output Story JSON file path
- **Output directory** — where to write the storyboard `.md` (default: `Assets/Storyboards/`)

If any of the four scene/JSON paths are missing, **HALT** and ask the user. The downstream pipeline cannot proceed without them and the skill should not invent paths.

## Execution Sequence

Follow these steps in order. Do not skip steps — even if the SOP is well-structured, run normalization to ensure consistency.

### Step 1 — Detect SOP structure level

Quickly classify the input SOP into one of three structure levels. This determines how aggressively to infer in later steps.

| Level | Markers | Inference posture |
|---|---|---|
| **Well-structured** | Numbered procedures (`# Procedure 1`, `## Step 1`), explicit warning blocks (`⚠️`, `**WARNING**`, `CAUTION:`), tools listed in a tools table | Conservative — trust the structure, don't infer beyond what's stated |
| **Semi-structured** | Sectioned by topic but mixed numbering, some explicit warnings, tools mentioned in prose | Moderate — extract structure where present, infer only when mapping is unambiguous |
| **Prose-heavy** | Paragraphs with imperative verbs, scattered cautions, tools named in passing | Aggressive but flagged — every inferred element gets a `<!-- TODO: AUTHOR REVIEW -->` marker |

Record the level in the parse log; it influences how many TODO markers will appear.

### Step 2 — Normalize SOP into canonical internal representation

Build an internal representation (IR) — not emitted, just used between steps. The IR has this shape:

```yaml
sop:
  module_name: "..."
  procedures:                     # SOP "Procedure 1", "Procedure 2", etc.
    - name: "..."
      index: 0
      steps:                      # numbered or inferred imperative steps
        - name: "..."             # short verb-phrase title
          index: 0
          intent: "..."           # one-sentence summary of what the step accomplishes
          tools_used: [...]       # tool names mentioned in this step
          objects_acted_on: [...] # components/parts affected
          sub_actions:            # if the step has multiple sequential micro-actions
            - "remove screw 1"
            - "remove screw 2"
            - "lift cover"
          warnings:               # CAUTION/WARNING/Do NOT statements scoped to this step
            - text: "..."
              severity: "caution|warning|note"
              what_not_to_do: "..."  # extracted action that would be wrong
              why: "..."             # the consequence
          decisions:              # explicit author decisions (e.g. "first X, then Y" sequence)
            - "tighten screws diagonally"
  tools_global:                   # all tools mentioned anywhere
    - name: "3mm Allen key"
      vrse_name: "AllenKey3mm"    # normalized for storyboard use
      type: grabbable
  components_global:              # all components/parts touched
    - name: "Banana cover"
      vrse_name: "BananaCover"
      type: grabbable
```

**Normalization rules:**

- **Step inference** — if SOP doesn't number steps explicitly, parse imperative sentences (verbs like Remove, Place, Insert, Connect, Tighten, Loosen, Apply, Verify, Inspect) at sentence/paragraph start as candidate steps. Coalesce trivially adjacent sentences (e.g., "Remove the screw. Place it on the trolley." → one step with two sub-actions).
- **Tool name normalization** — strip articles ("the", "a"), normalize whitespace, convert to PascalCase or kebab-case for `vrse_name`. Preserve original SOP wording in `name`.
- **Warning extraction** — scan for these tokens scoped to each step's prose: `CAUTION`, `WARNING`, `⚠️`, `Do NOT`, `Never`, `Always` (negative form), `Wrong`, `Incorrect`, `Risk`, "make sure to ... not". Each match becomes a `warnings[]` entry. Vague warnings ("be careful") are noted but get `what_not_to_do: null` and will NOT generate OnWrong entries.
- **Decision extraction** — scan for sequence-of-operations callouts: "First X, then Y", "Always start with X", "in this order". These drive multi-entry OnWrong synthesis.

### Step 3 — Infer objects (tools, components, placepoints)

From the IR's `tools_global` and `components_global`, generate the storyboard's `## Objects` declarations. Apply these rules:

| IR field | Storyboard declaration |
|---|---|
| Tool (any object the operator picks up and uses on something else) | `(grabbable)` + add a corresponding `PP_<ToolName>` `(placepoint)` for the trolley return |
| Component being removed/installed | `(grabbable)` |
| Surface or zone where a placement happens | `(placepoint)` with `[allows: <Grabbable>]` |
| Screw, cap, or simple target hit by a tool | `(touchable)` if directly tapped, or `(simple)` with `Is Trigger` collider if hit via tool collision |
| Static reference object (trolley, table, info panel) | `(simple)` |
| Object that appears in 2+ procedures | Tag `[shared: true]` |

Position modifiers (`[position: ...]` / `[at: ...]`) — leave OFF unless the SOP explicitly states a location. The downstream pipeline's spatial-placement step auto-positions.

### Step 4 — Map each SOP step to one storyboard moment (1:1, NO collapse)

Per `storyboard-format.md` rule 16 (Moment Granularity): every numbered SOP step becomes one moment. Do not collapse "trivial" or "mechanically redundant" steps. Operator decisions and tool handoffs are moments.

For each step, decide which Phase B template/pattern composes it:

| IR step shape | Template / pattern |
|---|---|
| Single object grab | Template 1 `guided-grab-step` |
| Single object place | Template 2 `guided-place-step` |
| Grab X then place in Y | Template 3 `guided-grab-and-place-step` |
| Pivot rotate (door, valve, lever) | Template 4 `guided-pivot-step` |
| Touch/press a button | Template 5 `guided-touch-step` |
| Quiz / decision question | Template 6 `mcq-question` |
| Tool used on one target | Template 13 `guided-tool-collision-step` |
| Tool pickup → use on N targets → return to trolley | Template 14 `tool-pickup-and-return` |
| Tool used on N similar targets in sequence | Multi-screw-batch composition (Pattern B) — chain N × Template 13 in InOrder with mid-trigger reveal |
| HMI button click + screen swap | Template 10 `hmi-button-press` |
| Step has explicit warnings AND wrong-path possibilities | **Layer Template 15 `procedural-wrong-path-gate`** onto the base template |

If a step doesn't match any template cleanly, fall back to a custom moment composed from `action-catalog.md` and `trigger-catalog.md` per `moment-templates.md`'s "Composing Custom Moments" section.

### Step 5 — Synthesize OnWrong from warnings and decisions

This is the parser's most subtle step. Translate each warning into a multi-entry `**OnWrong**` block on the relevant moment, but **only when the warning specifies a concrete wrong action**.

| Warning text shape | OnWrong entry generated? |
|---|---|
| "CAUTION: Do not use the 3mm Allen key — use the 2.5mm" (specific wrong tool) | YES — `Trigger: User grabs AllenKey3mm` + corrective VO + ForceRelease |
| "WARNING: Tighten in diagonal order" (sequence rule) | YES — one entry per "out-of-sequence target" + corrective VO |
| "Apply Loctite BEFORE installing the cover" (prerequisite) | YES — entry per "object grabbed before prerequisite" + ForceRelease |
| "Be careful with the cable — it is sensitive" (vague) | NO — log a TODO marker on the moment for author review |
| "Risk of injury if XYZ" (consequence-only) | NO — convert to a VoiceOver in OnStart instead |
| "Always wear PPE" (procedural meta-instruction) | NO — flag in parse log; not a step-level wrong path |

For each OnWrong entry:
- VoiceOver text comes directly from the warning text (lightly rephrased for VR delivery — second-person, imperative)
- Haptics intensity 0.5, duration 0.4–0.8 (more severe for prerequisite gates)
- ForceRelease the wrongly-grabbed object if the wrong path involved a grab

### Step 6 — Emit the storyboard markdown

Assemble per `storyboard-format.md`:

1. **YAML frontmatter** — module, project, formatVersion (default 2.0), art_scene, dev_scene, story_json, story_json_mode, defaults
2. **One `# Chapter N - NAME` section per SOP procedure**, with naming convention `CHAPTER {N+1} - {PROCEDURE NAME UPPER}`
3. **`## Objects`** section per chapter listing chapter-exclusive objects; shared objects get `[shared: true]`. Emit each as `- Alias (type)` and **do NOT add `[source:]`** — source binding is done downstream in the VRseBot console's catalog picker (it matches each logical object to a real scanned art object by exact name). The SOP rarely contains exact art-asset names, so guessing them causes false HALTs; leave sourcing to the picker. Do **not** require or assume GRB_/TCH_/PP_/SP_ art-naming prefixes. (Placepoints still take `[allows:]`/`[on:]`; spawn points still take `[near:]`.)
4. **`## Spawn Points`** section listing teleport destinations
5. **`### Moment N - NAME`** sections per SOP step with full lifecycle blocks:
   - `**OnAwake**` — Teleport, Spawn (chapter container + step-specific objects)
   - `**OnStart**` — VoiceOver (instruction), Highlight, EnableGrabFor as needed
   - `**OnWrong**` — multi-entry block synthesized in Step 5
   - `**OnRight**` (`InOrder` or `Random`) — composed from chosen template
   - `**FirstWarning**` — moment-specific Haptics + VO reminder
   - `**LastWarning**` — moment-specific Haptics + VO firmer reminder
   - `**OnEnd**` — Despawn (last moment of chapter), Timer, transition VO

6. **Insert `<!-- TODO: AUTHOR REVIEW -->` markers** at every uncertain inference point. Examples:
   - `Animation: <!-- TODO: AUTHOR REVIEW: SOP says "tighten" but doesn't specify clip name -->`
   - `Highlight: SomeObject  <!-- TODO: AUTHOR REVIEW: SOP refers to "the cover" — confirm this is BananaCover and not FrontCover -->`
   - Inside `## Objects` if a tool name was inferred from prose

7. **Write the parse log** alongside the storyboard.

## Parse Log Format

```markdown
# Parse Log — <ModuleName>

**Source SOP:** <path or description>
**Detected structure level:** well-structured | semi-structured | prose-heavy
**Generated:** <date>

## Procedure → Chapter mapping
| SOP procedure | Chapter | Moments |
|---|---|---|
| Procedure 1: Remove Outer Covers | CHAPTER 1 - REMOVE OUTER COVERS | 5 |
| Procedure 2: ... | ... | ... |

## Step → Moment mapping
| SOP step | Chapter.Moment | Template/pattern | Notes |
|---|---|---|---|
| 1.2 Remove banana cover | 1.1 | Template 14 + Pattern B | inferred 2 sub-targets from "two screws" |
| 1.3 Remove front cover | 1.2 | Template 14 + Pattern B | 4 sub-targets from "two top + two bottom screws" |

## Tool / object inference
| SOP mention | Storyboard declaration | Confidence |
|---|---|---|
| "3mm Allen key" | `AllenKey3mm (grabbable)` + `PP_AllenKey3mm (placepoint)` | High |
| "the curved plastic handle cover" | `BananaCover (grabbable)` | Medium — name inferred from procedure title |

## Warning → OnWrong synthesis
| Source warning | Moment | OnWrong entry generated? | VO text |
|---|---|---|---|
| "Use 2.5mm Allen key — wrong size will strip the screw heads" | 1.3 | YES | "That's the 2.5mm — wrong size. Use the 3mm Allen key." |
| "Be careful with the cable — it is sensitive" | 2.4 | NO (vague) — TODO marker added | — |

## TODO markers in storyboard
| Storyboard line | Reason |
|---|---|
| `Animation: <!-- TODO -->` (Moment 1.2) | SOP doesn't name the animation clip; using clip name `ScrewRemove_3mm` as a guess based on tool size |
| ... | ... |

## HALT or ambiguity flags
- (none) — or list specific blocking issues if HALT was almost triggered
```

## HALT Conditions (Class 1 — irrecoverable)

Stop and ask the user — do not invent missing data. These cannot be recovered by a placeholder; the input must be fixed before the parser can proceed.

| Condition | Reason |
|---|---|
| SOP has zero identifiable procedures or steps after normalization | Can't generate any moments |
| Required frontmatter (module, project, art_scene, dev_scene, story_json) not provided and not inferrable from prompt | Pipeline blocks downstream |
| Tool referenced abstractly throughout SOP ("the appropriate tool", "the right size key") with NO concrete name in the document | Can't declare a grabbable |

## WARN Conditions (Class 2 — recoverable; emit placeholder + review.md entry)

Per Plan H, these are NOT halts. The parser produces a sane placeholder, logs the decision to `<ModuleName>_review.md`, and continues. The author resolves each item post-build by editing the storyboard or the dev scene.

| Condition | Placeholder behavior | review.md entry |
|---|---|---|
| Step ordering ambiguous and no "first X then Y" callout | Emit `**OnRight** (InOrder)` using the parser's best inference (top-to-bottom in SOP body) | 🟡 "Step ordering inferred for Moment N — confirm sequence in storyboard. Alternatives: [list]." |
| Output paths conflict with existing files in target directory | Auto-suffix the new file (`_v2`, `_v3`, etc.) instead of overwriting | 🟡 "Output filename collision — wrote `<NewName>` instead of `<RequestedName>`. Promote to canonical via rename if desired." |

## Informational notes (Class 3 — defaults applied)

These are not failures. The parser made a routine inference; the user audits in `review.md` if needed.

| Condition | review.md entry |
|---|---|
| Animation clip name unspecified in SOP, parser used a placeholder | 🔵 "Animation clip placeholder for Moment N: `<placeholder>`. Supply a real clip name in the storyboard if the placeholder is wrong." |
| Vague warning ("be careful with the cable") encountered, no OnWrong synthesized | 🔵 "Vague warning at SOP step N — no OnWrong gate generated. Author may add manually if a concrete wrong action exists." |

## Mode A vs Mode B

This skill is invoked in **one mode only**: convert SOP → storyboard `.md`. It does NOT invoke `interpreting-storyboard-specs` automatically. The author reviews the generated storyboard (and parse log) before the next pipeline stage.

If the user wants the full chain SOP → storyboard → Unity, they invoke this skill, review the output, then invoke `interpreting-storyboard-specs` separately. This separation is deliberate — it forces the human review checkpoint that catches parse errors early.

## Reference Files

- **Output target format**: `{{SKILLS_HOME}}/interpreting-storyboard-specs/storyboard-format.md` — the storyboard format the parser must emit
- **Mapping rules detail**: `./sop-mapping-rules.md` — full SOP-element-to-storyboard-element table with edge cases
- **Worked example**: `./examples/philips-bgs.md` — a complete walkthrough of the Philips BGS SOP transformation
- **Round-trip fixture**: `./fixtures/` — input SOP + expected storyboard for parser regression testing
- **Available templates**: `{{SKILLS_HOME}}/creating-vrse-story-json/moment-templates.md` — the templates the parser composes from
- **Available actions**: `{{SKILLS_HOME}}/creating-vrse-story-json/action-catalog.md`
- **Available triggers**: `{{SKILLS_HOME}}/creating-vrse-story-json/trigger-catalog.md`

## Critical Rules

1. **Never hallucinate** — if the SOP doesn't say it, don't put it in the storyboard. This includes object names: every positional or descriptive modifier in an inferred name must trace to a specific phrase in the SOP source provided in the current invocation. Mark unknowns with `<!-- TODO: AUTHOR REVIEW -->`. **Do not draw on prior storyboards, hand-authored Story JSON files, gold-standard quality benchmarks, or domain common sense** — only the SOP source and the framework rules in skill files. This prohibition applies equally to naming, template selection, clip names, and warning synthesis.
2. **Never collapse moments** — every numbered SOP step is its own moment, even when "trivially redundant" (per Phase B rule 16).
3. **Never invent OnWrong entries** — only synthesize from explicit CAUTION/Do NOT/sequence rules. Vague "be careful" → no entry.
4. **Always emit parse log** — the author needs traceability.
5. **Always validate output structure** — the emitted `.md` must parse cleanly through `interpreting-storyboard-specs`. Run a self-check: count chapters/moments, confirm every Trigger has response actions, confirm every shared object lifecycle has Spawn + Despawn pair.
6. **Always preserve author terminology** in VoiceOver text — paraphrase for VR delivery (imperative, second-person) but keep technical terms exactly as the SOP uses them.
7. **Backwards-compatible with existing pipeline** — the emitted storyboard uses ONLY keywords/templates documented in Phase B. No new framework primitives.
8. **Always emit `<ModuleName>_review.md`** alongside the parse log — even an empty review file (zero 🟡, zero 🔵) is meaningful: it confirms the parser ran cleanly with no Class 2 / Class 3 events. Format: see the "Review File Contract" section in `vrse-module-pipeline/SKILL.md`. The parser is the FIRST stage to write to this file; downstream stages append.
