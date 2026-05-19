"""
Framework-level Story JSON builder for VRse modules.

Reads (all paths resolved from this script's location):
  - Assets/Editor/BuildContext.json    Pre-build artifact: paths + embedded skeleton.
  - Assets/Editor/LastGOQIds.json      ID_MAP harvested in pipeline Step 5.
  - Assets/Editor/build_moments.json   Per-build moment table (declarative, project-agnostic).

Writes:
  - Story JSON at scenePaths.storyJson (path comes from BuildContext.json).

Translation tables below mirror `.claude/skills/vrse-module-pipeline/templates/skeleton-guide.md`.
If a storyboard introduces a new action or trigger keyword that this script does not recognize,
the script HALTs with a message naming the missing keyword. The agent must add the keyword to
BOTH skeleton-guide.md and this script's emitter tables before re-running.

This script is project-agnostic. It MUST NOT contain any module-specific data.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BC_PATH = PROJECT_ROOT / "Assets" / "Editor" / "BuildContext.json"
ID_PATH = PROJECT_ROOT / "Assets" / "Editor" / "LastGOQIds.json"
MOM_PATH = PROJECT_ROOT / "Assets" / "Editor" / "build_moments.json"


def _halt(msg: str) -> "None":
    sys.stderr.write(f"[build_story] HALT: {msg}\n")
    sys.exit(1)


def load() -> tuple[dict, dict, dict]:
    if not BC_PATH.exists():
        _halt(f"{BC_PATH.relative_to(PROJECT_ROOT)} missing — pre-build did not run.")
    if not ID_PATH.exists():
        _halt(f"{ID_PATH.relative_to(PROJECT_ROOT)} missing — run pipeline Step 5 first.")
    if not MOM_PATH.exists():
        _halt(f"{MOM_PATH.relative_to(PROJECT_ROOT)} missing — agent must write the moment table before invoking this script.")

    bc = json.loads(BC_PATH.read_text(encoding="utf-8"))
    ids_raw = json.loads(ID_PATH.read_text(encoding="utf-8"))
    mom = json.loads(MOM_PATH.read_text(encoding="utf-8"))

    if not ids_raw:
        _halt("LastGOQIds.json is empty — re-run VRseTemp/Log Module GOQ IDs.")
    id_map = {row["name"]: row["id"] for row in ids_raw}
    return bc, id_map, mom


# ── helpers ────────────────────────────────────────────────────────────────


def _data(d: dict) -> str:
    return json.dumps(d, separators=(",", ":"))


def _act(name: str, query: str, option: str, data: str = "", typ: int = 0) -> dict:
    return {"Name": name, "ID": -1, "Query": query, "Option": option, "Data": data, "Type": typ}


def _need(ids: dict, key: str, ctx: str) -> int:
    if key not in ids:
        _halt(f"{ctx}: '{key}' not found in LastGOQIds.json. Verify the object exists in the dev scene under QueryObjects.")
    return ids[key]


# ── action emitters (mirror of skeleton-guide.md "Storyboard Action → JSON Action Translation Table") ──


def a_voiceover(a, _ids):
    return _act("VoiceOver", "", "Play", _data({"text": a["text"], "waitForCompletion": a.get("wait", True)}))


def a_spawn(a, _ids):
    return _act("Objects", a["target"], "Spawn")


def a_despawn(a, _ids):
    return _act("Objects", a["target"], "Despawn")


def a_highlight(a, ids):
    target = a["target"]
    if isinstance(target, list):
        return [a_highlight({**a, "target": t}, ids) for t in target]
    if "color" in a or "width" in a or "label" in a:
        d = {"Outline": {"setActive": True}}
        if "color" in a:
            d["Outline"]["outlineColor"] = a["color"]
        if "width" in a:
            d["Outline"]["outlineWidth"] = a["width"]
        if "label" in a:
            d["Label"] = {"setActive": True, "labelText": a["label"]}
        return _act("MetaLayerAction", target, "Edit", _data(d))
    return _act("MetaLayerAction", target, "SetActive", _data({"Outline": True}))


def a_unhighlight(a, ids):
    target = a["target"]
    if isinstance(target, list):
        return [a_unhighlight({**a, "target": t}, ids) for t in target]
    return _act("MetaLayerAction", target, "SetActive", _data({"Outline": False}))


def a_enable_grab(a, _ids):
    return _act(
        "Objects", a["target"], "SetComponentProperty",
        _data({"component": "Grabbable", "property": "isGrabbable", "propertyValue": "true"}),
    )


def a_disable_grab(a, _ids):
    return _act(
        "Objects", a["target"], "SetComponentProperty",
        _data({"component": "Grabbable", "property": "isGrabbable", "propertyValue": "false"}),
    )


def a_enable_grab_for(a, _ids):
    return _act(
        "GrabbablePropertyChangeAction", a["target"], "ChangeIsGrabbable",
        _data({"isGrabbable": True, "targetRoleSetId": a.get("targetRoleSetId", 2)}),
    )


def a_grab_lock(a, _ids):
    return _act("GrabLockAction", a["target"], "GrabLock", _data({"waitForCompletion": False}))


def a_grab_unlock(a, _ids):
    d = {"forceRelease": True} if a.get("forceRelease") else {"waitForCompletion": False}
    return _act("GrabLockAction", a["target"], "GrabUnlock", _data(d))


def a_force_release(a, _ids):
    return _act(
        "Objects", a["target"], "SetComponentProperty",
        _data({"component": "Grabbable", "property": "isGrabbable", "propertyValue": "true", "forceRelease": True}),
    )


def a_teleport(a, ids):
    sp = a["target"]
    spid = _need(ids, sp, "Teleport")
    return _act("Player", "", "Teleport", _data({"targetTransform": f"{sp}#${spid}"}))


def a_animation(a, _ids):
    d = {"_clipName": a["clip"], "waitForCompletion": a.get("wait", True)}
    return _act("Animation", a.get("target", ""), "Play", _data(d))


def a_haptics(a, _ids):
    return _act(
        "HapticsAction", "", "Both",
        _data({"hapticIntensity": a["intensity"], "hapticDuration": a["duration"]}),
    )


def a_timer(a, ids):
    cdt = _need(ids, "CountDownTimer", "Timer")
    return _act(
        "TimerAction", f"CountDownTimer#${cdt}", "Start",
        _data({"duration": a["seconds"], "waitForCompletion": True}),
    )


def a_sfx(a, ids):
    sfx = _need(ids, "SFXPlayer", "SFX")
    return _act("SFXPlayer", f"SFXPlayer#${sfx}", "Play", _data({"audioClipName": a["clip"]}))


def a_unlock_rotation(a, _ids):
    return _act("PivotRotateLimiterAction", a["target"], "Unlock", _data({"waitForCompletion": False}))


def a_guidance_arrow(a, ids):
    if a.get("disable"):
        return _act(
            "TargetGuidanceArrowAction", "TriggerQueryObjectGuider", "Disable",
            _data({"waitForCompletion": False}),
        )
    target = a["target"]
    tid = _need(ids, target, "GuidanceArrow")
    return _act(
        "TargetGuidanceArrowAction", "TriggerQueryObjectGuider", "Override",
        _data({"targetGameObject": f"{target}#${tid}", "waitForCompletion": True}),
    )


def a_lock_movement(_a, _ids):
    return _act("Player", "", "LockMovement")


def a_unlock_movement(_a, _ids):
    return _act("Player", "", "UnlockMovement")


def a_camera_fade(a, _ids):
    return _act(
        "Player", "", "CameraFade",
        _data({"fadeType": a["type"], "fadeDuration": a.get("duration", 1), "waitForCompletion": a.get("wait", True)}),
    )


def a_toast(a, _ids):
    return _act("ToastMessage", "", "Show", _data({"message": a["text"], "messageType": a.get("messageType", 0)}))


ACTION_EMITTERS = {
    "VoiceOver": a_voiceover,
    "Spawn": a_spawn,
    "Despawn": a_despawn,
    "Highlight": a_highlight,
    "Unhighlight": a_unhighlight,
    "EnableGrab": a_enable_grab,
    "DisableGrab": a_disable_grab,
    "EnableGrabFor": a_enable_grab_for,
    "GrabLock": a_grab_lock,
    "GrabUnlock": a_grab_unlock,
    "ForceRelease": a_force_release,
    "Teleport": a_teleport,
    "Animation": a_animation,
    "Haptics": a_haptics,
    "Timer": a_timer,
    "SFX": a_sfx,
    "UnlockRotation": a_unlock_rotation,
    "GuidanceArrow": a_guidance_arrow,
    "LockMovement": a_lock_movement,
    "UnlockMovement": a_unlock_movement,
    "CameraFade": a_camera_fade,
    "ToastMessage": a_toast,
}


# ── trigger emitters (mirror of skeleton-guide.md "Trigger keywords" table) ──


def t_grab(t, _ids):
    return _act(
        "GrabbableTrigger", t["target"], "Grab",
        _data({"handOption": t.get("hand", "Any"), "targetRoleSetId": t.get("targetRoleSetId", 0)}),
        typ=1,
    )


def t_release(t, _ids):
    return _act(
        "GrabbableTrigger", t["target"], "Release",
        _data({"handOption": t.get("hand", "Any")}), typ=1,
    )


def t_touch(t, _ids):
    return _act("HandTouchTrigger", t["target"], "Touch", "", typ=1)


def t_place(t, ids):
    grab = t["grabbable"]
    gid = _need(ids, grab, "Place trigger")
    d: dict = {"grabbableName": f"{grab}#${gid}"}
    if t.get("disableGrabOnPlace"):
        d["disableGrabOnPlace"] = True
    return _act("PlacePointTrigger", t["target"], "Place", _data(d), typ=1)


def t_button(t, _ids):
    return _act("UIButtonTrigger", t["target"], "OnClick", "", typ=1)


def t_collision(t, ids):
    other = t.get("other", "Player")
    if other == "Player":
        other_str = "Player"
    else:
        oid = _need(ids, other, "Collision trigger")
        other_str = f"{other}#${oid}"
    return _act(
        "CollisionTrigger", t["target"], "Enter",
        _data({"targetCollisionGameObject": other_str, "isTrigger": t.get("isTrigger", True)}),
        typ=1,
    )


def t_pivot(t, _ids):
    return _act(
        "PivotRotateLimiterTrigger", t["target"], t.get("limit", "Max"),
        _data({"lockOnReach": t.get("lockOnReach", True)}), typ=1,
    )


def t_mcq(_t, _ids):
    return _act("MCQResponseTrigger", "", "AnyResponse", "", typ=1)


def t_timer(t, _ids):
    return _act("Timer", "CountDownTimer", "Elapsed", _data({"duration": t["seconds"]}), typ=1)


TRIGGER_EMITTERS = {
    "Grab": t_grab,
    "Release": t_release,
    "Touch": t_touch,
    "Place": t_place,
    "Button": t_button,
    "Collision": t_collision,
    "Pivot": t_pivot,
    "MCQ": t_mcq,
    "Timer": t_timer,
}


# ── composition ─────────────────────────────────────────────────────────────


def emit_action(a, ids):
    fn = ACTION_EMITTERS.get(a.get("action"))
    if fn is None:
        _halt(
            f"unknown action '{a.get('action')}'. "
            "Add it to skeleton-guide.md AND this script's ACTION_EMITTERS, then re-run."
        )
    out = fn(a, ids)
    return out if isinstance(out, list) else [out]


def emit_actions(lst, ids):
    out: list = []
    for a in (lst or []):
        out.extend(emit_action(a, ids))
    return out


def emit_trigger(t, ids):
    fn = TRIGGER_EMITTERS.get(t.get("type"))
    if fn is None:
        _halt(
            f"unknown trigger type '{t.get('type')}'. "
            "Add it to skeleton-guide.md AND this script's TRIGGER_EMITTERS, then re-run."
        )
    return fn(t, ids)


def _emit_set(s, ids):
    return {"trigger": emit_trigger(s["trigger"], ids), "actions": emit_actions(s.get("actions"), ids)}


def build_moment(m, ids):
    on_right = m.get("onRight", {"mode": "InOrder", "sets": []})
    return {
        "name": m["name"],
        "momentIndex": m["momentIndex"],
        "studio": {"id": ""},
        "defaults": m.get("defaults", ""),
        "onAwake": {"actions": emit_actions(m.get("onAwake"), ids)},
        "onStart": {"actions": emit_actions(m.get("onStart"), ids)},
        "onRight": {
            "mode": on_right.get("mode", "InOrder"),
            "triggerActionSets": [_emit_set(s, ids) for s in on_right.get("sets", [])],
        },
        "onWrong": [_emit_set(s, ids) for s in m.get("onWrong", [])],
        "onFirstWarning": {"actions": emit_actions(m.get("onFirstWarning"), ids)},
        "onLastWarning": {"actions": emit_actions(m.get("onLastWarning"), ids)},
        "onEnd": {"actions": emit_actions(m.get("onEnd"), ids)},
    }


def build_story(mom, ids) -> dict:
    defaults = mom.get("defaults", "")
    if isinstance(defaults, dict):
        defaults = _data(defaults)
    return {
        "name": mom["module"],
        "formatVersion": 2.0,
        "chapters": [
            {
                "name": ch["name"],
                "chapterIndex": ch.get("chapterIndex", i),
                "studio": {"id": ""},
                "defaults": "",
                "moments": [build_moment(m, ids) for m in ch["moments"]],
            }
            for i, ch in enumerate(mom["chapters"])
        ],
        "defaults": defaults,
    }


def main():
    bc, ids, mom = load()
    story = build_story(mom, ids)

    rel_out = bc.get("scenePaths", {}).get("storyJson")
    if not rel_out:
        _halt("BuildContext.json missing scenePaths.storyJson")
    out_path = PROJECT_ROOT / rel_out
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(story, indent=2), encoding="utf-8")

    n_moments = sum(len(c["moments"]) for c in story["chapters"])
    print(f"[build_story] Wrote {out_path.relative_to(PROJECT_ROOT)}")
    print(f"[build_story] Chapters: {len(story['chapters'])}  Moments: {n_moments}")


if __name__ == "__main__":
    main()
