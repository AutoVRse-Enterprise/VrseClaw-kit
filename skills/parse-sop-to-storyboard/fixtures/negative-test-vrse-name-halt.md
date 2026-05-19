---
module: "VrseNameHaltTest"
project: "PlanGRegressionTest"
formatVersion: 2.0
art_scene: "Assets/Test/ArtScene.unity"
dev_scene: "Assets/Test/DevScene.unity"
story_json: "Assets/StreamingAssets/Story Files/Test/VrseNameHaltTest.json"
story_json_mode: new
defaults:
  firstWarningTimer: 30
  lastWarningTimer: 20
---

# Chapter 1 - Halt Test

## Objects

# Deliberately uses the deprecated [vrse_name:] modifier — Plan G mandates a HALT here.
- TestObject (grabbable) [source: TestArtPrefab] [vrse_name: SomethingElse]

## Spawn Points

- Test_SP: Test starting position

---

### Moment 0 - Trigger the HALT

**OnStart**
- VoiceOver: "This moment should never run. The parser must HALT during Step 1b object parsing because TestObject has a [vrse_name:] modifier, which Plan G no longer permits."
- Highlight: TestObject

**OnRight** (InOrder)
- Trigger: User grabs TestObject
  - VoiceOver: "If you see this VO play, the HALT rule did not fire."

**OnEnd**
- Timer: 1s
