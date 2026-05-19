# Unity MCP Pro — Installation Guide

## Prerequisites

- **Node.js** 18 or later — [Download](https://nodejs.org/)
- **Unity** 2021.3 LTS or later

---

## 1. Install the Unity Plugin

Copy the `plugin/` folder into your Unity project's `Assets/` directory:

```
YourUnityProject/
└── Assets/
    └── plugin/
        ├── Editor/
        │   ├── Commands/
        │   ├── Utils/
        │   ├── CommandRouter.cs
        │   ├── McpPlugin.cs
        │   ├── WebSocketServer.cs
        │   └── com.unity-mcp-pro.editor.asmdef
        └── package.json
```

Unity will automatically compile the plugin. You should see **"[MCP] WebSocket server listening on port 6605"** in the Console window.

---

## 2. Install the MCP Server

Open a terminal in the `server/` directory and install dependencies:

```bash
cd server
npm install
```

The server is pre-built in the `build/` directory. If you need to rebuild from source:

```bash
npm run build
```

---

## 3. Configure Your IDE

Add the MCP server to your IDE's configuration. Replace `<path-to>` with the actual path to the extracted folder.

### Claude Code

```bash
claude mcp add unity -- node <path-to>/unity-mcp-pro-v1.0.0/server/build/index.js
```

### Cursor

Add to `.cursor/mcp.json` in your project root:

```json
{
  "mcpServers": {
    "unity": {
      "command": "node",
      "args": ["<path-to>/unity-mcp-pro-v1.0.0/server/build/index.js"]
    }
  }
}
```

### VS Code (GitHub Copilot)

Add to `.vscode/mcp.json` in your project root:

```json
{
  "servers": {
    "unity": {
      "command": "node",
      "args": ["<path-to>/unity-mcp-pro-v1.0.0/server/build/index.js"]
    }
  }
}
```

### Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "unity": {
      "command": "node",
      "args": ["<path-to>/unity-mcp-pro-v1.0.0/server/build/index.js"]
    }
  }
}
```

---

## 4. Verify the Connection

1. **Open your Unity project** — the Console should show:
   ```
   [MCP] WebSocket server listening on port 6605
   ```

2. **Start your IDE** with the MCP configuration — the Console should show:
   ```
   [MCP] Unity editor connected
   ```

3. **Test a tool** — ask your AI agent to run `get_project_info`. It should return your Unity project's metadata.

---

## Multi-Editor Support

To connect multiple Unity editors simultaneously, set the `UNITY_MCP_PORT` environment variable (default: `6605`, range: `6605`–`6609`):

```json
{
  "mcpServers": {
    "unity-project-a": {
      "command": "node",
      "args": ["<path-to>/server/build/index.js"],
      "env": { "UNITY_MCP_PORT": "6605" }
    },
    "unity-project-b": {
      "command": "node",
      "args": ["<path-to>/server/build/index.js"],
      "env": { "UNITY_MCP_PORT": "6606" }
    }
  }
}
```

In Unity, change the port via **Edit > Project Settings > Unity MCP Pro** (or set the `UNITY_MCP_PORT` environment variable before launching Unity).

---

## Troubleshooting

| Issue | Solution |
|---|---|
| Plugin not loading | Ensure the `plugin/` folder is inside `Assets/` and Unity has recompiled |
| Port already in use | Another instance may be running on port 6605. Change the port or close the other instance |
| Connection refused | Make sure Unity is open and the Console shows the WebSocket server is listening |
| `node` not found | Ensure Node.js 18+ is installed and available in your PATH |
