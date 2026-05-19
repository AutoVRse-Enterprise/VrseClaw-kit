---
module: "BGS Training"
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

# Chapter 1 - Remove Outer Covers

## Objects

# Hand tools (grabbable + return placepoint on trolley) — source names from Philips art scene
- AllenKey3mm (grabbable) [source: GRB_Allen_Key_No._03] [shared: true]
- PP_AllenKey3mm (placepoint) [allows: AllenKey3mm] [shared: true]
- AllenKey25mm (grabbable) [source: GRB_Allen_Key_No._2.5] [shared: true]
- PP_AllenKey25mm (placepoint) [allows: AllenKey25mm] [shared: true]

# Covers (grabbable + trolley placepoint) — source names from Philips art scene
- BananaCover (grabbable) [source: GRB_Banana Cover]
- PP_BananaCover (placepoint) [allows: BananaCover]
- FrontCover (grabbable) [source: GRB_Front Cover]
- PP_FrontCover (placepoint) [allows: FrontCover]
- RotationCover (grabbable) [source: GRB_Detector Rotation Cover]
- PP_RotationCover (placepoint) [allows: RotationCover]

# Banana cover screws — SOP: "one at the top edge and one at the bottom edge"
- BananaCoverScrew_Top (simple)
- BananaCoverScrew_Bottom (simple)

# Front cover screw caps — SOP: "two screw covers (caps) at the top edge of the front cover" (no individual labels → numeric fallback)
- FrontCoverScrewCap1 (touchable)
- FrontCoverScrewCap2 (touchable)

# Front cover top screws — SOP: "two screws at the top of the front cover"
- FrontCoverScrew_Top1 (simple)
- FrontCoverScrew_Top2 (simple)

# Front cover bottom screws — SOP: "two screws at the bottom of the front cover"
- FrontCoverScrew_Bottom1 (simple)
- FrontCoverScrew_Bottom2 (simple)

# Rotation cover left-side screws — SOP: "two screws on the left side of the rotation cover"
- RotationCoverScrew_Left1 (simple)
- RotationCoverScrew_Left2 (simple)

# Rotation cover right-side screws — SOP: "two screws on the right side"
- RotationCoverScrew_Right1 (simple)
- RotationCoverScrew_Right2 (simple)

# Control buttons (Step 1 + Step 10)
- ParkPositionButton (touchable)
- SIDButton (touchable)
- GreenPowerButton (touchable)

# Static reference objects
- Trolley (simple) [shared: true]
- ControlModule (simple)
- ReviewModule (simple)
- DetectorAssembly (simple)
- ControlMonitors (simple)

## Spawn Points

- ControlPanel_SP: At the control module for C-arm and SID positioning (Step 1)
- ToolArea_SP: At the hex key set / tool retrieval point
- Detector_SP: In front of the detector assembly for cover removal (Steps 2-9)
- ConsoleRoom_SP: At the control console room for system shutdown (Step 10)

---

### Moment 0 - Position C-arm and SID

**OnAwake**
- Teleport: ControlPanel_SP
- Spawn: Trolley
- Spawn: ControlModule
- Spawn: ParkPositionButton
- Spawn: SIDButton

**OnStart**
- VoiceOver: "Use the button on the control module to move the C-arm to the park position. Then press the SID button to bring the source-to-image distance to its minimum, improving access to the detector covers."
- Highlight: ParkPositionButton

**OnRight** (InOrder)
- Trigger: User touches ParkPositionButton
  - Unhighlight: ParkPositionButton
  - VoiceOver: "C-arm moving to the park position. Stand clear of its movement path."
  - Highlight: SIDButton
- Trigger: User touches SIDButton
  - Unhighlight: SIDButton
  - VoiceOver: "SID set to minimum. The detector covers are now accessible."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Press the parking button on the control module to move the C-arm into position."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Two buttons on the control module: first the park-position button, then the SID button."

**OnEnd**
- Timer: 2s

---

### Moment 1 - Remove Banana Cover

**OnAwake**
- Teleport: Detector_SP
- Spawn: DetectorAssembly
- Spawn: AllenKey3mm
- Spawn: PP_AllenKey3mm
- Spawn: BananaCover
- Spawn: PP_BananaCover
- Spawn: BananaCoverScrew_Top
- Spawn: BananaCoverScrew_Bottom

**OnStart**
- VoiceOver: "Retrieve the 3mm Allen key from the hex key set. The banana cover is on the right side of the detector assembly and is secured by two screws — one at the top edge and one at the bottom edge."
- Highlight: AllenKey3mm
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - VoiceOver: "Insert the 3mm Allen key into the bottom screw and turn counter-clockwise until fully loosened."
  - Highlight: BananaCoverScrew_Bottom
- Trigger: AllenKey3mm enters BananaCoverScrew_Bottom [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: SOP doesn't specify an animation clip name; placeholder named after tool size -->
  - Despawn: BananaCoverScrew_Bottom
  - VoiceOver: "Now remove the top screw using the same method."
  - Highlight: BananaCoverScrew_Top
- Trigger: AllenKey3mm enters BananaCoverScrew_Top [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: BananaCoverScrew_Top
  - VoiceOver: "Both screws are out. Pull the banana cover away from the main housing and place it on the trolley."
  - Highlight: BananaCover
  - EnableGrabFor: BananaCover
- Trigger: User grabs BananaCover
  - Unhighlight: BananaCover
  - Highlight: PP_BananaCover
- Trigger: User places BananaCover into PP_BananaCover [disableGrabOnPlace] [disablePlacePointOnPlace]
  - Unhighlight: PP_BananaCover
  - VoiceOver: "Banana cover secured on the trolley. Now place the 3mm Allen key back."
  - Highlight: PP_AllenKey3mm
- Trigger: User places AllenKey3mm into PP_AllenKey3mm [disableGrabOnPlace]
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pick up the 3mm Allen key from the tool tray. Use it on the banana cover's top and bottom screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "You need the 3mm Allen key. Move it from the tool tray into each banana cover screw."

**OnEnd**
- Timer: 2s

---

### Moment 2 - Expose Front Cover Fasteners

**OnAwake**
- Spawn: FrontCoverScrewCap1
- Spawn: FrontCoverScrewCap2

**OnStart**
- VoiceOver: "Locate the two screw covers at the top edge of the front cover. Remove both by hand to expose the underlying fasteners, then place them on the trolley."
- Highlight: [FrontCoverScrewCap1, FrontCoverScrewCap2]

**OnRight** (Random)
- Trigger: User touches FrontCoverScrewCap1
  - Unhighlight: FrontCoverScrewCap1
  - Despawn: FrontCoverScrewCap1
  - VoiceOver: "First cap removed."
- Trigger: User touches FrontCoverScrewCap2
  - Unhighlight: FrontCoverScrewCap2
  - Despawn: FrontCoverScrewCap2
  - VoiceOver: "Second cap removed. The fasteners are now exposed."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pop both screw covers off the top edge of the front cover. They lift off by hand."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Touch each of the two screw covers at the top of the front cover to remove them."

**OnEnd**
- Timer: 2s

---

### Moment 3 - Remove Front Cover Top Screws

**OnAwake**
- Spawn: FrontCoverScrew_Top1
- Spawn: FrontCoverScrew_Top2

**OnStart**
- VoiceOver: "Pick up the 3mm Allen key again. Remove the two screws at the top of the front cover, turning each counter-clockwise until fully removed. Make sure the screws don't remain partially embedded."
- Highlight: AllenKey3mm
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - Highlight: FrontCoverScrew_Top1
- Trigger: AllenKey3mm enters FrontCoverScrew_Top1 [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: FrontCoverScrew_Top1
  - VoiceOver: "First top screw out. Move on to the second."
  - Highlight: FrontCoverScrew_Top2
- Trigger: AllenKey3mm enters FrontCoverScrew_Top2 [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: FrontCoverScrew_Top2
  - VoiceOver: "Both top screws removed. Place the screws on the trolley and return the 3mm Allen key."
  - Highlight: PP_AllenKey3mm
- Trigger: User places AllenKey3mm into PP_AllenKey3mm [disableGrabOnPlace]
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Use the 3mm Allen key on the two top screws of the front cover."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pick up the 3mm Allen key and remove both top screws of the front cover."

**OnEnd**
- Timer: 2s

---

### Moment 4 - Remove Front Cover Bottom Screws

**OnAwake**
- Spawn: FrontCoverScrew_Bottom1
- Spawn: FrontCoverScrew_Bottom2

**OnStart**
- VoiceOver: "A second person must hold the front cover securely while you remove the bottom screws — the cover will become free once these screws are out and could fall, damaging internal components or injuring personnel. Use the 3mm Allen key on the two bottom screws. Be careful — do not let any screws fall into the assembly holes."
- Highlight: AllenKey3mm
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - Highlight: FrontCoverScrew_Bottom1
- Trigger: AllenKey3mm enters FrontCoverScrew_Bottom1 [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: FrontCoverScrew_Bottom1
  - VoiceOver: "First bottom screw removed."
  - Highlight: FrontCoverScrew_Bottom2
- Trigger: AllenKey3mm enters FrontCoverScrew_Bottom2 [isTrigger]
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: FrontCoverScrew_Bottom2
  - VoiceOver: "Both bottom screws are out. The front cover is now free. Place the 3mm Allen key back on the trolley."
  - Highlight: PP_AllenKey3mm
- Trigger: User places AllenKey3mm into PP_AllenKey3mm [disableGrabOnPlace]
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Confirm someone is supporting the front cover. Use the 3mm Allen key on the two bottom screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Use the 3mm Allen key on the two bottom screws of the front cover. The cover will be free once they're out — make sure it's being held."

**OnEnd**
- Timer: 2s

---

### Moment 5 - Remove the Front Cover

**OnStart**
- VoiceOver: "Grasp the front cover at its edges and gently pull it outward and slightly downward to disengage from the internal brackets. Then place it on the trolley. Handle gently — avoid contact with internal cables."
- Highlight: FrontCover
- EnableGrabFor: FrontCover

**OnRight** (InOrder)
- Trigger: User grabs FrontCover
  - Unhighlight: FrontCover
  - Highlight: PP_FrontCover
- Trigger: User places FrontCover into PP_FrontCover [disableGrabOnPlace] [disablePlacePointOnPlace]
  - Unhighlight: PP_FrontCover
  - VoiceOver: "Front cover secured on the trolley."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Lift the front cover away and place it on the trolley."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the front cover and place it on its designated spot on the trolley."

**OnEnd**
- Timer: 2s

---

### Moment 6 - Remove Rotation Cover Screws (Left Side)

**OnAwake**
- Spawn: RotationCover
- Spawn: PP_RotationCover
- Spawn: RotationCoverScrew_Left1
- Spawn: RotationCoverScrew_Left2
- Spawn: AllenKey25mm
- Spawn: PP_AllenKey25mm

**OnStart**
- VoiceOver: "Locate the detector rotation cover near the imaging detector head. Identify the two screws on the left side. Use the 2.5mm Allen key — not the 3mm — to remove both. A common error is selecting the 3mm; the rotation cover uses 2.5mm."
- Highlight: AllenKey25mm
- EnableGrabFor: AllenKey25mm
- EnableGrabFor: AllenKey3mm

**OnWrong**
- Trigger: User grabs AllenKey3mm
  - VoiceOver: "Stop. The rotation cover screws use the 2.5mm Allen key, not the 3mm. Using the 3mm here will strip the screw heads."
  - Haptics: 0.5, 0.5
  - ForceRelease: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey25mm
  - GrabLock: AllenKey25mm
  - Unhighlight: AllenKey25mm
  - DisableGrabFor: AllenKey3mm
  - Highlight: RotationCoverScrew_Left1
- Trigger: AllenKey25mm enters RotationCoverScrew_Left1 [isTrigger]
  - Animation: ScrewRemove_25mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: RotationCoverScrew_Left1
  - VoiceOver: "First left-side screw removed."
  - Highlight: RotationCoverScrew_Left2
- Trigger: AllenKey25mm enters RotationCoverScrew_Left2 [isTrigger]
  - Animation: ScrewRemove_25mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: RotationCoverScrew_Left2
  - VoiceOver: "Both left-side screws removed. Place them on the trolley and keep the 2.5mm Allen key — you'll need it for the right side."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "The rotation cover uses the 2.5mm Allen key. Pick it up and remove the two left-side screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Confirm you have the 2.5mm Allen key — the smaller one — and remove the two screws on the left side of the rotation cover."

**OnEnd**
- Timer: 2s

---

### Moment 7 - Remove Rotation Cover Screws (Right Side)

**OnAwake**
- Spawn: RotationCoverScrew_Right1
- Spawn: RotationCoverScrew_Right2

**OnStart**
- VoiceOver: "Move to the right side of the rotation cover. Remove the two screws on the right side using the 2.5mm Allen key, then place the screws on the trolley."
- Highlight: RotationCoverScrew_Right1

**OnRight** (InOrder)
- Trigger: AllenKey25mm enters RotationCoverScrew_Right1 [isTrigger]
  - Animation: ScrewRemove_25mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: RotationCoverScrew_Right1
  - VoiceOver: "First right-side screw removed."
  - Highlight: RotationCoverScrew_Right2
- Trigger: AllenKey25mm enters RotationCoverScrew_Right2 [isTrigger]
  - Animation: ScrewRemove_25mm  <!-- TODO: AUTHOR REVIEW: clip name placeholder -->
  - Despawn: RotationCoverScrew_Right2
  - VoiceOver: "All four rotation cover screws are now removed. Place the 2.5mm Allen key back on the trolley."
  - Highlight: PP_AllenKey25mm
- Trigger: User places AllenKey25mm into PP_AllenKey25mm [disableGrabOnPlace]
  - Unhighlight: PP_AllenKey25mm
  - GrabUnlock: AllenKey25mm [forceRelease]

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Use the 2.5mm Allen key on the two right-side screws of the rotation cover."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Move to the right side of the rotation cover. Remove both screws with the 2.5mm Allen key."

**OnEnd**
- Timer: 2s

---

### Moment 8 - Remove the Rotation Cover

**OnStart**
- VoiceOver: "With all four screws removed, carefully pull the rotation cover away from the detector assembly. Check that no cables are caught underneath before pulling. Place the cover on the trolley."
- Highlight: RotationCover
- EnableGrabFor: RotationCover

**OnRight** (InOrder)
- Trigger: User grabs RotationCover
  - Unhighlight: RotationCover
  - Highlight: PP_RotationCover
- Trigger: User places RotationCover into PP_RotationCover [disableGrabOnPlace] [disablePlacePointOnPlace]
  - Unhighlight: PP_RotationCover
  - VoiceOver: "Rotation cover secured on the trolley."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pull the rotation cover away from the detector and place it on the trolley."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the rotation cover and place it on its designated spot on the trolley."

**OnEnd**
- Timer: 2s

---

### Moment 9 - Shut Down the System

**OnAwake**
- Teleport: ConsoleRoom_SP
- Spawn: ReviewModule
- Spawn: ControlMonitors
- Spawn: GreenPowerButton

**OnStart**
- VoiceOver: "Walk to the control console room. Ensure all personnel are clear of the system. On the Right Control Panel — the review module — press and hold the green power button for about one second. Watch both monitors for the Philips logo and the message 'The X-ray system is shutting down.'"
- Highlight: GreenPowerButton

**OnRight** (InOrder)
- Trigger: User touches GreenPowerButton
  - Unhighlight: GreenPowerButton
  - VoiceOver: "Shutdown sequence started. Wait for the Philips logo and the shutdown message on both monitors before doing anything else. Do not power off or unplug until the screen confirms complete shutdown."
  - CameraFade: out
  - Timer: 4s
  - CameraFade: in

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Press the green power button on the review module in the console room to shut down the system."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Touch the green power button on the right control panel and hold for one second to begin shutdown."

**OnEnd**
- VoiceOver: "Procedure 1 complete. The system is powered down. Outer covers removed and ready for the next procedure."
- Timer: 2s
- Despawn: Trolley
- Despawn: AllenKey3mm
- Despawn: PP_AllenKey3mm
- Despawn: AllenKey25mm
- Despawn: PP_AllenKey25mm
- Despawn: BananaCover
- Despawn: PP_BananaCover
- Despawn: FrontCover
- Despawn: PP_FrontCover
- Despawn: RotationCover
- Despawn: PP_RotationCover
- Despawn: ControlModule
- Despawn: ReviewModule
- Despawn: DetectorAssembly
- Despawn: ControlMonitors
- Despawn: ParkPositionButton
- Despawn: SIDButton
- Despawn: GreenPowerButton
