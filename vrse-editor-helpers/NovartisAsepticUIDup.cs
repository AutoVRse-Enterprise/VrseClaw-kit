using UnityEditor;
using UnityEngine;
using VRseBuilder.Core.Framework;

/// <summary>
/// One-off helper for the Novartis Aseptic build.
///
/// VRseBatchSetup's `duplicate` task requires a 3D mesh on the source
/// (MeshFilter / SkinnedMeshRenderer / LODGroup). UI Canvases, post-process
/// Global Volumes, and the flat HMI_Button quad in this art scene have no
/// such mesh, so they fail the gate.
///
/// This menu item duplicates each of those sources by name across all
/// loaded scenes (same lookup semantics as VRseBatchSetup.FindByName), adds
/// a GameObjectQuery, reparents into the appropriate dev-scene container,
/// and preserves the source's world transform.
/// </summary>
public static class NovartisAsepticUIDup
{
    private const string PROPS = "QueryObjects/#h1 Story Objects/#h2 Non Interactables/#h3 Props";
    private const string TOUCH = "QueryObjects/#h1 Story Objects/#h2 Interactables/#h3 Touchable";

    [MenuItem("VRseTemp/Novartis Dup UI Volume")]
    public static void RunNoMeshDup()
    {
        // (sourceName, devName, parentPath)
        var jobs = new (string src, string name, string parent)[]
        {
            ("UI_HairCover",            "UI_HairCover",     PROPS),
            ("UI_Gloves",               "UI_Gloves",        PROPS),
            ("UI_Apron",                "UI_Apron",         PROPS),
            ("UI_Shoes",                "UI_Shoes",         PROPS),
            ("HMI_Canvas_1",            "HMI_Canvas_1",     PROPS),
            ("HMI_Canvas_2",            "HMI_Canvas_2",     PROPS),
            ("Global Volume_UV_Effect", "UVModeFX",         PROPS),
            ("HMI_Button",              "HMI_Button",       TOUCH), // touchable, but no 3D mesh — duplicate as-is + add GOQ + collider
        };

        int ok = 0, fail = 0;
        foreach (var j in jobs)
        {
            var src = FindByName(j.src);
            if (src == null) { Debug.LogError($"[Novartis] Source '{j.src}' not found in any loaded scene"); fail++; continue; }

            var parent = FindByPath(j.parent);
            if (parent == null) { Debug.LogError($"[Novartis] Parent path '{j.parent}' not found"); fail++; continue; }

            // Skip if already exists under the parent
            var existing = parent.transform.Find(j.name);
            if (existing != null) { Debug.LogWarning($"[Novartis] '{j.name}' already exists under '{j.parent}' — skipping"); continue; }

            var srcPos = src.transform.position;
            var srcRot = src.transform.rotation;
            var srcScale = src.transform.localScale;

            var dup = Object.Instantiate(src);
            Undo.RegisterCreatedObjectUndo(dup, "Dup " + j.src);
            dup.name = j.name;
            Undo.SetTransformParent(dup.transform, parent.transform, "Reparent " + j.name);
            dup.transform.position = srcPos;
            dup.transform.rotation = srcRot;
            dup.transform.localScale = srcScale;

            if (dup.GetComponent<GameObjectQuery>() == null)
                Undo.AddComponent<GameObjectQuery>(dup);

            // For HMI_Button: ensure a trigger collider exists for HandTouchTrigger
            if (j.name == "HMI_Button" && dup.GetComponentInChildren<Collider>(true) == null)
            {
                var bc = Undo.AddComponent<BoxCollider>(dup);
                bc.isTrigger = true;
                bc.size = new Vector3(0.1f, 0.1f, 0.05f);
                Debug.Log($"[Novartis] Added trigger BoxCollider to HMI_Button (no source collider found)");
            }

            // For non-interactables: keep them disabled by default — Story JSON spawns/despawns them.
            dup.SetActive(false);

            Debug.Log($"[Novartis] Duplicated '{j.src}' as '{j.name}' under '{j.parent}'");
            ok++;
        }

        UnityEditor.SceneManagement.EditorSceneManager.MarkAllScenesDirty();
        UnityEditor.SceneManagement.EditorSceneManager.SaveOpenScenes();
        Debug.Log($"[Novartis] UI/Volume duplication complete: {ok} succeeded, {fail} failed (scenes saved)");
    }

    private static GameObject FindByName(string name)
    {
        var all = Object.FindObjectsOfType<GameObject>(true);
        foreach (var go in all)
            if (go.name == name) return go;
        return null;
    }

    private static GameObject FindByPath(string path)
    {
        var segments = path.TrimStart('/').Split('/');
        if (segments.Length == 0) return null;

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
            var next = current.Find(segments[i]);
            if (next == null) return null;
            current = next;
        }
        return current.gameObject;
    }
}
