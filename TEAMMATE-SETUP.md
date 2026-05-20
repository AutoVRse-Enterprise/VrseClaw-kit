# VRseClaw Kit — Teammate Setup Guide

Complete walkthrough for installing VRseClaw Kit on a new machine, including troubleshooting for known gotchas discovered during our first install attempt.

Estimated time: **30-45 minutes** for a clean install on a machine with all prerequisites already installed. First-time Unity import can add 10-15 min.

---

## Part 1 — Verify prerequisites BEFORE running setup.js

The setup script will hard-fail if any of these are missing. Check each one.

### 1.1 Software

In PowerShell:

```powershell
node --version          # Must be v18.x or higher
git --version           # Any recent version
claude --version        # Claude Code CLI, prints a version
```

If `claude` is missing:
- Install Claude Code from https://claude.com/claude-code
- Run `claude` once and sign in to an Anthropic account that has access to `claude-opus-4-7`

### 1.2 Unity Editor

- Open Unity Hub
- Verify Unity **2021.3 LTS or later** is installed (2022.3.x or 2023.x or 6.x all work)
- The teammate's project must be created/opened with this version

### 1.3 PowerShell execution policy (Windows only)

By default PowerShell blocks npm scripts. Run this ONCE per user account:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Type `Y` when prompted. This is Microsoft's recommended default for development machines.

### 1.4 The teammate's Unity project must be VRseBuilder-ready

The kit does NOT bundle the VRseBuilder SDK. The teammate's Unity project must already have:

- `<unity-project>/Assets/VRseBuilder/_Core/` folder existing on disk

If missing: install VRseBuilder via your team's internal channel BEFORE proceeding.

### 1.5 ⭐ CRITICAL: Newtonsoft.Json package in the Unity project

**This is the single biggest gotcha we hit.** Unity 2022.3+ does NOT ship with Newtonsoft.Json by default, but the MCP plugin needs it.

**Install it BEFORE running setup.js:**

1. Open Unity Hub → open the teammate's Unity project. Wait for it to fully load (5-15 min first time).
2. **Window → Package Manager**.
3. Top-left dropdown: switch from "In Project" to **"Unity Registry"**.
4. Search for **`Newtonsoft Json`** (or `com.unity.nuget.newtonsoft-json`).
5. Click the package, click **Install** on the right panel.
6. Wait ~30 seconds for import.
7. Verify by switching dropdown back to **"In Project"** — `Newtonsoft Json` should be listed.
8. **Close Unity completely** (File → Exit). We'll reopen after setup.js.

Skip this step and the MCP plugin will fail to compile silently — Unity Console will appear empty and the agent will report "no MCP tools available."

---

## Part 2 — Clean install (the main path)

### 2.1 Clone the kit

```powershell
cd D:\                    # or wherever they want the kit
git clone https://github.com/AutoVRse-Enterprise/VrseClaw-kit.git
cd VrseClaw-kit
```

### 2.2 Run the installer

```powershell
node setup.js
```

Answer the three prompts:

| Prompt | What to type |
|--------|-------------|
| `CONSOLE_HOME` | Press **Enter** (default = `<clone>/console`) |
| `UNITY_PROJECT` | Full absolute path to their Unity project, e.g. `D:\Coca Cola\Coca Cola vrse-builder` |
| `MCP_SERVER` | Press **Enter** (default = `<clone>/unity-mcp-pro/server/build/index.js`) |

Expected summary at the end:
```
✓ 41 skill file(s) installed
✓ 16 editor helper(s) installed
✓ 33 MCP plugin file(s) installed
✓ 3 template(s) rendered
✓ N file(s) backed up (.pre-vrse-install.bak)

verify.js: 0 errors, 0-2 warnings
```

The 2 warnings about `C:/VrseBot` paths are benign — they're documentation examples in two SKILL.md files, not load-bearing references. Ignore them.

### 2.3 Install console dependencies

```powershell
cd console
npm install
```

Takes 2-5 minutes. Ignore deprecation warnings about `util._extend`.

After it finishes:
```powershell
npx tsc --noEmit -p tsconfig.json
# Expected: silent exit (no output, exit code 0)
```

### 2.4 Open Unity and verify the plugin compiles

1. Open Unity Hub, open the project (`UNITY_PROJECT` path from 2.2).
2. Wait until the spinner in the bottom-right of Unity finishes (look for "Compiling..." or "Importing...").
3. **Window → General → Console** to open the Console window.
4. Top-right of the Console window — verify **all three filter icons** are toggled ON:
   - `(i)` Info — must be highlighted
   - `⚠` Warning — must be highlighted
   - `❌` Error — must be highlighted

5. Look for the success indicators:
   - ✅ Console message: **`[MCP] WebSocket server listening on port 6605`**
   - ✅ Top menubar contains: **`VRseBatch → Run Batch Tasks`**

6. Verify port 6605 is listening (in PowerShell):
   ```powershell
   Get-NetTCPConnection -LocalPort 6605
   ```
   Expected: one row with `State: Listen`.

**Do not proceed until all four checks succeed.** If any fail, jump to Part 4 (troubleshooting).

### 2.5 Launch the web console

In a NEW PowerShell window (leave Unity open):

```powershell
cd D:\VrseClaw\VrseClaw-kit\console     # adjust path as needed
npm run dev
```

Expected output (all four lines must appear):

```
[0]    ▲ Next.js 15.5.14
[0]    - Local: http://localhost:3000
[0]  ✓ Ready in 1413ms
[1] [HttpApi] Internal API listening on port 3099
[1] [WsServer] WebSocket server listening on port 3001
```

If you only see the `[0]` lines, the ts-node server crashed — scroll up in the terminal for the actual error message.

### 2.6 Browser test

1. Open `http://localhost:3000` in any browser.
2. Click **Enter Console**.
3. You should see the chooser page (New Project / Existing Project columns).
4. Click **Existing Project** to test the MCP path:
   - Enter art_scene, dev_scene, story_json paths from their project
   - Submit
5. Watch the prime build run. If the agent successfully uses `screenshot` or `scan_enhanced` tools, the full chain is working.

---

## Part 3 — Clean reset (if first attempt failed)

Use this if you got the half-installed state from a failed first try and want to restart from scratch.

### 3.1 Stop everything

```powershell
# In the npm run dev window: press Ctrl+C
# Close Unity Editor: File → Exit
# Close browser tabs on localhost:3000
```

### 3.2 Wipe the installed state

```powershell
# Adjust paths for your machine — these examples use the Coca Cola project
$UnityProj = "D:\Coca Cola\Coca Cola vrse-builder"
$Kit       = "D:\VrseClaw\VrseClaw-kit"
$Skills    = "$env:USERPROFILE\.claude\skills"

# Skills (the 9 VRse skill folders)
Remove-Item -Recurse -Force $Skills -ErrorAction SilentlyContinue

# Unity MCP plugin
Remove-Item -Recurse -Force "$UnityProj\Assets\plugin" -ErrorAction SilentlyContinue
Remove-Item -Force "$UnityProj\Assets\plugin.meta" -ErrorAction SilentlyContinue

# Editor helpers (the 16 .cs/.py files from vrse-editor-helpers/)
@(
    "TempVRseConverter", "VRseBatchSetup", "build_story",
    "MissingReferencesHunter", "RemoveMissingScripts", "StoryJsonAutoValidator"
) | ForEach-Object {
    Remove-Item -Force "$UnityProj\Assets\Editor\$_.*" -ErrorAction SilentlyContinue
}

# Restore Unity project CLAUDE.md from backup (if a backup exists)
if (Test-Path "$UnityProj\CLAUDE.md.pre-vrse-install.bak") {
    Move-Item -Force "$UnityProj\CLAUDE.md.pre-vrse-install.bak" "$UnityProj\CLAUDE.md"
} else {
    Remove-Item -Force "$UnityProj\CLAUDE.md" -ErrorAction SilentlyContinue
}

# The kit folder
Remove-Item -Recurse -Force $Kit

# Verify all three are gone
Test-Path $Skills        # should be False
Test-Path "$UnityProj\Assets\plugin"        # should be False
Test-Path $Kit           # should be False
```

### 3.3 Install Newtonsoft.Json in Unity (Part 1.5 — CRITICAL)

Don't skip this. See Part 1.5 above for the full step-by-step.

### 3.4 Re-clone and rerun setup.js

Continue from Part 2.1 above. The clean reset path is now done.

---

## Part 4 — Troubleshooting

### 4.1 Symptom: `Internal API unreachable: fetch failed` in browser

**Cause:** The ts-node server process crashed or didn't start.

**Fix:**
- Look at the `npm run dev` terminal — scroll up to find the actual error message
- Most common: a database schema error like `no such column: parent_build_id` → re-pull the latest kit (`git pull`) which has the fix
- Restart `npm run dev`

### 4.2 Symptom: PowerShell says `npm.ps1 cannot be loaded because running scripts is disabled`

**Cause:** Default PowerShell execution policy blocks unsigned scripts.

**Fix:**
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
# Type Y when prompted
```

### 4.3 Symptom: Unity Console is empty after opening the project

**Three possible causes:**

**A) Console filter icons are toggled off** (most common)
- Look at top-right of Console window — there are three icons: `(i)` `⚠` `❌`
- All three must be highlighted/pressed
- Click any that are dim to enable them

**B) Newtonsoft.Json package is missing**
- Window → Package Manager → In Project → look for "Newtonsoft Json"
- If missing: install per Part 1.5

**C) Plugin folder wasn't installed**
- Check: `ls "<UNITY_PROJECT>\Assets\plugin\Editor"` — should show 4+ files
- If missing: re-run `node setup.js`

### 4.4 Symptom: Build runs but agent says "no MCP tools available"

**Cause:** The Claude Agent SDK started but couldn't load the Unity MCP server.

**Diagnostics:**
1. Is Unity open with the project loaded? (Required.)
2. `Get-NetTCPConnection -LocalPort 6605` — does port 6605 show as listening?
   - If no → Unity's MCP plugin isn't running. Go to 4.3.
3. Does `.env.local` have `UNITY_MCP_SERVER_PATH=...` pointing to a file that exists?
   ```powershell
   type "<CONSOLE_HOME>\.env.local"
   ```
4. `Invoke-RestMethod -Uri http://localhost:3099/mcp/status` — what does it return?

### 4.5 Symptom: Build hangs with "Pipeline incomplete" or no progress

**Cause:** Claude Code not logged in, or account doesn't have `claude-opus-4-7` access.

**Fix:**
- In terminal: `claude` → sign in if not already
- Confirm the logged-in account has Claude Pro/Team/Enterprise with opus access

### 4.6 Symptom: Unity Console shows red errors mentioning the plugin

| Error | Fix |
|-------|-----|
| `Newtonsoft.Json could not be resolved` | Install per Part 1.5 |
| `WebSocketSharp not found` | `Assets → Reimport All`, wait 1-2 min |
| `Port 6605 already in use` | Close all other Unity instances, reopen just one |
| `Multiple precompiled assemblies` | Delete `Assets/plugin/` entirely, re-run setup.js |
| `Type 'UnityEngine.X' not found` | Unity version too old — must be 2021.3 LTS or later |

### 4.7 Symptom: `[MCP] WebSocket server listening on port 6605` appears in Unity, but console says MCP disconnected

**Cause:** Console can spawn the MCP server but the server can't reach Unity. Usually a stale Unity process.

**Fix:**
1. Close Unity completely.
2. In Task Manager, kill any remaining `Unity.exe` processes.
3. Reopen the project. Wait for `[MCP]` message.
4. Restart `npm run dev`.

---

## Part 5 — Verification checklist

Run through this once after install to confirm everything works:

```powershell
# 1. Skills installed
ls "$env:USERPROFILE\.claude\skills"
# Expected: 9 folders (vrse-module-pipeline, interpreting-storyboard-specs, etc.)

# 2. Unity MCP plugin installed
ls "<UNITY_PROJECT>\Assets\plugin\Editor"
# Expected: McpPlugin.cs, WebSocketServer.cs, CommandRouter.cs, com.unity-mcp-pro.editor.asmdef + others

# 3. Editor helpers installed
ls "<UNITY_PROJECT>\Assets\Editor" | findstr "TempVRseConverter VRseBatchSetup"
# Expected: both .cs files listed

# 4. .env.local generated correctly
type "<CONSOLE_HOME>\.env.local"
# Expected: VRSEBOT_CWD, UNITY_MCP_SERVER_PATH, ports — all real paths, no {{...}} tokens

# 5. Three server ports listening (after npm run dev)
Get-NetTCPConnection -LocalPort 3000,3001,3099 | Select-Object LocalPort,State
# Expected: all three Listen

# 6. Unity MCP port listening
Get-NetTCPConnection -LocalPort 6605
# Expected: one Listen row

# 7. Internal API responds
Invoke-RestMethod -Uri http://localhost:3099/queue
# Expected: { queueDepth: 0, activeBuildId: null, isRunning: false }

# 8. MCP status endpoint
Invoke-RestMethod -Uri http://localhost:3099/mcp/status
# Expected: { connected: true, ... }
```

If all 8 checks pass → install is fully verified.

---

## Part 6 — Daily workflow once installed

```powershell
# Window 1: Unity Editor (open via Unity Hub — keep it running while working)

# Window 2: Web console
cd <CONSOLE_HOME>
npm run dev

# Then: http://localhost:3000 in browser
```

To stop: `Ctrl+C` in the `npm run dev` window, close Unity.

To update the kit later:
```powershell
cd <kit-root>
git pull
node setup.js     # idempotent — safe to re-run
cd console
# only run npm install if package.json changed
```

---

## Part 7 — Known kit-side bugs we've fixed

These are fixed in the kit's `main` branch on GitHub. If the teammate cloned before the fix dates, they need to `git pull`.

| Bug | Symptom | Fixed in commit |
|-----|---------|-----------------|
| Index created before column exists | `SQLITE_ERROR: no such column: parent_build_id` on first `npm run dev` | `5e16034` |
| MCP server node_modules not installed by setup.js | Unity MCP Pro window stuck on "Waiting for MCP server..." even during builds. Console shows `Internal API unreachable` or agent reports "no MCP tools available". Standalone test fails with `ERR_MODULE_NOT_FOUND: Cannot find package '@modelcontextprotocol/sdk'` | (next push) |

To check the teammate is on the latest:
```powershell
cd <kit-root>
git log --oneline -5
git pull
```

**For users who hit the MCP deps bug before the fix:** quick manual unblock without re-running setup.js:
```powershell
cd <kit-root>\unity-mcp-pro\server
npm install
```
~30-60 sec. The setup.js fix runs this automatically going forward.

---

## Quick reference — what each piece does

| Component | Location | Purpose |
|-----------|----------|---------|
| **Web console** | `<CONSOLE_HOME>` (Next.js app) | Browser UI at localhost:3000 |
| **HTTP API + WS server** | Inside `npm run dev` (ts-node) | Backend on ports 3001 + 3099 |
| **Skills** | `~/.claude/skills/` (9 folders) | Agent's pipeline instructions |
| **Unity MCP plugin** | `<UNITY_PROJECT>/Assets/plugin/` | Listens on port 6605 inside Unity |
| **Unity MCP server** | `<kit>/unity-mcp-pro/server/build/index.js` | Bridges Claude Agent SDK to Unity's port 6605 |
| **Editor helpers** | `<UNITY_PROJECT>/Assets/Editor/*.cs, *.py` | VRseBatchSetup, TempVRseConverter, etc. |
| **Claude session JSONL** | `~/.claude/sessions/{sessionId}.jsonl` | Persists agent memory across corrections |
| **Build DB** | `<CONSOLE_HOME>/data/builds.db` | SQLite — stores build history, logs, activity |

---

## Need help?

If the teammate hits something not covered here, the most useful info to send back is:

1. Screenshot of Unity Console (with all filter icons enabled)
2. Output of `Get-NetTCPConnection -LocalPort 3000,3001,3099,6605`
3. Last 50 lines of the `npm run dev` terminal
4. Output of `type "<CONSOLE_HOME>\.env.local"`

These four together pinpoint 95% of install issues.
