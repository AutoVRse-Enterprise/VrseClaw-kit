# VRseClaw Kit — Setup Guide

Follow these steps in order. Total time: ~30 min on a clean machine.

## Prerequisites

Install these first. The setup script will fail if any are missing.

- **Node.js 18+** — https://nodejs.org
- **Git / GitHub Desktop** — to clone the two MCP repos (Step 3).
- **Unity 2021.3 LTS or later** — via Unity Hub
- **Claude Code CLI** — https://claude.com/claude-code, logged in to an account with `claude-opus-4-7` access
- **Your Unity project must already have the VRseBuilder SDK installed** at `<unity-project>/Assets/VRseBuilder/_Core/`
- **GitHub access to the AutoVRse-Enterprise org.** If it enforces SAML SSO, authorise your SSH key / token first.
- **(Optional) OpenRouter account + API key** (`sk-or-...` from https://openrouter.ai/keys) — only if you want to route builds through OpenRouter (team API-key billing) instead of a personal Claude Code login. The default Claude-direct path needs no OpenRouter account.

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

## Step 3 — Clone the two MCP repos (you own these)

These are **your** working copies — you'll edit and commit MCP changes here in GitHub Desktop. Clone both somewhere you'll keep them (e.g. `D:\VrseClaw\`), and check out `features/bharathan`:

**GitHub Desktop:** File → Clone repository → URL → paste each URL below → Clone. Then Branch → `features/bharathan`.

**CLI:**
```powershell
cd D:\VrseClaw
git clone https://github.com/AutoVRse-Enterprise/vrsebuildersdk-unity-mcp-server.git
git clone https://github.com/AutoVRse-Enterprise/VRseBuilderSDK-mcp-plugin.git
cd vrsebuildersdk-unity-mcp-server ; git checkout features/bharathan ; cd ..
cd VRseBuilderSDK-mcp-plugin       ; git checkout features/bharathan ; cd ..
```

`setup.js` only reads/links these — it never changes their git state. (It does run `npm install` in the server clone, which only touches the gitignored `node_modules/`.)

## Step 4 — Clone and install the kit

```powershell
cd D:\VrseClaw
git clone https://github.com/AutoVRse-Enterprise/VrseClaw-kit.git
cd VrseClaw-kit
node setup.js
```

Answer the prompts:

- **CONSOLE_HOME** → press Enter (use default)
- **UNITY_PROJECT** → full absolute path to your Unity project (e.g. `D:\MyProject`)
- **MCP server clone** → path to your `vrsebuildersdk-unity-mcp-server` clone from Step 3
- **MCP plugin clone** → path to your `VRseBuilderSDK-mcp-plugin` clone from Step 3
- **Use OpenRouter?** → press Enter for **N** (Claude-direct, the default). Type `y` only to route builds through OpenRouter.
- **(only if you typed `y`) OpenRouter API key + model slug** → paste your `sk-or-...` key, then accept the default slug or paste a current one from https://openrouter.ai/models.

On the default path (Enter), your `.env.local` is byte-identical to everyone else's — zero behaviour change.

The script installs skills, the console, runs `npm install` in your server clone, junctions your plugin clone into the Unity project's `Packages/`, installs the editor helpers, and writes a `.mcp.json` + `.claude/settings.local.json` into your Unity project. Expected end summary: 40+ skills, 16 helpers, server deps installed, plugin junctioned (live), 0 errors.

## Step 5 — Install console dependencies

```powershell
cd console
npm install
```

Takes 2-5 min.

## Step 6 — Open Unity and verify the plugin compiled

1. Open Unity Hub → open your project. Wait for it to finish loading.
2. **Window → General → Console**. With all three filter icons (Info `(i)`, Warning `⚠`, Error `❌`) **enabled**, look for the AnkleBreaker.UnityMCP init line.
3. Top menubar → confirm **VRseBatch → Run Batch Tasks** exists (proves editor helpers compiled).

## Step 7 — Start the web console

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

## Step 8 — Open the web console

1. Browser → `http://localhost:3000`
2. Click **Enter Console**.
3. Click **New Project** or **Existing Project**.
4. Run a build. The console spawns the MCP server from your clone; the agent gets the `mcp__vrsebuilder__*` tools.

You're done.

---

## Editing the MCP later

Because the kit **wires** to your clones instead of copying them:

- **Server edits:** change code in your `vrsebuildersdk-unity-mcp-server` clone → restart `npm run dev` (the console re-spawns the server). Done.
- **Plugin edits:** change code in your `VRseBuilderSDK-mcp-plugin` clone → Unity picks it up automatically (the `Packages/anklebreaker-unity-mcp` junction points straight at your clone). Just let Unity recompile.
- Commit/push both clones in GitHub Desktop like any normal repo.

---

## Switching billing modes after install

Which provider the console uses lives entirely in `<console_home>/.env.local` — no reinstall needed. Restart `npm run dev` after editing.

- **Claude-direct → OpenRouter:** switch the model to an OpenRouter slug and add two lines:
  ```
  CLAUDE_MODEL=anthropic/claude-sonnet-4.5
  ANTHROPIC_BASE_URL=https://openrouter.ai/api/v1
  ANTHROPIC_AUTH_TOKEN=sk-or-...
  ```
- **OpenRouter → Claude-direct:** delete the `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN` lines and set `CLAUDE_MODEL` back to a Claude id (e.g. `claude-opus-4-7`).

You can do all of this from the in-app **Settings page** (the **Provider & Billing** section has *Provider Base URL* + *Provider API Key* fields, and **Model** is a free-text field that accepts any slug) — or by editing `.env.local` directly. Either way, provider/key changes need a `npm run dev` restart; model changes apply on the next build. Note: OpenRouter routing loses Anthropic prompt-caching and session-resume, so long (250-turn) builds run slower and cost more than the Claude-direct baseline.

---

## Troubleshooting

### `npm.ps1 cannot be loaded because running scripts is disabled`

Skipped Step 1. Run it now and retry.

### `MCP server clone not found` / `MCP plugin clone not found` from setup.js

You haven't cloned the MCP repos (Step 3), or you gave the wrong path. Clone them and re-run, pointing the prompts at the clone directories.

### `VRseBuilder SDK not found` from setup.js

Your Unity project doesn't have `Assets/VRseBuilder/_Core/`. Install VRseBuilder first.

### Couldn't clone the AutoVRse-Enterprise repos

The org may require SAML SSO authorisation on your SSH key / token. Visit https://github.com/AutoVRse-Enterprise, authorise, then retry. Verify access with:
```powershell
git ls-remote https://github.com/AutoVRse-Enterprise/vrsebuildersdk-unity-mcp-server.git
```

### setup.js says the plugin was "copied (snapshot)" instead of "junctioned"

Your filesystem blocked the symlink, so it fell back to a copy — plugin edits won't reach Unity until you re-run setup.js. On Windows, junctions normally need no admin; check the Unity project isn't on a network/mapped drive that disallows links.

### Unity Console is missing the AnkleBreaker.UnityMCP init line

Newtonsoft.Json missing. Go back to Step 2.

### Build hangs at "Waiting for MCP server"

The MCP server's dependencies didn't install. Run:
```powershell
cd <your vrsebuildersdk-unity-mcp-server clone>
npm install
```
Then `Ctrl+C` the `npm run dev` window and re-run `npm run dev`.

### Build hangs at "Pipeline incomplete"

Claude Code not logged in or account lacks `claude-opus-4-7` access. Run `claude` in a terminal and sign in.

### OpenRouter mode "doesn't engage" — builds still hit Anthropic

The console applies a `.env.local` value only if that variable isn't already set in your OS environment, so a leftover OS-level `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, or `ANTHROPIC_API_KEY` silently wins. Check and clear them for the shell before `npm run dev`:
```powershell
Get-ChildItem env:ANTHROPIC*
Remove-Item env:ANTHROPIC_API_KEY, env:ANTHROPIC_BASE_URL, env:ANTHROPIC_AUTH_TOKEN -ErrorAction SilentlyContinue
```
(A stale OS `ANTHROPIC_BASE_URL` breaks the default Claude-direct path the same way.)

### OpenRouter build 400s on the model

The model slug doesn't match the provider. For OpenRouter use a vendor-prefixed slug (e.g. `anthropic/claude-sonnet-4.5`, `openai/gpt-5`); for Claude-direct use a plain Claude id (e.g. `claude-opus-4-7`). Set **Model** and **Provider Base URL** together (Settings page → Provider & Billing, or `.env.local`), and restart the dev server after any provider/key change.

### Keep your OpenRouter key safe

It's stored in plaintext in `<console_home>/.env.local` (already gitignored — never commit it). Rotate it at https://openrouter.ai/keys if it leaks.

### To re-run setup.js cleanly later

Just run it again — it's idempotent. Any overwritten file gets a `.pre-vrse-install.bak` sibling. Your MCP clones are left untouched. Note: re-running rewrites `.env.local` from the template (a default re-run **removes** OpenRouter lines; an opt-in re-run adds them), and `.pre-vrse-install.bak` is a one-time pristine snapshot — not an undo-stack — so back up manual `.env.local` edits first.
