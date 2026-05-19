using System;
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace UnityMcpPro
{
    public class SpatialCommands : BaseCommand
    {
        public static void Register(CommandRouter router)
        {
            router.Register("spatial_analyze_scene", AnalyzeScene);
            router.Register("spatial_get_bounds", GetBounds);
            router.Register("spatial_raycast", SpatialRaycast);
            router.Register("spatial_find_surface", FindSurface);
            router.Register("spatial_check_placement", CheckPlacement);
            router.Register("spatial_probe_surfaces", ProbeSurfaces);
        }

        // ──────────────────────────────────────────────
        // Helper: format Vector3 consistently
        // ──────────────────────────────────────────────
        private static string V3(Vector3 v) => $"Vector3({v.x:F3},{v.y:F3},{v.z:F3})";

        // ──────────────────────────────────────────────
        // Helper: compute world-space bounds encapsulating all child renderers
        // ──────────────────────────────────────────────
        private static bool TryGetWorldBounds(GameObject go, bool includeChildren, out Bounds bounds)
        {
            Renderer[] renderers = includeChildren
                ? go.GetComponentsInChildren<Renderer>(true)
                : go.GetComponents<Renderer>();

            bounds = default;
            bool found = false;

            foreach (var r in renderers)
            {
                // Skip particle systems and trail renderers — they have volatile bounds
                if (r is ParticleSystemRenderer || r is TrailRenderer) continue;

                if (!found)
                {
                    bounds = r.bounds;
                    found = true;
                }
                else
                {
                    bounds.Encapsulate(r.bounds);
                }
            }

            // Fallback: try colliders if no renderers
            if (!found)
            {
                Collider[] colliders = includeChildren
                    ? go.GetComponentsInChildren<Collider>(true)
                    : go.GetComponents<Collider>();

                foreach (var c in colliders)
                {
                    if (!found)
                    {
                        bounds = c.bounds;
                        found = true;
                    }
                    else
                    {
                        bounds.Encapsulate(c.bounds);
                    }
                }
            }

            return found;
        }

        // ──────────────────────────────────────────────
        // Helper: compute 6 face centers from AABB
        // ──────────────────────────────────────────────
        private static Dictionary<string, object> ComputeSurfaces(Bounds b)
        {
            return new Dictionary<string, object>
            {
                { "top",    V3(new Vector3(b.center.x, b.max.y, b.center.z)) },
                { "bottom", V3(new Vector3(b.center.x, b.min.y, b.center.z)) },
                { "front",  V3(new Vector3(b.center.x, b.center.y, b.max.z)) },
                { "back",   V3(new Vector3(b.center.x, b.center.y, b.min.z)) },
                { "right",  V3(new Vector3(b.max.x, b.center.y, b.center.z)) },
                { "left",   V3(new Vector3(b.min.x, b.center.y, b.center.z)) }
            };
        }

        // ──────────────────────────────────────────────
        // Helper: classify object by shape and hierarchy
        // ──────────────────────────────────────────────
        private static string ClassifyObject(GameObject go, Bounds bounds)
        {
            float width  = bounds.size.x;
            float height = bounds.size.y;
            float depth  = bounds.size.z;

            bool hasManyChildren = go.transform.childCount >= 3;
            bool isFlat = height < 0.15f && (width > 0.3f || depth > 0.3f);
            bool isVerticalFlat = (width < 0.15f || depth < 0.15f) && height > 0.3f;

            if (hasManyChildren) return "mechanism";
            if (isFlat) return "surface";
            if (isVerticalFlat) return "panel";
            return "object";
        }

        // ──────────────────────────────────────────────
        // Helper: add temporary MeshColliders to objects without colliders
        //         Returns list of added colliders for cleanup
        // ──────────────────────────────────────────────
        private static List<MeshCollider> AddTempColliders()
        {
            var added = new List<MeshCollider>();
            var filters = UnityEngine.Object.FindObjectsOfType<MeshFilter>();

            foreach (var mf in filters)
            {
                if (mf.sharedMesh == null) continue;
                if (mf.GetComponent<Collider>() != null) continue;

                var mc = mf.gameObject.AddComponent<MeshCollider>();
                added.Add(mc);
            }

            // Force physics update so raycasts see new colliders
            Physics.SyncTransforms();
            return added;
        }

        private static void RemoveTempColliders(List<MeshCollider> colliders)
        {
            foreach (var mc in colliders)
            {
                if (mc != null)
                    UnityEngine.Object.DestroyImmediate(mc);
            }
        }

        // ══════════════════════════════════════════════
        // TOOL 1: spatial_analyze_scene
        // ══════════════════════════════════════════════
        private static object AnalyzeScene(Dictionary<string, object> p)
        {
            string filterTag = GetStringParam(p, "filter_tag");
            float filterRadius = GetFloatParam(p, "filter_radius", -1f);
            string centerStr = GetStringParam(p, "center");
            bool includeSurfaces = GetBoolParam(p, "include_surfaces", true);
            int gridRes = GetIntParam(p, "grid_resolution", 10);

            Vector3 filterCenter = Vector3.zero;
            bool useRadiusFilter = filterRadius > 0 && !string.IsNullOrEmpty(centerStr);
            if (useRadiusFilter)
                filterCenter = TypeParser.ParseVector3(centerStr);

            // Gather all renderers in the scene
            var allRenderers = UnityEngine.Object.FindObjectsOfType<Renderer>();

            // Deduplicate to root GameObjects (don't list every child separately)
            var processedRoots = new HashSet<int>();
            var objectList = new List<object>();
            Bounds sceneBounds = default;
            bool sceneBoundsInit = false;

            foreach (var renderer in allRenderers)
            {
                if (renderer is ParticleSystemRenderer || renderer is TrailRenderer) continue;

                // Walk up to the highest parent that has a Renderer child
                // Use the immediate parent with a name (not the scene root)
                GameObject go = renderer.gameObject;
                Transform root = go.transform;
                while (root.parent != null && root.parent.parent != null)
                {
                    // Stop if parent is a scene root or has many children (it's a container)
                    if (root.parent.GetComponent<Renderer>() == null && root.parent.childCount > 5)
                        break;
                    root = root.parent;
                }
                go = root.gameObject;

                int id = go.GetInstanceID();
                if (processedRoots.Contains(id)) continue;
                processedRoots.Add(id);

                // Tag filter
                if (!string.IsNullOrEmpty(filterTag) && !go.CompareTag(filterTag)) continue;

                // Compute bounds
                if (!TryGetWorldBounds(go, true, out Bounds bounds)) continue;

                // Radius filter
                if (useRadiusFilter && Vector3.Distance(bounds.center, filterCenter) > filterRadius) continue;

                // Update scene bounds
                if (!sceneBoundsInit)
                {
                    sceneBounds = bounds;
                    sceneBoundsInit = true;
                }
                else
                {
                    sceneBounds.Encapsulate(bounds);
                }

                // Build children info (only direct children with transforms)
                var children = new List<object>();
                foreach (Transform child in go.transform)
                {
                    children.Add(new Dictionary<string, object>
                    {
                        { "name", child.name },
                        { "localPosition", V3(child.localPosition) }
                    });
                }

                string classification = ClassifyObject(go, bounds);

                objectList.Add(new Dictionary<string, object>
                {
                    { "name", go.name },
                    { "path", GetGameObjectPath(go) },
                    { "classification", classification },
                    { "worldPosition", V3(go.transform.position) },
                    { "worldRotation", V3(go.transform.eulerAngles) },
                    { "bounds", new Dictionary<string, object>
                        {
                            { "center", V3(bounds.center) },
                            { "size", V3(bounds.size) },
                            { "min", V3(bounds.min) },
                            { "max", V3(bounds.max) }
                        }
                    },
                    { "surfaces", ComputeSurfaces(bounds) },
                    { "children", children },
                    { "isStatic", go.isStatic },
                    { "hasCollider", go.GetComponentInChildren<Collider>() != null }
                });
            }

            // Surface discovery via raycasting
            var discoveredSurfaces = new List<object>();
            if (includeSurfaces && sceneBoundsInit)
            {
                List<MeshCollider> tempColliders = null;
                try
                {
                    tempColliders = AddTempColliders();

                    float xMin = sceneBounds.min.x;
                    float xMax = sceneBounds.max.x;
                    float zMin = sceneBounds.min.z;
                    float zMax = sceneBounds.max.z;
                    float yTop = sceneBounds.max.y + 2f;

                    // Downward rays for horizontal surfaces
                    for (int ix = 0; ix < gridRes; ix++)
                    {
                        for (int iz = 0; iz < gridRes; iz++)
                        {
                            float x = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / gridRes);
                            float z = Mathf.Lerp(zMin, zMax, (iz + 0.5f) / gridRes);
                            Vector3 origin = new Vector3(x, yTop, z);

                            if (Physics.Raycast(origin, Vector3.down, out RaycastHit hit, yTop - sceneBounds.min.y + 5f))
                            {
                                // Only record roughly horizontal surfaces (normal.y > 0.7)
                                if (hit.normal.y > 0.7f)
                                {
                                    discoveredSurfaces.Add(new Dictionary<string, object>
                                    {
                                        { "type", "horizontal" },
                                        { "point", V3(hit.point) },
                                        { "normal", V3(hit.normal) },
                                        { "objectName", hit.collider.gameObject.name },
                                        { "objectPath", GetGameObjectPath(hit.collider.gameObject) }
                                    });
                                }
                            }
                        }
                    }

                    // Deduplicate surfaces: group by object name + similar Y height
                    var deduped = new List<object>();
                    var seen = new HashSet<string>();
                    foreach (Dictionary<string, object> surf in discoveredSurfaces)
                    {
                        string name = surf["objectName"].ToString();
                        string point = surf["point"].ToString();
                        // Extract Y from "Vector3(x,y,z)"
                        string key = name + "_" + point.Split(',')[1].Substring(0, 4);
                        if (seen.Contains(key)) continue;
                        seen.Add(key);
                        deduped.Add(surf);
                    }
                    discoveredSurfaces = deduped;
                }
                finally
                {
                    if (tempColliders != null)
                        RemoveTempColliders(tempColliders);
                }
            }

            return new Dictionary<string, object>
            {
                { "success", true },
                { "objectCount", objectList.Count },
                { "sceneBounds", sceneBoundsInit ? new Dictionary<string, object>
                    {
                        { "min", V3(sceneBounds.min) },
                        { "max", V3(sceneBounds.max) }
                    } : null
                },
                { "objects", objectList },
                { "discoveredSurfaces", discoveredSurfaces }
            };
        }

        // ══════════════════════════════════════════════
        // TOOL 2: spatial_get_bounds
        // ══════════════════════════════════════════════
        private static object GetBounds(Dictionary<string, object> p)
        {
            string goPath = GetStringParam(p, "game_object_path");
            bool includeChildren = GetBoolParam(p, "include_children", true);

            if (string.IsNullOrEmpty(goPath))
                throw new ArgumentException("game_object_path is required");

            var go = FindGameObject(goPath);

            if (!TryGetWorldBounds(go, includeChildren, out Bounds bounds))
                throw new ArgumentException($"No Renderer or Collider found on '{goPath}' — cannot compute bounds");

            return new Dictionary<string, object>
            {
                { "success", true },
                { "name", go.name },
                { "path", GetGameObjectPath(go) },
                { "worldPosition", V3(go.transform.position) },
                { "worldRotation", V3(go.transform.eulerAngles) },
                { "bounds", new Dictionary<string, object>
                    {
                        { "center", V3(bounds.center) },
                        { "size", V3(bounds.size) },
                        { "min", V3(bounds.min) },
                        { "max", V3(bounds.max) }
                    }
                },
                { "surfaces", ComputeSurfaces(bounds) }
            };
        }

        // ══════════════════════════════════════════════
        // TOOL 3: spatial_raycast
        // ══════════════════════════════════════════════
        private static object SpatialRaycast(Dictionary<string, object> p)
        {
            string originStr = GetStringParam(p, "origin");
            string directionStr = GetStringParam(p, "direction");
            float maxDist = GetFloatParam(p, "max_distance", 1000f);
            bool addTemp = GetBoolParam(p, "add_temp_colliders", true);

            if (string.IsNullOrEmpty(originStr))
                throw new ArgumentException("origin is required (e.g. '2.0,3.0,1.5')");
            if (string.IsNullOrEmpty(directionStr))
                throw new ArgumentException("direction is required (e.g. '0,-1,0')");

            var origin = TypeParser.ParseVector3(originStr);
            var direction = TypeParser.ParseVector3(directionStr).normalized;

            List<MeshCollider> tempColliders = null;
            try
            {
                if (addTemp)
                    tempColliders = AddTempColliders();

                if (Physics.Raycast(origin, direction, out RaycastHit hit, maxDist))
                {
                    return new Dictionary<string, object>
                    {
                        { "success", true },
                        { "hit", true },
                        { "point", V3(hit.point) },
                        { "normal", V3(hit.normal) },
                        { "distance", hit.distance },
                        { "objectName", hit.collider.gameObject.name },
                        { "objectPath", GetGameObjectPath(hit.collider.gameObject) }
                    };
                }

                return new Dictionary<string, object>
                {
                    { "success", true },
                    { "hit", false },
                    { "message", "No surface hit along the ray" }
                };
            }
            finally
            {
                if (tempColliders != null)
                    RemoveTempColliders(tempColliders);
            }
        }

        // ══════════════════════════════════════════════
        // TOOL 4: spatial_find_surface
        // ══════════════════════════════════════════════
        private static object FindSurface(Dictionary<string, object> p)
        {
            string targetObj = GetStringParam(p, "target_object");
            string directionStr = GetStringParam(p, "direction", "0,-1,0");
            float offset = GetFloatParam(p, "offset", 1.0f);

            if (string.IsNullOrEmpty(targetObj))
                throw new ArgumentException("target_object is required");

            var go = FindGameObject(targetObj);

            if (!TryGetWorldBounds(go, true, out Bounds bounds))
                throw new ArgumentException($"No Renderer or Collider found on '{targetObj}' — cannot compute bounds");

            var direction = TypeParser.ParseVector3(directionStr).normalized;

            // Compute ray origin: start from the opposite side of the direction, offset from bounds
            Vector3 rayOrigin = bounds.center - direction * (bounds.extents.magnitude + offset);

            List<MeshCollider> tempColliders = null;
            try
            {
                // Ensure the target has a collider
                tempColliders = new List<MeshCollider>();
                var filters = go.GetComponentsInChildren<MeshFilter>();
                foreach (var mf in filters)
                {
                    if (mf.sharedMesh == null) continue;
                    if (mf.GetComponent<Collider>() != null) continue;
                    var mc = mf.gameObject.AddComponent<MeshCollider>();
                    tempColliders.Add(mc);
                }
                Physics.SyncTransforms();

                float maxDist = bounds.extents.magnitude * 2f + offset * 2f;

                if (Physics.Raycast(rayOrigin, direction, out RaycastHit hit, maxDist))
                {
                    // Verify hit is actually on the target object (or its children)
                    if (hit.collider.transform.IsChildOf(go.transform) || hit.collider.gameObject == go)
                    {
                        return new Dictionary<string, object>
                        {
                            { "success", true },
                            { "surfacePoint", V3(hit.point) },
                            { "surfaceNormal", V3(hit.normal) },
                            { "objectName", hit.collider.gameObject.name },
                            { "objectPath", GetGameObjectPath(hit.collider.gameObject) }
                        };
                    }
                }

                // Fallback: return AABB face center for the requested direction
                Vector3 fallbackPoint = bounds.center;
                Vector3 fallbackNormal = -direction;

                if (direction.y < -0.5f)      { fallbackPoint.y = bounds.max.y; fallbackNormal = Vector3.up; }
                else if (direction.y > 0.5f)   { fallbackPoint.y = bounds.min.y; fallbackNormal = Vector3.down; }
                else if (direction.z > 0.5f)   { fallbackPoint.z = bounds.min.z; fallbackNormal = Vector3.back; }
                else if (direction.z < -0.5f)  { fallbackPoint.z = bounds.max.z; fallbackNormal = Vector3.forward; }
                else if (direction.x > 0.5f)   { fallbackPoint.x = bounds.min.x; fallbackNormal = Vector3.left; }
                else if (direction.x < -0.5f)  { fallbackPoint.x = bounds.max.x; fallbackNormal = Vector3.right; }

                return new Dictionary<string, object>
                {
                    { "success", true },
                    { "surfacePoint", V3(fallbackPoint) },
                    { "surfaceNormal", V3(fallbackNormal) },
                    { "objectName", go.name },
                    { "objectPath", GetGameObjectPath(go) },
                    { "fallback", true },
                    { "message", "Raycast missed target mesh — returning AABB face center as fallback" }
                };
            }
            finally
            {
                if (tempColliders != null)
                    RemoveTempColliders(tempColliders);
            }
        }

        // ══════════════════════════════════════════════
        // TOOL 5: spatial_check_placement
        // ══════════════════════════════════════════════
        private static object CheckPlacement(Dictionary<string, object> p)
        {
            string goPath = GetStringParam(p, "game_object_path");
            bool checkSurface = GetBoolParam(p, "check_surface", true);
            bool checkOverlap = GetBoolParam(p, "check_overlap", true);
            bool checkFloor = GetBoolParam(p, "check_floor", true);

            if (string.IsNullOrEmpty(goPath))
                throw new ArgumentException("game_object_path is required");

            var go = FindGameObject(goPath);

            if (!TryGetWorldBounds(go, true, out Bounds bounds))
                throw new ArgumentException($"No Renderer or Collider found on '{goPath}' — cannot check placement");

            var issues = new List<string>();
            var result = new Dictionary<string, object>
            {
                { "success", true },
                { "name", go.name },
                { "worldPosition", V3(go.transform.position) },
                { "boundsMin", V3(bounds.min) },
                { "boundsMax", V3(bounds.max) }
            };

            // Check: is it resting on a surface below?
            if (checkSurface)
            {
                Vector3 rayOrigin = new Vector3(bounds.center.x, bounds.min.y, bounds.center.z);

                List<MeshCollider> tempColliders = null;
                try
                {
                    tempColliders = AddTempColliders();

                    if (Physics.Raycast(rayOrigin, Vector3.down, out RaycastHit hit, 10f))
                    {
                        // Exclude self
                        if (!hit.collider.transform.IsChildOf(go.transform) && hit.collider.gameObject != go)
                        {
                            result["onSurface"] = true;
                            result["surfaceBelow"] = hit.collider.gameObject.name;
                            result["distanceToSurface"] = hit.distance;
                            if (hit.distance > 0.1f)
                                issues.Add($"Floating {hit.distance:F2}m above '{hit.collider.gameObject.name}'");
                        }
                        else
                        {
                            result["onSurface"] = false;
                            result["surfaceBelow"] = "none (hit self)";
                        }
                    }
                    else
                    {
                        result["onSurface"] = false;
                        result["surfaceBelow"] = "none";
                        issues.Add("No surface detected below object within 10m");
                    }
                }
                finally
                {
                    if (tempColliders != null)
                        RemoveTempColliders(tempColliders);
                }
            }

            // Check: is it below the floor (y < -0.05)?
            if (checkFloor)
            {
                bool belowFloor = bounds.min.y < -0.05f;
                result["belowFloor"] = belowFloor;
                if (belowFloor)
                    issues.Add($"Object penetrates floor plane (bounds.min.y = {bounds.min.y:F2})");
            }

            // Check: overlapping other objects?
            if (checkOverlap)
            {
                float checkRadius = bounds.extents.magnitude;
                var nearby = Physics.OverlapSphere(bounds.center, checkRadius);
                var overlapping = new List<string>();

                foreach (var col in nearby)
                {
                    if (col.gameObject == go) continue;
                    if (col.transform.IsChildOf(go.transform)) continue;
                    if (go.transform.IsChildOf(col.transform)) continue;

                    // Check actual bounds intersection
                    Bounds otherBounds = col.bounds;
                    if (bounds.Intersects(otherBounds))
                    {
                        overlapping.Add(col.gameObject.name);
                    }
                }

                result["overlapping"] = overlapping.Count > 0;
                if (overlapping.Count > 0)
                {
                    result["overlappingObjects"] = overlapping;
                    issues.Add($"Overlapping with: {string.Join(", ", overlapping)}");
                }
            }

            result["issues"] = issues;
            result["placementOk"] = issues.Count == 0;

            return result;
        }

        // ══════════════════════════════════════════════
        // TOOL 6: spatial_probe_surfaces
        // ══════════════════════════════════════════════
        private static object ProbeSurfaces(Dictionary<string, object> p)
        {
            string targetObj = GetStringParam(p, "target_object");
            int probeRes = GetIntParam(p, "probe_resolution", 5);
            string axis = GetStringParam(p, "axis", "vertical");
            float clusterTol = GetFloatParam(p, "cluster_tolerance", 0.05f);

            if (string.IsNullOrEmpty(targetObj))
                throw new ArgumentException("target_object is required");

            var go = FindGameObject(targetObj);

            if (!TryGetWorldBounds(go, true, out Bounds bounds))
                throw new ArgumentException($"No Renderer or Collider found on '{targetObj}' — cannot probe");

            // Clamp resolution to sane range
            probeRes = Mathf.Clamp(probeRes, 2, 20);

            // Add temp colliders only to the target object's meshes
            var tempColliders = new List<MeshCollider>();
            try
            {
                var filters = go.GetComponentsInChildren<MeshFilter>();
                foreach (var mf in filters)
                {
                    if (mf.sharedMesh == null) continue;
                    if (mf.GetComponent<Collider>() != null) continue;
                    var mc = mf.gameObject.AddComponent<MeshCollider>();
                    tempColliders.Add(mc);
                }
                Physics.SyncTransforms();

                // Collect all ray hits on the target
                var allHits = new List<ProbeHit>();

                if (axis == "vertical" || axis == "v")
                {
                    // Cast downward rays across XZ grid to find horizontal surfaces
                    ProbeVertical(go, bounds, probeRes, allHits);
                }
                else if (axis == "horizontal_x" || axis == "hx")
                {
                    // Cast along +X across YZ grid to find vertical surfaces perpendicular to X
                    ProbeHorizontal(go, bounds, probeRes, Vector3.right, allHits);
                }
                else if (axis == "horizontal_z" || axis == "hz")
                {
                    // Cast along +Z across XY grid to find vertical surfaces perpendicular to Z
                    ProbeHorizontal(go, bounds, probeRes, Vector3.forward, allHits);
                }
                else if (axis == "all")
                {
                    ProbeVertical(go, bounds, probeRes, allHits);
                    ProbeHorizontal(go, bounds, probeRes, Vector3.right, allHits);
                    ProbeHorizontal(go, bounds, probeRes, Vector3.forward, allHits);
                }
                else
                {
                    throw new ArgumentException($"Unknown axis '{axis}'. Use: vertical, horizontal_x, horizontal_z, or all");
                }

                // Cluster hits into distinct surfaces
                var surfaces = ClusterHits(allHits, axis, clusterTol);

                return new Dictionary<string, object>
                {
                    { "success", true },
                    { "targetName", go.name },
                    { "targetPath", GetGameObjectPath(go) },
                    { "targetBounds", new Dictionary<string, object>
                        {
                            { "min", V3(bounds.min) },
                            { "max", V3(bounds.max) },
                            { "size", V3(bounds.size) }
                        }
                    },
                    { "axis", axis },
                    { "totalHits", allHits.Count },
                    { "surfaceCount", surfaces.Count },
                    { "surfaces", surfaces }
                };
            }
            finally
            {
                RemoveTempColliders(tempColliders);
            }
        }

        // ──────────────────────────────────────────────
        // Probe helpers: data structure
        // ──────────────────────────────────────────────
        private struct ProbeHit
        {
            public Vector3 point;
            public Vector3 normal;
            public string childName;
            public string probeAxis; // "v", "hx", "hz"
        }

        // ──────────────────────────────────────────────
        // Probe helpers: vertical sweep (finds horizontal surfaces)
        // ──────────────────────────────────────────────
        private static void ProbeVertical(GameObject go, Bounds bounds, int res, List<ProbeHit> hits)
        {
            float xMin = bounds.min.x, xMax = bounds.max.x;
            float zMin = bounds.min.z, zMax = bounds.max.z;
            float yTop = bounds.max.y + 0.01f;
            float yBot = bounds.min.y - 0.01f;
            float height = bounds.size.y;

            // Determine Y levels to cast from: top, then interior slices
            // This ensures we find internal shelves that RaycastAll from top alone misses
            // (single-sided meshes block rays at the top surface)
            int ySteps = Mathf.Max(2, Mathf.CeilToInt(height / 0.15f)); // slice every ~15cm
            ySteps = Mathf.Min(ySteps, 20); // cap to avoid excessive rays

            for (int iy = 0; iy < ySteps; iy++)
            {
                // Start from top, step down through interior
                float yOrigin = Mathf.Lerp(yTop, yBot + height * 0.1f, (float)iy / (ySteps - 1));
                float maxDist = yOrigin - yBot;

                for (int ix = 0; ix < res; ix++)
                {
                    for (int iz = 0; iz < res; iz++)
                    {
                        float x = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / res);
                        float z = Mathf.Lerp(zMin, zMax, (iz + 0.5f) / res);
                        var origin = new Vector3(x, yOrigin, z);

                        RaycastHit[] rayHits = Physics.RaycastAll(origin, Vector3.down, maxDist);
                        foreach (var h in rayHits)
                        {
                            if (!IsChildOfTarget(h.collider, go)) continue;
                            // Accept roughly upward-facing normals (horizontal surfaces)
                            if (h.normal.y > 0.5f)
                            {
                                hits.Add(new ProbeHit
                                {
                                    point = h.point,
                                    normal = h.normal,
                                    childName = h.collider.gameObject.name,
                                    probeAxis = "v"
                                });
                            }
                        }
                    }
                }
            }

            // Also cast upward from bottom to catch underside-visible surfaces
            for (int ix = 0; ix < res; ix++)
            {
                for (int iz = 0; iz < res; iz++)
                {
                    float x = Mathf.Lerp(xMin, xMax, (ix + 0.5f) / res);
                    float z = Mathf.Lerp(zMin, zMax, (iz + 0.5f) / res);
                    var origin = new Vector3(x, yBot, z);

                    RaycastHit[] rayHits = Physics.RaycastAll(origin, Vector3.up, height + 0.02f);
                    foreach (var h in rayHits)
                    {
                        if (!IsChildOfTarget(h.collider, go)) continue;
                        // For upward rays, surfaces facing down are the undersides —
                        // but we want the TOP of shelves, so record the hit point
                        // and infer the shelf top is at approximately the same Y
                        // Accept downward-facing normals (underside of a shelf seen from below)
                        if (h.normal.y < -0.5f)
                        {
                            // This is the underside of a surface — the usable top is just above
                            // We record it with an upward normal for the placement system
                            hits.Add(new ProbeHit
                            {
                                point = h.point,
                                normal = Vector3.up,
                                childName = h.collider.gameObject.name,
                                probeAxis = "v"
                            });
                        }
                    }
                }
            }
        }

        // ──────────────────────────────────────────────
        // Probe helpers: horizontal sweep (finds vertical surfaces)
        // ──────────────────────────────────────────────
        private static void ProbeHorizontal(GameObject go, Bounds bounds, int res, Vector3 sweepDir, List<ProbeHit> hits)
        {
            // Determine the two axes perpendicular to sweepDir
            bool sweepX = Mathf.Abs(sweepDir.x) > 0.5f;
            string axisLabel = sweepX ? "hx" : "hz";

            float aMin, aMax; // first perpendicular axis
            float bMin, bMax; // second perpendicular axis
            float sweepStart, sweepLength;

            if (sweepX)
            {
                // Sweep along X, grid over YZ
                aMin = bounds.min.y; aMax = bounds.max.y;
                bMin = bounds.min.z; bMax = bounds.max.z;
                sweepStart = bounds.min.x - 0.01f;
                sweepLength = bounds.size.x + 0.02f;
            }
            else
            {
                // Sweep along Z, grid over XY
                aMin = bounds.min.x; aMax = bounds.max.x;
                bMin = bounds.min.y; bMax = bounds.max.y;
                sweepStart = bounds.min.z - 0.01f;
                sweepLength = bounds.size.z + 0.02f;
            }

            for (int ia = 0; ia < res; ia++)
            {
                for (int ib = 0; ib < res; ib++)
                {
                    float a = Mathf.Lerp(aMin, aMax, (ia + 0.5f) / res);
                    float b = Mathf.Lerp(bMin, bMax, (ib + 0.5f) / res);

                    Vector3 origin;
                    if (sweepX)
                        origin = new Vector3(sweepStart, a, b);
                    else
                        origin = new Vector3(a, b, sweepStart);

                    RaycastHit[] rayHits = Physics.RaycastAll(origin, sweepDir, sweepLength);
                    foreach (var h in rayHits)
                    {
                        if (!IsChildOfTarget(h.collider, go)) continue;
                        // Accept surfaces roughly perpendicular to sweep direction
                        float dotWithSweep = Mathf.Abs(Vector3.Dot(h.normal, sweepDir));
                        if (dotWithSweep > 0.5f)
                        {
                            hits.Add(new ProbeHit
                            {
                                point = h.point,
                                normal = h.normal,
                                childName = h.collider.gameObject.name,
                                probeAxis = axisLabel
                            });
                        }
                    }
                }
            }
        }

        // ──────────────────────────────────────────────
        // Probe helpers: check if collider belongs to target
        // ──────────────────────────────────────────────
        private static bool IsChildOfTarget(Collider col, GameObject target)
        {
            return col.gameObject == target || col.transform.IsChildOf(target.transform);
        }

        // ──────────────────────────────────────────────
        // Probe helpers: cluster hits into distinct surfaces
        // ──────────────────────────────────────────────
        private static List<object> ClusterHits(List<ProbeHit> hits, string axis, float tolerance)
        {
            if (hits.Count == 0)
                return new List<object>();

            // Determine clustering dimension based on probe axis
            // Vertical probes → cluster by Y
            // Horizontal X probes → cluster by X
            // Horizontal Z probes → cluster by Z
            // "all" → group by probeAxis first, then cluster each group

            var groups = new Dictionary<string, List<ProbeHit>>();
            foreach (var h in hits)
            {
                if (!groups.ContainsKey(h.probeAxis))
                    groups[h.probeAxis] = new List<ProbeHit>();
                groups[h.probeAxis].Add(h);
            }

            var allSurfaces = new List<object>();

            foreach (var kv in groups)
            {
                string probeAxis = kv.Key;
                var groupHits = kv.Value;

                // Sort by clustering dimension
                groupHits.Sort((a, b) =>
                {
                    float va = GetClusterValue(a.point, probeAxis);
                    float vb = GetClusterValue(b.point, probeAxis);
                    return va.CompareTo(vb);
                });

                // Greedy clustering
                var clusters = new List<List<ProbeHit>>();
                List<ProbeHit> current = null;
                float currentCenter = 0f;

                foreach (var h in groupHits)
                {
                    float val = GetClusterValue(h.point, probeAxis);
                    if (current == null || Mathf.Abs(val - currentCenter) > tolerance)
                    {
                        current = new List<ProbeHit> { h };
                        clusters.Add(current);
                        currentCenter = val;
                    }
                    else
                    {
                        current.Add(h);
                        // Update running center
                        currentCenter = current.Average(p => GetClusterValue(p.point, probeAxis));
                    }
                }

                // Convert clusters to output
                foreach (var cluster in clusters)
                {
                    float avgClusterVal = cluster.Average(h => GetClusterValue(h.point, probeAxis));
                    float minX = cluster.Min(h => h.point.x);
                    float maxX = cluster.Max(h => h.point.x);
                    float minY = cluster.Min(h => h.point.y);
                    float maxY = cluster.Max(h => h.point.y);
                    float minZ = cluster.Min(h => h.point.z);
                    float maxZ = cluster.Max(h => h.point.z);

                    // Compute center of the surface
                    Vector3 center = new Vector3(
                        cluster.Average(h => h.point.x),
                        cluster.Average(h => h.point.y),
                        cluster.Average(h => h.point.z)
                    );

                    // Average normal
                    Vector3 avgNormal = Vector3.zero;
                    foreach (var h in cluster)
                        avgNormal += h.normal;
                    avgNormal = avgNormal.normalized;

                    // Approximate area based on extent
                    float area;
                    string orientation;
                    if (probeAxis == "v")
                    {
                        area = (maxX - minX) * (maxZ - minZ);
                        orientation = "horizontal";
                    }
                    else if (probeAxis == "hx")
                    {
                        area = (maxY - minY) * (maxZ - minZ);
                        orientation = "vertical_x";
                    }
                    else
                    {
                        area = (maxX - minX) * (maxY - minY);
                        orientation = "vertical_z";
                    }

                    // Most common child name
                    string childName = cluster
                        .GroupBy(h => h.childName)
                        .OrderByDescending(g => g.Count())
                        .First().Key;

                    var surfaceData = new Dictionary<string, object>
                    {
                        { "orientation", orientation },
                        { "center", V3(center) },
                        { "normal", V3(avgNormal) },
                        { "extentMin", V3(new Vector3(minX, minY, minZ)) },
                        { "extentMax", V3(new Vector3(maxX, maxY, maxZ)) },
                        { "approximateArea", (float)Math.Round(area, 4) },
                        { "hitCount", cluster.Count },
                        { "meshName", childName }
                    };

                    // Add the primary coordinate for easy reading
                    if (probeAxis == "v")
                        surfaceData["height"] = (float)Math.Round(avgClusterVal, 4);
                    else if (probeAxis == "hx")
                        surfaceData["xPosition"] = (float)Math.Round(avgClusterVal, 4);
                    else
                        surfaceData["zPosition"] = (float)Math.Round(avgClusterVal, 4);

                    allSurfaces.Add(surfaceData);
                }
            }

            // Sort: horizontal by height descending, vertical by position ascending
            allSurfaces.Sort((a, b) =>
            {
                var da = (Dictionary<string, object>)a;
                var db = (Dictionary<string, object>)b;
                string oa = da["orientation"].ToString();
                string ob = db["orientation"].ToString();
                if (oa != ob) return string.Compare(oa, ob, StringComparison.Ordinal);

                if (da.ContainsKey("height") && db.ContainsKey("height"))
                    return ((float)db["height"]).CompareTo((float)da["height"]); // descending
                return 0;
            });

            return allSurfaces;
        }

        private static float GetClusterValue(Vector3 point, string probeAxis)
        {
            switch (probeAxis)
            {
                case "v":  return point.y;
                case "hx": return point.x;
                case "hz": return point.z;
                default:   return point.y;
            }
        }
    }
}
