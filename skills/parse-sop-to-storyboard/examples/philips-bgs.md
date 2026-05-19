# Worked Example — Philips BGS Detector Bodyguard Sensor

A walkthrough of the parser converting a representative SOP procedure into a storyboard. Use this as a learning reference — the patterns shown here generalize to any SOP at any structure level.

**Source SOP type:** well-structured (numbered procedures with explicit steps, ⚠ warning blocks, evidence references). Inference posture: conservative.

This example covers **Procedure 1 Steps 1–3** in detail. The full Philips BGS SOP (Procedures 1–3) is in `../fixtures/philips-bgs-sop-input.md` with the corresponding expected storyboard in `../fixtures/philips-bgs-storyboard-expected.md`.

---

## SOP Input (Procedure 1, excerpt)

```markdown
# Procedure 1 — Remove Outer Covers

## Steps at a Glance
1. Move C-arm to park position and set SID to minimum.
2. Remove banana cover (2 screws, 3mm Allen key).
3. Remove front cover screw caps to expose fasteners.
...

### Step 1 — Position C-Arm and SID
**Actions:**
- Use the button on the control module to move the C-arm to the park position.
- Press the SID button to bring the Source-to-Image Distance to minimum position.

**Tools:** Control module buttons (no hand tools)

**Warnings:**
- Ensure all personnel are clear of the C-arm movement path before repositioning.

### Step 2 — Remove Banana Cover
**Actions:**
- Retrieve the 3mm Allen key from the hex key set.
- Locate the banana cover (white plastic handle cover) on the right side. It is secured by two screws.
- Insert the 3mm Allen key into the bottom screw and turn counter-clockwise until removed.
- Remove the top screw using the same method.
- Pull the banana cover away from the main housing.
- Place the cover and both screws on the trolley.

**Tools:** 3mm Allen key

**Warnings:**
- Secure each screw immediately after removal to prevent loss.

### Step 3 — Expose Front Cover Fasteners
**Actions:**
- Locate the two screw covers (caps) at the top edge of the front cover.
- Remove both screw covers by hand or with a flat tool to expose the underlying fastener heads.
- Place screw covers on the trolley.

**Tools:** None (hand removal)

**Warnings:**
- None
```

---

## Step 1 — Detect SOP structure level

The input has:
- Numbered procedures (`# Procedure 1`)
- Numbered steps (`### Step 1`, `### Step 2`)
- Explicit "Actions:", "Tools:", "Warnings:" subsections per step

→ **Well-structured.** Conservative inference posture. TODO markers should be rare.

---

## Step 2 — Normalize SOP into IR

Internal representation (not emitted — used between steps):

```yaml
sop:
  module_name: "Detector Bodyguard Sensor Replacement"
  procedures:
    - name: "Remove Outer Covers"
      index: 0
      steps:
        - name: "Position C-Arm and SID"
          index: 0
          intent: "Park C-arm and minimise SID for cover access"
          tools_used: []
          objects_acted_on: ["control module park button", "SID button"]
          sub_actions:
            - "press park button"
            - "press SID button"
          warnings:
            - text: "Ensure all personnel are clear of the C-arm movement path before repositioning."
              severity: "warning"
              what_not_to_do: null   # vague safety instruction, no specific wrong action
              why: "personnel safety"

        - name: "Remove Banana Cover"
          index: 1
          intent: "Unscrew and remove the banana cover from the housing"
          tools_used: ["3mm Allen key"]
          objects_acted_on: ["banana cover", "banana cover screw 1 (bottom)", "banana cover screw 2 (top)", "trolley"]
          sub_actions:
            - "pick up 3mm Allen key"
            - "remove bottom screw"
            - "remove top screw"
            - "pull cover away"
            - "place cover and screws on trolley"
          warnings:
            - text: "Secure each screw immediately after removal to prevent loss."
              severity: "note"
              what_not_to_do: "leave screws unsecured"
              why: "loose screws may fall into equipment"

        - name: "Expose Front Cover Fasteners"
          index: 2
          intent: "Pop off two decorative screw caps to expose front cover screws"
          tools_used: []
          objects_acted_on: ["front cover screw cap 1", "front cover screw cap 2", "trolley"]
          sub_actions:
            - "pop off cap 1 by hand"
            - "pop off cap 2 by hand"
            - "place caps on trolley"
          warnings: []
  tools_global:
    - name: "3mm Allen key"
      vrse_name: "AllenKey3mm"
      type: grabbable
  components_global:
    - name: "Banana cover"
      vrse_name: "BananaCover"
      type: grabbable
    - name: "Banana cover screw 1 (bottom)"
      vrse_name: "BananaCoverScrew1"
      type: touchable
    - name: "Banana cover screw 2 (top)"
      vrse_name: "BananaCoverScrew2"
      type: touchable
    - name: "Front cover screw cap 1"
      vrse_name: "FrontCoverScrewCap1"
      type: touchable
    - name: "Front cover screw cap 2"
      vrse_name: "FrontCoverScrewCap2"
      type: touchable
    - name: "Trolley"
      vrse_name: "Trolley"
      type: simple
      shared: true   # used across all procedures
```

---

## Step 3 — Infer objects

From IR `tools_global` and `components_global`, generate object declarations. Tools also get a `PP_<ToolName>` placepoint for the trolley return.

```markdown
## Objects
- AllenKey3mm (grabbable) [source: AllenKey3mm]
- PP_AllenKey3mm (placepoint) [allows: AllenKey3mm]
- BananaCover (grabbable) [source: BananaCover]
- PP_BananaCover (placepoint) [allows: BananaCover]
- BananaCoverScrew1 (touchable) [source: BananaCoverScrew1]
- BananaCoverScrew2 (touchable) [source: BananaCoverScrew2]
- FrontCoverScrewCap1 (touchable) [source: FrontCoverScrewCap1]
- FrontCoverScrewCap2 (touchable) [source: FrontCoverScrewCap2]
- Trolley (simple) [source: Trolley] [shared: true]
- ControlModuleParkButton (touchable) [source: ControlModuleParkButton]
- SIDButton (touchable) [source: SIDButton]
```

---

## Step 4 — Map each step to a moment

**Step 1 (Position C-Arm and SID)** has 2 sub-actions, both touch/press on a button. → Two sequential `Template 5 guided-touch-step` chained in one moment via InOrder (no tool involved).

**Step 2 (Remove Banana Cover)** has tool pickup + 2 collision triggers + cover grab + return to trolley. → **Template 14 `tool-pickup-and-return`** with N=2 collision targets, plus an additional grab-and-place for the cover itself. → composite: `tool-pickup-and-return` for the Allen key portion, then `Template 3 guided-grab-and-place-step` for the cover.

**Step 3 (Expose Front Cover Fasteners)** has 2 hand-touch actions in sequence, no tool. → Two `Template 5 guided-touch-step` chained InOrder. **Pattern B** (multi-screw-batch but for caps) with N=2 sequential touches.

---

## Step 5 — OnWrong synthesis

For each step's warnings, classify:

| Step | Warning | what_not_to_do | OnWrong generated? |
|---|---|---|---|
| 1 | "Ensure all personnel are clear" | null (vague safety) | NO — convert to OnStart VoiceOver |
| 2 | "Secure each screw immediately" | "leave screws unsecured" | Borderline — no clear wrong-trigger action in VR (screws auto-despawn). NO. Convert to OnStart VoiceOver |
| 3 | (none) | — | NO |

This SOP excerpt has no concrete wrong-tool/wrong-order/prerequisite warnings, so no OnWrong entries. Real OnWrong gates appear in later procedures (e.g. Procedure 1 Step 7 — wrong Allen key for rotation cover; Procedure 3 Step 3 — diagonal sensor screw order).

---

## Step 6 — Emit storyboard

```markdown
---
module: "Detector Bodyguard Sensor Replacement"
project: "Philips TwinTrace Pilot"
formatVersion: 2.0
art_scene: "Assets/Training/Art/vrb-philips-art/120 Modules/Scenes/Philips_Main.unity"
dev_scene: "Assets/StudioProjects/Philips TwinTrace Pilot/Modules/BGS/BGS Training/DevScene/BGS Training_Training.unity"
story_json: "Assets/StreamingAssets/Story Files/Philips TwinTrace Pilot/BGS/BGS Training/BGS Training_TrainingStory.json"
story_json_mode: new
defaults:
  firstWarningTimer: 30
  lastWarningTimer: 20
---

# Chapter 1 - REMOVE OUTER COVERS

## Objects
- AllenKey3mm (grabbable) [source: AllenKey3mm]
- PP_AllenKey3mm (placepoint) [allows: AllenKey3mm]
- BananaCover (grabbable) [source: BananaCover]
- PP_BananaCover (placepoint) [allows: BananaCover]
- BananaCoverScrew1 (touchable) [source: BananaCoverScrew1]
- BananaCoverScrew2 (touchable) [source: BananaCoverScrew2]
- FrontCoverScrewCap1 (touchable) [source: FrontCoverScrewCap1]
- FrontCoverScrewCap2 (touchable) [source: FrontCoverScrewCap2]
- Trolley (simple) [source: Trolley] [shared: true]
- ControlModuleParkButton (touchable) [source: ControlModuleParkButton]
- SIDButton (touchable) [source: SIDButton]

## Spawn Points
- ControlPanel_SP: At the C-arm control module
- ToolArea_SP: Beside the service trolley
- Detector_SP: Adjacent to the detector head

### Moment 0 - Position C-Arm and SID

**OnAwake**
- Spawn: CHAPTER 1 - REMOVE OUTER COVERS
- Spawn: Trolley
- Teleport: ControlPanel_SP

**OnStart**
- VoiceOver: "Welcome. We'll start by parking the C-arm. Press the Park button on the control module to move it into position. Make sure all personnel are clear of the C-arm path before pressing."
- Highlight: ControlModuleParkButton [color: #00AA55FF] [width: 2]

**OnRight** (InOrder)
- Trigger: User touches ControlModuleParkButton
  - Unhighlight: ControlModuleParkButton
  - SFX: button_press
  - VoiceOver: "C-arm parked. Now press the SID button to bring the Source-to-Image Distance to minimum."
  - Highlight: SIDButton [color: #00AA55FF] [width: 2]

- Trigger: User touches SIDButton
  - Unhighlight: SIDButton
  - SFX: button_press

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Press the Park button on the control module."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Locate the Park button on the control module and press it to move the C-arm into position."

**OnEnd**
- VoiceOver: "C-arm parked, SID at minimum. Good access to the detector assembly."
- Timer: 2s

### Moment 1 - Remove Banana Cover

**OnAwake**
- Teleport: ToolArea_SP
- Spawn: AllenKey3mm
- Spawn: PP_AllenKey3mm

**OnStart**
- VoiceOver: "Pick up the 3mm Allen key from the tool tray. You'll use it to remove two screws from the banana cover — the white plastic handle cover on the right side of the detector housing."
- Highlight: AllenKey3mm [color: #00AA55FF] [width: 2]
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - SFX: tool_pickup
  - Teleport: Detector_SP
  - VoiceOver: "Insert the Allen key into the bottom screw and turn counter-clockwise."
  - Highlight: BananaCoverScrew1 [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters BananaCoverScrew1 [isTrigger]
  - Unhighlight: BananaCoverScrew1
  - Animation: ScrewRemove_3mm
  - Despawn: BananaCoverScrew1
  - SFX: screw_remove
  - VoiceOver: "Bottom screw out. Now remove the top screw."
  - Highlight: BananaCoverScrew2 [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters BananaCoverScrew2 [isTrigger]
  - Unhighlight: BananaCoverScrew2
  - Animation: ScrewRemove_3mm
  - Despawn: BananaCoverScrew2
  - Haptics: 0.25, 0.25
  - SFX: screw_remove
  - VoiceOver: "Both screws removed. Place the Allen key back on the trolley."
  - Spawn: PP_BananaCover
  - Highlight: PP_AllenKey3mm [color: #00AA55FF] [width: 2]

- Trigger: User places AllenKey3mm into PP_AllenKey3mm
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]
  - VoiceOver: "Now grab the banana cover and place it on the trolley."
  - Highlight: BananaCover [color: #00AA55FF] [width: 2]
  - EnableGrabFor: BananaCover

- Trigger: User grabs BananaCover
  - Unhighlight: BananaCover
  - SFX: cover_grab
  - VoiceOver: "Place it on the trolley with the screws you've already removed."
  - Highlight: PP_BananaCover [color: #00AA55FF] [width: 2]

- Trigger: User places BananaCover into PP_BananaCover
  - Unhighlight: PP_BananaCover
  - Haptics: 0.25, 0.25
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pick up the 3mm Allen key and use it on the banana cover screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "The 3mm Allen key is on the tool tray. Grab it, then move it into the banana cover screw heads."

**OnEnd**
- VoiceOver: "Banana cover removed and secured on the trolley. Always keep removed parts organised."
- Timer: 2s

### Moment 2 - Expose Front Cover Fasteners

**OnAwake**
- Spawn: FrontCoverScrewCap1
- Spawn: FrontCoverScrewCap2

**OnStart**
- VoiceOver: "Two decorative screw caps cover the front cover fasteners at the top edge. Pop them off by hand to expose the screws underneath."
- Highlight: [FrontCoverScrewCap1, FrontCoverScrewCap2] [color: #00AA55FF] [width: 2]

**OnRight** (Random)
- Trigger: User touches FrontCoverScrewCap1
  - Unhighlight: FrontCoverScrewCap1
  - Despawn: FrontCoverScrewCap1
  - SFX: cap_pop
  - Haptics: 0.25, 0.25

- Trigger: User touches FrontCoverScrewCap2
  - Unhighlight: FrontCoverScrewCap2
  - Despawn: FrontCoverScrewCap2
  - SFX: cap_pop
  - Haptics: 0.25, 0.25

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Touch the screw caps at the top edge of the front cover to pop them off."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "The screw caps are at the very top of the front cover. Tap them with your hand to remove."

**OnEnd**
- VoiceOver: "Both screw caps off. The front cover screws are now exposed."
- Timer: 2s
```

---

## Notes for the parser

1. **Spawn vs Despawn lifecycle** — `Trolley` is shared (`[shared: true]`), spawned once in Moment 0's `OnAwake`, and would be despawned in the chapter's last moment's `OnEnd`. Other objects (AllenKey3mm, BananaCover, individual screws) are spawned in the moment that introduces them and despawned (or left for next moment) per the SOP narrative.
2. **Moment 0 has no chapter container despawn** — Chapter 1 has multiple moments; the container despawns only at Moment N (the last moment of the chapter).
3. **Multi-target Highlight in Moment 2** — `Highlight: [FrontCoverScrewCap1, FrontCoverScrewCap2]` uses Phase B's B.2.2 multi-target shorthand; the parser emits two MetaLayerAction entries with the same modifier payload.
4. **OnRight (Random) in Moment 2** — caps can be popped in any order, so `Random` mode applies. For the banana screws (Moment 1), order is enforced via VoiceOver guidance but isn't a hard gate, so `InOrder` was chosen for narrative continuity.
5. **No OnWrong entries** in this excerpt — the SOP's warnings are vague safety reminders, not procedural-correctness gates. They become OnStart VoiceOvers per the rule in `sop-mapping-rules.md` Section 4.
6. **Animation: ScrewRemove_3mm** is target-less (no `on Object` clause). This is Phase B's B.2.1 keyword — the parser emits `"Name": "Animation"` with `"Query": ""`.

---

## Parse log excerpt (would accompany the storyboard)

```markdown
# Parse Log — Detector Bodyguard Sensor Replacement

**Source SOP:** Philips BGS detector bodyguard sensor SOP, Procedure 1 (excerpt)
**Detected structure level:** well-structured
**Generated:** 2026-04-25

## Procedure → Chapter mapping
| SOP procedure | Chapter | Moments |
|---|---|---|
| Procedure 1: Remove Outer Covers (Steps 1–3 shown) | CHAPTER 1 - REMOVE OUTER COVERS | 3 (in this excerpt; full procedure has 10) |

## Step → Moment mapping
| SOP step | Chapter.Moment | Template/pattern | Notes |
|---|---|---|---|
| 1.1 Position C-Arm and SID | 1.0 | 2 × Template 5 chained InOrder | Two button presses, no tool |
| 1.2 Remove Banana Cover | 1.1 | Template 14 (tool-pickup-and-return) + Template 3 (grab-and-place cover) | 2 collision targets for screws + cover handoff |
| 1.3 Expose Front Cover Fasteners | 1.2 | 2 × Template 5 in Random mode | Hand-touch caps; order doesn't matter |

## Tool / object inference
| SOP mention | Storyboard declaration | Confidence |
|---|---|---|
| "3mm Allen key" | `AllenKey3mm (grabbable)` + `PP_AllenKey3mm (placepoint)` | High |
| "banana cover (white plastic handle cover)" | `BananaCover (grabbable)` + `PP_BananaCover (placepoint)` | High — descriptive parenthetical confirms |
| "two screws" (banana cover) | `BananaCoverScrew1`, `BananaCoverScrew2` (touchable) | High — count "two" extracted |
| "two screw covers (caps)" (front cover) | `FrontCoverScrewCap1`, `FrontCoverScrewCap2` (touchable) | High |
| "control module" + "Park button" | `ControlModuleParkButton (touchable)` | High |
| "SID button" | `SIDButton (touchable)` | High |
| "trolley" | `Trolley (simple) [shared: true]` | High — recurring across procedures |

## Warning → OnWrong synthesis
| Source warning | Moment | OnWrong entry generated? | Resolution |
|---|---|---|---|
| "Ensure all personnel are clear of the C-arm movement path" | 1.0 | NO (vague safety) | Converted to OnStart VoiceOver |
| "Secure each screw immediately after removal" | 1.1 | NO (no concrete VR wrong-action — screws auto-despawn) | Converted to OnStart VoiceOver via word "always keep removed parts organised" in OnEnd |

## TODO markers in storyboard
| Storyboard line | Reason |
|---|---|
| (none in this excerpt) | All inferences high-confidence |

## HALT or ambiguity flags
- (none)
```
