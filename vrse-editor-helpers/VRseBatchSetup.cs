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
///   create_container          — empty GO with GameObjectQuery under a parent
///   duplicate                 — clone from art scene (preserves world transform, adds GOQ)
///   setup_grabbable           — duplicate + convert to NetworkMetaXRGrabbable
///   setup_touchable           — duplicate + convert to MetaXRTouchable
///   create_placepoint         — create placeholder, convert, finalize (all-in-one).
///                               Marker-driven: resolves `<name>_PP` art marker → name-prefix
///                               match → task.position fallback. Optional fields:
///                               force_place, held_place_only ("true"/"false"/unset)
///                               override MetaXRPlacePointWrapper defaults; used to make
///                               grab-locked grabbables auto-snap.
///   create_placepoint_spatial — placepoint WITHOUT a marker, position inferred from scene geometry.
///                               Required: `allows` (grabbable name for collider sizing) plus
///                               exactly one of:
///                                 `on: SurfaceName`     — sits ON TOP of the named surface
///                                                          (raycast grid finds the true mesh top)
///                                 `inside: ContainerName` — sits INSIDE the named container's
///                                                            interior (lower 25% of bounds Y,
///                                                            tall collider catches falling items)
///                               Use this when no `_PP` marker exists. Example:
///                                 { "type": "create_placepoint_spatial", "name": "PP_Gloves",
///                                   "parent": "QueryObjects/.../h3 Placepoint",
///                                   "inside": "Sink_Steel", "allows": "PPE_Gloves" }
///   create_spawn_point        — empty GO under spawn-points root, marker-driven.
///                               Resolution: explicit `anchor` → marker matching `name` →
///                               name-prefix match → fail.
///   create_teleport_target    — spawn point WITHOUT a marker, position inferred from scene geometry.
///                               Required: `near` (CSV of interactable names — the SP lands in
///                               an open spot near these targets, on the floor, facing them).
///                               Optional: `facing: "away"` flips rotation 180°. Use when no
///                               `_SP` art marker exists.
///   add_goq                   — add GameObjectQuery to existing object
///   reparent                  — move existing object under a new parent
///   rename                    — rename existing object
///   set_transform             — set world/local position, rotation, scale
///
/// Note: the spatial tasks (create_placepoint_spatial, create_teleport_target) require the
/// art scene to be loaded additively so their target objects are visible to FindByName.
/// Use the `VRseTemp/Scene/Load Art Scene Additive` menu item before running the batch.
/// MCP's `find_gameobjects` does NOT see additive scenes — but the algorithm's C# FindByName does.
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
                case "create_placepoint_spatial":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    if (string.IsNullOrEmpty(t.on) && string.IsNullOrEmpty(t.inside))
                    { Debug.LogError($"{tag} Missing both 'on' and 'inside' — one is required (use 'on' for top-of-surface, 'inside' for interior of container)"); issues++; }
                    if (!string.IsNullOrEmpty(t.on) && !string.IsNullOrEmpty(t.inside))
                    { Debug.LogError($"{tag} Both 'on' and 'inside' set — pick one (mutually exclusive)"); issues++; }
                    if (string.IsNullOrEmpty(t.allows)) { Debug.LogError($"{tag} Missing 'allows' (CSV of allowed grabbable names — first is used for collider sizing)"); issues++; }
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
                case "create_teleport_target":
                    if (string.IsNullOrEmpty(t.name)) { Debug.LogError($"{tag} Missing 'name'"); issues++; }
                    if (string.IsNullOrEmpty(t.parent)) { Debug.LogError($"{tag} Missing 'parent'"); issues++; }
                    if (string.IsNullOrEmpty(t.near)) { Debug.LogError($"{tag} Missing 'near' (CSV of interactable names — required for spatial inference)"); issues++; }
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

    // ── Teleport Reachability Validator (Step 6.6 gate) ─────────────────────────
    //
    // For every `create_teleport_target` task in batch_tasks.json, verify the resulting
    // spawn point lets the player actually reach each of its `near` interactables:
    //   - REACH:    distance from spawn point to ClosestPoint on each target's bounds ≤ TT_DistanceMax
    //   - LINE-OF-SIGHT: raycast from head-height at the spawn point to the target center —
    //                    first hit must be the target itself or a descendant (no obstacles)
    //
    // Writes a per-target report to console + `Assets/Editor/teleport_validation_result.json`.
    // Logs Debug.LogError on any failure so the orchestrator (build-manager.ts) can detect
    // the HALT via console scraping, matching how ValidateStoryJSON signals failure today.

    [MenuItem("VRseBatch/Validate Teleport Reachability")]
    public static void ValidateTeleportReachability()
    {
        var fullPath = Path.Combine(Application.dataPath, "..", TaskFilePath);
        if (!File.Exists(fullPath))
        {
            Debug.LogError($"[VRseBatch:ValidateTeleportReachability] Task file not found: {TaskFilePath}");
            return;
        }

        BatchTaskList batch;
        try { batch = JsonUtility.FromJson<BatchTaskList>(File.ReadAllText(fullPath)); }
        catch (System.Exception e)
        {
            Debug.LogError($"[VRseBatch:ValidateTeleportReachability] batch_tasks.json parse error: {e.Message}");
            return;
        }
        if (batch == null || batch.tasks == null)
        {
            Debug.LogError("[VRseBatch:ValidateTeleportReachability] No tasks in batch_tasks.json");
            return;
        }

        var teleportTasks = batch.tasks.Where(t => t.type == "create_teleport_target").ToList();
        if (teleportTasks.Count == 0)
        {
            Debug.Log("[VRseBatch:ValidateTeleportReachability] No create_teleport_target tasks — nothing to validate (legacy marker-based spawn points are trusted as-is).");
            return;
        }

        int totalChecks = 0, totalFailed = 0;
        var reportLines = new List<string>();
        var perSpawnDetails = new JArray();

        List<MeshCollider> tempColliders = null;
        try
        {
            tempColliders = AddTempCollidersLocal();

            foreach (var task in teleportTasks)
            {
                var sp = FindByName(task.name);
                if (sp == null)
                {
                    reportLines.Add($"❌ {task.name} — spawn point GameObject not in scene (create_teleport_target task may have failed or been skipped)");
                    totalFailed++;
                    perSpawnDetails.Add(new JObject { ["name"] = task.name, ["found"] = false });
                    continue;
                }
                if (string.IsNullOrEmpty(task.near))
                {
                    reportLines.Add($"⚠️ {task.name} — no `near` field; skipping (validator only checks spatial-inference SPs)");
                    perSpawnDetails.Add(new JObject { ["name"] = task.name, ["skipped"] = true });
                    continue;
                }

                var nearNames = task.near.Split(',').Select(s => s.Trim()).Where(s => !string.IsNullOrEmpty(s)).ToArray();
                Vector3 spPos = sp.transform.position;
                Vector3 head = spPos + Vector3.up * TT_HeadHeight;

                bool anyFailed = false;
                var checksJson = new JArray();
                var checkLines = new List<string>();

                foreach (var n in nearNames)
                {
                    totalChecks++;
                    var go = FindByName(n);
                    if (go == null)
                    {
                        checkLines.Add($"    ❌ {n}: not found in scene");
                        checksJson.Add(new JObject { ["target"] = n, ["ok"] = false, ["reason"] = "target not found" });
                        anyFailed = true;
                        totalFailed++;
                        continue;
                    }
                    if (!TryGetWorldBoundsLocal(go, out Bounds b))
                    {
                        checkLines.Add($"    ❌ {n}: no bounds (no renderer or collider)");
                        checksJson.Add(new JObject { ["target"] = n, ["ok"] = false, ["reason"] = "no bounds" });
                        anyFailed = true;
                        totalFailed++;
                        continue;
                    }

                    // Reach: distance from SP to the nearest point on the target's bounds.
                    Vector3 nearest = b.ClosestPoint(spPos);
                    float reachDist = Vector3.Distance(spPos, nearest);
                    bool reachOk = reachDist <= TT_DistanceMax;

                    // LoS: head → bounds.center; first hit must be target or descendant.
                    bool losOk = true;
                    string losBlocker = null;
                    Vector3 toCenter = b.center - head;
                    float toCenterDist = toCenter.magnitude;
                    if (toCenterDist > 0.05f)
                    {
                        if (Physics.Raycast(head, toCenter / toCenterDist, out RaycastHit losHit, toCenterDist + 0.5f))
                        {
                            if (losHit.collider.gameObject != go &&
                                !losHit.collider.transform.IsChildOf(go.transform))
                            {
                                losOk = false;
                                losBlocker = losHit.collider.gameObject.name;
                            }
                        }
                    }

                    if (reachOk && losOk)
                    {
                        checkLines.Add($"    ✅ {n}: reach {reachDist:F2}m, LoS clear");
                        checksJson.Add(new JObject
                        {
                            ["target"] = n, ["ok"] = true,
                            ["reachDistance"] = (double)reachDist
                        });
                    }
                    else
                    {
                        var reasons = new List<string>();
                        if (!reachOk) reasons.Add($"out of reach ({reachDist:F2}m > {TT_DistanceMax}m)");
                        if (!losOk)   reasons.Add($"LoS blocked by {losBlocker}");
                        var reason = string.Join("; ", reasons);
                        checkLines.Add($"    ❌ {n}: {reason}");
                        checksJson.Add(new JObject
                        {
                            ["target"] = n, ["ok"] = false,
                            ["reachDistance"] = (double)reachDist,
                            ["reachOk"] = reachOk,
                            ["losOk"] = losOk,
                            ["blockedBy"] = losBlocker,
                            ["reason"] = reason
                        });
                        anyFailed = true;
                        totalFailed++;
                    }
                }

                var spStatus = anyFailed ? "❌" : "✅";
                reportLines.Add($"{spStatus} {task.name} → {string.Join(", ", nearNames)}");
                reportLines.AddRange(checkLines);

                perSpawnDetails.Add(new JObject
                {
                    ["name"] = task.name,
                    ["position"] = $"{spPos.x:F2},{spPos.y:F2},{spPos.z:F2}",
                    ["rotationY"] = (double)sp.transform.eulerAngles.y,
                    ["ok"] = !anyFailed,
                    ["checks"] = checksJson
                });
            }
        }
        finally
        {
            if (tempColliders != null) RemoveTempCollidersLocal(tempColliders);
        }

        foreach (var line in reportLines) Debug.Log($"[VRseBatch:ValidateTeleportReachability] {line}");

        int passed = totalChecks - totalFailed;
        var summary = new JObject
        {
            ["ok"] = passed,
            ["failed"] = totalFailed,
            ["total"] = totalChecks
        };
        var resultJson = new JObject
        {
            ["summary"] = summary,
            ["halt"] = totalFailed > 0,
            ["spawnPoints"] = perSpawnDetails
        };
        var resultPath = Path.Combine(Application.dataPath, "..", "Assets/Editor/teleport_validation_result.json");
        File.WriteAllText(resultPath, resultJson.ToString(Formatting.Indented));

        if (totalFailed > 0)
        {
            Debug.LogError($"[VRseBatch:ValidateTeleportReachability] HALT — {totalFailed}/{totalChecks} reach/LoS check(s) failed. Fix before declaring first playable. See Assets/Editor/teleport_validation_result.json for the structured report.");
        }
        else
        {
            Debug.Log($"[VRseBatch:ValidateTeleportReachability] ✅ All {passed}/{totalChecks} reach/LoS checks passed.");
        }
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
            case "create_placepoint_spatial": return DoCreatePlacePointSpatial(task, tag);
            case "create_spawn_point":    return DoCreateSpawnPoint(task, tag);
            case "create_teleport_target": return DoCreateTeleportTarget(task, tag);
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
        ForceActivateMeshHierarchy(dup); // art source may be disabled (self/parent) — never inherit that into the dev scene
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
        ForceActivateMeshHierarchy(dup); // art source may be disabled (self/parent) — never inherit that into the dev scene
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
        ForceActivateMeshHierarchy(dup); // art source may be disabled (self/parent) — never inherit that into the dev scene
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

        // Size the trigger collider from the allowed grabbable's bounds — parity with
        // DoCreatePlacePointSpatial. The MetaXR converter emits a default (0.2,0.2,0.2)
        // BoxCollider; without this step the marker-based placepoint's trigger never matches
        // the object it accepts. Opt-in via the task's `allows` field (CSV; first entry sizes).
        // No `allows` → collider left at the converter default (backward-compatible).
        string sizingGrabbable = string.IsNullOrEmpty(task.allows)
            ? null
            : task.allows.Split(',').Select(s => s.Trim()).FirstOrDefault(s => !string.IsNullOrEmpty(s));
        if (!string.IsNullOrEmpty(sizingGrabbable))
        {
            var box = np.GetComponent<BoxCollider>() ?? np.GetComponentInChildren<BoxCollider>(true);
            if (box == null)
            {
                Debug.LogWarning($"{tag} PlacePoint '{task.name}' — no BoxCollider after conversion; collider sizing skipped.");
            }
            else if (TryComputeAllowsColliderSize(sizingGrabbable, out Vector3 ppSize))
            {
                Undo.RecordObject(box, "Resize collider for " + task.name);
                box.center = Vector3.zero;
                box.size = ppSize;
                box.isTrigger = true;
                EditorUtility.SetDirty(box);
                Debug.Log($"{tag} PlacePoint '{task.name}' collider sized from '{sizingGrabbable}' bounds × {TT_PP_MarginScale}: {ppSize}");
            }
            else
            {
                Debug.LogWarning($"{tag} PlacePoint '{task.name}' — could not resolve bounds for allows='{sizingGrabbable}'; collider left at converter default.");
            }
        }
        else
        {
            Debug.Log($"{tag} PlacePoint '{task.name}' has no 'allows' field — collider left at converter default (add 'allows' to size the trigger).");
        }

        // Clean up placeholder if it still exists
        var phCheck = FindByName("_BatchPH_" + task.name);
        if (phCheck != null) Undo.DestroyObjectImmediate(phCheck);

        Debug.Log($"{tag} PlacePoint '{task.name}' created under '{task.parent}' (anchor: {(anchor != null ? anchor.name : "<default>")})");
        return TaskResult.Success;
    }

    // Compute a placepoint trigger-collider size from an allowed grabbable's world bounds,
    // mirroring the "on top" sizing in DoCreatePlacePointSpatial: bounds × TT_PP_MarginScale,
    // clamped per-axis to [TT_PP_SizeMin, TT_PP_SizeMax]. Returns false (size untouched) if the
    // grabbable can't be found or has no measurable renderer/collider bounds.
    private static bool TryComputeAllowsColliderSize(string grabbableName, out Vector3 size)
    {
        size = new Vector3(0.2f, 0.2f, 0.2f);
        if (string.IsNullOrEmpty(grabbableName)) return false;
        var grabbable = FindByName(grabbableName);
        if (grabbable == null) return false;
        if (!TryGetWorldBoundsLocal(grabbable, out Bounds gb)) return false;
        size = new Vector3(
            Mathf.Clamp(gb.size.x * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax),
            Mathf.Clamp(gb.size.y * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax),
            Mathf.Clamp(gb.size.z * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax));
        return true;
    }

    // ── create_placepoint_spatial (top-of-surface auto-placement, no marker required) ────
    //
    // Like create_placepoint but instead of an _PP marker we infer the snap pose from a
    // named surface (`task.on`) and size the trigger collider from the first allowed
    // grabbable (`task.allows`). HALTs if either name fails to resolve, or if the surface
    // has no detectable top (no renderer/collider, or no downward-facing-up hit).
    //
    // This is the placepoint analogue of create_teleport_target: a strict opt-in fallback
    // that the storyboard explicitly requests via `[on: SurfaceName]`. The legacy
    // marker-based create_placepoint stays untouched and is preferred when markers exist.

    private static TaskResult DoCreatePlacePointSpatial(BatchTask task, string tag)
    {
        var parent = FindByName(task.parent);
        if (parent == null) { Debug.LogError($"{tag} Parent '{task.parent}' not found"); return TaskResult.Failed; }
        bool isInside = !string.IsNullOrEmpty(task.inside);
        bool isOn = !string.IsNullOrEmpty(task.on);
        if (!isOn && !isInside)
        {
            Debug.LogError($"{tag} Missing both 'on' and 'inside' — set one (top-of-surface vs interior-of-container)");
            return TaskResult.Failed;
        }
        if (isOn && isInside)
        {
            Debug.LogError($"{tag} Both 'on' and 'inside' set — pick one (mutually exclusive)");
            return TaskResult.Failed;
        }
        if (string.IsNullOrEmpty(task.allows)) { Debug.LogError($"{tag} Missing 'allows' (allowed grabbable name(s), CSV)"); return TaskResult.Failed; }

        // Parse the allowed CSV; first entry drives collider sizing.
        var allowsNames = task.allows.Split(',').Select(s => s.Trim()).Where(s => !string.IsNullOrEmpty(s)).ToArray();
        if (allowsNames.Length == 0)
        {
            Debug.LogError($"{tag} 'allows' parsed to zero names — check CSV formatting (got '{task.allows}')");
            return TaskResult.Failed;
        }
        string sizingGrabbable = allowsNames[0];

        // Dispatch to the appropriate spatial algorithm based on which mode was requested.
        Vector3 pos;
        Quaternion rot;
        Vector3 colliderSize;
        bool grabbableResolved;
        string diagnostic;
        bool ok = isInside
            ? ResolveInsidePlacepointTransform(task.inside, sizingGrabbable,
                out pos, out rot, out colliderSize, out grabbableResolved, out diagnostic)
            : ResolveTopOfPlacepointTransform(task.on, sizingGrabbable,
                out pos, out rot, out colliderSize, out grabbableResolved, out diagnostic);
        if (!ok)
        {
            Debug.LogError($"{tag} Could not resolve placepoint transform for '{task.name}': {diagnostic}");
            return TaskResult.Failed;
        }

        // Create the placeholder GO at the computed pose, then convert (same flow as DoCreatePlacePoint
        // but the position/rotation are already authoritative — no marker re-application later).
        var ph = new GameObject("_BatchPH_" + task.name);
        Undo.RegisterCreatedObjectUndo(ph, "Create placeholder for " + task.name);
        Undo.SetTransformParent(ph.transform, parent.transform, "Reparent placeholder");
        ph.transform.position = pos;
        ph.transform.rotation = rot;

        Selection.activeGameObject = ph;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.CreateNetworkMetaXRPlacePoint();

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
        if (np.transform.parent != parent.transform)
            Undo.SetTransformParent(np.transform, parent.transform, "Reparent " + task.name);

        // Re-apply computed transform (converter may have moved the object).
        np.transform.position = pos;
        np.transform.rotation = rot;

        // Override the BoxCollider with the inferred size. The converter adds a default-sized
        // BoxCollider to the wrapper; we resize it to match the grabbable's bounds + 15%.
        var box = np.GetComponent<BoxCollider>();
        if (box == null)
        {
            // Search children (some converter versions put the collider on a child).
            box = np.GetComponentInChildren<BoxCollider>(true);
        }
        if (box != null)
        {
            Undo.RecordObject(box, "Resize collider for " + task.name);
            box.center = Vector3.zero;
            box.size = colliderSize;
            box.isTrigger = true;
        }
        else
        {
            Debug.LogWarning($"{tag} No BoxCollider found on '{task.name}' after conversion — collider sizing skipped. Placepoint may not detect grabbable entry correctly.");
        }

        SetEnableOnStartFalse(np);

        // Optional placement-mode override (same passthrough as DoCreatePlacePoint).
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
            }
        }

        var phCheck = FindByName("_BatchPH_" + task.name);
        if (phCheck != null) Undo.DestroyObjectImmediate(phCheck);

        var grabbableNote = grabbableResolved
            ? $"colliderSize={colliderSize} (from {sizingGrabbable} bounds × 1.15)"
            : $"colliderSize={colliderSize} (DEFAULT — '{sizingGrabbable}' not found in scene)";
        string mode = isInside ? $"inside '{task.inside}'" : $"on '{task.on}' top";
        Debug.Log($"{tag} PlacePoint '{task.name}' {mode} — pos={pos}, rot={rot.eulerAngles}, {grabbableNote}");
        return TaskResult.Success;
    }

    // ── ResolveTopOfPlacepointTransform (placepoint spatial algorithm Steps A–E) ──────
    //
    // Given a surface GameObject name and a grabbable name, compute:
    //   position      — on the top of the surface (true mesh top, not bounds.max.y), with
    //                   a small lift so the snapped grabbable's center clears the surface.
    //   rotation      — yaw aligned with the surface's transform.forward projected horizontal,
    //                   or world forward if the surface's forward is unusable (rotated axes).
    //   colliderSize  — grabbable bounds × 1.15, clamped per axis to [0.1, 1.0]; if the
    //                   grabbable can't be resolved, default to (0.3, 0.3, 0.3) and signal it
    //                   via grabbableResolved=false so the caller logs a warning.

    private const float TT_PP_GridResolution = 5;     // 5×5 ray grid over the surface XZ footprint
    private const float TT_PP_RaycastOver    = 0.5f;  // Start raycasts this much above bounds.max.y
    private const float TT_PP_LiftFactor     = 0.5f;  // Lift the placepoint by 0.5 × grabbable height
    private const float TT_PP_LiftDefault    = 0.05f; // Lift used when no grabbable bounds available
    private const float TT_PP_MarginScale    = 1.15f; // Collider size = grabbable bounds × this
    private const float TT_PP_SizeMin        = 0.1f;  // Per-axis clamp lower bound (m)
    private const float TT_PP_SizeMax        = 1.0f;  // Per-axis clamp upper bound (m)

    private static bool ResolveTopOfPlacepointTransform(
        string surfaceName,
        string grabbableName,
        out Vector3 position,
        out Quaternion rotation,
        out Vector3 colliderSize,
        out bool grabbableResolved,
        out string diagnostic)
    {
        position = Vector3.zero;
        rotation = Quaternion.identity;
        colliderSize = new Vector3(0.3f, 0.3f, 0.3f);
        grabbableResolved = false;
        diagnostic = "";

        // Step A — Resolve the surface and its bounds.
        var surface = FindByName(surfaceName);
        if (surface == null)
        {
            diagnostic = $"surface '{surfaceName}' not found in scene — fix the name in [on: ...] or load the art scene additively before this task runs";
            return false;
        }
        if (!TryGetWorldBoundsLocal(surface, out Bounds surfaceBounds))
        {
            diagnostic = $"surface '{surfaceName}' has no renderer or collider — cannot determine bounds";
            return false;
        }

        // Step B — Find the true top via a 5×5 downward ray grid over the surface's XZ footprint.
        List<MeshCollider> tempColliders = null;
        try
        {
            tempColliders = AddTempCollidersLocal();

            float bestY = float.NegativeInfinity;
            int validHits = 0;
            float xMin = surfaceBounds.min.x, xMax = surfaceBounds.max.x;
            float zMin = surfaceBounds.min.z, zMax = surfaceBounds.max.z;
            float originY = surfaceBounds.max.y + TT_PP_RaycastOver;
            float rayLen = surfaceBounds.size.y + TT_PP_RaycastOver * 2f + 0.5f;

            for (int ix = 0; ix < TT_PP_GridResolution; ix++)
            {
                for (int iz = 0; iz < TT_PP_GridResolution; iz++)
                {
                    float x = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / TT_PP_GridResolution);
                    float z = Mathf.Lerp(zMin, zMax, (iz + 0.5f) / TT_PP_GridResolution);
                    var origin = new Vector3(x, originY, z);
                    var hits = Physics.RaycastAll(origin, Vector3.down, rayLen);
                    System.Array.Sort(hits, (a, b) => a.distance.CompareTo(b.distance));
                    foreach (var h in hits)
                    {
                        if (h.collider.isTrigger) continue;
                        if (IsNonBlockingEffectCollider(h.collider)) continue;
                        if (h.normal.y < 0.7f) continue;
                        // Must hit the surface or one of its descendants — otherwise we're
                        // catching a wall behind it (e.g., a trolley with no top mesh, ray
                        // continues to the floor and hits the room floor).
                        if (h.collider.gameObject != surface && !h.collider.transform.IsChildOf(surface.transform)) continue;
                        if (h.point.y > bestY) bestY = h.point.y;
                        validHits++;
                        break; // first valid hit per ray
                    }
                }
            }

            float topY;
            if (validHits > 0)
            {
                topY = bestY;
            }
            else
            {
                // Fallback: use bounds.max.y. Note uncertainty in the diagnostic so the
                // caller can surface it in build review.
                topY = surfaceBounds.max.y;
                diagnostic = $"uncertain top — no valid downward hits on '{surfaceName}' (mesh-less surface or all hits filtered); fell back to bounds.max.y={topY:F2}";
            }

            // Step E — Find the grabbable and infer collider size. Done before Step C so
            // the lift in Step C can scale to the grabbable's height when available.
            var grabbable = FindByName(grabbableName);
            float grabbableHeight = 0.2f; // default before we know
            if (grabbable != null && TryGetWorldBoundsLocal(grabbable, out Bounds gb))
            {
                grabbableResolved = true;
                colliderSize = new Vector3(
                    Mathf.Clamp(gb.size.x * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax),
                    Mathf.Clamp(gb.size.y * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax),
                    Mathf.Clamp(gb.size.z * TT_PP_MarginScale, TT_PP_SizeMin, TT_PP_SizeMax));
                grabbableHeight = gb.size.y;
            }
            // else: grabbableResolved stays false; colliderSize stays at default (0.3, 0.3, 0.3).

            // Step C — Position with a lift so the snapped grabbable's center clears the surface.
            float lift = grabbableResolved ? grabbableHeight * TT_PP_LiftFactor : TT_PP_LiftDefault;
            position = new Vector3(surfaceBounds.center.x, topY + lift, surfaceBounds.center.z);

            // Step D — Rotation. Yaw aligned with surface forward; world forward fallback.
            Vector3 fwd = surface.transform.forward;
            fwd.y = 0;
            if (fwd.sqrMagnitude > 0.01f)
                rotation = Quaternion.LookRotation(fwd.normalized, Vector3.up);
            else
                rotation = Quaternion.identity;

            return true;
        }
        finally
        {
            if (tempColliders != null) RemoveTempCollidersLocal(tempColliders);
        }
    }

    // ── ResolveInsidePlacepointTransform (placepoint v2: "inside container" mode) ──────
    //
    // Given a container GameObject name and a grabbable name, compute a placepoint that
    // sits INSIDE the container's interior volume (e.g., a barrel dropped into a bin).
    //
    // Position: container.bounds.center.xz, Y at 1/4 height from the container's bottom
    //           (so the placepoint sits in the lower interior — most dropped objects come
    //           to rest there). Rotation: identity (no preferred orientation inside a bin).
    // Collider: X/Z = min(grabbable bounds × 1.15, container bounds × 0.7) — fits inside
    //           the container's interior with margin. Y = container.bounds.size.y × 0.6 —
    //           tall enough that a grabbable entering from above will overlap the collider
    //           somewhere during descent, ensuring trigger detection regardless of where it
    //           comes to rest.
    //
    // Limitations: assumes the container's bounds approximate its interior. For containers
    // with thick walls or non-AABB interiors (e.g., cylindrical bins), the collider may
    // extend slightly into the walls — usually OK because the grabbable still enters
    // through the open top. The "inside" mode is honest-best-effort, not exact.

    private static bool ResolveInsidePlacepointTransform(
        string containerName,
        string grabbableName,
        out Vector3 position,
        out Quaternion rotation,
        out Vector3 colliderSize,
        out bool grabbableResolved,
        out string diagnostic)
    {
        position = Vector3.zero;
        rotation = Quaternion.identity;
        colliderSize = new Vector3(0.3f, 0.3f, 0.3f);
        grabbableResolved = false;
        diagnostic = "";

        var container = FindByName(containerName);
        if (container == null)
        {
            diagnostic = $"container '{containerName}' not found in scene — fix the name in [inside: ...] or load the art scene additively before this task runs";
            return false;
        }
        if (!TryGetWorldBoundsLocal(container, out Bounds cb))
        {
            diagnostic = $"container '{containerName}' has no renderer or collider — cannot determine bounds";
            return false;
        }

        // Position: 1/4 height up from the bottom. For a 1m-tall bin sitting on the floor,
        // that puts the placepoint at floor + 0.25m — well inside the interior, low enough
        // that dropped objects pass through the trigger as they fall.
        float lowerInteriorY = cb.min.y + cb.size.y * 0.25f;
        position = new Vector3(cb.center.x, lowerInteriorY, cb.center.z);

        // Rotation: identity. Containers (bins, tubs, drop boxes) don't have a meaningful
        // "facing" for snapped objects — the grabbable's orientation inside is whatever it
        // lands in. Authors can post-edit if a specific orientation is needed.
        rotation = Quaternion.identity;

        // Collider size: scale grabbable bounds × 1.15, then clamp each axis to fit within
        // 70% of the container's interior (leaves margin for the container walls).
        var grabbable = FindByName(grabbableName);
        if (grabbable != null && TryGetWorldBoundsLocal(grabbable, out Bounds gb))
        {
            grabbableResolved = true;
            float marginX = Mathf.Clamp(gb.size.x * TT_PP_MarginScale, TT_PP_SizeMin, Mathf.Min(TT_PP_SizeMax, cb.size.x * 0.7f));
            float marginZ = Mathf.Clamp(gb.size.z * TT_PP_MarginScale, TT_PP_SizeMin, Mathf.Min(TT_PP_SizeMax, cb.size.z * 0.7f));
            // Y is special: span most of the container's interior so the trigger catches
            // the grabbable mid-fall, regardless of where it ends up resting.
            float interiorY = Mathf.Max(gb.size.y * TT_PP_MarginScale, cb.size.y * 0.6f);
            interiorY = Mathf.Min(interiorY, cb.size.y * 0.9f); // never exceed the container itself
            colliderSize = new Vector3(marginX, interiorY, marginZ);
        }
        else
        {
            // Grabbable not in scene: fall back to defaults sized to fit the container.
            float defaultXZ = Mathf.Min(0.3f, cb.size.x * 0.7f, cb.size.z * 0.7f);
            float defaultY = Mathf.Min(cb.size.y * 0.6f, cb.size.y * 0.9f);
            colliderSize = new Vector3(defaultXZ, defaultY, defaultXZ);
        }

        return true;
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

    // ── create_teleport_target (spatial-inference path for marker-less spawn points) ────
    //
    // Like create_spawn_point but uses scene geometry to compute position+rotation when
    // no art-scene marker exists. Requires `near` (CSV of interactable GameObject names)
    // and HALTs the task if any `near` target is missing or if no valid stand position
    // can be found after the ring search.
    //
    // The algorithm (ResolveTeleportTransform below) implements Steps A–D from the plan:
    //   A. Compute focus point + cluster radius from combined bounds of all `near` targets.
    //   B. Derive optimal standing distance from cluster radius (no author input).
    //   C. Ring-search 8 yaw directions; reject candidates without floor / line-of-sight /
    //      capsule clearance; score the survivors and pick the best.
    //   D. Final transform = (standPos on floor, yaw facing focus, level pitch/roll).

    private static TaskResult DoCreateTeleportTarget(BatchTask task, string tag)
    {
        if (string.IsNullOrEmpty(task.parent)) { Debug.LogError($"{tag} Missing 'parent' (spawn-point root container name)"); return TaskResult.Failed; }
        if (string.IsNullOrEmpty(task.near))   { Debug.LogError($"{tag} Missing 'near' — list at least one interactable name (CSV) so the algorithm knows what the player should stand near"); return TaskResult.Failed; }

        // Find or create the spawn-points root (same pattern as DoCreateSpawnPoint).
        var root = FindByName(task.parent);
        if (root == null)
        {
            root = new GameObject(task.parent);
            Undo.RegisterCreatedObjectUndo(root, "Create " + task.parent);
            UnityEditor.SceneManagement.EditorSceneManager.MoveGameObjectToScene(
                root, UnityEditor.SceneManagement.EditorSceneManager.GetActiveScene());
            Debug.Log($"{tag} Created spawn-point root '{task.parent}'");
        }

        // Skip if already exists.
        foreach (Transform child in root.transform)
            if (child.name == task.name) { Debug.LogWarning($"{tag} '{task.name}' already exists — skipping"); return TaskResult.Skipped; }

        // Parse `near` CSV.
        var nearNames = task.near.Split(',').Select(s => s.Trim()).Where(s => !string.IsNullOrEmpty(s)).ToArray();
        if (nearNames.Length == 0)
        {
            Debug.LogError($"{tag} 'near' parsed to zero target names — check CSV formatting (got '{task.near}')");
            return TaskResult.Failed;
        }

        // Parse `facing` mode (default "toward"). "away" flips the SP's rotation 180°
        // so the player arrives looking outward from the target instead of at it.
        bool faceAway = !string.IsNullOrEmpty(task.facing)
            && task.facing.Trim().Equals("away", System.StringComparison.OrdinalIgnoreCase);

        // Run the spatial algorithm.
        if (!ResolveTeleportTransform(nearNames, faceAway,
                out Vector3 pos, out Quaternion rot,
                out float chosenDistance, out int chosenIdx, out float chosenScore,
                out string diagnostic))
        {
            Debug.LogError($"{tag} Could not resolve teleport transform for '{task.name}': {diagnostic}");
            return TaskResult.Failed;
        }

        // Create the spawn-point GameObject with GOQ.
        var sp = new GameObject(task.name);
        Undo.RegisterCreatedObjectUndo(sp, "Create " + task.name);
        Undo.SetTransformParent(sp.transform, root.transform, "Reparent " + task.name);
        sp.transform.position = pos;
        sp.transform.rotation = rot;
        Undo.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>(sp);

        Debug.Log($"{tag} SpawnPoint '{task.name}' created at {pos} facing {rot.eulerAngles} — distance {chosenDistance:F2}m, yaw candidate {chosenIdx}/{TT_NumCandidates} (score {chosenScore:F2}); near=[{string.Join(",", nearNames)}]");

        // TODO multiplayer: extend ResolveTeleportTransform to return top-N non-overlapping
        // standing positions, then create PlayerID_0..N child transforms under `sp` here.
        return TaskResult.Success;
    }

    // ── ResolveTeleportTransform (spatial algorithm Steps A–D) ─────────────────────
    //
    // Inputs: array of `near` target GameObject names.
    // Outputs: position+rotation on the floor with arm-reach distance to the cluster,
    //          plus diagnostics (chosenDistance, candidate index, score).
    // Returns false with a human-readable diagnostic if no valid spot is found.
    //
    // Copies temp-collider injection + floor-detection patterns from
    // SpatialCommands.cs:117-134 & 280-285 so this method has no runtime dependency
    // on the unity-mcp-pro package — VRseBatchSetup remains standalone.

    // Algorithm tuning constants. Values picked from the plan; ok to tweak per project.
    private const float TT_HeadHeight     = 1.6f;   // VR rig head height above floor (m)
    private const float TT_CapsuleRadius  = 0.3f;   // VR rig footprint radius (m)
    private const float TT_CapsuleLow     = 0.4f;   // Bottom-sphere center above floor (m)
    private const float TT_CapsuleHigh    = 1.7f;   // Top-sphere center above floor (m)
    private const float TT_FloorNormalY   = 0.7f;   // Min hit.normal.y for "this is floor"
    private const float TT_RaycastDown    = 5f;     // Max distance for floor raycast (m)
    private const float TT_DistanceMin    = 0.6f;   // Min standing distance from cluster (m)
    private const float TT_DistanceMax    = 1.4f;   // Max reach distance — arm + small lean (m)
    private const float TT_DistanceOver   = 0.5f;   // Added to cluster radius → standing distance
    private const float TT_DistanceWiden  = 0.4f;   // Retry distance increment if first pass fails
    private const int   TT_NumCandidates  = 8;      // Ring search direction count (every 45°)

    private static bool ResolveTeleportTransform(
        string[] nearNames,
        bool faceAway,
        out Vector3 position,
        out Quaternion rotation,
        out float chosenDistance,
        out int chosenIndex,
        out float chosenScore,
        out string diagnostic)
    {
        position = Vector3.zero;
        rotation = Quaternion.identity;
        chosenDistance = 0f;
        chosenIndex = -1;
        chosenScore = 0f;
        diagnostic = "";

        // Step A — Resolve `near` targets and compute focus point + cluster radius.
        var targets = new List<GameObject>(nearNames.Length);
        foreach (var n in nearNames)
        {
            var go = FindByName(n);
            if (go == null)
            {
                diagnostic = $"target '{n}' not found in scene — fix the name in [near: ...] or ensure it exists before this task runs";
                return false;
            }
            targets.Add(go);
        }

        Bounds combined = default;
        bool boundsInit = false;
        foreach (var go in targets)
        {
            if (!TryGetWorldBoundsLocal(go, out Bounds b)) continue;
            if (!boundsInit) { combined = b; boundsInit = true; }
            else combined.Encapsulate(b);
        }
        if (!boundsInit)
        {
            diagnostic = $"none of the `near` targets ([{string.Join(",", nearNames)}]) have renderers or colliders — cannot determine bounds";
            return false;
        }

        Vector3 focus = combined.center;
        float clusterRadius = Mathf.Max(combined.extents.x, combined.extents.z);

        // Step B — Geometry-driven standing distance, clamped.
        float baseDistance = Mathf.Clamp(clusterRadius + TT_DistanceOver, TT_DistanceMin, TT_DistanceMax);

        // Step B.1 — Preferred approach direction = +target.transform.forward (averaged across targets).
        // Rationale: VR asset modellers conventionally place the prefab so the user-facing side is
        // +Z (toward the camera in the modelling tool). The player should stand *at* +forward and
        // look back at the asset — that's the front. The ring search uses this as a scoring bias so
        // asymmetric objects (sinks, monitors, doors) naturally land the SP on the right side without
        // requiring the author to specify a direction. For symmetric / unoriented assets, the signal
        // is weak/zero and the hard checks (floor, LoS, clearance) decide.
        Vector3 preferredApproach = Vector3.zero;
        foreach (var t in targets) preferredApproach += t.transform.forward;
        preferredApproach.y = 0;
        bool hasForwardSignal = preferredApproach.sqrMagnitude > 0.01f;
        if (hasForwardSignal) preferredApproach.Normalize();
        Debug.Log($"[ResolveTeleportTransform] focus={focus} clusterRadius={clusterRadius:F2} baseDistance={baseDistance:F2} preferredApproach={(hasForwardSignal ? preferredApproach.ToString("F3") : "none")} targetForwards=[{string.Join(", ", targets.Select(t => $"{t.name}:{t.transform.forward.ToString("F2")}"))}]");

        // Inject temp colliders for art-scene meshes that lack them; clean up in finally.
        List<MeshCollider> tempColliders = null;
        try
        {
            tempColliders = AddTempCollidersLocal();

            // Step C — Ring search over 8 candidate yaw directions, with one widen retry.
            for (int attempt = 0; attempt < 2; attempt++)
            {
                float tryDistance = baseDistance + (attempt == 1 ? TT_DistanceWiden : 0f);
                tryDistance = Mathf.Min(tryDistance, TT_DistanceMax + TT_DistanceWiden);

                float bestScore = -1f;
                Vector3 bestPos = Vector3.zero;
                Quaternion bestRot = Quaternion.identity;
                int bestIdx = -1;
                float bestSideClearance = 0f, bestBlockerSpace = 0f, bestForwardAlign = 0f;
                // Per-direction diagnostic: log sideClearance for every candidate so we can
                // see the front/back asymmetry the algorithm detects.
                var perCandidateLog = new System.Text.StringBuilder();

                for (int i = 0; i < TT_NumCandidates; i++)
                {
                    float yaw = i * (360f / TT_NumCandidates);
                    Vector3 dir = Quaternion.Euler(0, yaw, 0) * Vector3.forward;
                    Vector3 candidateXZ = focus - dir * tryDistance;

                    // C.1 — Floor raycast from above the candidate. Reject non-floor surfaces.
                    if (!Physics.Raycast(
                            new Vector3(candidateXZ.x, focus.y + 2f, candidateXZ.z),
                            Vector3.down, out RaycastHit floorHit, TT_RaycastDown + 2f))
                    { perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° at xz=({candidateXZ.x:F2},{candidateXZ.z:F2}) REJECTED: no floor below\n"); continue; }
                    if (floorHit.normal.y < TT_FloorNormalY)
                    { perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° REJECTED: non-floor surface (normal.y={floorHit.normal.y:F2}, hit '{floorHit.collider.gameObject.name}')\n"); continue; }
                    Vector3 standPos = new Vector3(candidateXZ.x, floorHit.point.y, candidateXZ.z);

                    // C.2 — Head-height line-of-sight to focus. First hit must be a target or its descendant.
                    Vector3 headOrigin = standPos + Vector3.up * TT_HeadHeight;
                    Vector3 toFocus = focus - headOrigin;
                    float losDistance = toFocus.magnitude;
                    if (losDistance < 0.05f)
                    { perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° REJECTED: candidate too close to focus\n"); continue; }
                    Vector3 losDir = toFocus / losDistance;
                    // RaycastAll + filter: skip trigger colliders (FadePlanes, teleport zones, etc. — non-blocking
                    // VR effects with isTrigger=true should not count as line-of-sight obstacles). Take the
                    // closest non-trigger, non-target hit as the actual blocker.
                    var losHits = Physics.RaycastAll(headOrigin, losDir, losDistance + 0.5f);
                    System.Array.Sort(losHits, (a, b) => a.distance.CompareTo(b.distance));
                    RaycastHit losBlocker = default;
                    bool losBlocked = false;
                    foreach (var h in losHits)
                    {
                        if (h.collider.isTrigger) continue;
                        if (IsNonBlockingEffectCollider(h.collider)) continue;
                        if (HitIsTargetOrDescendant(h.collider.gameObject, targets)) break; // reached target — LoS clear
                        losBlocker = h;
                        losBlocked = true;
                        break;
                    }
                    if (losBlocked)
                    { perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° standPos={standPos.ToString("F2")} REJECTED: LoS blocked by '{losBlocker.collider.gameObject.name}' at dist {losBlocker.distance:F2}\n"); continue; }
                    // If raycast hits nothing, the focus point sits in open air relative to head —
                    // accept; the cluster bounds are still within reach by construction.

                    // C.3 — Rig footprint clearance via capsule overlap.
                    Vector3 capBottom = standPos + Vector3.up * TT_CapsuleLow;
                    Vector3 capTop    = standPos + Vector3.up * TT_CapsuleHigh;
                    var blockers = Physics.OverlapCapsule(capBottom, capTop, TT_CapsuleRadius);
                    bool blocked = false;
                    float nearestBlockerDist = 3f;
                    string blockerName = null;
                    foreach (var col in blockers)
                    {
                        // Floor itself (bounds top just at standPos level) is allowed.
                        if (col.bounds.max.y <= standPos.y + 0.05f) continue;
                        // Trigger colliders (FadePlanes, teleport zones, audio zones, VR effect volumes)
                        // are non-blocking — the player passes through them at runtime. Skip.
                        if (col.isTrigger) continue;
                        // Non-blocking VR-effect colliders (FadePlanes with non-trigger colliders,
                        // vignettes, highlighters) are also skipped — see IsNonBlockingEffectCollider.
                        if (IsNonBlockingEffectCollider(col)) continue;
                        // A target being reached can legitimately overlap the capsule —
                        // the rig stands tangent to it. Don't reject the candidate for that.
                        if (HitIsTargetOrDescendant(col.gameObject, targets)) continue;
                        blocked = true;
                        blockerName = col.gameObject.name;
                        float d = Vector3.Distance(standPos, col.bounds.center);
                        if (d < nearestBlockerDist) nearestBlockerDist = d;
                        break;
                    }
                    if (blocked)
                    { perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° standPos={standPos.ToString("F2")} REJECTED: capsule blocked by '{blockerName}'\n"); continue; }

                    // C.4 — Score the candidate.
                    //   planarity      — flat floor (always ~1 once C.1 passed).
                    //   losClearance   — sight to target (always 1 once C.2 passed).
                    //   blockerSpace   — distance to the nearest non-floor obstacle at the stand point.
                    //   sideClearance  — distance from the focus outward in this candidate's direction
                    //                    to the next non-target geometry. THE primary "front" signal:
                    //                    walls touching wall-mounted assets (sinks, monitors, cabinets)
                    //                    show up as a very small distance on the back side, while the
                    //                    open room side hits nothing within the 5m probe → 1.0. We
                    //                    cast from the focus (not from the stand point) so the wall is
                    //                    detected even when the room is large.
                    //   forwardAlign   — only used when the target's transform.forward has a usable
                    //                    horizontal component (often it doesn't — Blender/Maya export
                    //                    conventions rotate axes). Treated as a tiebreak nudge.
                    float planarity = floorHit.normal.y;
                    float losClearance = 1f;
                    float blockerSpace = Mathf.Min(nearestBlockerDist, 3f) / 3f;

                    Vector3 awayFromFocus = standPos - focus;
                    awayFromFocus.y = 0;
                    float sideClearance = 1f;
                    if (awayFromFocus.sqrMagnitude > 0.0001f)
                    {
                        awayFromFocus.Normalize();
                        // Cast from focus outward, skipping triggers and the target itself. The first
                        // real (non-trigger, non-target) hit is the next solid geometry; its distance
                        // is the "openness" of this side.
                        var sideHits = Physics.RaycastAll(focus, awayFromFocus, 5f);
                        System.Array.Sort(sideHits, (a, b) => a.distance.CompareTo(b.distance));
                        foreach (var h in sideHits)
                        {
                            if (h.collider.isTrigger) continue;
                            if (IsNonBlockingEffectCollider(h.collider)) continue;
                            if (HitIsTargetOrDescendant(h.collider.gameObject, targets)) continue;
                            sideClearance = Mathf.Clamp01(h.distance / 5f);
                            break;
                        }
                    }

                    float forwardAlign = 0.5f;
                    if (hasForwardSignal && awayFromFocus.sqrMagnitude > 0.0001f)
                    {
                        // Dot in [-1, 1]; remap to [0, 1]. 1 = SP is on the +target.forward side.
                        forwardAlign = (Vector3.Dot(awayFromFocus, preferredApproach) + 1f) * 0.5f;
                    }

                    float thisScore = planarity * 0.15f
                                    + losClearance * 0.15f
                                    + blockerSpace * 0.10f
                                    + sideClearance * 0.50f
                                    + forwardAlign * 0.10f;

                    perCandidateLog.Append($"  idx={i} yaw={yaw:F0}° standPos={standPos.ToString("F2")} score={thisScore:F2} side={sideClearance:F2} blocker={blockerSpace:F2} fwd={forwardAlign:F2}\n");

                    if (thisScore > bestScore)
                    {
                        bestScore = thisScore;
                        bestPos = standPos;
                        bestSideClearance = sideClearance;
                        bestBlockerSpace = blockerSpace;
                        bestForwardAlign = forwardAlign;

                        // Step D — Yaw = look at focus (or away from it if faceAway=true), level (zero pitch/roll).
                        Vector3 yawTo = focus - standPos;
                        yawTo.y = 0;
                        if (faceAway) yawTo = -yawTo;
                        bestRot = yawTo.sqrMagnitude > 0.0001f
                            ? Quaternion.LookRotation(yawTo.normalized, Vector3.up)
                            : Quaternion.identity;
                        bestIdx = i;
                    }
                }

                if (bestIdx >= 0)
                {
                    position = bestPos;
                    rotation = bestRot;
                    chosenDistance = tryDistance;
                    chosenIndex = bestIdx;
                    chosenScore = bestScore;
                    Debug.Log($"[ResolveTeleportTransform] candidates (distance={tryDistance:F2}):\n{perCandidateLog}");
                    Debug.Log($"[ResolveTeleportTransform] winner idx={bestIdx} score={bestScore:F2} sideClearance={bestSideClearance:F2} blockerSpace={bestBlockerSpace:F2} forwardAlign={bestForwardAlign:F2}");
                    return true;
                }
            }

            diagnostic = $"no clear stand position around focus {focus} after ring search at distance {baseDistance:F2}m and {baseDistance + TT_DistanceWiden:F2}m — try adding an `_SP` art marker, moving an obstacle, or trimming the `near` list to fewer targets";
            return false;
        }
        finally
        {
            if (tempColliders != null) RemoveTempCollidersLocal(tempColliders);
        }
    }

    private static bool HitIsTargetOrDescendant(GameObject hit, List<GameObject> targets)
    {
        if (hit == null) return false;
        foreach (var t in targets)
        {
            if (hit == t) return true;
            if (hit.transform.IsChildOf(t.transform)) return true;
        }
        return false;
    }

    // Non-blocking VR-effect colliders that should be ignored for floor/LoS/clearance checks.
    // These are common scene primitives that have non-trigger colliders for runtime detection
    // (the player passes through them at runtime; they're visual/audio effects, not obstacles).
    // Match is case-insensitive substring on the GameObject name.
    private static readonly string[] TT_NonBlockingNamePatterns = new[]
    {
        "FadePlane", "Fade_Plane", "Vignette", "TeleportZone", "AudioZone",
        "ColliderTrigger", "RoomCollisionVignette", "TriggerVolume", "GhostHand",
        "Highlighter", "Outline"
    };

    private static bool IsNonBlockingEffectCollider(Collider col)
    {
        if (col == null) return false;
        // Layer-based skip: standard "Ignore Raycast" (layer 2) and UI (layer 5) are never obstacles.
        int layer = col.gameObject.layer;
        if (layer == 2 || layer == 5) return true;
        // Name-pattern skip for common VR effect primitives.
        var n = col.gameObject.name;
        foreach (var p in TT_NonBlockingNamePatterns)
            if (n.IndexOf(p, System.StringComparison.OrdinalIgnoreCase) >= 0) return true;
        return false;
    }

    // ── Local copies of SpatialCommands.cs helpers — keeps VRseBatchSetup standalone ────
    // Source: Packages/unity-mcp-pro-plugin/Editor/Commands/SpatialCommands.cs:29-76 & 117-143.
    // Copied (not referenced) so the editor batch executor has no runtime dependency on the
    // MCP package — VRseBatchSetup keeps working if the package is updated or uninstalled.

    private static bool TryGetWorldBoundsLocal(GameObject go, out Bounds bounds)
    {
        bounds = default;
        bool found = false;
        var renderers = go.GetComponentsInChildren<Renderer>(true);
        foreach (var r in renderers)
        {
            if (r is ParticleSystemRenderer || r is TrailRenderer) continue;
            if (!found) { bounds = r.bounds; found = true; }
            else bounds.Encapsulate(r.bounds);
        }
        if (!found)
        {
            var colliders = go.GetComponentsInChildren<Collider>(true);
            foreach (var c in colliders)
            {
                if (!found) { bounds = c.bounds; found = true; }
                else bounds.Encapsulate(c.bounds);
            }
        }
        return found;
    }

    private static List<MeshCollider> AddTempCollidersLocal()
    {
        var added = new List<MeshCollider>();
        var filters = Object.FindObjectsOfType<MeshFilter>();
        foreach (var mf in filters)
        {
            if (mf.sharedMesh == null) continue;
            if (mf.GetComponent<Collider>() != null) continue;
            var mc = mf.gameObject.AddComponent<MeshCollider>();
            added.Add(mc);
        }
        Physics.SyncTransforms();
        return added;
    }

    private static void RemoveTempCollidersLocal(List<MeshCollider> colliders)
    {
        foreach (var mc in colliders)
            if (mc != null) Object.DestroyImmediate(mc);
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

    // ── force-activate duplicated mesh hierarchy ─────────────────────────────
    // Object.Instantiate copies the source's active state. If the art-scene source (or ANY of its
    // parents) was disabled, the clone — and its mesh — arrive in the dev scene INACTIVE, so the mesh
    // is invisible, won't render, and is hard to query. This forces the clone root plus every
    // renderer-bearing GameObject (and the ancestor chain up to the clone) active, regardless of the
    // art source's state.
    //
    // SCOPE NOTE: this is the Unity GameObject active flag ONLY. It does NOT touch
    // MetaXRBaseItem.enableOnStart (the framework's runtime spawn-control flag, managed separately by
    // SetEnableOnStartFalse). An object can be scene-active yet still spawn-controlled at runtime.
    private static void ForceActivateMeshHierarchy(GameObject clone)
    {
        if (clone == null) return;
        if (!clone.activeSelf) clone.SetActive(true);

        // Activate every mesh: walk from each renderer up to (and including) the clone root.
        var renderers = clone.GetComponentsInChildren<Renderer>(true); // true = include inactive
        foreach (var r in renderers)
        {
            if (r is ParticleSystemRenderer || r is TrailRenderer) continue; // not "mesh" objects
            var t = r.transform;
            while (t != null)
            {
                if (!t.gameObject.activeSelf) t.gameObject.SetActive(true);
                if (t == clone.transform) break;
                t = t.parent;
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

        // create_teleport_target: CSV of interactable GameObject names the player should
        // stand near. The spatial algorithm derives position, rotation, and distance from
        // their bounds. Required (no fallback) — empty `near` HALTs the task.
        public string near;

        // create_teleport_target: "toward" (default) or "away". Controls only the SP's
        // rotation — the position is still chosen for clear floor / LoS / clearance near
        // the target. Use "away" for spawn points where the player should arrive looking
        // outward (e.g., a starting-position SP next to a waste bin from which the player
        // turns to face the room).
        public string facing;

        // create_placepoint_spatial: name of the surface object the placepoint sits on top of.
        // The algorithm raycasts down onto this surface to find the true mesh top (not just
        // bounds.max.y), places the placepoint there, and orients it to the surface's forward.
        // Required for "on top" mode; mutually exclusive with `inside`.
        public string on;

        // create_placepoint_spatial: name of the container object the placepoint goes INSIDE.
        // Position = container's bounds.center.xz with Y at 1/4 height from the bottom
        // (so the placepoint sits inside the container's lower volume). Collider height spans
        // most of the container's interior so a dropped grabbable triggers detection regardless
        // of where it comes to rest. Field name is `inside` because `in` is a C# reserved word.
        public string inside;

        // create_placepoint_spatial: CSV of allowed grabbable GameObject names. The first
        // entry's bounds drive the placepoint's BoxCollider size (× 1.15 margin, clamped
        // to [0.1, 1.0] per axis for "on top" mode; "inside" mode also clamps to fit within
        // the container's interior). The full list could be wired into MetaXRPlacePointWrapper's
        // allowedGrabbables in a future iteration; v1 just sizes the collider.
        public string allows;
    }
}
