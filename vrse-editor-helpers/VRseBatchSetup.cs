using UnityEditor;
using UnityEngine;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

/// <summary>
/// Data-driven batch scene setup for VRse modules.
///
/// Instead of adding per-object [MenuItem] stubs to TempVRseConverter,
/// write a JSON task list to Assets/Editor/batch_tasks.json and run
/// VRseBatch/Run Batch Tasks.
///
/// Supported task types:
///   create_container    — empty GO with GameObjectQuery under a parent
///   duplicate           — clone from art scene (preserves world transform, adds GOQ)
///   setup_grabbable     — duplicate + convert to NetworkMetaXRGrabbable
///   setup_touchable     — duplicate + convert to MetaXRTouchable
///   create_placepoint   — create placeholder, convert, finalize (all-in-one)
///                         Optional fields: force_place, held_place_only ("true"/"false"/unset)
///                         override MetaXRPlacePointWrapper defaults; used to make
///                         grab-locked grabbables auto-snap.
///   add_goq             — add GameObjectQuery to existing object
///   reparent            — move existing object under a new parent
///   rename              — rename existing object
///   set_transform       — set world/local position, rotation, scale
///
/// Does NOT replace TempVRseConverter — that file stays for its generic
/// converters and reusable helpers. This is an additional tool.
/// </summary>
public static class VRseBatchSetup
{
    private const string TaskFilePath = "Assets/Editor/batch_tasks.json";

    [MenuItem("VRseBatch/Run Batch Tasks")]
    public static void RunBatchTasks()
    {
        var fullPath = Path.Combine(Application.dataPath, "..", TaskFilePath);
        if (!File.Exists(fullPath))
        {
            Debug.LogError($"[VRseBatch] Task file not found: {TaskFilePath}");
            return;
        }

        var json = File.ReadAllText(fullPath);
        var batch = JsonUtility.FromJson<BatchTaskList>(json);
        if (batch == null || batch.tasks == null || batch.tasks.Length == 0)
        {
            Debug.LogError("[VRseBatch] No tasks found in batch_tasks.json (or parse error).");
            return;
        }

        Debug.Log($"[VRseBatch] Starting batch: {batch.tasks.Length} tasks");
        int success = 0, skipped = 0, failed = 0;

        foreach (var task in batch.tasks)
        {
            var result = ExecuteTask(task);
            if (result == TaskResult.Success) success++;
            else if (result == TaskResult.Skipped) skipped++;
            else failed++;
        }

        UnityEditor.SceneManagement.EditorSceneManager.MarkAllScenesDirty();
        // Auto-save after batch — prevents transient state loss on subsequent domain reload / asset DB refresh.
        // Without this, freshly created GOs (e.g., spawn-point roots) can disappear if Unity reloads before save.
        UnityEditor.SceneManagement.EditorSceneManager.SaveOpenScenes();
        Debug.Log($"[VRseBatch] Batch complete: {success} succeeded, {skipped} skipped, {failed} failed (scenes saved)");
    }

    [MenuItem("VRseBatch/Validate Batch Tasks (dry run)")]
    public static void ValidateBatchTasks()
    {
        var fullPath = Path.Combine(Application.dataPath, "..", TaskFilePath);
        if (!File.Exists(fullPath))
        {
            Debug.LogError($"[VRseBatch] Task file not found: {TaskFilePath}");
            return;
        }

        var json = File.ReadAllText(fullPath);
        var batch = JsonUtility.FromJson<BatchTaskList>(json);
        if (batch == null || batch.tasks == null)
        {
            Debug.LogError("[VRseBatch] Parse error — check JSON syntax.");
            return;
        }

        Debug.Log($"[VRseBatch] Validating {batch.tasks.Length} tasks (dry run — no changes)...");
        int issues = 0;
        for (int i = 0; i < batch.tasks.Length; i++)
        {
            var t = batch.tasks[i];
            var tag = $"[Task {i}: {t.type}]";
            if (string.IsNullOrEmpty(t.type))
            {
                Debug.LogError($"{tag} Missing 'type'");
                issues++;
                continue;
            }
            switch (t.type)
            {
                case "create_container":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    break;
                case "duplicate":
                case "setup_grabbable":
                case "setup_touchable":
                    if (string.IsNullOrEmpty(t.source)) { Debug.LogError($"{tag} Missing 'source'"); issues++; }
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    break;
                case "create_placepoint":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    break;
                case "add_goq":
                case "rename":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    break;
                case "reparent":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    break;
                case "set_transform":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    break;
                case "create_spawn_point":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    break;
                case "sync_anchor":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    break;
                case "clear_module_objects":
                    // No required fields — reads container paths from BuildConfig.json on execution
                    break;
                default:
                    Debug.LogError($"{tag} Unknown type '{t.type}'");
                    issues++;
                    break;
            }
        }
        if (issues == 0)
            Debug.Log("[VRseBatch] Validation passed — all tasks look good.");
        else
            Debug.LogError($"[VRseBatch] Validation found {issues} issue(s) — fix before running.");
    }

    // ── Story JSON Validator (auto-fix + allowlist + rich errors) ────────────
    //
    // Run AFTER the model writes the Story JSON, BEFORE declaring the build done.
    // - Auto-fixes the 7 known LLM hallucination patterns silently
    // - HALTs with rich, actionable error messages on unknown patterns
    // - Source of truth for canonical Action.Name / Trigger.Name + their corrections
    //
    // Why: instructional guidance alone (skill markdown, embedded templates) doesn't
    // bind models reliably — training-data priors compete. This validator is the
    // defense-in-depth that turns Story JSON correctness from "model promise" to
    // "framework guarantee" without removing the model's authoring flexibility.

    private static readonly HashSet<string> AllowedActionNames = new HashSet<string>
    {
        "VoiceOver", "Objects", "MetaLayerAction", "GrabLockAction",
        "GrabbablePropertyChangeAction", "HapticsAction", "TimerAction",
        "SFXPlayer", "PivotRotateLimiterAction", "TargetGuidanceArrowAction",
        "Player", "ToastMessage", "Animation", "MCQResponseAction",
        "ObjectAnimationAction", "ChecklistUIToggle", "UIPropertyChange",
        "ScriptableAction"
    };

    private static readonly HashSet<string> AllowedTriggerNames = new HashSet<string>
    {
        "GrabbableTrigger", "HandTouchTrigger", "PlacePointTrigger",
        "UIButtonTrigger", "CollisionTrigger", "PivotRotateLimiterTrigger",
        "MCQResponseTrigger", "Timer", "AnyTrigger", "TransformBoundsTrigger",
        "ScriptableTrigger"
    };

    // Bare-name shorthands the model commonly emits in Action.Name.
    // Maps shorthand → canonical class name. Auto-fixed silently.
    private static readonly Dictionary<string, string> BareNameToActionClass = new Dictionary<string, string>
    {
        { "Haptics",                  "HapticsAction" },
        { "GrabLock",                 "GrabLockAction" },
        { "GrabUnlock",               "GrabLockAction" },
        { "Timer",                    "TimerAction" },
        { "PivotRotateLimiter",       "PivotRotateLimiterAction" },
        { "TargetGuidanceArrow",      "TargetGuidanceArrowAction" },
        { "GrabbablePropertyChange",  "GrabbablePropertyChangeAction" },
        { "MCQResponse",              "MCQResponseAction" },
        { "ObjectAnimation",          "ObjectAnimationAction" },
        { "Scriptable",               "ScriptableAction" },
    };

    // Name+Option pairing registry — when an Option is found, the Name MUST be the canonical class.
    // Catches the common confusion where models conflate similar-sounding action classes
    // (e.g., "GrabLock" Option emitted on GrabbablePropertyChangeAction instead of GrabLockAction).
    // Validator auto-rewrites Name when Option is in this map and the current Name doesn't match.
    private static readonly Dictionary<string, string> OptionToCanonicalActionName = new Dictionary<string, string>
    {
        // GrabLockAction options
        { "GrabLock",                       "GrabLockAction" },
        { "GrabUnlock",                     "GrabLockAction" },

        // GrabbablePropertyChangeAction options (these stay on GrabbablePropertyChangeAction)
        { "ChangeIsGrabbable",              "GrabbablePropertyChangeAction" },
        { "ChangeHandType",                 "GrabbablePropertyChangeAction" },
        { "ChangeEnableGrabbableAnimated",  "GrabbablePropertyChangeAction" },
        { "EnableGrab",                     "GrabbablePropertyChangeAction" },
        { "DisableGrab",                    "GrabbablePropertyChangeAction" },

        // MetaLayerAction options
        { "SetActive",                      "MetaLayerAction" },
        { "Edit",                           "MetaLayerAction" },

        // PivotRotateLimiterAction options
        { "Unlock",                         "PivotRotateLimiterAction" },
        { "Lock",                           "PivotRotateLimiterAction" },

        // TargetGuidanceArrowAction options
        { "Override",                       "TargetGuidanceArrowAction" },
        { "Disable",                        "TargetGuidanceArrowAction" },

        // (Keep this list narrow — only add Option→Name pairs we've seen real bugs for.
        //  Adding a pair here changes auto-fix behavior for all builds; over-broad mapping
        //  can mask legitimate uses of an Option on a different action class.)
    };

    // Re-entry guard for the AssetPostprocessor that auto-invokes ValidateStoryJSON.
    // The validator writes the file back, which triggers AssetDatabase.Refresh, which calls
    // OnPostprocessAllAssets, which would call validator again — infinite loop without this flag.
    public static bool ValidatorIsRunning { get; private set; }

    private static readonly string[] LifecycleSlotsActionSet = new[]
    {
        "onAwake", "onStart", "onFirstWarning", "onLastWarning", "onEnd"
    };

    [MenuItem("VRseBatch/Validate Story JSON")]
    public static void ValidateStoryJSON()
    {
        ValidatorIsRunning = true;
        try { ValidateStoryJSONInternal(); }
        finally { ValidatorIsRunning = false; }
    }

    private static void ValidateStoryJSONInternal()
    {
        const string contextPath = "Assets/Editor/BuildContext.json";
        if (!File.Exists(contextPath))
        {
            Debug.LogError("[VRseBatch:ValidateStoryJSON] BuildContext.json not found — pre-build did not run cleanly.");
            return;
        }

        JObject ctx;
        try { ctx = JObject.Parse(File.ReadAllText(contextPath)); }
        catch (System.Exception e)
        {
            Debug.LogError($"[VRseBatch:ValidateStoryJSON] BuildContext.json is malformed: {e.Message}");
            return;
        }

        var storyJsonPath = ctx?["scenePaths"]?["storyJson"]?.ToString();
        if (string.IsNullOrEmpty(storyJsonPath))
        {
            Debug.LogError("[VRseBatch:ValidateStoryJSON] No scenePaths.storyJson in BuildContext.json — cannot locate Story JSON to validate.");
            return;
        }

        var fullStoryPath = Path.Combine(Application.dataPath, "..", storyJsonPath);
        if (!File.Exists(fullStoryPath))
        {
            Debug.LogError($"[VRseBatch:ValidateStoryJSON] Story JSON not found at: {storyJsonPath}");
            return;
        }

        JObject story;
        try { story = JObject.Parse(File.ReadAllText(fullStoryPath)); }
        catch (System.Exception e)
        {
            Debug.LogError($"[VRseBatch:ValidateStoryJSON] Story JSON is malformed: {e.Message}");
            return;
        }

        var fixCounts = new Dictionary<string, int>();
        var errors = new List<string>();

        // Walk every chapter / moment / lifecycle slot
        var chapters = story["chapters"] as JArray;
        if (chapters == null) { Debug.LogError("[VRseBatch:ValidateStoryJSON] Story JSON missing 'chapters' array"); return; }

        for (int ci = 0; ci < chapters.Count; ci++)
        {
            var chapter = chapters[ci] as JObject;
            if (chapter == null) continue;
            var moments = chapter["moments"] as JArray;
            if (moments == null) continue;

            for (int mi = 0; mi < moments.Count; mi++)
            {
                var moment = moments[mi] as JObject;
                if (moment == null) continue;
                var loc = $"chapter[{ci}]/moment[{mi}]:'{moment["name"]?.ToString() ?? "?"}'";

                // FIX #8: Wrap bare-array lifecycle slots into {actions:[]}
                foreach (var slot in LifecycleSlotsActionSet)
                {
                    if (moment[slot] is JArray bareArray)
                    {
                        moment[slot] = new JObject(new JProperty("actions", bareArray));
                        Bump(fixCounts, $"wrap-{slot}");
                    }
                }

                // Auto-fix every action in each lifecycle slot
                foreach (var slot in LifecycleSlotsActionSet)
                {
                    var actionSet = moment[slot] as JObject;
                    var actions = actionSet?["actions"] as JArray;
                    if (actions == null) continue;
                    for (int ai = 0; ai < actions.Count; ai++)
                    {
                        AutoFixAction(actions[ai] as JObject, $"{loc}/{slot}/action[{ai}]", fixCounts, errors);
                    }
                }

                // Auto-fix triggers + actions inside onRight.triggerActionSets
                var onRight = moment["onRight"] as JObject;
                if (onRight?["triggerActionSets"] is JArray sets)
                {
                    for (int si = 0; si < sets.Count; si++)
                    {
                        var set = sets[si] as JObject;
                        if (set == null) continue;
                        AutoFixTrigger(set["trigger"] as JObject, $"{loc}/onRight/set[{si}]/trigger", fixCounts, errors);
                        var setActions = set["actions"] as JArray;
                        if (setActions != null)
                        {
                            for (int ai = 0; ai < setActions.Count; ai++)
                                AutoFixAction(setActions[ai] as JObject, $"{loc}/onRight/set[{si}]/action[{ai}]", fixCounts, errors);
                        }
                    }
                }

                // Auto-fix triggers + actions inside onWrong (bare array of TriggerActionSet)
                if (moment["onWrong"] is JArray onWrongArr)
                {
                    for (int si = 0; si < onWrongArr.Count; si++)
                    {
                        var set = onWrongArr[si] as JObject;
                        if (set == null) continue;
                        AutoFixTrigger(set["trigger"] as JObject, $"{loc}/onWrong/set[{si}]/trigger", fixCounts, errors);
                        var setActions = set["actions"] as JArray;
                        if (setActions != null)
                        {
                            for (int ai = 0; ai < setActions.Count; ai++)
                                AutoFixAction(setActions[ai] as JObject, $"{loc}/onWrong/set[{si}]/action[{ai}]", fixCounts, errors);
                        }
                    }
                }
            }
        }

        // Write back if anything changed
        int totalFixes = fixCounts.Values.Sum();
        if (totalFixes > 0)
        {
            File.WriteAllText(fullStoryPath, story.ToString(Formatting.Indented));
            AssetDatabase.Refresh();
        }

        // Report
        if (errors.Count > 0)
        {
            Debug.LogError($"[VRseBatch:ValidateStoryJSON] HALT — {errors.Count} unrecognized pattern(s) — see errors below. {(totalFixes > 0 ? $"({totalFixes} other patterns auto-fixed before HALT.)" : "")}");
            foreach (var err in errors) Debug.LogError(err);
            return;
        }

        if (totalFixes > 0)
        {
            var summary = string.Join(", ", fixCounts.Select(kv => $"{kv.Value}× {kv.Key}"));
            Debug.Log($"[VRseBatch:ValidateStoryJSON] ✅ Auto-fixed {totalFixes} hallucination pattern(s): {summary}. Story JSON now valid.");
        }
        else
        {
            Debug.Log("[VRseBatch:ValidateStoryJSON] ✅ Story JSON validates cleanly — no patterns needed correcting.");
        }
    }

    private static void AutoFixAction(JObject action, string loc, Dictionary<string, int> fixCounts, List<string> errors)
    {
        if (action == null) return;
        var name = action["Name"]?.ToString();
        if (string.IsNullOrEmpty(name)) return;

        // FIX #1: ObjectHighlighter → MetaLayerAction (with Option/Data rewrite)
        if (name == "ObjectHighlighter")
        {
            var option = action["Option"]?.ToString();
            action["Name"] = "MetaLayerAction";
            if (option == "Highlight")
            {
                action["Option"] = "SetActive";
                action["Data"] = "{\"Outline\":true}";
            }
            else if (option == "Unhighlight")
            {
                action["Option"] = "SetActive";
                action["Data"] = "{\"Outline\":false}";
            }
            Bump(fixCounts, "ObjectHighlighter→MetaLayerAction");
            name = "MetaLayerAction";
        }

        // FIX #8: Bare-name shorthand → canonical Action class name
        // Models commonly drop the "Action" suffix from class names. Catch the well-known cases.
        if (BareNameToActionClass.TryGetValue(name, out var canonicalName))
        {
            action["Name"] = canonicalName;
            Bump(fixCounts, $"{name}→{canonicalName}");
            name = canonicalName;
        }

        // FIX #9: Name+Option pairing — when Option implies a specific Action class
        // and the current Name doesn't match, auto-rename Name to the canonical class.
        // Common case: model wrote "GrabbablePropertyChangeAction" with Option "GrabLock"
        // (which only works on GrabLockAction) — auto-renamed silently.
        var actionOption = action["Option"]?.ToString();
        if (!string.IsNullOrEmpty(actionOption)
            && OptionToCanonicalActionName.TryGetValue(actionOption, out var requiredName)
            && name != requiredName)
        {
            action["Name"] = requiredName;
            Bump(fixCounts, $"{name}→{requiredName} (Option={actionOption})");
            name = requiredName;
        }

        // Allowlist check
        if (!AllowedActionNames.Contains(name))
        {
            errors.Add(
                $"❌ {loc}\n" +
                $"   Found:    Action.Name='{name}'\n" +
                $"   Expected: one of {string.Join(", ", AllowedActionNames.OrderBy(x => x))}\n" +
                $"   Reference: skeleton-guide.md \"Storyboard Action → JSON Action Translation Table\"\n" +
                $"   Fix: rewrite this action with the canonical Name from the table.");
        }
    }

    private static void AutoFixTrigger(JObject trigger, string loc, Dictionary<string, int> fixCounts, List<string> errors)
    {
        if (trigger == null) return;
        var name = trigger["Name"]?.ToString();
        if (string.IsNullOrEmpty(name)) return;

        // FIX #2: TriggerCollision → CollisionTrigger
        if (name == "TriggerCollision")
        {
            trigger["Name"] = "CollisionTrigger";
            Bump(fixCounts, "TriggerCollision→CollisionTrigger");
            name = "CollisionTrigger";
        }

        // FIX #3-6: Strip "On" prefix from Option (OnGrab→Grab, OnPlace→Place, OnTouch→Touch, OnTriggerEnter→Enter)
        var option = trigger["Option"]?.ToString();
        if (!string.IsNullOrEmpty(option) && option.StartsWith("On") && option.Length > 2)
        {
            var stripped = option.Substring(2);
            if (stripped == "TriggerEnter") stripped = "Enter";
            trigger["Option"] = stripped;
            Bump(fixCounts, $"On{stripped}→{stripped}");
        }

        // FIX #7: otherObject → targetCollisionGameObject (in Data field)
        var data = trigger["Data"]?.ToString();
        if (!string.IsNullOrEmpty(data) && data.Contains("\"otherObject\""))
        {
            trigger["Data"] = data.Replace("\"otherObject\"", "\"targetCollisionGameObject\"");
            Bump(fixCounts, "otherObject→targetCollisionGameObject");
        }

        // Allowlist check
        if (!AllowedTriggerNames.Contains(name))
        {
            errors.Add(
                $"❌ {loc}\n" +
                $"   Found:    Trigger.Name='{name}'\n" +
                $"   Expected: one of {string.Join(", ", AllowedTriggerNames.OrderBy(x => x))}\n" +
                $"   Reference: skeleton-guide.md \"Storyboard Action → JSON Action Translation Table\" (Trigger keywords section)\n" +
                $"   Fix: rewrite this trigger with the canonical Name from the table.");
        }
    }

    private static void Bump(Dictionary<string, int> counts, string key)
    {
        counts[key] = (counts.TryGetValue(key, out var v) ? v : 0) + 1;
    }

    // ── Task Execution ──────────────────────────────────────────────────────

    private enum TaskResult { Success, Skipped, Failed }

    private static TaskResult ExecuteTask(BatchTask task)
    {
        var tag = $"[VRseBatch:{task.type}]";
        switch (task.type)
        {
            case "create_container":      return DoCreateContainer(task, tag);
            case "duplicate":             return DoDuplicate(task, tag);
            case "setup_grabbable":       return DoSetupGrabbable(task, tag);
            case "setup_touchable":       return DoSetupTouchable(task, tag);
            case "create_placepoint":     return DoCreatePlacePoint(task, tag);
            case "create_spawn_point":    return DoCreateSpawnPoint(task, tag);
            case "sync_anchor":           return DoSyncAnchor(task, tag);
            case "clear_module_objects":  return DoClearModuleObjects(task, tag);
            case "add_goq":               return DoAddGOQ(task, tag);
            case "reparent":              return DoReparent(task, tag);
            case "rename":                return DoRename(task, tag);
            case "set_transform":         return DoSetTransform(task, tag);
            default:
                Debug.LogError($"{tag} Unknown task type: {task.type}");
                return TaskResult.Failed;
        }
    }

    // ── create_container ────────────────────────────────────────────────────

    private static TaskResult DoCreateContainer(BatchTask task, string tag)
    {
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        // Skip if already exists
        foreach (Transform child in parent.transform)
            if (child.name == task.name) { Debug.LogWarning($"{tag} '{task.name}' already exists — skipping"); return TaskResult.Skipped; }

        var go = new GameObject(task.name);
        Undo.RegisterCreatedObjectUndo(go, "Create " + task.name);
        Undo.SetTransformParent(go.transform, parent.transform, "Reparent " + task.name);
        Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(go);
        Debug.Log($"{tag} Created '{task.name}' under '{task.parent}' with GOQ");
        return TaskResult.Success;
    }

    // ── duplicate (from art scene, preserves world transform, adds GOQ) ─────

    private static TaskResult DoDuplicate(BatchTask task, string tag)
    {
        var source = FindByName(task.source, task.prefer_scene);
        if (source == null) { Debug.LogError($"{tag} Source '{task.source}' not found"); return TaskResult.Failed; }
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        if (!HasMesh(source)) { Debug.LogError($"{tag} Source '{task.source}' has no mesh content"); return TaskResult.Failed; }

        var srcPos = source.transform.position;
        var srcRot = source.transform.rotation;
        var srcScale = source.transform.localScale;

        var dup = Object.Instantiate(source);
        Undo.RegisterCreatedObjectUndo(dup, "Dup " + task.source);
        dup.name = task.name;
        Undo.SetTransformParent(dup.transform, parent.transform, "Reparent " + task.name);
        dup.transform.position = srcPos;
        dup.transform.rotation = srcRot;
        dup.transform.localScale = srcScale;

        if (dup.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>() == null)
            Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(dup);

        EnsureTriggerCollider(dup, tag);

        Debug.Log($"{tag} Duplicated '{task.source}' as '{task.name}' under '{task.parent}'");
        return TaskResult.Success;
    }

    // ── setup_grabbable (duplicate + convert) ───────────────────────────────

    private static TaskResult DoSetupGrabbable(BatchTask task, string tag)
    {
        var source = FindByName(task.source, task.prefer_scene);
        if (source == null) { Debug.LogError($"{tag} Source '{task.source}' not found"); return TaskResult.Failed; }
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        if (!HasMesh(source)) { Debug.LogError($"{tag} Source '{task.source}' has no mesh"); return TaskResult.Failed; }

        // Resolve transform: explicit anchor marker > source object position
        var anchor = !string.IsNullOrEmpty(task.anchor) ? FindByName(task.anchor) : null;
        var srcPos = anchor != null ? anchor.transform.position : source.transform.position;
        var srcRot = anchor != null ? anchor.transform.rotation : source.transform.rotation;
        var srcScale = source.transform.localScale; // scale always from source mesh

        var dup = Object.Instantiate(source);
        Undo.RegisterCreatedObjectUndo(dup, "Dup " + task.source);
        dup.name = task.name;
        Undo.SetTransformParent(dup.transform, parent.transform, "Reparent " + task.name);
        dup.transform.position = srcPos;
        dup.transform.rotation = Quaternion.identity; // reset before conversion
        dup.transform.localScale = srcScale;

        if (dup.GetComponent<VRseBuilder.Core.Interfaces.IGrabbableWrapper>() != null)
        {
            Debug.LogWarning($"{tag} '{task.name}' already has IGrabbableWrapper — skipping conversion");
            return TaskResult.Skipped;
        }

        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToNetworkMetaXRGrabbable(dup);

        // Post-conversion: find wrapper, apply art rotation, force enableOnStart=false
        var wrapper = FindByName(task.name);
        if (wrapper != null)
        {
            wrapper.transform.rotation = srcRot;
            SetEnableOnStartFalse(wrapper);
            TightenGrabbableCollider(wrapper, tag);
        }

        Debug.Log($"{tag} Grabbable '{task.name}' setup complete (anchor: {(anchor != null ? task.anchor : "<source>")})");
        return TaskResult.Success;
    }

    // ── setup_touchable (duplicate + convert) ───────────────────────────────

    private static TaskResult DoSetupTouchable(BatchTask task, string tag)
    {
        var source = FindByName(task.source, task.prefer_scene);
        if (source == null) { Debug.LogError($"{tag} Source '{task.source}' not found"); return TaskResult.Failed; }
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        if (!HasMesh(source)) { Debug.LogError($"{tag} Source '{task.source}' has no mesh"); return TaskResult.Failed; }

        // Resolve transform: explicit anchor marker > source object position
        var anchor = !string.IsNullOrEmpty(task.anchor) ? FindByName(task.anchor) : null;
        var srcPos = anchor != null ? anchor.transform.position : source.transform.position;
        var srcRot = anchor != null ? anchor.transform.rotation : source.transform.rotation;
        var srcScale = source.transform.localScale;

        var dup = Object.Instantiate(source);
        Undo.RegisterCreatedObjectUndo(dup, "Dup " + task.source);
        dup.name = task.name;
        Undo.SetTransformParent(dup.transform, parent.transform, "Reparent " + task.name);
        dup.transform.position = srcPos;
        dup.transform.rotation = srcRot;
        dup.transform.localScale = srcScale;

        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToTouchable(dup);

        // Post-convert reparent if converter relocated the object
        var converted = FindByName(task.name);
        if (converted != null && converted.transform.parent != parent.transform)
        {
            Undo.SetTransformParent(converted.transform, parent.transform, "Post-convert reparent " + task.name);
            converted.transform.position = srcPos;
            converted.transform.rotation = srcRot;
            converted.transform.localScale = srcScale;
        }

        EnsureTriggerCollider(converted ?? dup, tag);

        Debug.Log($"{tag} Touchable '{task.name}' setup complete");
        return TaskResult.Success;
    }

    // ── create_placepoint (all-in-one: placeholder → convert → finalize) ────

    private static TaskResult DoCreatePlacePoint(BatchTask task, string tag)
    {
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        // Resolve anchor: task.anchor overrides; otherwise look for <name>_PP convention
        GameObject anchor = null;
        if (!string.IsNullOrEmpty(task.anchor))
            anchor = FindByName(task.anchor);
        if (anchor == null)
            anchor = FindByName(task.name + "_PP"); // existing convention from SyncPPTransforms

        // Create placeholder at anchor position (world) or task.position (local) or default
        var ph = new GameObject("_BatchPH_" + task.name);
        Undo.RegisterCreatedObjectUndo(ph, "Create placeholder for " + task.name);
        Undo.SetTransformParent(ph.transform, parent.transform, "Reparent placeholder");
        if (anchor != null)
        {
            ph.transform.position = anchor.transform.position;
            ph.transform.rotation = anchor.transform.rotation;
        }
        else
        {
            ph.transform.localPosition = ParseVector3(task.position, new Vector3(0, 1, 1.5f));
        }

        // Select and convert
        Selection.activeGameObject = ph;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.CreateNetworkMetaXRPlacePoint();

        // Find the resulting NetworkPlacePoint and finalize
        var np = FindByName("NetworkPlacePoint");
        if (np == null)
        {
            Debug.LogError($"{tag} NetworkPlacePoint not found after conversion");
            return TaskResult.Failed;
        }

        Undo.RecordObject(np, "Rename to " + task.name);
        np.name = task.name;

        if (np.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>() == null)
            Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(np);

        // Ensure under correct parent
        if (np.transform.parent != parent.transform)
            Undo.SetTransformParent(np.transform, parent.transform, "Reparent " + task.name);

        // Apply anchor world transform post-conversion (overrides whatever the converter set)
        if (anchor != null)
        {
            np.transform.position = anchor.transform.position;
            np.transform.rotation = anchor.transform.rotation;
        }

        // Force enableOnStart=false so spawning is controlled by Story JSON
        SetEnableOnStartFalse(np);

        // Optional placement-mode override (used by spec interpreter to force-snap
        // grab-locked grabbables that cannot release onto the placepoint).
        var forcePlace = ParseNullableBool(task.force_place);
        var heldPlaceOnly = ParseNullableBool(task.held_place_only);
        if (forcePlace.HasValue || heldPlaceOnly.HasValue)
        {
            var ppWrapper = np.GetComponent<VRseBuilder.Platform.MetaXR.Wrappers.MetaXRPlacePointWrapper>();
            if (ppWrapper != null)
            {
                Undo.RecordObject(ppWrapper, "Configure placement mode for " + task.name);
                if (forcePlace.HasValue)    ppWrapper.ForcePlace    = forcePlace.Value;
                if (heldPlaceOnly.HasValue) ppWrapper.HeldPlaceOnly = heldPlaceOnly.Value;
                EditorUtility.SetDirty(ppWrapper);
                Debug.Log($"{tag} PlacePoint '{task.name}' placement mode set: forcePlace={ppWrapper.ForcePlace}, heldPlaceOnly={ppWrapper.HeldPlaceOnly}");
            }
            else
            {
                Debug.LogWarning($"{tag} PlacePoint '{task.name}' has no MetaXRPlacePointWrapper — placement-mode fields ignored.");
            }
        }

        // Clean up placeholder if it still exists
        var phCheck = FindByName("_BatchPH_" + task.name);
        if (phCheck != null) Undo.DestroyObjectImmediate(phCheck);

        Debug.Log($"{tag} PlacePoint '{task.name}' created under '{task.parent}' (anchor: {(anchor != null ? anchor.name : "<default>")})");
        return TaskResult.Success;
    }

    // ── add_goq ─────────────────────────────────────────────────────────────

    private static TaskResult DoAddGOQ(BatchTask task, string tag)
    {
        var go = FindByName(task.name, null, task.parent);
        if (go == null) { Debug.LogError($"{tag} '{task.name}' not found"); return TaskResult.Failed; }

        if (go.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>() != null)
        {
            Debug.LogWarning($"{tag} '{task.name}' already has GOQ — skipping");
            return TaskResult.Skipped;
        }

        Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(go);
        Debug.Log($"{tag} Added GOQ to '{task.name}'");
        return TaskResult.Success;
    }

    // ── reparent ────────────────────────────────────────────────────────────

    private static TaskResult DoReparent(BatchTask task, string tag)
    {
        var go = FindByName(task.name);
        if (go == null) { Debug.LogError($"{tag} '{task.name}' not found"); return TaskResult.Failed; }
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }

        if (go.transform.parent == parent.transform)
        {
            Debug.LogWarning($"{tag} '{task.name}' already under '{task.parent}' — skipping");
            return TaskResult.Skipped;
        }

        Undo.SetTransformParent(go.transform, parent.transform, "Reparent " + task.name);
        Debug.Log($"{tag} Reparented '{task.name}' to '{task.parent}'");
        return TaskResult.Success;
    }

    // ── rename ──────────────────────────────────────────────────────────────

    private static TaskResult DoRename(BatchTask task, string tag)
    {
        var go = FindByName(task.name);
        if (go == null) { Debug.LogError($"{tag} '{task.name}' not found"); return TaskResult.Failed; }

        if (string.IsNullOrEmpty(task.new_name))
        {
            Debug.LogError($"{tag} 'new_name' is required for rename");
            return TaskResult.Failed;
        }

        Undo.RecordObject(go, "Rename " + task.name);
        go.name = task.new_name;
        Debug.Log($"{tag} Renamed '{task.name}' to '{task.new_name}'");
        return TaskResult.Success;
    }

    // ── set_transform ───────────────────────────────────────────────────────

    private static TaskResult DoSetTransform(BatchTask task, string tag)
    {
        var go = FindByName(task.name);
        if (go == null) { Debug.LogError($"{tag} '{task.name}' not found"); return TaskResult.Failed; }

        Undo.RecordObject(go.transform, "Set transform " + task.name);

        if (!string.IsNullOrEmpty(task.position))
        {
            var pos = ParseVector3(task.position, go.transform.localPosition);
            if (task.world_space) go.transform.position = pos;
            else go.transform.localPosition = pos;
        }
        if (!string.IsNullOrEmpty(task.rotation))
        {
            var rot = ParseVector3(task.rotation, go.transform.localEulerAngles);
            if (task.world_space) go.transform.eulerAngles = rot;
            else go.transform.localEulerAngles = rot;
        }
        if (!string.IsNullOrEmpty(task.scale))
        {
            go.transform.localScale = ParseVector3(task.scale, go.transform.localScale);
        }

        Debug.Log($"{tag} Transform set for '{task.name}'");
        return TaskResult.Success;
    }

    // ── create_spawn_point (with marker → name-prefix → fail resolution) ────

    private static TaskResult DoCreateSpawnPoint(BatchTask task, string tag)
    {
        if (string.IsNullOrEmpty(task.parent)) { Debug.LogError($"{tag} Missing 'parent' (spawn-point root container name)"); return TaskResult.Failed; }

        // Find or create the spawn-points root
        var root = FindByName(task.parent);
        if (root == null)
        {
            root = new GameObject(task.parent);
            Undo.RegisterCreatedObjectUndo(root, "Create " + task.parent);
            UnityEditor.SceneManagement.EditorSceneManager.MoveGameObjectToScene(
                root, UnityEditor.SceneManagement.EditorSceneManager.GetActiveScene());
            Debug.Log($"{tag} Created spawn-point root '{task.parent}'");
        }

        // Skip if already exists
        foreach (Transform child in root.transform)
            if (child.name == task.name) { Debug.LogWarning($"{tag} '{task.name}' already exists — skipping"); return TaskResult.Skipped; }

        // Resolve position: 1) explicit anchor, 2) art-scene marker matching task.name, 3) name-prefix match (strip _SP)
        Vector3 pos = Vector3.zero;
        Quaternion rot = Quaternion.identity;
        string resolvedVia = "default";

        GameObject marker = null;
        if (!string.IsNullOrEmpty(task.anchor)) marker = FindByName(task.anchor);
        if (marker == null) marker = FindByName(task.name); // marker may share the SP name itself

        if (marker != null && marker.scene != root.scene) // only use marker if it's NOT the just-created root
        {
            pos = marker.transform.position;
            rot = marker.transform.rotation;
            resolvedVia = "marker:" + marker.name;
        }
        else if (task.name.EndsWith("_SP"))
        {
            // Name-prefix fallback: ControlPanel_SP → look for ControlPanel
            var prefixName = task.name.Substring(0, task.name.Length - 3);
            var prefixObj = FindByName(prefixName);
            if (prefixObj != null)
            {
                pos = prefixObj.transform.position;
                rot = prefixObj.transform.rotation;
                resolvedVia = "name-prefix:" + prefixName;
            }
            else
            {
                Debug.LogError($"{tag} Cannot resolve position for spawn point '{task.name}': no marker named '{task.name}' or '{task.anchor}', and no name-prefix match for '{prefixName}'. Add an art-scene marker.");
                return TaskResult.Failed;
            }
        }
        else if (!string.IsNullOrEmpty(task.position))
        {
            // Explicit position fallback
            pos = ParseVector3(task.position, Vector3.zero);
            resolvedVia = "explicit:" + task.position;
        }
        else
        {
            Debug.LogError($"{tag} Cannot resolve position for spawn point '{task.name}': no marker, no name-prefix match, no explicit position. Add an art-scene marker named '{task.name}'.");
            return TaskResult.Failed;
        }

        var sp = new GameObject(task.name);
        Undo.RegisterCreatedObjectUndo(sp, "Create " + task.name);
        Undo.SetTransformParent(sp.transform, root.transform, "Reparent " + task.name);
        sp.transform.position = pos;
        sp.transform.rotation = rot;
        Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(sp);
        Debug.Log($"{tag} SpawnPoint '{task.name}' created at {pos} (via {resolvedVia}) with GameObjectQuery");
        return TaskResult.Success;
    }

    // ── sync_anchor (post-creation transform sync from art-scene marker) ─────

    private static TaskResult DoSyncAnchor(BatchTask task, string tag)
    {
        var target = FindByName(task.name);
        if (target == null) { Debug.LogError($"{tag} Target '{task.name}' not found"); return TaskResult.Failed; }

        var anchorName = !string.IsNullOrEmpty(task.anchor) ? task.anchor : task.name + "_anchor";
        var anchor = FindByName(anchorName);
        if (anchor == null)
        {
            Debug.LogWarning($"{tag} Anchor '{anchorName}' not found — skipping sync");
            return TaskResult.Skipped;
        }

        Undo.RecordObject(target.transform, "Sync anchor " + task.name);
        target.transform.position = anchor.transform.position;
        target.transform.rotation = anchor.transform.rotation;
        Debug.Log($"{tag} Synced '{task.name}' to anchor '{anchorName}' at {anchor.transform.position}");
        return TaskResult.Success;
    }

    // ── clear_module_objects (cold-start dev-scene reset) ────────────────────
    // Wipes module-built objects from the four standard `containerPaths` defined in BuildConfig.json,
    // plus any spawn-points root matching `<spawnPointsRoot>` from BuildConfig. Preserves system objects
    // (anything OUTSIDE the configured containers) — never touches `#h2 Vrse System`, `#h2 Default Query objects`, etc.
    // Used as the first task in `batch_tasks.json` for fresh builds. Skipped when `story_json_mode: append`.

    private static TaskResult DoClearModuleObjects(BatchTask task, string tag)
    {
        var paths = ReadContainerPathsFromBuildConfig();
        if (paths == null || paths.Count == 0)
        {
            Debug.LogWarning($"{tag} No container paths found in BuildConfig.json — skipping (no-op)");
            return TaskResult.Skipped;
        }

        int cleared = 0, kept = 0;
        foreach (var path in paths)
        {
            if (string.IsNullOrEmpty(path)) continue;
            var container = FindByName(path); // uses new full-path support
            if (container == null) { Debug.LogWarning($"{tag} Container not found: '{path}'"); continue; }

            // Snapshot children — modifying during iteration is unsafe
            var childSnapshot = new List<GameObject>();
            foreach (Transform child in container.transform) childSnapshot.Add(child.gameObject);

            foreach (var child in childSnapshot)
            {
                // Preserve any sub-container starting with `#h` (chapter sub-containers, group nodes)
                if (child.name.StartsWith("#h")) { kept++; continue; }
                Undo.DestroyObjectImmediate(child);
                cleared++;
            }
        }

        // Also clear the spawn-points root if present (e.g., "BGS Spawn Points")
        var spawnRoot = ReadSpawnPointsRootFromBuildConfig();
        if (!string.IsNullOrEmpty(spawnRoot))
        {
            var root = FindByName(spawnRoot);
            if (root != null)
            {
                var spChildren = new List<GameObject>();
                foreach (Transform child in root.transform) spChildren.Add(child.gameObject);
                foreach (var child in spChildren)
                {
                    Undo.DestroyObjectImmediate(child);
                    cleared++;
                }
            }
        }

        Debug.Log($"{tag} Cleared {cleared} module objects (preserved {kept} sub-containers, system objects untouched)");
        return TaskResult.Success;
    }

    // ── enableOnStart helper ─────────────────────────────────────────────────
    // Sets the `enableOnStart` field to false on any MonoBehaviour that has it.
    // Targets MetaXRGrabbableWrapper, MetaXRPlacePointWrapper, etc. without coupling
    // to specific types. Idempotent and safe — components without the field are skipped.

    private static void SetEnableOnStartFalse(GameObject go)
    {
        if (go == null) return;
        foreach (var component in go.GetComponents<MonoBehaviour>())
        {
            if (component == null) continue;
            var so = new SerializedObject(component);
            var prop = so.FindProperty("enableOnStart");
            if (prop != null && prop.propertyType == SerializedPropertyType.Boolean && prop.boolValue)
            {
                prop.boolValue = false;
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /// <summary>
    /// Find a GameObject by name. Optionally prefer a specific scene.
    /// If parentHint is provided, prefer a direct child of that parent.
    /// </summary>
    private static GameObject FindByName(string name, string preferScene = null, string parentHint = null)
    {
        if (string.IsNullOrEmpty(name)) return null;

        // Full-path resolution: when input contains '/', walk the hierarchy by segments.
        // Disambiguates names that exist under multiple parents (e.g., "#h4 Chapter 1" lives under Grabbable, Touchable, Placepoint).
        if (name.Contains("/"))
        {
            var resolved = FindByPath(name);
            if (resolved != null) return resolved;
            // If full-path lookup fails, fall through to last-segment name match as fallback.
            var lastSegment = name.Substring(name.LastIndexOf('/') + 1);
            if (string.IsNullOrEmpty(lastSegment)) return null;
            name = lastSegment;
        }

        var all = Object.FindObjectsOfType<GameObject>(true);
        GameObject preferred = null, fallback = null;

        foreach (var go in all)
        {
            if (go.name != name) continue;

            // If parentHint specified, prefer direct child match
            if (!string.IsNullOrEmpty(parentHint) && go.transform.parent != null && go.transform.parent.name == parentHint)
                return go;

            // If preferScene specified, prefer that scene
            if (!string.IsNullOrEmpty(preferScene) && go.scene.name == preferScene && preferred == null)
                preferred = go;
            else if (fallback == null)
                fallback = go;
        }

        return preferred ?? fallback;
    }

    /// <summary>
    /// Walk a "/"-separated path against the active scene hierarchy.
    /// Accepts leading "/" (absolute) or no leading slash (rooted at scene roots).
    /// Returns the GameObject at the end of the path, or null if any segment is missing.
    /// </summary>
    private static GameObject FindByPath(string path)
    {
        if (string.IsNullOrEmpty(path)) return null;
        var segments = path.TrimStart('/').Split('/');
        if (segments.Length == 0) return null;

        // Find the root segment by scanning all root GOs across all loaded scenes.
        Transform current = null;
        var all = Object.FindObjectsOfType<GameObject>(true);
        foreach (var go in all)
        {
            if (go.transform.parent == null && go.name == segments[0])
            {
                current = go.transform;
                break;
            }
        }
        if (current == null) return null;

        for (int i = 1; i < segments.Length; i++)
        {
            // Transform.Find handles direct children only — exactly what we want for path semantics.
            var next = current.Find(segments[i]);
            if (next == null) return null;
            current = next;
        }
        return current.gameObject;
    }

    private static bool HasMesh(GameObject go)
    {
        return go.GetComponentInChildren<MeshFilter>(true) != null
            || go.GetComponentInChildren<SkinnedMeshRenderer>(true) != null
            || go.GetComponentInChildren<LODGroup>(true) != null;
    }

    /// <summary>
    /// Consolidates a converted grabbable into a single mesh-tight BoxCollider on the wrapper.
    ///
    /// After Meta XR conversion, the wrapper inherits a default-sized BoxCollider from the prefab
    /// AND the converter adds a convex MeshCollider on the inner mesh holder — two colliders, one
    /// loose and one nested. This helper:
    ///   1. Computes the wrapper-local AABB of the mesh by transforming the 8 corners of
    ///      mesh.bounds through (mesh-local → world → wrapper-local). Robust to any wrapper
    ///      rotation, mesh-container offsets, or non-identity scales on the mesh holder.
    ///   2. Destroys every Collider in the descendant hierarchy (excluding the wrapper itself).
    ///   3. Keeps one BoxCollider on the wrapper (preserving the prefab's component if present),
    ///      destroys any other Collider components on the wrapper, and configures the kept/added
    ///      BoxCollider with the mesh-tight center+size and isTrigger=false.
    ///
    /// Final state: exactly one Collider per grabbable, on the wrapper, matching the visible
    /// silhouette in wrapper-local space.
    /// </summary>
    private static void TightenGrabbableCollider(GameObject wrapper, string tag)
    {
        if (wrapper == null) return;

        // 1. Locate the mesh and its holder anywhere in the descendant hierarchy.
        Mesh mesh = null;
        GameObject meshHolder = null;
        var mf = wrapper.GetComponentInChildren<MeshFilter>(true);
        if (mf != null && mf.sharedMesh != null) { mesh = mf.sharedMesh; meshHolder = mf.gameObject; }
        else
        {
            var smr = wrapper.GetComponentInChildren<SkinnedMeshRenderer>(true);
            if (smr != null && smr.sharedMesh != null) { mesh = smr.sharedMesh; meshHolder = smr.gameObject; }
        }
        if (mesh == null || meshHolder == null)
        {
            Debug.LogWarning($"{tag} TightenGrabbableCollider: '{wrapper.name}' has no resolvable mesh; leaving colliders untouched.");
            return;
        }

        // 2. Compute wrapper-local AABB by transforming mesh.bounds 8 corners.
        var b = mesh.bounds;
        var corners = new[]
        {
            new Vector3(b.min.x, b.min.y, b.min.z),
            new Vector3(b.max.x, b.min.y, b.min.z),
            new Vector3(b.min.x, b.max.y, b.min.z),
            new Vector3(b.max.x, b.max.y, b.min.z),
            new Vector3(b.min.x, b.min.y, b.max.z),
            new Vector3(b.max.x, b.min.y, b.max.z),
            new Vector3(b.min.x, b.max.y, b.max.z),
            new Vector3(b.max.x, b.max.y, b.max.z),
        };
        var min = new Vector3(float.PositiveInfinity, float.PositiveInfinity, float.PositiveInfinity);
        var max = new Vector3(float.NegativeInfinity, float.NegativeInfinity, float.NegativeInfinity);
        foreach (var c in corners)
        {
            var world = meshHolder.transform.TransformPoint(c);
            var local = wrapper.transform.InverseTransformPoint(world);
            min = Vector3.Min(min, local);
            max = Vector3.Max(max, local);
        }
        var newCenter = (min + max) * 0.5f;
        var newSize = max - min;

        // 3. Destroy every Collider on descendants (excluding the wrapper itself).
        var allColliders = wrapper.GetComponentsInChildren<Collider>(true);
        int destroyedDescendants = 0;
        foreach (var col in allColliders)
        {
            if (col == null || col.gameObject == wrapper) continue;
            Undo.DestroyObjectImmediate(col);
            destroyedDescendants++;
        }

        // 4. On the wrapper: keep the first BoxCollider, destroy the rest, add one if none exist.
        BoxCollider keepBox = null;
        var wrapperColliders = wrapper.GetComponents<Collider>();
        foreach (var col in wrapperColliders)
        {
            if (col is BoxCollider bcExisting && keepBox == null)
                keepBox = bcExisting;
            else
                Undo.DestroyObjectImmediate(col);
        }
        if (keepBox == null)
            keepBox = Undo.AddComponent<BoxCollider>(wrapper);

        // 5. Configure the surviving BoxCollider with mesh-tight values.
        Undo.RecordObject(keepBox, "Tighten grabbable collider");
        keepBox.center = newCenter;
        keepBox.size = newSize;
        keepBox.isTrigger = false;

        Debug.Log($"{tag} Consolidated grabbable '{wrapper.name}' to single wrapper BoxCollider (size: {newSize}, center: {newCenter}; destroyed {destroyedDescendants} descendant collider(s))");
    }

    /// <summary>
    /// Ensures the GameObject (or its mesh-bearing descendant) has a Collider with isTrigger=true,
    /// sized from the mesh's local bounds. No-op if any Collider already exists in the hierarchy —
    /// existing collider geometry/trigger state is respected.
    ///
    /// Why: HandTouchTrigger, CollisionTrigger, and PlacePointTrigger all require a trigger Collider
    /// on the queried object to fire. Art-scene source meshes are inconsistent — some have colliders,
    /// some don't, and Object.Instantiate carries over only what was there. Without this guard,
    /// `duplicate`-task simples used as CollisionTrigger targets silently fail at runtime.
    /// </summary>
    private static bool EnsureTriggerCollider(GameObject root, string tag)
    {
        if (root == null) return false;
        if (root.GetComponentInChildren<Collider>(true) != null) return true;

        Mesh mesh = null;
        GameObject meshHolder = null;
        var mf = root.GetComponentInChildren<MeshFilter>(true);
        if (mf != null && mf.sharedMesh != null) { mesh = mf.sharedMesh; meshHolder = mf.gameObject; }
        else
        {
            var smr = root.GetComponentInChildren<SkinnedMeshRenderer>(true);
            if (smr != null && smr.sharedMesh != null) { mesh = smr.sharedMesh; meshHolder = smr.gameObject; }
        }
        if (mesh == null || meshHolder == null)
        {
            Debug.LogWarning($"{tag} EnsureTriggerCollider: '{root.name}' has no mesh — cannot size collider. CollisionTrigger / HandTouchTrigger / PlacePointTrigger on this object will NOT fire at runtime.");
            return false;
        }

        var b = mesh.bounds;
        var bc = Undo.AddComponent<BoxCollider>(meshHolder);
        bc.center = b.center;
        bc.size = b.size;
        bc.isTrigger = true;
        Debug.Log($"{tag} Added trigger BoxCollider to '{meshHolder.name}' (size: {bc.size}, center: {bc.center})");
        return true;
    }

    /// <summary>
    /// Read the four container paths (grabbable, touchable, placepoint, props) from
    /// `Assets/Editor/BuildConfig.json`'s `containerPaths` block. Returns empty list
    /// on missing config — caller handles that as a "skip" outcome.
    /// </summary>
    private static List<string> ReadContainerPathsFromBuildConfig()
    {
        var result = new List<string>();
        const string path = "Assets/Editor/BuildConfig.json";
        if (!File.Exists(path)) return result;
        var json = File.ReadAllText(path);

        // Extract the containerPaths sub-object via Regex (avoids pulling in JsonUtility schema).
        // Pattern matches: "containerPaths": { ... }  (non-greedy across newlines)
        var blockMatch = System.Text.RegularExpressions.Regex.Match(
            json, "\"containerPaths\"\\s*:\\s*\\{([^}]*)\\}",
            System.Text.RegularExpressions.RegexOptions.Singleline);
        if (!blockMatch.Success) return result;

        var block = blockMatch.Groups[1].Value;
        foreach (var key in new[] { "grabbable", "touchable", "placepoint", "props" })
        {
            var keyMatch = System.Text.RegularExpressions.Regex.Match(
                block, $"\"{key}\"\\s*:\\s*\"([^\"\\\\]*(?:\\\\.[^\"\\\\]*)*)\"");
            if (keyMatch.Success)
                result.Add(keyMatch.Groups[1].Value.Replace("\\\"", "\""));
        }
        return result;
    }

    /// <summary>
    /// Read `containerPaths.spawnPointsRoot` from BuildConfig.json. Returns null if missing.
    /// </summary>
    private static string ReadSpawnPointsRootFromBuildConfig()
    {
        const string path = "Assets/Editor/BuildConfig.json";
        if (!File.Exists(path)) return null;
        var json = File.ReadAllText(path);
        var match = System.Text.RegularExpressions.Regex.Match(
            json, "\"spawnPointsRoot\"\\s*:\\s*\"([^\"\\\\]*(?:\\\\.[^\"\\\\]*)*)\"");
        return match.Success ? match.Groups[1].Value.Replace("\\\"", "\"") : null;
    }

    /// <summary>
    /// Parse "x,y,z" string to Vector3. Returns fallback on parse failure.
    /// </summary>
    private static Vector3 ParseVector3(string csv, Vector3 fallback)
    {
        if (string.IsNullOrEmpty(csv)) return fallback;
        var parts = csv.Split(',');
        if (parts.Length != 3) return fallback;
        if (float.TryParse(parts[0].Trim(), out float x) &&
            float.TryParse(parts[1].Trim(), out float y) &&
            float.TryParse(parts[2].Trim(), out float z))
            return new Vector3(x, y, z);
        return fallback;
    }

    /// <summary>
    /// Parse a string to a nullable bool. Empty/null = unset (returns null);
    /// "true"/"false" (case-insensitive) = explicit value. Used for opt-in
    /// task fields where missing must preserve component defaults.
    /// </summary>
    private static bool? ParseNullableBool(string s)
    {
        if (string.IsNullOrEmpty(s)) return null;
        return bool.TryParse(s, out var v) ? v : (bool?)null;
    }

    // ── JSON Data Structures ────────────────────────────────────────────────

    [System.Serializable]
    public class BatchTaskList
    {
        public BatchTask[] tasks;
    }

    [System.Serializable]
    public class BatchTask
    {
        public string type;           // create_container, duplicate, setup_grabbable, etc.
        public string name;           // target/output object name
        public string source;         // source object name (for duplicate/setup_*)
        public string parent;         // parent object name
        public string new_name;       // for rename
        public string prefer_scene;   // prefer source from this scene (e.g. "LotoOperations")
        public string position;       // "x,y,z"
        public string rotation;       // "x,y,z" (euler)
        public string scale;          // "x,y,z"
        public bool world_space;      // if true, position/rotation are world space
        public string anchor;         // optional marker name in art scene; if set, overrides source position+rotation

        // create_placepoint: placement-mode overrides for MetaXRPlacePointWrapper.
        // Empty string = leave wrapper default (forcePlace=false, heldPlaceOnly=true).
        // "true"/"false" = explicit override. Used by spec interpreter to auto-configure
        // placepoints whose target grabbable is GrabLock-ed anywhere in the storyboard.
        public string force_place;
        public string held_place_only;
    }
}
