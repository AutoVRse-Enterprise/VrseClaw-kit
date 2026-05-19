# VRseClaw Kit

A self-contained distribution package that sets up the entire VRseClaw stack on a new machine — Claude Code skills, the build console, the Unity MCP server + plugin, and the VRseBot editor helpers — with one Node.js script.

## What you get after running `node setup.js`

| Where | What's installed |
|-------|------------------|
| `~/.claude/skills/` | 9 skill folders (vrse-module-pipeline + 8 supporting skills), with all cross-references resolved to your machine's paths. |
| `<console_home>/` | The VRseBotConsole Next.js app, fully configured `.env.local`, and a CLAUDE.md tailored to your paths. |
| `<unity_project>/Assets/plugin/` | Unity MCP Pro plugin (so Unity exposes its scene API over WebSocket). |
| `<unity_project>/Assets/Editor/` | VRseBot orchestration helpers: `TempVRseConverter.cs`, `VRseBatchSetup.cs`, `build_story.py`, `MissingReferencesHunter.cs`, etc. Existing files are backed up to `.pre-vrse-install.bak`. |
| `<unity_project>/CLAUDE.md` | Project-level CLAUDE.md with paths resolved (backup of any existing file). |

## Prerequisites (install BEFORE running setup.js)

- **Node.js 18+** — [nodejs.org](https://nodejs.org/)
- **Unity 2021.3 LTS or later** — same major as the project author's
- **Claude Code CLI** — logged in to an Anthropic account with `claude-opus-4-7` access
- **A Unity project with the VRseBuilder SDK already installed.** The installer checks for `Assets/VRseBuilder/_Core/` and fails fast if it's missing. Install VRseBuilder via your team's distribution channel first.

## Install

```bash
# 1. Get the kit
git clone https://github.com/<your-org>/vrseclaw-kit.git
cd vrseclaw-kit

# 2. Run the installer (interactive, ~30 sec)
node setup.js

# 3. Install console dependencies
cd console
npm install

# 4. Open Unity on your project. Wait for it to compile the plugin + editor helpers.
#    Confirm the Unity Console shows: "[MCP] WebSocket server listening on port 6605"

# 5. Start the console
npm run dev
# Browse to http://localhost:3000
```

## What `setup.js` does to your Unity project

- Adds `Assets/plugin/` (Unity MCP Pro) — backup made if it existed.
- Adds/overwrites `Assets/Editor/TempVRseConverter.cs`, `VRseBatchSetup.cs`, `build_story.py`, `MissingReferencesHunter.cs`, and any other shipped orchestration helpers — backups created for each.
- Adds/overwrites `<unity_project>/CLAUDE.md` — backup made if present.
- **Does NOT touch:** your scenes, storyboards, generated build artifacts (`LastGOQIds.json`, `art_summary.json`, etc.), prefabs, or anything else.

## What `setup.js` does to `~/.claude/skills/`

- Installs 9 skill folders. Any pre-existing file at the same path is backed up to `.pre-vrse-install.bak` before being overwritten.

## Re-running `setup.js`

Safe to re-run anytime. Updates Layer 2 editor helpers to the latest version, overwriting local changes with `.bak` backups.

**If you've customized editor helpers locally, fork this distribution before re-running** — otherwise your changes get overwritten (but recoverable via the `.bak` file).

## `verify.js` — post-install sanity check

Auto-invoked by `setup.js`. Walks `~/.claude/skills/` and:
1. Reports any leftover `{{TOKEN}}` placeholders (would indicate a template gap).
2. Reports any path-shaped strings (`C:/...`, `/Users/.../`) that don't exist on disk.

Run manually anytime: `node verify.js`

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `VRseBuilder SDK not found at <path>` | Install VRseBuilder into your Unity project (see Prerequisites) before retrying. |
| `verify.js` reports "Token not substituted" | Re-run `node setup.js`. |
| `verify.js` reports "Path not found" | The path you entered for `UNITY_PROJECT` (or another input) doesn't exist. Re-run setup with the correct path. |
| Builds run but agent says "TempVRseConverter not found" | Unity hasn't recompiled. In Unity: `Assets → Refresh`, wait for the compile to finish. |
| Builds work but corrections are very slow | Anthropic prompt cache is cold (long pause since last build). Run a small no-op correction first to warm it. |

## Layout of this repo

```
vrseclaw-kit/
├── README.md                       ← this file
├── package.json                    ← so `node setup.js` works
├── setup.js                        ← interactive installer
├── verify.js                       ← post-install validation
├── tools/
│   └── extract-templates.js        ← (dev-only) rebuilds the templated source from a live install
├── skills/                         ← templated skill files (installed to ~/.claude/skills/)
├── console/                        ← VRseBotConsole source (installed to <console_home>)
├── unity-mcp-pro/                  ← Unity MCP Pro server + plugin
├── vrse-editor-helpers/            ← Editor helpers (installed to <unity_project>/Assets/Editor/)
└── templates/
    ├── env-local.template
    ├── console-CLAUDE.md.template
    └── unity-CLAUDE.md.template
```
