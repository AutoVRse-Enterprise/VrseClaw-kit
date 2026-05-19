using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>
/// Editor helper for configuring PlaceAndAnimate animation paths via MCP.
///
/// Uses SerializedObject/SerializedProperty to manipulate the private _animationPaths
/// field across assembly boundaries (no internal/InternalsVisibleTo needed).
///
/// Usage from MCP pipeline:
///   1. Set EditorPrefs key "VRse_PlaceAndAnimateConfig" to a JSON string
///   2. execute_menu_item("VRseTemp/Configure PlaceAndAnimate")
///   3. Verify via get_components on the target object
///
/// Or generate a one-liner [MenuItem] that calls ConfigurePath() directly.
/// </summary>
public static class PlaceAndAnimateConfigurator
{
    private const string PREFS_KEY = "VRse_PlaceAndAnimateConfig";

    [MenuItem("VRseTemp/Configure PlaceAndAnimate")]
    public static void ConfigureFromEditorPrefs()
    {
        string json = EditorPrefs.GetString(PREFS_KEY, "");
        if (string.IsNullOrEmpty(json))
        {
            Debug.LogError("[PAA] No config found in EditorPrefs key '" + PREFS_KEY + "'");
            return;
        }

        var config = JsonUtility.FromJson<PAAConfig>(json);
        if (config == null || string.IsNullOrEmpty(config.targetObject))
        {
            Debug.LogError("[PAA] Invalid config JSON");
            return;
        }

        foreach (var pathConfig in config.paths)
        {
            var points = new Vector3[pathConfig.points.Length * 3];
            for (int i = 0; i < pathConfig.points.Length; i++)
            {
                points[i * 3] = ParseVector3(pathConfig.points[i].position);
                points[i * 3 + 1] = ParseVector3(pathConfig.points[i].rotation);
                points[i * 3 + 2] = ParseVector3(pathConfig.points[i].scale, Vector3.one);
            }

            ConfigurePath(
                config.targetObject,
                pathConfig.pathName,
                pathConfig.triggerColliderPath,
                pathConfig.curveDuration > 0 ? pathConfig.curveDuration : 1.0f,
                points
            );
        }

        // Clear the key after use
        EditorPrefs.DeleteKey(PREFS_KEY);
    }

    /// <summary>
    /// Configures a single animation path on a MetaXRPlaceAndAnimate component
    /// using SerializedObject for cross-assembly access.
    ///
    /// <paramref name="pathPointData"/> is a flat array of Vector3 triplets:
    ///   [pos0, rot0, scale0, pos1, rot1, scale1, ...]
    /// Each set of 3 defines one path point (position, rotation as Euler, scale).
    /// </summary>
    public static void ConfigurePath(
        string targetObjectPath,
        string pathName,
        string triggerColliderPath,
        float curveDuration,
        Vector3[] pathPointData)
    {
        var go = GameObject.Find(targetObjectPath);
        if (go == null)
        {
            Debug.LogError("[PAA] Target object not found: " + targetObjectPath);
            return;
        }

        // Find the MetaXRPlaceAndAnimate component by type name (cross-assembly safe)
        Component paa = null;
        foreach (var comp in go.GetComponents<Component>())
        {
            if (comp != null && comp.GetType().Name == "MetaXRPlaceAndAnimate")
            {
                paa = comp;
                break;
            }
        }

        if (paa == null)
        {
            Debug.LogError("[PAA] MetaXRPlaceAndAnimate not found on: " + targetObjectPath);
            return;
        }

        if (pathPointData.Length % 3 != 0 || pathPointData.Length < 6)
        {
            Debug.LogError("[PAA] pathPointData must have at least 6 elements (2 points x 3 vectors). Got: " + pathPointData.Length);
            return;
        }

        int numPoints = pathPointData.Length / 3;

        // Resolve trigger collider
        Collider triggerCollider = null;
        if (!string.IsNullOrEmpty(triggerColliderPath))
        {
            var triggerGO = GameObject.Find(triggerColliderPath);
            if (triggerGO != null)
                triggerCollider = triggerGO.GetComponent<Collider>();
            else
                Debug.LogWarning("[PAA] Trigger collider object not found: " + triggerColliderPath);
        }

        // Use SerializedObject to manipulate across assembly boundaries
        var so = new SerializedObject(paa);
        var pathsProp = so.FindProperty("_animationPaths");

        if (pathsProp == null)
        {
            Debug.LogError("[PAA] Could not find '_animationPaths' property on component");
            return;
        }

        Undo.RecordObject(paa, "Configure PlaceAndAnimate Path");

        // Add a new element to the _animationPaths array
        int newIndex = pathsProp.arraySize;
        pathsProp.InsertArrayElementAtIndex(newIndex);
        var newPath = pathsProp.GetArrayElementAtIndex(newIndex);

        // Set PathName
        var pathNameProp = newPath.FindPropertyRelative("PathName");
        if (pathNameProp != null) pathNameProp.stringValue = pathName;

        // Set TriggerCollider
        var triggerProp = newPath.FindPropertyRelative("TriggerCollider");
        if (triggerProp != null) triggerProp.objectReferenceValue = triggerCollider;

        // Set MovementCurve (EaseInOut from 0 to curveDuration)
        var curveProp = newPath.FindPropertyRelative("MovementCurve");
        if (curveProp != null)
            curveProp.animationCurveValue = AnimationCurve.EaseInOut(0, 0, curveDuration, 1);

        // Set PathPoints
        var pointsProp = newPath.FindPropertyRelative("PathPoints");
        if (pointsProp != null)
        {
            // Clear any default entries
            pointsProp.ClearArray();

            for (int i = 0; i < numPoints; i++)
            {
                pointsProp.InsertArrayElementAtIndex(i);
                var pointElem = pointsProp.GetArrayElementAtIndex(i);

                var posProp = pointElem.FindPropertyRelative("Position");
                var rotProp = pointElem.FindPropertyRelative("Rotation");
                var scaleProp = pointElem.FindPropertyRelative("Scale");

                if (posProp != null) posProp.vector3Value = pathPointData[i * 3];
                if (rotProp != null) rotProp.vector3Value = pathPointData[i * 3 + 1];
                if (scaleProp != null) scaleProp.vector3Value = pathPointData[i * 3 + 2];
            }
        }

        so.ApplyModifiedProperties();
        EditorUtility.SetDirty(paa);
        EditorSceneManager.MarkAllScenesDirty();

        Debug.Log("[PAA] Configured path '" + pathName + "' on " + targetObjectPath +
                  " with " + numPoints + " points (duration: " + curveDuration + "s)");
    }

    // ── JSON Config Classes ──────────────────────────────────────────────────

    [System.Serializable]
    private class PAAConfig
    {
        public string targetObject;
        public PAAPathConfig[] paths;
    }

    [System.Serializable]
    private class PAAPathConfig
    {
        public string pathName;
        public string triggerColliderPath;
        public float curveDuration;
        public PAAPointConfig[] points;
    }

    [System.Serializable]
    private class PAAPointConfig
    {
        public string position;
        public string rotation;
        public string scale;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private static Vector3 ParseVector3(string s, Vector3 fallback = default)
    {
        if (string.IsNullOrEmpty(s)) return fallback;
        var parts = s.Split(',');
        if (parts.Length != 3) return fallback;
        if (float.TryParse(parts[0].Trim(), System.Globalization.NumberStyles.Float,
                System.Globalization.CultureInfo.InvariantCulture, out float x) &&
            float.TryParse(parts[1].Trim(), System.Globalization.NumberStyles.Float,
                System.Globalization.CultureInfo.InvariantCulture, out float y) &&
            float.TryParse(parts[2].Trim(), System.Globalization.NumberStyles.Float,
                System.Globalization.CultureInfo.InvariantCulture, out float z))
            return new Vector3(x, y, z);
        return fallback;
    }
}
