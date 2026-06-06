using UnityEngine;
using UnityEditor;
using System.Linq;

public class TempVRseConverter : MonoBehaviour
{
    [MenuItem("VRseTemp/Create Allen key 3mm Floor Placepoint")]
    static void CreateAllenKey3mmFloorPlacepoint()
    {
        GameObject placepointParent = GameObject.Find("#h3 Placepoint");
        if (placepointParent == null)
        {
            Debug.LogError("Could not find #h3 Placepoint parent.");
            return;
        }

        string prefabPath = "Assets/VRseBuilder/_Multiplayer/Fusion/Prefabs/Interactables/NetworkMetaXRPlacePoint.prefab";
        GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath);
        if (prefab == null)
        {
            Debug.LogError("Could not load NetworkMetaXRPlacePoint prefab at: " + prefabPath);
            return;
        }

        GameObject newPlacepoint = (GameObject)PrefabUtility.InstantiatePrefab(prefab, placepointParent.transform);
        newPlacepoint.name = "Allen key 3mm floor placepoint";

        // Floor position — same X/Z as Allen key 3mm grabbable, Y on floor
        newPlacepoint.transform.localPosition = new Vector3(1.0206f, 0.02f, -2.238724f);
        newPlacepoint.transform.localRotation = Quaternion.Euler(0f, 0f, 0f);
        newPlacepoint.transform.localScale = Vector3.one;

        // Add GameObjectQuery via reflection (runtime assembly)
        var goqType = System.AppDomain.CurrentDomain.GetAssemblies()
            .SelectMany(a => { try { return a.GetTypes(); } catch { return new System.Type[0]; } })
            .FirstOrDefault(t => t.Name == "GameObjectQuery");

        if (goqType != null)
        {
            var goq = newPlacepoint.GetComponent(goqType) ?? newPlacepoint.AddComponent(goqType);
            var idField = goqType.GetField("_ID");
            if (idField != null) idField.SetValue(goq, 124941);
            Debug.Log("Added GameObjectQuery with ID 124941.");
        }
        else
        {
            Debug.LogWarning("GameObjectQuery type not found — add manually.");
        }

        UnityEditor.SceneManagement.EditorSceneManager.MarkSceneDirty(UnityEngine.SceneManagement.SceneManager.GetActiveScene());
        Selection.activeGameObject = newPlacepoint;
        Debug.Log("Created Allen key 3mm floor placepoint at Y=0.02.");
    }
}
