using System.IO;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEngine;

/// <summary>
/// Auto-runs VRseBatchSetup.ValidateStoryJSON whenever the configured Story JSON file changes
/// on disk. Closes the "model skipped Step 6.5" failure mode at the editor layer — validator
/// runs regardless of whether the model invokes it, regardless of whether refresh_asset_db
/// is called.
///
/// **Design choice — mtime polling vs AssetPostprocessor:**
///
/// AssetPostprocessor was tried first but doesn't reliably fire for files under
/// `Assets/StreamingAssets/`. Unity treats StreamingAssets as opaque payload (copied
/// verbatim at build time) and skips the normal reimport cycle that would call
/// OnPostprocessAllAssets. Story JSON files live under StreamingAssets — so this approach
/// wouldn't catch model writes via the SDK file API.
///
/// Mtime polling via EditorApplication.update sidesteps the asset pipeline entirely:
/// - Fires on every editor tick (multiple per second)
/// - Throttled to one check per ~2s to keep overhead trivial
/// - Compares cached mtime to current file mtime
/// - Triggers validator (via delayCall) only when mtime changes
///
/// **Re-entry protection:**
/// VRseBatchSetup.ValidatorIsRunning short-circuits the polling loop while the validator
/// is mid-write, so the validator's own write-back doesn't cause an infinite loop.
/// </summary>
public static class StoryJsonAutoValidator
{
    // Throttle: only check the file mtime every N seconds. Editor tick fires very often.
    private const double POLL_INTERVAL_SECONDS = 2.0;

    // Re-read BuildContext.json's storyJson path every N seconds (cached otherwise).
    private const double CONTEXT_RECHECK_SECONDS = 30.0;

    private static double _nextPollTime = 0.0;
    private static double _nextContextRecheckTime = 0.0;
    private static string _cachedStoryJsonPath = null;
    private static System.DateTime _lastSeenWriteTime = System.DateTime.MinValue;
    private static bool _scheduled = false;

    private static bool _registered = false;

    // [InitializeOnLoadMethod] is more reliable than [InitializeOnLoad] for static classes —
    // Unity guarantees this method runs on every domain reload (after recompile or playmode toggle).
    [InitializeOnLoadMethod]
    private static void RegisterPolling()
    {
        if (_registered) return;
        EditorApplication.update += OnEditorUpdate;
        _registered = true;
        Debug.Log("[StoryJsonAutoValidator] Registered file-mtime polling for Story JSON auto-validate");
    }

    /// <summary>Manual registration trigger for diagnostic / re-registration after manual unloads.</summary>
    [MenuItem("VRseBatch/Diagnostic/Register Story JSON Auto-Validator")]
    public static void ManualRegister()
    {
        if (_registered)
        {
            Debug.Log($"[StoryJsonAutoValidator] Already registered. Cached path: '{_cachedStoryJsonPath ?? "<not yet read>"}'. Last seen mtime: {_lastSeenWriteTime:O}");
            return;
        }
        RegisterPolling();
    }

    private static void OnEditorUpdate()
    {
        // Skip while validator is running — the validator's write-back would otherwise re-trigger us.
        if (VRseBatchSetup.ValidatorIsRunning) return;
        if (_scheduled) return;

        var now = EditorApplication.timeSinceStartup;
        if (now < _nextPollTime) return;
        _nextPollTime = now + POLL_INTERVAL_SECONDS;

        // Refresh the Story JSON path occasionally (in case BuildContext.json changes between builds).
        if (now >= _nextContextRecheckTime || _cachedStoryJsonPath == null)
        {
            _cachedStoryJsonPath = ReadStoryJsonPathFromBuildContext();
            _nextContextRecheckTime = now + CONTEXT_RECHECK_SECONDS;
            // First check after re-reading: pin baseline mtime to "now" so we don't false-positive
            // on the first poll after a path change.
            if (!string.IsNullOrEmpty(_cachedStoryJsonPath))
            {
                var fullPath = Path.Combine(Application.dataPath, "..", _cachedStoryJsonPath);
                if (File.Exists(fullPath) && _lastSeenWriteTime == System.DateTime.MinValue)
                {
                    _lastSeenWriteTime = File.GetLastWriteTimeUtc(fullPath);
                }
            }
        }

        if (string.IsNullOrEmpty(_cachedStoryJsonPath)) return;

        var path = Path.Combine(Application.dataPath, "..", _cachedStoryJsonPath);
        if (!File.Exists(path)) return;

        var currentWriteTime = File.GetLastWriteTimeUtc(path);
        if (currentWriteTime <= _lastSeenWriteTime) return;

        // mtime advanced — log immediately, then run validator inline (no delayCall, which can be unreliable on background editor).
        Debug.Log($"[StoryJsonAutoValidator] Story JSON mtime advanced: {_lastSeenWriteTime:O} → {currentWriteTime:O} — running validator inline");
        _lastSeenWriteTime = currentWriteTime;
        _scheduled = true;
        try
        {
            VRseBatchSetup.ValidateStoryJSON();
            // After validator finishes, capture its post-write mtime so we don't re-fire on its own write.
            if (File.Exists(path))
                _lastSeenWriteTime = File.GetLastWriteTimeUtc(path);
        }
        catch (System.Exception e)
        {
            Debug.LogError($"[StoryJsonAutoValidator] Validator threw: {e.Message}\n{e.StackTrace}");
        }
        finally
        {
            _scheduled = false;
        }
    }

    /// <summary>
    /// Read scenePaths.storyJson from Assets/Editor/BuildContext.json without pulling in
    /// a full JSON parser dependency. Returns null if file missing or field absent.
    /// </summary>
    private static string ReadStoryJsonPathFromBuildContext()
    {
        const string contextPath = "Assets/Editor/BuildContext.json";
        if (!File.Exists(contextPath)) return null;

        try
        {
            var json = File.ReadAllText(contextPath);
            var match = Regex.Match(
                json,
                "\"storyJson\"\\s*:\\s*\"([^\"\\\\]*(?:\\\\.[^\"\\\\]*)*)\"",
                RegexOptions.Singleline);
            return match.Success ? match.Groups[1].Value.Replace("\\\"", "\"") : null;
        }
        catch
        {
            return null;
        }
    }
}
