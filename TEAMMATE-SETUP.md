# VRseClaw Kit — Setup Guide

Follow these steps in order. Total time: ~30 min on a clean machine.

## Prerequisites

Install these first. The setup script will fail if any are missing.

- **Node.js 18+** — https://nodejs.org
- **Unity 2021.3 LTS or later** — via Unity Hub
- **Claude Code CLI** — https://claude.com/claude-code, logged in to an account with `claude-opus-4-7` access
- **Git** — https://git-scm.com
- **Your Unity project must already have the VRseBuilder SDK installed** at `<unity-project>/Assets/VRseBuilder/_Core/`

## Step 1 — Fix PowerShell execution policy (Windows)

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Type `Y` when prompted. One-time per user account.

## Step 2 — Install Newtonsoft.Json in your Unity project

Unity 2022.3+ doesn't ship this by default and the MCP plugin needs it.

1. Open Unity Hub → open your project. Wait for it to fully load.
2. **Window → Package Manager**.
3. Top-left dropdown: switch to **"Unity Registry"**.
4. Search **`Newtonsoft Json`** → click → **Install**.
5. Wait ~30 sec for import to finish.
6. **Close Unity completely** (File → Exit).

## Step 3 — Clone and install the kit

```powershell
cd D:\          # or wherever you want it
git clone https://github.com/AutoVRse-Enterprise/VrseClaw-kit.git
cd VrseClaw-kit
node setup.js
```

Answer the three prompts:

- **CONSOLE_HOME** → press Enter (use default)
- **UNITY_PROJECT** → full absolute path to your Unity project (e.g. `D:\MyProject`)
- **MCP_SERVER** → press Enter (use default)

The script installs skills, the console, the MCP server + its dependencies, Unity plugin, and editor helpers. Expected end summary: 41 skills, 16 helpers, 33 MCP files, deps installed, 0 errors.

## Step 4 — Install console dependencies

```powershell
cd console
npm install
```

Takes 2-5 min.

## Step 5 — Open Unity and verify the plugin compiled

1. Open Unity Hub → open your project. Wait for it to finish loading.
2. **Window → General → Console**. With all three filter icons (Info `(i)`, Warning `⚠`, Error `❌`) **enabled** (highlighted), look for:
   - ✅ `[MCP] Unity MCP Pro plugin initialized`
3. **Window → Unity MCP Pro** — opens a status window. Expected: **"Waiting for MCP server..."** (yellow). This is correct — it just means the console isn't running yet.
4. Top menubar → confirm **VRseBatch → Run Batch Tasks** exists (proves editor helpers compiled).

If any of these fail, see Troubleshooting below.

## Step 6 — Start the web console

In a new PowerShell window (leave Unity open):

```powershell
cd D:\VrseClaw\VrseClaw-kit\console
npm run dev
```

Wait until you see all four lines:

```
[0]    ▲ Next.js 15.5.14
[0]    - Local: http://localhost:3000
[0]  ✓ Ready
[1] [HttpApi] Internal API listening on port 3099
[1] [WsServer] WebSocket server listening on port 3001
```

## Step 7 — Confirm MCP is connected

Within ~5 seconds of step 6, the **Unity MCP Pro** window in Unity should flip from "Waiting for MCP server..." to **"Connected (1 session)"** (green).

If it doesn't, see Troubleshooting → "MCP stays Waiting."

## Step 8 — Open the web console

1. Browser → `http://localhost:3000`
2. Click **Enter Console**.
3. Click **New Project** or **Existing Project**.
4. Run a build. The agent should be able to call MCP tools like `screenshot` and `scan_enhanced`.

You're done.

---

## Troubleshooting

### `npm.ps1 cannot be loaded because running scripts is disabled`

Skipped Step 1. Run it now and retry.

### `VRseBuilder SDK not found` from setup.js

Your Unity project doesn't have `Assets/VRseBuilder/_Core/`. Install VRseBuilder first.

### Unity Console is empty (no `[MCP]` message)

Newtonsoft.Json missing. Go back to Step 2.

### Unity MCP Pro window stays on "Waiting for MCP server..."

The MCP server's dependencies didn't install. Run:

```powershell
cd D:\VrseClaw\VrseClaw-kit\unity-mcp-pro\server
npm install
```

Then `Ctrl+C` the `npm run dev` window and re-run `npm run dev`. Should connect within 3 sec.

### `SQLITE_ERROR: no such column: parent_build_id`

Old kit version. Update:

```powershell
cd D:\VrseClaw\VrseClaw-kit
git pull
```

Then re-run `npm run dev`.

### `Internal API unreachable: fetch failed` in browser

The `[1]` ts-node server crashed. Look at the `npm run dev` terminal for the actual error message (scroll up). Most common: it's the SQLITE error above, or a missing path in `.env.local`.

### Build hangs at "Pipeline incomplete"

Claude Code not logged in or account lacks `claude-opus-4-7` access. Run `claude` in a terminal and sign in.

### To re-run setup.js cleanly later

Just run it again — it's idempotent. Any overwritten file gets a `.pre-vrse-install.bak` sibling.
