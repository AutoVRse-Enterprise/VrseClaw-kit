# Moment Templates

Production-proven moment structures with `{{SLOT}}` placeholders. Pick the right template, fill the slots, output complete moment JSON.

**Slot syntax:** `{{SLOT_NAME}}` — replace with actual values from YAML spec + ID_MAP.
**Variant notes:** Each template marks which actions get stripped for PartiallyGuided/Evaluation variants.

> **IMPORTANT:** `onFirstWarning` and `onLastWarning` are ALWAYS `{"actions": []}` in production. Do NOT populate them with VoiceOver or any other actions.

---

## Template 1: guided-grab-step

Player grabs a specific object with full guidance (arrow, outline, voiceover, tooltip).

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": {
    "actions": [
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "MetaLayerAction", "ID": "{{GRABBABLE_MESH_ID}}", "Query": "{{GRABBABLE_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{GRABBABLE_MESH_NAME}}#${{GRABBABLE_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{GRABBABLE_MESH_ID}}", "Query": "{{GRABBABLE_MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": {
    "actions": []
  },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `GRABBABLE_ID` / `GRABBABLE_NAME` | ID_MAP for the grabbable object |
| `GRABBABLE_MESH_ID` / `GRABBABLE_MESH_NAME` | The visual mesh child (for outline targeting, e.g. `ObjectName_01`) |
| `TOOLTIP_ID` / `TOOLTIP_NAME` | Tooltip object (e.g., "ObjectName_ToolTip") |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Voiceover instruction text |
| `ROLE_ID` | 0=all, 1=op1, 2=op2 |

**Variant stripping:** Remove VoiceOver, MetaLayerAction, TargetGuidanceArrowAction, tooltip Spawn/Despawn.

---

## Template 2: guided-place-step

Player places an already-held grabbable into a PlacePoint.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": {
    "actions": [
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "MetaLayerAction", "ID": "{{PLACEPOINT_MESH_ID}}", "Query": "{{PLACEPOINT_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{PLACEPOINT_MESH_NAME}}#${{PLACEPOINT_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "PlacePointTrigger", "ID": "{{PLACEPOINT_ID}}", "Query": "{{PLACEPOINT_NAME}}",
          "Option": "CorrectPlace",
          "Data": "{\"grabbableName\":\"{{GRABBABLE_NAME}}#${{GRABBABLE_ID}}\",\"enableGrab\":true,\"createGhostMesh\":true,\"deleteGhostMeshOnPlace\":true,\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "MetaLayerAction", "ID": "{{PLACEPOINT_MESH_ID}}", "Query": "{{PLACEPOINT_MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
            "Option": "ChangeIsGrabbable",
            "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `GRABBABLE_ID` / `GRABBABLE_NAME` | The object being placed |
| `PLACEPOINT_ID` / `PLACEPOINT_NAME` | The PlacePoint target |
| `PLACEPOINT_MESH_ID` / `PLACEPOINT_MESH_NAME` | Visual mesh for outline/arrow targeting (e.g. `PlacePointObject_01`) |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Voiceover instruction text |
| `ROLE_ID` | 0=all, 1=op1, 2=op2 |

**Variant stripping:** Same as guided-grab-step.

---

## Template 3: guided-grab-and-place-step

Most common production pattern. Player grabs object, then places it — 2 sequential triggers in one moment. Ghost highlight spawns on grab, despawns on place.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": {
    "actions": [
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "MetaLayerAction", "ID": "{{GRABBABLE_MESH_ID}}", "Query": "{{GRABBABLE_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{GRABBABLE_MESH_NAME}}#${{GRABBABLE_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{GHOST_HIGHLIGHT_ID}}", "Query": "{{GHOST_HIGHLIGHT_NAME}}",
            "Option": "Spawn",
            "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":{{ROLE_ID}}}",
            "Type": 0
          },
          {
            "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{GRABBABLE_MESH_ID}}", "Query": "{{GRABBABLE_MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Override",
            "Data": "{\"targetGameObject\":\"{{PLACEPOINT_MESH_NAME}}#${{PLACEPOINT_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      },
      {
        "trigger": {
          "Name": "PlacePointTrigger", "ID": "{{PLACEPOINT_ID}}", "Query": "{{PLACEPOINT_NAME}}",
          "Option": "CorrectPlace",
          "Data": "{\"grabbableName\":\"{{GRABBABLE_NAME}}#${{GRABBABLE_ID}}\",\"enableGrab\":true,\"createGhostMesh\":true,\"deleteGhostMeshOnPlace\":true,\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{GHOST_HIGHLIGHT_ID}}", "Query": "{{GHOST_HIGHLIGHT_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
            "Option": "ChangeIsGrabbable",
            "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `GRABBABLE_ID` / `GRABBABLE_NAME` | The object to grab |
| `GRABBABLE_MESH_ID` / `GRABBABLE_MESH_NAME` | Visual mesh child of grabbable (e.g. `ObjectName_01`) |
| `GHOST_HIGHLIGHT_ID` / `GHOST_HIGHLIGHT_NAME` | Ghost mesh object |
| `PLACEPOINT_ID` / `PLACEPOINT_NAME` | Target placepoint |
| `PLACEPOINT_MESH_ID` / `PLACEPOINT_MESH_NAME` | Visual mesh of placepoint target |
| `TOOLTIP_ID` / `TOOLTIP_NAME` | Tooltip object |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Voiceover instruction text |
| `ROLE_ID` | 0=all, 1=op1, 2=op2 |

**Variant stripping:** Remove VoiceOver, MetaLayerAction, TargetGuidanceArrowAction, tooltip Spawn/Despawn, ghost highlight Spawn/Despawn.

---

## Template 4: guided-pivot-step

Player rotates a pivot object (door, valve, lever) to its min or max limit.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": {
    "actions": [
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{PIVOT_ID}}", "Query": "{{PIVOT_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "PivotRotateLimiterAction", "ID": "{{PIVOT_ID}}", "Query": "{{PIVOT_NAME}}",
        "Option": "Unlock",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "MetaLayerAction", "ID": "{{PIVOT_MESH_ID}}", "Query": "{{PIVOT_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{PIVOT_MESH_NAME}}#${{PIVOT_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{PIVOT_ID}}", "Query": "{{PIVOT_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{GHOST_HIGHLIGHT_ID}}", "Query": "{{GHOST_HIGHLIGHT_NAME}}",
            "Option": "Spawn",
            "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":{{ROLE_ID}}}",
            "Type": 0
          },
          {
            "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Override",
            "Data": "{\"targetGameObject\":\"{{PIVOT_MESH_NAME}}#${{PIVOT_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      },
      {
        "trigger": {
          "Name": "PivotRotateLimiterTrigger", "ID": "{{PIVOT_ID}}", "Query": "{{PIVOT_NAME}}",
          "Option": "{{PIVOT_DIRECTION}}",
          "Data": "{\"lockOnReach\":true,\"snapToExactBounds\":true,\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{GHOST_HIGHLIGHT_ID}}", "Query": "{{GHOST_HIGHLIGHT_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "GrabbablePropertyChangeAction", "ID": "{{PIVOT_ID}}", "Query": "{{PIVOT_NAME}}",
            "Option": "ChangeIsGrabbable",
            "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{PIVOT_MESH_ID}}", "Query": "{{PIVOT_MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `PIVOT_ID` / `PIVOT_NAME` | The pivot object (grabbable + PivotRotateLimiter) |
| `PIVOT_MESH_ID` / `PIVOT_MESH_NAME` | Visual mesh child (e.g. `ValveName_01`) |
| `GHOST_HIGHLIGHT_ID` / `GHOST_HIGHLIGHT_NAME` | Ghost highlight object |
| `TOOLTIP_ID` / `TOOLTIP_NAME` | Tooltip object |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Voiceover instruction text |
| `ROLE_ID` | 0=all, 1=op1, 2=op2 |
| `PIVOT_DIRECTION` | `"Min"` or `"Max"` (which rotation limit completes the step) |

**Variant stripping:** Remove VoiceOver, MetaLayerAction, TargetGuidanceArrowAction, tooltip Spawn/Despawn, ghost highlight Spawn/Despawn.

---

## Template 5: guided-touch-step

Player touches a button or touchable object.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "MetaLayerAction", "ID": "{{TOUCHABLE_MESH_ID}}", "Query": "{{TOUCHABLE_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{TOUCHABLE_MESH_NAME}}#${{TOUCHABLE_MESH_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "HandTouchTrigger", "ID": "{{TOUCHABLE_ID}}", "Query": "{{TOUCHABLE_NAME}}",
          "Option": "Touch",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{TOUCHABLE_MESH_ID}}", "Query": "{{TOUCHABLE_MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `TOUCHABLE_ID` / `TOUCHABLE_NAME` | The touchable object |
| `TOUCHABLE_MESH_ID` / `TOUCHABLE_MESH_NAME` | Visual mesh child for outline/arrow |
| `TOOLTIP_ID` / `TOOLTIP_NAME` | Tooltip object |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Voiceover instruction text |
| `ROLE_ID` | 0=all, 1=op1, 2=op2 |

**Variant stripping:** Remove VoiceOver, MetaLayerAction, TargetGuidanceArrowAction, tooltip Spawn/Despawn.

---

## Template 6: mcq-question

Multiple-choice question with evaluation panel.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "MCQResponse", "ID": -1, "Query": "",
        "Option": "",
        "Data": "{\"questionIndex\":{{QUESTION_INDEX}},\"questionText\":\"{{QUESTION_TEXT}}\",\"optionsList\":{{OPTIONS_JSON_ARRAY}},\"correctOptionIndex\":{{CORRECT_INDEX}},\"showAnswerDuration\":{{SHOW_DURATION}},\"answerDescriptionText\":\"{{ANSWER_DESCRIPTION}}\"}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "MCQResponseTrigger", "ID": "{{MCQ_PANEL_ID}}", "Query": "MCQ EVALUATION PANEL_NEW",
          "Option": "AnyResponse",
          "Data": "",
          "Type": 1
        },
        "actions": []
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:** `QUESTION_INDEX` (int), `QUESTION_TEXT`, `OPTIONS_JSON_ARRAY` (e.g., `["A","B","C"]`), `CORRECT_INDEX` (int or int[]), `SHOW_DURATION` (float), `ANSWER_DESCRIPTION`.

**Variant stripping:** None — MCQ stays in all variants.

---

## Template 7: chapter-intro

First moment of a chapter — spawns objects, optionally configures checklist.

```json
{
  "name": "{{CHAPTER_NAME}} - Introduction",
  "momentIndex": 0,
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_CHAPTER_INTRO}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": []
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Optional additions:**
- Add `Objects(Spawn)` in onAwake for chapter-specific objects
- Add `ChecklistUIToggle(Configure)` in onStart after VoiceOver
- If no trigger needed (auto-advance), onRight triggerActionSets stays empty

---

## Template 8: chapter-cleanup

Last moment of a chapter — despawns chapter objects and transitions.

```json
{
  "name": "{{CHAPTER_NAME}} - Complete",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": { "actions": [] },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": []
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": {
    "actions": [
      {
        "Name": "MetaLayerAction", "ID": "{{OBJECT_MESH_ID}}", "Query": "{{OBJECT_MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"}}",
        "Type": 0
      }
    ]
  },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Note:** Object despawning typically happens in subsequent chapter's onAwake or is handled by individual Despawn actions throughout the chapter.

---

## Template 9: teleport-transition

Player teleported between areas with camera fade.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "Player", "ID": -1, "Query": "",
        "Option": "CameraFade",
        "Data": "{\"fadeType\":\"FadeOut\",\"fadeDuration\":0.5,\"waitForCompletion\":true}",
        "Type": 0
      },
      {
        "Name": "Player", "ID": -1, "Query": "",
        "Option": "Teleport",
        "Data": "{\"targetTransform\":\"{{SPAWN_POINT_NAME}}#${{SPAWN_POINT_ID}}\",\"shouldFade\":false,\"fadeDuration\":0.0}",
        "Type": 0
      },
      {
        "Name": "Player", "ID": -1, "Query": "",
        "Option": "CameraFade",
        "Data": "{\"fadeType\":\"FadeIn\",\"fadeDuration\":0.5,\"waitForCompletion\":true}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": []
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:** `SPAWN_POINT_NAME`/`SPAWN_POINT_ID` — the teleport target transform.

**Variant stripping:** None — teleport stays in all variants.

---

## Template 10: hmi-button-press

HMI operational pattern — Op1 clicks a screen button, triggers HMI screen transition.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{BUTTON_ID}}", "Query": "{{BUTTON_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":false,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "UIButtonTrigger", "ID": "{{BUTTON_ID}}", "Query": "{{BUTTON_NAME}}",
          "Option": "OnClick",
          "Data": "{\"targetRoleSetId\":1}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{BUTTON_ID}}", "Query": "{{BUTTON_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{CURRENT_SCREEN_ID}}", "Query": "{{CURRENT_SCREEN_NAME}}",
        "Option": "Despawn",
        "Data": "{\"waitForCompletion\":false}",
        "Type": 0
      },
      {
        "Name": "Objects", "ID": "{{NEXT_SCREEN_ID}}", "Query": "{{NEXT_SCREEN_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":false}",
        "Type": 0
      }
    ]
  },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `BUTTON_ID` / `BUTTON_NAME` | The HMI button object to spawn/click |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `VO_TEXT` | Operator instruction |
| `CURRENT_SCREEN_ID` / `CURRENT_SCREEN_NAME` | HMI screen to despawn |
| `NEXT_SCREEN_ID` / `NEXT_SCREEN_NAME` | HMI screen to spawn |

**Variant stripping:** Remove VoiceOver from onStart.

---

## Template 11: pivot-door-dual-role

Full production pivot door pattern — dual-role, tooltip, ghost highlight, guidance arrow, mesh/grabbable split.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "MetaLayerAction", "ID": "{{MESH_ID}}", "Query": "{{MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{OP2_ROLE}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":false,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false,\"targetRoleSetId\":1}",
        "Type": 0
      },
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":2}",
        "Type": 0
      },
      {
        "Name": "PivotRotateLimiterAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "Unlock",
        "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{MESH_NAME}}#${{MESH_QUERY_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":2}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "MetaLayerAction", "ID": "{{MESH_ID}}", "Query": "{{MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "Objects", "ID": "{{GHOST_ID}}", "Query": "{{GHOST_NAME}}",
            "Option": "Spawn",
            "Data": "{\"waitForCompletion\":true,\"targetRoleSetId\":2}",
            "Type": 0
          },
          {
            "Name": "Objects", "ID": "{{TOOLTIP_ID}}", "Query": "{{TOOLTIP_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Override",
            "Data": "{\"targetGameObject\":\"{{MESH_NAME}}#${{MESH_QUERY_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      },
      {
        "trigger": {
          "Name": "PivotRotateLimiterTrigger", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
          "Option": "{{ROTATION_DIRECTION}}",
          "Data": "{\"lockOnReach\":true,\"targetRoleSetId\":2}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "Objects", "ID": "{{GHOST_ID}}", "Query": "{{GHOST_NAME}}",
            "Option": "Despawn",
            "Data": "{\"waitForCompletion\":true}",
            "Type": 0
          },
          {
            "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
            "Option": "ChangeIsGrabbable",
            "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false,\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `GRABBABLE_ID` / `GRABBABLE_NAME` | The pivot door object (for GrabbableTrigger, GrabbablePropertyChange, PivotRotateLimiter) |
| `MESH_ID` / `MESH_NAME` | The visual mesh object (e.g., `SafetyDoor_A_01`) — used as MetaLayerAction ID/Query |
| `MESH_QUERY_ID` | The GameObjectQuery ID of the mesh object — used in `targetGameObject: "Name#$ID"` for GuidanceArrow. **This is different from `MESH_ID`** — it's the QueryObjectsIdManager-assigned 6-digit ID, not the MetaLayer component ID. |
| `TOOLTIP_ID` / `TOOLTIP_NAME` | Tooltip object (e.g., `SafetyDoorA_ToolTip`) |
| `GHOST_ID` / `GHOST_NAME` | Ghost highlight object (e.g., `OpenSafetyGlassA_GhostHighlight`) |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `GUIDER_ID` | ID_MAP["TriggerQueryObjectGuider"] |
| `VO_TEXT` | Instruction text |
| `OP2_ROLE` | Always `2` for standard dual-role pivot |
| `ROTATION_DIRECTION` | `"Max"` or `"Min"` depending on door direction |

**Note on GuidanceArrow after Grab:** Production keeps the arrow in `Override` state (same target) after the grab trigger — it continues tracking the door as it swings. The template preserves this pattern. Do NOT switch to `Disable` here.

**Variant stripping:** Remove VoiceOver, MetaLayerAction, TargetGuidanceArrowAction, tooltip Spawn/Despawn, ghost Spawn/Despawn.

---

## Template 12: hand-specific-grab

Grab with specific hand + role assignment. Common in operational modules for handoff scenarios.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "MetaLayerAction", "ID": "{{MESH_ID}}", "Query": "{{MESH_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":false,\"waitForCompletion\":false,\"targetRoleSetId\":{{OTHER_ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{GRABBABLE_ID}}", "Query": "{{GRABBABLE_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"{{HAND}}\",\"targetRoleSetId\":{{ROLE_ID}}}",
          "Type": 1
        },
        "actions": [
          {
            "Name": "MetaLayerAction", "ID": "{{MESH_ID}}", "Query": "{{MESH_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
| Slot | Source |
|------|--------|
| `MOMENT_NAME` | YAML moment name |
| `MOMENT_INDEX` | Sequential index (0-based within chapter) |
| `GRABBABLE_ID` / `GRABBABLE_NAME` | The object to grab |
| `MESH_ID` / `MESH_NAME` | Visual mesh for MetaLayerAction |
| `VO_PLAYER_ID` | ID_MAP["VOPlayer"] |
| `VO_TEXT` | Instruction text |
| `ROLE_ID` | Role that performs the grab (1 or 2) |
| `OTHER_ROLE_ID` | The other role (disabled for this grab) |
| `HAND` | `"Right"` or `"Left"` |

**Note:** `Type: 1` on the trigger = hand-specific. `Type: 0` = any hand.

**Variant stripping:** Remove VoiceOver, MetaLayerAction.

---

## Template 13: guided-tool-collision-step

Player holds a grabbable tool and moves it into a `(simple)` target with an `Is Trigger` mesh collider — the tool-to-target pattern (Allen key into screw, screwdriver into bracket, Loctite applicator into thread zone, hand tool against an inspection zone, etc.).

**Prerequisite:** the tool is already grabbed and `GrabLock`-ed to the hand from an earlier moment or an earlier trigger in the same moment. This template covers the **collision step only**; the grab step uses Template 1 (`guided-grab-step`) or is chained inside a composite moment via an earlier `GrabbableTrigger/Grab` trigger-action set.

**Target requirements** (enforced by `setting-up-vrse-scenes` → `object-recipes`): the target is a `(simple)` art-scene GameObject with `Is Trigger` flipped on its existing mesh collider. No wrapper conversion, no Rigidbody, no `MetaXRBaseItem` — just the collider flag on the raw art mesh. The art team ticks the box; no menu-item conversion is run against the target.

**Trigger semantics:** `CollisionTrigger/Enter` on the **target**'s GameObjectQuery, with `targetCollisionGameObject: "{{TOOL_NAME}}#${{TOOL_ID}}"` pointing back at the held tool. `isTrigger: true` because the target's collider is a trigger zone, not a solid collision. The tool's collider is the one entering; the target's trigger zone is what fires.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [] },
  "onStart": {
    "actions": [
      {
        "Name": "MetaLayerAction", "ID": "{{TARGET_ID}}", "Query": "{{TARGET_NAME}}",
        "Option": "SetActive",
        "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":{{ROLE_ID}}}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
        "Option": "Override",
        "Data": "{\"targetGameObject\":\"{{TARGET_NAME}}#${{TARGET_ID}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "CollisionTrigger", "ID": "{{TARGET_ID}}", "Query": "{{TARGET_NAME}}",
          "Option": "Enter",
          "Data": "{\"targetCollisionGameObject\":\"{{TOOL_NAME}}#${{TOOL_ID}}\",\"isTrigger\":true,\"stayTime\":0.0}",
          "Type": 0
        },
        "actions": [
          {
            "Name": "MetaLayerAction", "ID": "{{TARGET_ID}}", "Query": "{{TARGET_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "TargetGuidanceArrowAction", "ID": "{{GUIDER_ID}}", "Query": "TriggerQueryObjectGuider",
            "Option": "Disable",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "HapticsAction", "ID": "{{HAPTIC_ID}}", "Query": "Haptics",
            "Option": "Both",
            "Data": "{\"hapticIntensity\":{{HAPTIC_INTENSITY}},\"hapticDuration\":{{HAPTIC_DURATION}},\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "SFXPlayer", "ID": "{{SFX_PLAYER_ID}}", "Query": "SFXPlayer",
            "Option": "Play",
            "Data": "{\"audioClipName\":\"{{SFX_NAME}}\",\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "Animation", "ID": "{{TARGET_ID}}", "Query": "{{TARGET_NAME}}",
            "Option": "Play",
            "Data": "{\"_clipName\":\"{{ANIMATION_NAME}}\",\"waitForCompletion\":true}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
- `{{TOOL_NAME}}`, `{{TOOL_ID}}` — the grabbable tool (e.g. `AllenKey_3mm`, `SPAXScrewdriver`), already held in the player's hand from a prior moment or a prior `GrabbableTrigger/Grab` trigger in this moment
- `{{TARGET_NAME}}`, `{{TARGET_ID}}` — the `(simple)` target with `Is Trigger` mesh collider (e.g. `BananaCover_ScrewBottom`, `CableBracket_ScrewL`, `LoctiteApplyZone`)
- `{{VO_TEXT}}` — per-moment instruction voice-over; omit the action if no VO is specified in the storyboard
- `{{GUIDER_ID}}`, `{{VO_PLAYER_ID}}`, `{{SFX_PLAYER_ID}}`, `{{HAPTIC_ID}}` — system object IDs from `ID_MAP` / `SystemIds`
- `{{ROLE_ID}}` — role set ID (typically `0` for single-op, `1`/`2` for dual-op moments)
- `{{HAPTIC_INTENSITY}}` (0.0–1.0), `{{HAPTIC_DURATION}}` (seconds) — from `Haptics: intensity, duration` in the storyboard
- `{{SFX_NAME}}` — from `SFX: <name>` in the storyboard (e.g. `screw_remove`, `cable_connect`)
- `{{ANIMATION_NAME}}` — from `Animation <name> on <target>` in the storyboard (e.g. `ScrewRemove_3mm`, `LoctiteApply`)

**Optional actions:** If the storyboard omits an SFX, animation, or VO line for this moment, strip the corresponding action from the JSON rather than emitting it with a placeholder.

**Composite moments** (multiple triggers in one storyboard moment): when a moment contains a sequence like *grab AllenKey3mm → collide with BananaScrewBottom → collide with BananaScrewTop → place BananaCover*, compose several templates into the same moment's `onRight.triggerActionSets[]` array, in storyboard order. Each trigger-action set fires in sequence when its trigger matches. The `onStart` block belongs to the first interaction; subsequent highlights/guidance move into the action lists of earlier triggers (i.e. "unhighlight screw 1 and highlight screw 2" goes into screw 1's trigger-action set).

**Variant notes:**
- **PartiallyGuided:** strip `TargetGuidanceArrowAction` in both `onStart` and inside the trigger-action set
- **Evaluation:** strip `MetaLayerAction` (Outline), `TargetGuidanceArrowAction`, and `VoiceOver` in `onStart`; keep the collision trigger, haptics, SFX, and animation so the interaction still functions silently

**Reference:** `storyboard-format.md` line 344 — tool-to-target collision pattern. `trigger-catalog.md` section 4 — `CollisionTrigger` data fields.

---

## Template 14: tool-pickup-and-return

**Rationale:** VR training requires an explicit tool lifecycle for muscle-memory reinforcement — the trainee should acquire, use, and consciously return each tool, mirroring real-world tool discipline. Implicit tool dismissal (auto-despawning at moment end) trains the wrong habit.

A **complete tool-handoff cycle** — player grabs a tool, uses it on one or more targets, then returns it to a placepoint on the trolley before progressing. The placepoint return is mandatory; it gates the next moment.

This template is a **composite** of three primitives: `guided-grab-step` (Template 1) for the pickup, N × `guided-tool-collision-step` (Template 13) for the use steps, and `guided-place-step` (Template 2) targeting the tool's return placepoint.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": {
    "actions": [
      {
        "Name": "Objects", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":false,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "Objects", "ID": "{{TOOL_PP_ID}}", "Query": "{{TOOL_PP_NAME}}",
        "Option": "Spawn",
        "Data": "{\"waitForCompletion\":false,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onStart": {
    "actions": [
      {
        "Name": "MetaLayerAction", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
        "Option": "Edit",
        "Data": "{\"Outline\":{\"setActive\":true,\"outlineColor\":\"{{HIGHLIGHT_COLOR}}\",\"outlineWidth\":2.0},\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
        "Option": "Play",
        "Data": "{\"text\":\"{{VO_PICKUP}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
        "Type": 0
      },
      {
        "Name": "GrabbablePropertyChangeAction", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
        "Option": "ChangeIsGrabbable",
        "Data": "{\"isGrabbable\":true,\"waitForCompletion\":false,\"targetRoleSetId\":0}",
        "Type": 0
      }
    ]
  },
  "onWrong": [],
  "onRight": {
    "mode": "InOrder",
    "triggerActionSets": [
      {
        "trigger": {
          "Name": "GrabbableTrigger", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
          "Option": "Grab",
          "Data": "{\"handOption\":\"Any\",\"targetRoleSetId\":0}",
          "Type": 1
        },
        "actions": [
          {
            "Name": "GrabLockAction", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
            "Option": "GrabLock",
            "Data": "{\"waitForCompletion\":false}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{TARGET_1_ID}}", "Query": "{{TARGET_1_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      },
      // ... N collision triggers per target — compose from Template 13's trigger-action set
      // The LAST collision trigger reveals the return placepoint:
      {
        "trigger": {
          "Name": "CollisionTrigger", "ID": "{{TARGET_LAST_ID}}", "Query": "{{TARGET_LAST_NAME}}",
          "Option": "Enter",
          "Data": "{\"targetCollisionGameObject\":\"{{TOOL_NAME}}#${{TOOL_ID}}\",\"isTrigger\":true,\"stayTime\":0.0}",
          "Type": 1
        },
        "actions": [
          // ... per Template 13's response actions ...
          {
            "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
            "Option": "Play",
            "Data": "{\"text\":\"{{VO_RETURN_TOOL}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "MetaLayerAction", "ID": "{{TOOL_PP_ID}}", "Query": "{{TOOL_PP_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":true,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          }
        ]
      },
      {
        "trigger": {
          "Name": "PlacePointTrigger", "ID": "{{TOOL_PP_ID}}", "Query": "{{TOOL_PP_NAME}}",
          "Option": "CorrectPlace",
          "Data": "{\"grabbableName\":\"{{TOOL_NAME}}#${{TOOL_ID}}\",\"disableGrabOnPlace\":false,\"createGhostMesh\":true,\"deleteGhostMeshOnPlace\":true,\"targetRoleSetId\":0}",
          "Type": 1
        },
        "actions": [
          {
            "Name": "MetaLayerAction", "ID": "{{TOOL_PP_ID}}", "Query": "{{TOOL_PP_NAME}}",
            "Option": "SetActive",
            "Data": "{\"Outline\":false,\"Label\":false,\"Highlighter\":false,\"GhostHand\":{\"ghostHandsState\":\"\"},\"targetRoleSetId\":0}",
            "Type": 0
          },
          {
            "Name": "GrabLockAction", "ID": "{{TOOL_ID}}", "Query": "{{TOOL_NAME}}",
            "Option": "GrabUnlock",
            "Data": "{\"forceRelease\":true,\"waitForCompletion\":false}",
            "Type": 0
          }
        ]
      }
    ]
  },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots:**
- `{{TOOL_NAME}}`, `{{TOOL_ID}}` — the grabbable tool (e.g. `AllenKey3mm`, `SPAXScrewdriver`)
- `{{TOOL_PP_NAME}}`, `{{TOOL_PP_ID}}` — the placepoint where the tool returns (e.g. `PP_AllenKey3mm`)
- `{{TARGET_N_NAME}}`, `{{TARGET_N_ID}}` — per-target zones for collision triggers; one per use-step
- `{{HIGHLIGHT_COLOR}}` — hex color for the tool outline (e.g. `#A328F3FF`)
- `{{VO_PICKUP}}` — instruction VO at start: "Pick up the X tool"
- `{{VO_RETURN_TOOL}}` — instruction VO after last use: "Place the tool back on the trolley"
- `{{VO_PLAYER_ID}}` — `ID_MAP["VOPlayer"]`

**Composition rule:** between the pickup trigger and the return trigger, insert N collision-trigger sets per Template 13. Use **Pattern B** from `storyboard-format.md` (mid-trigger reveal of next target) to chain them in InOrder.

**Variant stripping:** PartiallyGuided strips outline/guidance arrow on each step; Evaluation also strips VoiceOver. Keep all triggers and the GrabLock/GrabUnlock pair.

---

## Template 15: procedural-wrong-path-gate

**Rationale:** Procedural correctness gating — the system must respond to wrong-order, wrong-tool, or missing-prerequisite choices with targeted corrective feedback, not generic "try again" prompts. Each wrong path requires its own VO to disambiguate; collapsing them into a single generic OnWrong destroys the diagnostic specificity the trainee needs.

A moment with a **multi-entry `onWrong` array** that catches multiple distinct wrong paths and corrects each with a specific VO + Haptics + (optional) `ForceRelease`. Used whenever there's a procedural gate: wrong tool, wrong order, missing prerequisite step, or a sequence-of-operations violation.

The `onRight` is whatever the moment's correct sequence is — this template defines only the `onWrong` shape and is intended to be **layered onto** any other template.

```json
{
  "name": "{{MOMENT_NAME}}",
  "momentIndex": "{{MOMENT_INDEX}}",
  "onAwake": { "actions": [/* per base template */] },
  "onStart": { "actions": [/* per base template */] },

  "onWrong": [
    {
      "trigger": {
        "Name": "{{WRONG_1_TRIGGER_TYPE}}", "ID": "{{WRONG_1_OBJECT_ID}}", "Query": "{{WRONG_1_OBJECT_NAME}}",
        "Option": "{{WRONG_1_OPTION}}",
        "Data": "{{WRONG_1_DATA}}",
        "Type": 1
      },
      "actions": [
        {
          "Name": "VoiceOver", "ID": "{{VO_PLAYER_ID}}", "Query": "VOPlayer",
          "Option": "Play",
          "Data": "{\"text\":\"{{WRONG_1_VO_TEXT}}\",\"waitForCompletion\":true,\"targetRoleSetId\":0}",
          "Type": 0
        },
        {
          "Name": "HapticsAction", "ID": "{{HAPTIC_ID}}", "Query": "Haptics",
          "Option": "Both",
          "Data": "{\"hapticIntensity\":0.5,\"hapticDuration\":0.4,\"waitForCompletion\":false}",
          "Type": 0
        },
        // Optional: ForceRelease if the wrong action involved grabbing the wrong object
        {
          "Name": "Objects", "ID": "{{WRONG_1_OBJECT_ID}}", "Query": "{{WRONG_1_OBJECT_NAME}}",
          "Option": "SetComponentProperty",
          "Data": "{\"component\":\"Grabbable\",\"property\":\"isGrabbable\",\"propertyValue\":\"true\",\"forceRelease\":true,\"waitForCompletion\":false}",
          "Type": 0
        }
      ]
    },
    // Repeat the above structure per wrong path
    {
      "trigger": { /* WRONG_2 trigger */ },
      "actions": [ /* WRONG_2 corrective actions */ ]
    },
    {
      "trigger": { /* WRONG_3 trigger */ },
      "actions": [ /* WRONG_3 corrective actions */ ]
    }
  ],

  "onRight": { "mode": "InOrder", "triggerActionSets": [/* per base template */] },
  "onFirstWarning": { "actions": [] },
  "onLastWarning": { "actions": [] },
  "onEnd": { "actions": [/* per base template */] },
  "defaults": "",
  "studio": { "id": "" }
}
```

**Slots (per wrong-path entry):**
- `{{WRONG_N_TRIGGER_TYPE}}` — usually `GrabbableTrigger` (wrong tool grabbed) or `CollisionTrigger` (tool entered wrong zone) or `PlacePointTrigger` (placed wrong object)
- `{{WRONG_N_OBJECT_NAME}}`, `{{WRONG_N_OBJECT_ID}}` — the wrong target
- `{{WRONG_N_OPTION}}` — typically `Grab`, `Enter`, or `WrongPlace`
- `{{WRONG_N_DATA}}` — trigger Data per the trigger type
- `{{WRONG_N_VO_TEXT}}` — corrective VO specific to *this* wrong path. **Must be specific** — generic "wrong, try again" defeats the gate's training value
- ForceRelease block: include only when the wrong path involved the player grabbing something they shouldn't have. Skip for collision/placepoint wrong paths

**Common gate patterns:**
| Gate | Wrong-path entries |
|---|---|
| **Wrong-tool gate** (e.g. 2.5mm Allen key needed but 3mm grabbed) | One entry per wrong tool, each with `GrabbableTrigger.Grab` on that tool, corrective VO naming the right tool, ForceRelease |
| **Wrong-order gate** (e.g. diagonal screw tightening) | One entry per "out-of-sequence screw at this step", each with `CollisionTrigger.Enter` on that screw, corrective VO naming the next correct screw |
| **Missing-prerequisite gate** (e.g. Loctite must be applied before banana cover) | One entry per object grabbed before the prerequisite, corrective VO explaining the prerequisite, ForceRelease |

**Reference:** `storyboard-format.md` Pattern C (multi-entry OnWrong as a procedural-correctness gate).

**Variant stripping:** Evaluation variant typically keeps all OnWrong gates intact — they ARE the evaluation signal. PartiallyGuided may strip Haptics but keeps VO and ForceRelease.

---

## Composition Pattern: multi-screw-batch-removal

This is a **composition pattern**, not a separate template. When the operator needs to clear N similar targets (e.g. 4 cover screws) using the same tool, compose N collision-trigger sets into a single moment's `onRight.triggerActionSets[]` array, in InOrder.

Each trigger response includes (per Template 13) the screw despawn + animation + SFX, **plus** a `MetaLayerAction.SetActive` on the next target's mesh in the array — the **mid-trigger reveal**. The last trigger in the chain reveals the next interactable (e.g. the cover that's now free).

```text
Composite moment shape:

  onStart:
    - Highlight first screw only
    - VoiceOver + tool guidance

  onRight (InOrder):
    Trigger 1: Tool enters Screw1 [isTrigger]
      → Despawn Screw1, Animation ScrewRemove_3mm, SFX, Highlight Screw2
    Trigger 2: Tool enters Screw2 [isTrigger]
      → Despawn Screw2, Animation, SFX, Highlight Screw3
    ...
    Trigger N: Tool enters ScrewN [isTrigger]
      → Despawn ScrewN, Animation, SFX, Highlight CoverGrabbable, EnableGrabFor CoverGrabbable
      → (no more screws — last action reveals what's now accessible)
```

In storyboard syntax, this is exactly **Pattern B** from `storyboard-format.md`. No new template emission — just compose Template 13's trigger-action set N times in the same moment.

**Why this is a pattern, not a template:** the structure is uniform (Template 13 repeated) but the count of N varies per moment (2 banana screws, 4 top-cover screws, 4 bodyguard mount screws). Templating an arbitrary-N composition would over-fit. Authors and parsers compose by repetition.

---

## Template Selection Guide

| Storyboard Action | Template |
|---|---|
| "Grab X", "Pick up X" | `guided-grab-step` |
| "Place X in Y", "Put X on Y" | `guided-place-step` |
| "Grab X and place in Y" (same moment) | `guided-grab-and-place-step` |
| "Open/close door", "Turn valve", "Rotate X" | `guided-pivot-step` |
| "Touch X", "Press button X" (physical) | `guided-touch-step` |
| `"Trigger: Tool enters Target [isTrigger]"` (tool-to-target collision — Allen key into screw, screwdriver into bracket, etc.) | `guided-tool-collision-step` |
| Tool pickup → use on N targets → return to trolley placepoint (full tool-handoff cycle) | `tool-pickup-and-return` |
| Multi-entry OnWrong correcting wrong tool, wrong order, or missing prerequisite | `procedural-wrong-path-gate` (layer onto base template) |
| Sequentially clear N similar targets with same tool (banana screws, top covers, etc.) | **Composition Pattern**: chain N × `guided-tool-collision-step` in InOrder with mid-trigger reveal of next target |
| "Click HMI button", "HMI screen transition" | `hmi-button-press` |
| "Open/close pivot door" (dual-role) | `pivot-door-dual-role` |
| "Grab with specific hand" | `hand-specific-grab` |
| "Answer question", "Quiz" | `mcq-question` |
| First moment of chapter | `chapter-intro` |
| Last moment of chapter | `chapter-cleanup` |
| "Go to area", "Move to location" | `teleport-transition` |

## Composing Custom Moments

For interactions not covered by templates, compose from the action/trigger catalogs using these rules:
1. Use selective `GrabbablePropertyChangeAction` in onAwake rather than `AllGrabbablePropertyToggleAction` — the toggler is deprecated in production JSON
2. **Always** add guidance in onStart: MetaLayerAction + TargetGuidanceArrowAction + VoiceOver
3. **Always** clean up after triggers: disable outline, disable arrow, despawn tooltips
4. **Always** leave onFirstWarning/onLastWarning as `{"actions": []}` — never populate them
5. Mark variant-strippable actions for PartiallyGuided/Evaluation generation
6. Convention: `{ObjectName}` = the grabbable (for GrabbableTrigger, GrabbablePropertyChange); `{ObjectName}_01` = the mesh child (for MetaLayerAction, TargetGuidanceArrowAction target)
