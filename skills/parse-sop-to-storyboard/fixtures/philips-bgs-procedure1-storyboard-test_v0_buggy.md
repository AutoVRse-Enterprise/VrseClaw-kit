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

- ControlModuleParkButton (touchable) [source: ControlModuleParkButton]
- SIDButton (touchable) [source: SIDButton]
- Trolley (simple) [source: Trolley] [shared: true]

- AllenKey3mm (grabbable) [source: AllenKey3mm] [shared: true]
- PP_AllenKey3mm (placepoint) [allows: AllenKey3mm] [shared: true]

- AllenKey25mm (grabbable) [source: AllenKey25mm] [shared: true]
- PP_AllenKey25mm (placepoint) [allows: AllenKey25mm] [shared: true]

- BananaCoverScrew_Bottom (simple) [source: BananaCoverScrew_Bottom]
- BananaCoverScrew_Top (simple) [source: BananaCoverScrew_Top]
- BananaCover (grabbable) [source: BananaCover]
- PP_BananaCover (placepoint) [allows: BananaCover]

- FrontCoverScrewCap1 (touchable) [source: FrontCoverScrewCap1]
- FrontCoverScrewCap2 (touchable) [source: FrontCoverScrewCap2]
- FrontCoverScrew_TR (simple) [source: FrontCoverScrew_TR]
- FrontCoverScrew_TL (simple) [source: FrontCoverScrew_TL]
- FrontCoverScrew_BR (simple) [source: FrontCoverScrew_BR]
- FrontCoverScrew_BL (simple) [source: FrontCoverScrew_BL]
- FrontCover (grabbable) [source: FrontCover]
- PP_FrontCover (placepoint) [allows: FrontCover]

- RotationCoverScrew_TL (simple) [source: RotationCoverScrew_TL]
- RotationCoverScrew_BL (simple) [source: RotationCoverScrew_BL]
- RotationCoverScrew_TR (simple) [source: RotationCoverScrew_TR]
- RotationCoverScrew_BR (simple) [source: RotationCoverScrew_BR]
- RotationCover (grabbable) [source: RotationCover]
- PP_RotationCover (placepoint) [allows: RotationCover]

- ReviewModulePowerButton (touchable) [source: ReviewModulePowerButton]

## Spawn Points

- ControlPanel_SP: At the C-arm control module
- ToolArea_SP: Beside the service trolley
- Detector_SP: Adjacent to the detector head
- ConsoleRoom_SP: In the control console room near the review module

### Moment 0 - Position C-Arm and SID

**OnAwake**
- Spawn: CHAPTER 1 - REMOVE OUTER COVERS
- Spawn: Trolley
- Spawn: ControlModuleParkButton
- Spawn: SIDButton
- Teleport: ControlPanel_SP

**OnStart**
- VoiceOver: "Welcome to the Detector Bodyguard Sensor Replacement procedure. Before any disassembly, the C-arm must be parked and the Source-to-Image Distance set to minimum. Make sure all personnel are clear of the C-arm path before pressing the Park button."
- Highlight: ControlModuleParkButton [color: #00AA55FF] [width: 2]

**OnRight** (InOrder)
- Trigger: User touches ControlModuleParkButton
  - Unhighlight: ControlModuleParkButton
  - SFX: button_press
  - VoiceOver: "C-arm moving to park position. Now press the SID button to bring the Source-to-Image Distance to minimum."
  - Highlight: SIDButton [color: #00AA55FF] [width: 2]

- Trigger: User touches SIDButton
  - Unhighlight: SIDButton
  - SFX: button_press

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Press the Park button on the control module to position the C-arm."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Locate the Park button on the control module. Press it to move the C-arm into the park position."

**OnEnd**
- VoiceOver: "C-arm parked, SID at minimum. Good access to the detector assembly."
- Timer: 2s


### Moment 1 - Remove Banana Cover

**OnAwake**
- Teleport: ToolArea_SP
- Spawn: AllenKey3mm
- Spawn: PP_AllenKey3mm
- Spawn: BananaCoverScrew_Bottom
- Spawn: BananaCoverScrew_Top

**OnStart**
- VoiceOver: "Pick up the 3mm Allen key from the tool tray. You will use it to remove the two screws securing the banana cover — the white plastic handle cover on the right side of the detector. Always secure each screw immediately on the trolley after removal so they don't fall into the equipment."
- Highlight: AllenKey3mm [color: #00AA55FF] [width: 2]
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - SFX: tool_pickup
  - Teleport: Detector_SP
  - VoiceOver: "Insert the Allen key into the bottom screw and turn counter-clockwise."
  - Highlight: BananaCoverScrew_Bottom [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters BananaCoverScrew_Bottom [isTrigger]
  - Unhighlight: BananaCoverScrew_Bottom
  - Animation: ScrewRemove_3mm  <!-- TODO: AUTHOR REVIEW: Animation clip name inferred from tool size; confirm with art team -->
  - Despawn: BananaCoverScrew_Bottom
  - SFX: screw_remove
  - VoiceOver: "Bottom screw out. Now remove the top screw the same way."
  - Highlight: BananaCoverScrew_Top [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters BananaCoverScrew_Top [isTrigger]
  - Unhighlight: BananaCoverScrew_Top
  - Animation: ScrewRemove_3mm
  - Despawn: BananaCoverScrew_Top
  - Haptics: 0.25, 0.25
  - SFX: screw_remove
  - VoiceOver: "Both screws out. Place the Allen key back on the tool tray."
  - Highlight: PP_AllenKey3mm [color: #00AA55FF] [width: 2]

- Trigger: User places AllenKey3mm into PP_AllenKey3mm
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]
  - VoiceOver: "Now pull the banana cover away from the housing and place it on the trolley."
  - Spawn: BananaCover
  - Spawn: PP_BananaCover
  - Highlight: BananaCover [color: #00AA55FF] [width: 2]
  - EnableGrabFor: BananaCover

- Trigger: User grabs BananaCover
  - Unhighlight: BananaCover
  - SFX: cover_grab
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
- VoiceOver: "The 3mm Allen key is on the tool tray. Grab it, then move it into the banana cover screw heads to remove them."

**OnEnd**
- VoiceOver: "Banana cover removed and secured on the trolley."
- Timer: 2s


### Moment 2 - Expose Front Cover Fasteners

**OnAwake**
- Spawn: FrontCoverScrewCap1
- Spawn: FrontCoverScrewCap2

**OnStart**
- VoiceOver: "Two decorative screw caps cover the front cover fasteners at the top edge. Pop them off by hand to expose the underlying screws."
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
- VoiceOver: "Both screw caps are at the very top of the front cover. Tap each one to remove it."

**OnEnd**
- VoiceOver: "Both screw caps off. The front cover top screws are now exposed."
- Timer: 2s


### Moment 3 - Remove Front Cover Top Screws

**OnAwake**
- Spawn: FrontCoverScrew_TR
- Spawn: FrontCoverScrew_TL

**OnStart**
- VoiceOver: "Pick up the 3mm Allen key again and remove the two front cover top screws. Make sure each screw is fully removed and not partially embedded."
- Highlight: AllenKey3mm [color: #00AA55FF] [width: 2]
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - SFX: tool_pickup
  - Highlight: FrontCoverScrew_TR [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters FrontCoverScrew_TR [isTrigger]
  - Unhighlight: FrontCoverScrew_TR
  - Animation: ScrewRemove_3mm
  - Despawn: FrontCoverScrew_TR
  - SFX: screw_remove
  - Highlight: FrontCoverScrew_TL [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters FrontCoverScrew_TL [isTrigger]
  - Unhighlight: FrontCoverScrew_TL
  - Animation: ScrewRemove_3mm
  - Despawn: FrontCoverScrew_TL
  - Haptics: 0.25, 0.25
  - SFX: screw_remove
  - VoiceOver: "Top screws out. Place the Allen key back on the tray."
  - Highlight: PP_AllenKey3mm [color: #00AA55FF] [width: 2]

- Trigger: User places AllenKey3mm into PP_AllenKey3mm
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Use the 3mm Allen key on the two top screws of the front cover."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the 3mm Allen key from the tool tray and remove the two screws at the top of the front cover."

**OnEnd**
- VoiceOver: "Top screws removed."
- Timer: 2s


### Moment 4 - Remove Front Cover Bottom Screws

**OnAwake**
- Spawn: FrontCoverScrew_BR
- Spawn: FrontCoverScrew_BL

**OnStart**
- VoiceOver: "CAUTION: A second person must hold the front cover securely before you remove the bottom screws — once these screws are out, the cover will become free and may fall and damage internal components or injure personnel. Confirm your assistant is in position. Then pick up the 3mm Allen key and remove the two bottom screws."
- Highlight: AllenKey3mm [color: #FFAA00FF] [width: 2]
- EnableGrabFor: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey3mm
  - GrabLock: AllenKey3mm
  - Unhighlight: AllenKey3mm
  - SFX: tool_pickup
  - Highlight: FrontCoverScrew_BR [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters FrontCoverScrew_BR [isTrigger]
  - Unhighlight: FrontCoverScrew_BR
  - Animation: ScrewRemove_3mm
  - Despawn: FrontCoverScrew_BR
  - SFX: screw_remove
  - VoiceOver: "Make sure the screw didn't fall into the equipment interior."
  - Highlight: FrontCoverScrew_BL [color: #00AA55FF] [width: 2]

- Trigger: AllenKey3mm enters FrontCoverScrew_BL [isTrigger]
  - Unhighlight: FrontCoverScrew_BL
  - Animation: ScrewRemove_3mm
  - Despawn: FrontCoverScrew_BL
  - Haptics: 0.25, 0.25
  - SFX: screw_remove
  - VoiceOver: "Both bottom screws out. Place the Allen key back on the tray."
  - Highlight: PP_AllenKey3mm [color: #00AA55FF] [width: 2]

- Trigger: User places AllenKey3mm into PP_AllenKey3mm
  - Unhighlight: PP_AllenKey3mm
  - GrabUnlock: AllenKey3mm [forceRelease]
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Confirm the assistant is holding the cover. Then use the 3mm Allen key on the two bottom screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the 3mm Allen key. The bottom front cover screws are at the underside — make sure your assistant is supporting the cover before you remove them."

**OnEnd**
- VoiceOver: "Bottom screws out. The front cover is now free — handle it carefully in the next step."
- Timer: 2s


### Moment 5 - Remove Front Cover

**OnAwake**
- Spawn: FrontCover
- Spawn: PP_FrontCover

**OnStart**
- VoiceOver: "Grasp the front cover at its edges. Gently pull it outward and slightly downward to disengage from the internal brackets, then place it on the trolley. Handle gently to avoid contact with internal cables."
- Highlight: FrontCover [color: #00AA55FF] [width: 2]
- EnableGrabFor: FrontCover

**OnRight** (InOrder)
- Trigger: User grabs FrontCover
  - Unhighlight: FrontCover
  - SFX: cover_grab
  - VoiceOver: "Cover free. Place it on the trolley."
  - Highlight: PP_FrontCover [color: #00AA55FF] [width: 2]

- Trigger: User places FrontCover into PP_FrontCover
  - Unhighlight: PP_FrontCover
  - Haptics: 0.25, 0.25
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the front cover and place it on the trolley."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pull the front cover gently off the housing. Move it to the trolley."

**OnEnd**
- VoiceOver: "Front cover removed. Internal components are now partially exposed."
- Timer: 2s


### Moment 6 - Remove Rotation Cover Screws (Left Side)

**OnAwake**
- Spawn: AllenKey25mm
- Spawn: PP_AllenKey25mm
- Spawn: RotationCoverScrew_TL
- Spawn: RotationCoverScrew_BL

**OnStart**
- VoiceOver: "Now remove the rotation cover screws on the left side. CAUTION: this cover uses a 2.5mm Allen key, NOT the 3mm. Using the wrong size will strip the screw heads. Pick up the 2.5mm Allen key and remove the two left-side screws."
- Highlight: AllenKey25mm [color: #00AA55FF] [width: 2]
- EnableGrabFor: AllenKey25mm
- EnableGrabFor: AllenKey3mm

**OnWrong**
- Trigger: User grabs AllenKey3mm
  - VoiceOver: "Stop. That's the 3mm Allen key — wrong size. The rotation cover requires the 2.5mm Allen key. Using 3mm will strip the screw heads."
  - Haptics: 0.5, 0.5
  - ForceRelease: AllenKey3mm

**OnRight** (InOrder)
- Trigger: User grabs AllenKey25mm
  - GrabLock: AllenKey25mm
  - Unhighlight: AllenKey25mm
  - DisableGrabFor: AllenKey3mm
  - SFX: tool_pickup
  - VoiceOver: "Correct tool. Remove the two screws on the left side of the rotation cover."
  - Highlight: RotationCoverScrew_TL [color: #00AA55FF] [width: 2]
  - Highlight: RotationCoverScrew_BL [color: #00AA55FF] [width: 2]

- Trigger: AllenKey25mm enters RotationCoverScrew_TL [isTrigger]
  - Unhighlight: RotationCoverScrew_TL
  - Animation: ScrewRemove_25mm  <!-- TODO: AUTHOR REVIEW: Animation clip name inferred from tool size; confirm with art team -->
  - Despawn: RotationCoverScrew_TL
  - SFX: screw_remove

- Trigger: AllenKey25mm enters RotationCoverScrew_BL [isTrigger]
  - Unhighlight: RotationCoverScrew_BL
  - Animation: ScrewRemove_25mm
  - Despawn: RotationCoverScrew_BL
  - Haptics: 0.25, 0.25
  - SFX: screw_remove

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pick up the 2.5mm Allen key — not the 3mm — and use it on the left rotation cover screws."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "The rotation cover screws need the 2.5mm Allen key. Grab it from the tool tray and remove the two screws on the left side."

**OnEnd**
- VoiceOver: "Left side done. Keep the 2.5mm Allen key — you'll need it for the right side next."
- Timer: 2s


### Moment 7 - Remove Rotation Cover Screws (Right Side)

**OnAwake**
- Spawn: RotationCoverScrew_TR
- Spawn: RotationCoverScrew_BR

**OnStart**
- VoiceOver: "Move to the right side of the rotation cover. Use the same 2.5mm Allen key to remove the two screws on the right."
- Highlight: RotationCoverScrew_TR [color: #00AA55FF] [width: 2]
- Highlight: RotationCoverScrew_BR [color: #00AA55FF] [width: 2]

**OnRight** (InOrder)
- Trigger: AllenKey25mm enters RotationCoverScrew_TR [isTrigger]
  - Unhighlight: RotationCoverScrew_TR
  - Animation: ScrewRemove_25mm
  - Despawn: RotationCoverScrew_TR
  - SFX: screw_remove

- Trigger: AllenKey25mm enters RotationCoverScrew_BR [isTrigger]
  - Unhighlight: RotationCoverScrew_BR
  - Animation: ScrewRemove_25mm
  - Despawn: RotationCoverScrew_BR
  - Haptics: 0.25, 0.25
  - SFX: screw_remove
  - VoiceOver: "All four rotation cover screws are out. Place the 2.5mm Allen key back on the tray."
  - Highlight: PP_AllenKey25mm [color: #00AA55FF] [width: 2]

- Trigger: User places AllenKey25mm into PP_AllenKey25mm
  - Unhighlight: PP_AllenKey25mm
  - GrabUnlock: AllenKey25mm [forceRelease]
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Move the 2.5mm Allen key into the right-side rotation cover screw heads."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Two screws remain on the right side of the rotation cover. Use the 2.5mm Allen key on them."

**OnEnd**
- VoiceOver: "All four rotation cover screws removed."
- Timer: 2s


### Moment 8 - Remove Rotation Cover

**OnAwake**
- Spawn: RotationCover
- Spawn: PP_RotationCover

**OnStart**
- VoiceOver: "Carefully pull the rotation cover away from the detector. Check that no cables are caught under the cover before pulling. Place it on the trolley."
- Highlight: RotationCover [color: #00AA55FF] [width: 2]
- EnableGrabFor: RotationCover

**OnRight** (InOrder)
- Trigger: User grabs RotationCover
  - Unhighlight: RotationCover
  - SFX: cover_grab
  - Highlight: PP_RotationCover [color: #00AA55FF] [width: 2]

- Trigger: User places RotationCover into PP_RotationCover
  - Unhighlight: PP_RotationCover
  - Haptics: 0.25, 0.25
  - SFX: place_correct

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Grab the rotation cover and place it on the trolley."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Pull the rotation cover off and move it to the trolley."

**OnEnd**
- VoiceOver: "Rotation cover removed. All three outer covers are now on the trolley."
- Timer: 2s


### Moment 9 - Shut Down the System

**OnAwake**
- Spawn: ReviewModulePowerButton
- Teleport: ConsoleRoom_SP

**OnStart**
- CameraFade: inout
- VoiceOver: "Walk to the console room. Before any internal disassembly, the system must be fully powered down. On the Right Control Panel — the review module — press and hold the green power button for about one second. Watch both monitors for the Philips logo and the shutdown message. Do NOT power off or unplug until the screen confirms complete shutdown."
- Highlight: ReviewModulePowerButton [color: #00AA55FF] [width: 2]

**OnRight** (InOrder)
- Trigger: User touches ReviewModulePowerButton
  - Unhighlight: ReviewModulePowerButton
  - SFX: button_press
  - Animation: SystemShutdown  <!-- TODO: AUTHOR REVIEW: Animation clip name inferred; verify with art team -->
  - VoiceOver: "Shutdown initiated. Wait for both monitors to confirm complete shutdown before proceeding."
  - Timer: 4s
  - VoiceOver: "Shutdown confirmed. The system is now safe for internal disassembly."

**FirstWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "Press the green power button on the review module to shut the system down."

**LastWarning**
- Haptics: 0.25, 0.25
- VoiceOver: "The green power button is on the right side of the control console. Press and hold it for about a second to begin shutdown."

**OnEnd**
- VoiceOver: "Procedure 1 complete. The outer covers are off and the system is powered down. Ready to proceed to internal disassembly."
- Timer: 2s
- Despawn: CHAPTER 1 - REMOVE OUTER COVERS
