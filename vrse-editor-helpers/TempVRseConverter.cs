using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>
/// Workaround helpers for VRse object setup.
/// execute_editor_script is broken in this env (Windows path-too-long error).
/// All converter calls go through these menu items instead.
///
/// For each new grabbable object, add a one-liner [MenuItem] that calls SetupGrabbable:
///   [MenuItem("VRseTemp/Setup MyObject")]
///   public static void SetupMyObject() =>
///       SetupGrabbable("MyObject", "CHAPTER N - NAME", new Vector3(x, y, z));
/// </summary>
public static class TempVRseConverter
{
    // ── Generic converters (requires object already selected in hierarchy) ────

    [MenuItem("VRseTemp/Convert To Grabbable")]
    public static void ConvertToGrabbable()
    {
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToNetworkMetaXRGrabbable();
    }

    [MenuItem("VRseTemp/Convert To PlacePoint")]
    public static void ConvertToPlacePoint()
    {
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.CreateNetworkMetaXRPlacePoint();
    }

    [MenuItem("VRseTemp/Convert To Touchable")]
    public static void ConvertToTouchable()
    {
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToMetaXRTouchable();
    }

    // ── Scene helpers ────────────────────────────────────────────────────────

    [MenuItem("VRseTemp/Scene/Load Art Scene Additive")]
    public static void LoadArtSceneAdditive()
    {
        var config = ReadBuildConfig();
        if (config == null) return;
        var artPath = config["artScene"].Replace("\\\\", "/").Replace("\\", "/");
        EditorSceneManager.OpenScene(artPath, OpenSceneMode.Additive);
        Debug.Log($"[VRseTemp] Art scene loaded additively: {artPath}");
    }

    [MenuItem("VRseTemp/Scene/Unload Art Scene")]
    public static void UnloadArtScene()
    {
        var config = ReadBuildConfig();
        if (config == null) return;
        var artSceneName = Path.GetFileNameWithoutExtension(config["artScene"]);
        for (int i = 0; i < EditorSceneManager.sceneCount; i++)
        {
            var scene = EditorSceneManager.GetSceneAt(i);
            if (scene.name == artSceneName)
            {
                EditorSceneManager.CloseScene(scene, true);
                Debug.Log($"[VRseTemp] Art scene unloaded: {artSceneName}");
                return;
            }
        }
        Debug.LogWarning($"[VRseTemp] Art scene '{artSceneName}' not found in loaded scenes");
    }

    // ── Art scene object discovery ────────────────────────────────────────────

    [MenuItem("VRseTemp/00 List Art Scene Objects")]
    public static void ListArtSceneObjects()
    {
        var config = ReadBuildConfig();
        if (config == null) return;
        var artSceneName = Path.GetFileNameWithoutExtension(config["artScene"]);
        var all = Resources.FindObjectsOfTypeAll<GameObject>();
        var lines = new List<string>();

        // Type-prefixed buckets for art_summary.json (consumed by pipeline pre-flight + batch executor)
        var grbList = new List<GameObject>();
        var tchList = new List<GameObject>();
        var ppList = new List<GameObject>();
        var spList = new List<GameObject>();
        var anchorList = new List<GameObject>();

        foreach (var go in all)
        {
            if (go.scene.name != artSceneName || go.hideFlags != HideFlags.None) continue;
            lines.Add(GetHierarchyPath(go));

            if (go.name.StartsWith("GRB_")) grbList.Add(go);
            else if (go.name.StartsWith("TCH_")) tchList.Add(go);

            if (go.name.EndsWith("_PP")) ppList.Add(go);
            else if (go.name.EndsWith("_SP")) spList.Add(go);
            else if (go.name.EndsWith("_anchor")) anchorList.Add(go);
        }
        lines.Sort();
        File.WriteAllLines("Assets/Editor/ArtSceneObjects.txt", lines);

        // Write structured summary that the pipeline can read cheaply (no Grep, no token-limit hits)
        var sb = new System.Text.StringBuilder();
        sb.Append("{\n");
        sb.Append($"  \"scannedAt\": \"{System.DateTime.UtcNow:yyyy-MM-ddTHH:mm:ssZ}\",\n");
        sb.Append($"  \"artSceneName\": \"{EscapeJson(artSceneName)}\",\n");
        sb.Append($"  \"totals\": {{\"GRB\": {grbList.Count}, \"TCH\": {tchList.Count}, \"_PP\": {ppList.Count}, \"_SP\": {spList.Count}, \"_anchor\": {anchorList.Count}}},\n");
        AppendArtBucket(sb, "GRB", grbList); sb.Append(",\n");
        AppendArtBucket(sb, "TCH", tchList); sb.Append(",\n");
        AppendArtBucket(sb, "_PP", ppList); sb.Append(",\n");
        AppendArtBucket(sb, "_SP", spList); sb.Append(",\n");
        AppendArtBucket(sb, "_anchor", anchorList);
        sb.Append("\n}\n");
        File.WriteAllText("Assets/Editor/art_summary.json", sb.ToString());

        AssetDatabase.Refresh();
        Debug.Log($"[VRseTemp] Art scene scan: {lines.Count} objects → ArtSceneObjects.txt | GRB:{grbList.Count} TCH:{tchList.Count} _PP:{ppList.Count} _SP:{spList.Count} _anchor:{anchorList.Count} → art_summary.json");
    }

    private static void AppendArtBucket(System.Text.StringBuilder sb, string key, List<GameObject> items)
    {
        sb.Append($"  \"{key}\": [");
        for (int i = 0; i < items.Count; i++)
        {
            var go = items[i];
            var pos = go.transform.position;
            var rot = go.transform.eulerAngles;
            var hasMesh = go.GetComponentInChildren<MeshFilter>(true) != null
                       || go.GetComponentInChildren<SkinnedMeshRenderer>(true) != null;
            if (i > 0) sb.Append(",");
            sb.Append("\n    {");
            sb.Append($"\"name\": \"{EscapeJson(go.name)}\", ");
            sb.Append($"\"path\": \"{EscapeJson(GetHierarchyPath(go))}\", ");
            sb.Append($"\"worldPos\": \"{pos.x:F4},{pos.y:F4},{pos.z:F4}\", ");
            sb.Append($"\"worldRot\": \"{rot.x:F4},{rot.y:F4},{rot.z:F4}\", ");
            sb.Append($"\"hasMesh\": {(hasMesh ? "true" : "false")}");
            sb.Append("}");
        }
        sb.Append(items.Count > 0 ? "\n  ]" : "]");
    }

    // ── GOQ ID logging ────────────────────────────────────────────────────────

    [MenuItem("VRseTemp/Log Module GOQ IDs")]
    public static void LogModuleGOQIds()
    {
        var qo = GameObject.Find("QueryObjects");
        if (qo == null) { Debug.LogError("[VRseTemp] QueryObjects not found"); return; }

        var entries = new List<string>();
        CollectGOQIds(qo.transform, entries);

        var json = "[\n" + string.Join(",\n", entries) + "\n]";
        File.WriteAllText("Assets/Editor/LastGOQIds.json", json);
        AssetDatabase.Refresh();

        Debug.Log($"[VRseTemp] Wrote {entries.Count} GOQ entries to LastGOQIds.json");
    }

    private static void CollectGOQIds(Transform root, List<string> entries)
    {
        var goq = root.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>();
        if (goq != null)
        {
            var so = new SerializedObject(goq);
            var idProp = so.FindProperty("_ID");
            int id = idProp != null ? idProp.intValue : -1;
            var path = GetHierarchyPath(root.gameObject);
            var line = $"  {{\"name\":\"{EscapeJson(root.name)}\",\"id\":{id},\"path\":\"{EscapeJson(path)}\"}}";
            entries.Add(line);
            Debug.Log($"[GOQ] {root.name} id={id}");
        }
        foreach (Transform child in root)
            CollectGOQIds(child, entries);
    }

    // ── PP Transform Sync ─────────────────────────────────────────────────────

    [MenuItem("VRseTemp/Sync PP Transforms")]
    public static void SyncPPTransforms()
    {
        var config = ReadBuildConfig();
        var artSceneName = config != null
            ? Path.GetFileNameWithoutExtension(config["artScene"])
            : null;

        // Find all _PP art markers in loaded scenes
        var artMarkers = new Dictionary<string, Transform>();
        var allGOs = Resources.FindObjectsOfTypeAll<GameObject>();
        foreach (var go in allGOs)
        {
            if (go.name.EndsWith("_PP") && go.hideFlags == HideFlags.None
                && (artSceneName == null || go.scene.name == artSceneName))
                artMarkers[go.name] = go.transform;
        }

        // Find all PlacePoint objects in the dev scene (they end with _PP too)
        var qo = GameObject.Find("QueryObjects");
        if (qo == null) { Debug.LogWarning("[VRseTemp] Sync PP: QueryObjects not found"); return; }

        int synced = 0;
        SyncPPChildren(qo.transform, artMarkers, ref synced);
        Debug.Log($"[VRseTemp] Sync PP Transforms: {synced} synced");
    }

    private static void SyncPPChildren(Transform root, Dictionary<string, Transform> markers, ref int synced)
    {
        var pp = root.GetComponent<VRseBuilder.Platform.MetaXR.Wrappers.MetaXRPlacePointWrapper>();
        if (pp != null && markers.TryGetValue(root.name, out var marker))
        {
            Undo.RecordObject(root, "Sync PP " + root.name);
            root.position = marker.position;
            root.rotation = marker.rotation;

            // Sync BoxCollider size from marker's localScale
            var col = root.GetComponent<BoxCollider>();
            if (col != null)
            {
                Undo.RecordObject(col, "Sync PP col " + root.name);
                col.size = marker.localScale;
            }
            Debug.Log($"[VRseTemp] ✅ '{root.name}': pos={root.position} rot={root.eulerAngles} col={marker.localScale}");
            synced++;
        }
        foreach (Transform child in root)
            SyncPPChildren(child, markers, ref synced);
    }

    // ── Data helpers ───────────────────────────────────────────────────────────

    [MenuItem("VRseTemp/Data/Clear LastGOQIds.json")]
    public static void ClearLastGOQIds()
    {
        File.WriteAllText("Assets/Editor/LastGOQIds.json", "[]");
        AssetDatabase.Refresh();
        Debug.Log("[VRseTemp] LastGOQIds.json cleared");
    }

    // ── Scene view helpers ────────────────────────────────────────────────────

    [MenuItem("VRseTemp/FrameSelected")]
    public static void FrameSelectedInSceneView()
    {
        if (SceneView.lastActiveSceneView != null)
            SceneView.lastActiveSceneView.FrameSelected();
    }

    // ── Shared utility ────────────────────────────────────────────────────────

    private static string GetHierarchyPath(GameObject go)
    {
        var path = go.name;
        var parent = go.transform.parent;
        while (parent != null)
        {
            path = parent.name + "/" + path;
            parent = parent.parent;
        }
        return path;
    }

    private static string EscapeJson(string s) =>
        s?.Replace("\\", "\\\\").Replace("\"", "\\\"") ?? "";

    private static Dictionary<string, string> ReadBuildConfig()
    {
        const string path = "Assets/Editor/BuildConfig.json";
        if (!File.Exists(path)) { Debug.LogError($"[VRseTemp] BuildConfig.json not found at {path}"); return null; }
        var json = File.ReadAllText(path);
        var result = new Dictionary<string, string>();
        foreach (Match m in Regex.Matches(json, "\"(\\w+)\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\""))
            result[m.Groups[1].Value] = m.Groups[2].Value;
        return result;
    }

    // ── Per-object setup helpers (add one [MenuItem] per grabbable) ───────────
    // Pattern: call SetupGrabbable("ObjectName", "CHAPTER N - NAME", position)
    // The object must already exist in the scene with MeshFilter + MeshRenderer.
    // Create via: execute_menu_item("GameObject/3D Object/Cube") then rename.

    // ----- ADD MODULE-SPECIFIC MENU ITEMS HERE -----

    // ── Core pipeline helpers ─────────────────────────────────────────────────

    private const string BGS_GRB = "QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Grabbable";
    private const string BGS_TCH = "QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Touchable";
    private const string BGS_PP  = "QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Placepoint";
    private const string BGS_OBJ = "QueryObjects/#h1 Story Objects/#h2 Non Interactables/#h3 Props";
    private const string BGS_ART = "Philips_Main";

    private static UnityEngine.SceneManagement.Scene GetDevScene()
    {
        var config = ReadBuildConfig();
        if (config == null) return EditorSceneManager.GetActiveScene();
        var devName = Path.GetFileNameWithoutExtension(config["devScene"]);
        for (int i = 0; i < EditorSceneManager.sceneCount; i++)
        { var s = EditorSceneManager.GetSceneAt(i); if (s.name == devName) return s; }
        return EditorSceneManager.GetActiveScene();
    }

    private static Transform FindDeepChild(Transform parent, string name)
    {
        foreach (Transform child in parent)
        {
            if (child.name == name) return child;
            var r = FindDeepChild(child, name);
            if (r != null) return r;
        }
        return null;
    }

    private static void DuplicateAndSetupGrabbable(string artName, string vrseName, string parentPath, Vector3 pos)
    {
        var all = Resources.FindObjectsOfTypeAll<GameObject>();
        GameObject src = null;
        foreach (var go in all)
            if (go.name == artName && go.scene.name == BGS_ART && go.hideFlags == HideFlags.None)
            { src = go; break; }
        if (src == null) { Debug.LogError($"[VRseTemp] DupGrb: '{artName}' not found in {BGS_ART}"); return; }
        var parentGO = GameObject.Find(parentPath);
        var dup = Object.Instantiate(src);
        dup.name = vrseName;
        EditorSceneManager.MoveGameObjectToScene(dup, GetDevScene());
        if (parentGO != null) dup.transform.SetParent(parentGO.transform, false);
        dup.transform.localPosition = pos;
        Selection.activeGameObject = dup;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToNetworkMetaXRGrabbable();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Grabbable: {vrseName}");
    }

    private static void DuplicateAndSetupTouchable(string artName, string vrseName, string parentPath, Vector3 pos)
    {
        var all = Resources.FindObjectsOfTypeAll<GameObject>();
        GameObject src = null;
        foreach (var go in all)
            if (go.name == artName && go.scene.name == BGS_ART && go.hideFlags == HideFlags.None)
            { src = go; break; }
        if (src == null) { Debug.LogError($"[VRseTemp] DupTch: '{artName}' not found in {BGS_ART}"); return; }
        var parentGO = GameObject.Find(parentPath);
        var dup = Object.Instantiate(src);
        dup.name = vrseName;
        EditorSceneManager.MoveGameObjectToScene(dup, GetDevScene());
        if (parentGO != null) dup.transform.SetParent(parentGO.transform, false);
        dup.transform.localPosition = pos;
        Selection.activeGameObject = dup;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToMetaXRTouchable();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Touchable: {vrseName}");
    }

    private static void DuplicateFromArtScene(string artName, string vrseName, string parentPath, Vector3 pos)
    {
        var all = Resources.FindObjectsOfTypeAll<GameObject>();
        GameObject src = null;
        foreach (var go in all)
            if (go.name == artName && go.scene.name == BGS_ART && go.hideFlags == HideFlags.None)
            { src = go; break; }
        if (src == null) { Debug.LogError($"[VRseTemp] DupFrom: '{artName}' not found in {BGS_ART}"); return; }
        var parentGO = GameObject.Find(parentPath);
        var dup = Object.Instantiate(src);
        dup.name = vrseName;
        EditorSceneManager.MoveGameObjectToScene(dup, GetDevScene());
        if (parentGO != null) dup.transform.SetParent(parentGO.transform, false);
        dup.transform.localPosition = pos;
        if (dup.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>() == null)
            dup.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Simple: {vrseName}");
    }

    private static void CreateSimple(string name, string parentPath)
    {
        var go = new GameObject(name);
        EditorSceneManager.MoveGameObjectToScene(go, GetDevScene()); // move first while root
        var parentGO = GameObject.Find(parentPath);
        if (parentGO != null) go.transform.SetParent(parentGO.transform, false);
        go.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Simple(new): {name}");
    }

    private static void CreateTouchable(string name, string parentPath)
    {
        var go = new GameObject(name);
        EditorSceneManager.MoveGameObjectToScene(go, GetDevScene()); // move first while root
        var parentGO = GameObject.Find(parentPath);
        if (parentGO != null) go.transform.SetParent(parentGO.transform, false);
        Selection.activeGameObject = go;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToMetaXRTouchable();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Touchable(new): {name}");
    }

    private static void CreateGrabbable(string name, string parentPath)
    {
        var go = new GameObject(name);
        EditorSceneManager.MoveGameObjectToScene(go, GetDevScene()); // move first while root
        var parentGO = GameObject.Find(parentPath);
        if (parentGO != null) go.transform.SetParent(parentGO.transform, false);
        Selection.activeGameObject = go;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.ConvertToNetworkMetaXRGrabbable();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ Grabbable(new): {name}");
    }

    private static void CreatePlacePoint(string name, string parentPath)
    {
        var go = new GameObject(name);
        EditorSceneManager.MoveGameObjectToScene(go, GetDevScene()); // move first while root
        var parentGO = GameObject.Find(parentPath);
        if (parentGO != null) go.transform.SetParent(parentGO.transform, false);
        Selection.activeGameObject = go;
        VRseBuilder.Platform.MetaXR.Editor.MetaXRInteractableConverter.CreateNetworkMetaXRPlacePoint();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ PlacePoint: {name}");
    }

    private static void CreateChapterContainer(string name)
    {
        if (GameObject.Find(name) != null) { Debug.Log($"[VRseTemp] Already exists: {name}"); return; }
        var qo = GameObject.Find("QueryObjects");
        if (qo == null) { Debug.LogError("[VRseTemp] QueryObjects not found"); return; }
        var go = new GameObject(name);
        go.transform.SetParent(qo.transform, false);
        go.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>();
        EditorSceneManager.MarkSceneDirty(GetDevScene());
        Debug.Log($"[VRseTemp] ✅ ChapterContainer: {name}");
    }

    public static void AddGOQToEmbeddedChild(string parentName, string childName)
    {
        var parentGO = GameObject.Find(parentName);
        if (parentGO == null) { Debug.LogError($"[VRseTemp] Parent '{parentName}' not found"); return; }
        var child = FindDeepChild(parentGO.transform, childName);
        if (child == null) { Debug.LogError($"[VRseTemp] Child '{childName}' not found under '{parentName}'"); return; }
        if (child.GetComponent<VRseBuilder.Core.Framework.GameObjectQuery>() == null)
            child.gameObject.AddComponent<VRseBuilder.Core.Framework.GameObjectQuery>();
        EditorSceneManager.MarkSceneDirty(child.gameObject.scene);
        Debug.Log($"[VRseTemp] ✅ EmbedGOQ: {childName}");
    }

    // === GENERATED MENU ITEMS BELOW ===
}
