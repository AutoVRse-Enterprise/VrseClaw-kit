# VRseClaw Kit

A self-contained distribution package that sets up the VRseClaw stack on a new machine — Claude Code skills, the build console, and the VRseBot editor helpers — with one Node.js script, and **wires** it to the VrseBuilder MCP.

The MCP server and Unity plugin are **not part of this kit and are never cloned by it**. They're independent AutoVRse-Enterprise repos that *you clone and own yourself* (so you can edit + commit them in GitHub Desktop). `setup.js` just points the kit at your local clones:

- the console spawns the MCP **server** from `<your server clone>/src/index.js`
- the Unity **plugin** is **junctioned** into `<unity_project>/Packages/anklebreaker-unity-mcp` — a live link, so edits in your clone show up in Unity immediately

## What you get after running `node setup.js`

| Where | What's installed |
|-------|------------------|
| `~/.claude/skills/` | 9 skill folders (vrse-module-pipeline + 8 supporting skills), with all cross-references resolved to your machine's paths. |
| `<console_home>/` | The VRseBotConsole Next.js app, fully configured `.env.local` (`UNITY_MCP_SERVER_PATH` → your server clone), and a CLAUDE.md tailored to your paths. `.env.local` is Claude-direct by default; opt into OpenRouter at install and it also gets `ANTHROPIC_BASE_URL` + `ANTHROPIC_AUTH_TOKEN` and an OpenRouter model slug — same console, zero code change. |
| `<unity_project>/Packages/anklebreaker-unity-mcp/` | **Junction** → your `VRseBuilderSDK-mcp-plugin` clone (live; copy fallback if symlinks are blocked). |
| `<unity_project>/.mcp.json` | Claude Code MCP config — `vrsebuilder` server → your server clone's `src/index.js`. |
| `<unity_project>/.claude/settings.local.json` | Pre-approves `mcp__vrsebuilder__*` so interactive Claude Code sessions don't prompt on every call. |
| `<unity_project>/Assets/Editor/` | VRseBot orchestration helpers: `TempVRseConverter.cs`, `VRseBatchSetup.cs`, `build_story.py`, etc. Existing files backed up to `.pre-vrse-install.bak`. |
| `<unity_project>/CLAUDE.md` | Project-level CLAUDE.md with paths resolved (backup of any existing file). |

The MCP server's deps are installed (`npm install`) inside your server clone. The kit copies **nothing** of the MCP into itself.

## Prerequisites (install BEFORE running setup.js)

- **Node.js 18+** — [nodejs.org](https://nodejs.org/)
- **Git / GitHub Desktop** — to clone the two MCP repos (below).
- **Unity 2021.3 LTS or later** — same major as the project author's
- **Claude Code CLI** — logged in to an Anthropic account with `claude-opus-4-7` access
- **A Unity project with the VRseBuilder SDK already installed** at `Assets/VRseBuilder/_Core/`.
- **GitHub access to the AutoVRse-Enterprise org** — you'll clone the two MCP repos yourself.
- **(Optional) OpenRouter account + API key** — only if you want to route builds through OpenRouter (team API-key billing) instead of a personal Claude Code login. Sign up at [openrouter.ai](https://openrouter.ai/), add credit, and generate a key at [openrouter.ai/keys](https://openrouter.ai/keys).

### Clone the two MCP repos first (you own these)

Clone both (GitHub Desktop or CLI) somewhere you'll keep them, and check out `features/bharathan`:

```bash
git clone https://github.com/AutoVRse-Enterprise/vrsebuildersdk-unity-mcp-server.git
git clone https://github.com/AutoVRse-Enterprise/VRseBuilderSDK-mcp-plugin.git
# in each: git checkout features/bharathan
```

These are your working copies — make MCP changes here and commit/push them like any other repo. `setup.js` only reads/links them; it never modifies their git state (it does run `npm install` in the server clone, which only touches the gitignored `node_modules/`).

## Install

```bash
# 1. Get the kit
git clone https://github.com/AutoVRse-Enterprise/VrseClaw-kit.git
cd VrseClaw-kit

# 2. Run the installer — it asks for your Unity project + your two MCP clone paths
node setup.js

# 3. Install console dependencies
cd console
npm install

# 4. Open Unity on your project. Wait for it to compile the plugin + editor helpers.
#    Look for the AnkleBreaker.UnityMCP init line in the Unity Console.

# 5. Start the console
npm run dev
# Browse to http://localhost:3000
```

## Optional: route builds through OpenRouter

The console drives builds with the Claude Agent SDK, which reads `ANTHROPIC_BASE_URL` + `ANTHROPIC_AUTH_TOKEN` from the environment at runtime. OpenRouter exposes an Anthropic-compatible endpoint, so you can route the whole pipeline through OpenRouter (centralized API-key billing instead of a personal Claude login) with **no code change** — `setup.js` just writes two extra `.env.local` lines + an OpenRouter model slug.

- **Opt in at install:** answer `y` to the "Use OpenRouter?" prompt and paste your `sk-or-...` key (default model `anthropic/claude-sonnet-4.5`, overridable at the prompt).
- **Non-interactive:** `OPENROUTER_KEY=sk-or-... OPENROUTER_MODEL=anthropic/claude-sonnet-4.5 UNITY_PROJECT=... node setup.js`
- **Switch later:** use the in-app **Settings page** (Provider & Billing: Base URL + API Key + Model) or edit `<console_home>/.env.local` (see TEAMMATE-SETUP.md → "Switching billing modes after install").

Caveats: an OS-level `ANTHROPIC_*` env var **wins over `.env.local`** (clear it first — see TEAMMATE-SETUP troubleshooting), and OpenRouter routing loses Anthropic prompt-caching/session-resume, so long (250-turn) builds run slower and cost more. Claude-direct (the default) is the performance/cost baseline.

## What `setup.js` does to your Unity project

- Junctions `Packages/anklebreaker-unity-mcp/` → your plugin clone (backs up any existing folder there). Copy fallback if junctions aren't permitted.
- Adds/overwrites `Assets/Editor/` helpers — backups created for each.
- Adds/overwrites `<unity_project>/CLAUDE.md` — backup made if present.
- Writes `<unity_project>/.mcp.json` + `<unity_project>/.claude/settings.local.json` so Claude Code uses the `vrsebuilder` MCP without prompting on every tool call.
- **Does NOT touch:** your scenes, storyboards, generated build artifacts (`LastGOQIds.json`, `art_summary.json`, etc.), prefabs, or anything else.

## What `setup.js` does NOT do

- **It never clones the MCP repos.** You clone and own those. If a clone path is missing, the installer stops and tells you exactly what to clone.
- It doesn't vendor any MCP source into the kit.

## Re-running `setup.js`

Safe to re-run anytime. Updates the editor helpers, console, skills, re-renders templates, and re-links the plugin. Your MCP clones are left as-is (only the server's `node_modules` is refreshed).

## `verify.js` — post-install sanity check

Auto-invoked by `setup.js`. Walks `~/.claude/skills/` and:
1. Reports any leftover `{{TOKEN}}` placeholders (would indicate a template gap).
2. Reports any path-shaped strings (`C:/...`, `/Users/.../`) that don't exist on disk.

Run manually anytime: `node verify.js`

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `MCP server clone not found` / `MCP plugin clone not found` | You haven't cloned the MCP repos, or gave the wrong path. Clone them (see Prerequisites) and re-run, pointing at the clone dirs. |
| `VRseBuilder SDK not found at <path>` | Install VRseBuilder into your Unity project before retrying. |
| Plugin shows as "copied (snapshot)" not "junctioned" | Your filesystem blocked the symlink. Edits to the plugin clone won't reach Unity until you re-run setup.js. (On Windows, junctions normally need no admin — check the path isn't on a network/again-mapped drive.) |
| `verify.js` reports "Token not substituted" | Re-run `node setup.js`. |
| Builds run but agent says "TempVRseConverter not found" | Unity hasn't recompiled. In Unity: `Assets → Refresh`, wait for the compile to finish. |

## Layout of this repo

```
vrseclaw-kit/
├── README.md                       ← this file
├── NOTICE.md                       ← third-party components (incl. the referenced MCP repos)
├── package.json                    ← so `node setup.js` works
├── setup.js                        ← interactive installer (wires to your MCP clones; never clones)
├── verify.js                       ← post-install validation
├── tools/
│   └── extract-templates.js        ← (dev-only) rebuilds the templated source from a live install
├── skills/                         ← templated skill files (installed to ~/.claude/skills/)
├── console/                        ← VRseBotConsole source (installed to <console_home>)
├── vrse-editor-helpers/            ← Editor helpers (installed to <unity_project>/Assets/Editor/)
└── templates/
    ├── env-local.template
    ├── mcp.json.template
    ├── unity-settings.local.json.template
    ├── console-CLAUDE.md.template
    └── unity-CLAUDE.md.template
```
