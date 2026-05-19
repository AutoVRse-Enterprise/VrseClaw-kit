# Unity MCP Pro

**147 tools | 24 categories | 6 resources** for AI-powered Unity development via the [Model Context Protocol](https://modelcontextprotocol.io/).

```
┌─────────────────┐     MCP (stdio)     ┌─────────────────┐   WebSocket    ┌─────────────────┐
│   IDE / Agent   │◄───────────────────►│   MCP Server    │◄────────────►│  Unity Editor   │
│                 │   tools, resources   │   (Node.js)     │  JSON-RPC 2.0 │  (C# Plugin)    │
└─────────────────┘                      └─────────────────┘               └─────────────────┘
```

---

## Quick Start

### 1. Install the Unity Plugin

Copy the `plugin/` folder into your Unity project's `Assets/` directory.

### 2. Configure your IDE

Add to your MCP client configuration:

```json
{
  "mcpServers": {
    "unity": {
      "command": "node",
      "args": ["<path-to>/unity-mcp-pro/server/build/index.js"]
    }
  }
}
```

### 3. Open Unity

The plugin starts a WebSocket server on port `6605`. The MCP server connects automatically when your IDE launches.

---

## IDE Support

Unity MCP Pro works with any MCP-compatible client:

| IDE / Agent | Configuration |
|---|---|
| **Claude Code** | `claude mcp add unity -- node <path>/server/build/index.js` |
| **Cursor** | Add to `.cursor/mcp.json` |
| **Windsurf** | Add to `~/.codeium/windsurf/mcp_config.json` |
| **VS Code (Copilot)** | Add to `.vscode/mcp.json` |
| **Codex CLI** | Add to `~/.codex/mcp.json` |

All IDEs share the same MCP server binary — no per-IDE adapters needed.

---

## MCP Resources

6 read-only resources provide live Unity state without tool calls:

| Resource URI | Description |
|---|---|
| `unity://project` | Project metadata (Unity version, build target, rendering pipeline) |
| `unity://scene/hierarchy` | Scene hierarchy tree with all GameObjects |
| `unity://console/logs` | Editor console log messages |
| `unity://assets/tree` | Assets folder directory structure (depth-limited) |
| `unity://play-state` | Play mode status |
| `unity://scene/statistics` | Scene rendering and performance statistics |

---

## Tool Categories

| Category | Tools | Examples |
|---|---|---|
| **Project** | 7 | `get_project_info`, `search_assets`, `search_in_files` |
| **Scene** | 6 | `create_scene`, `open_scene`, `save_scene`, `play_scene` |
| **GameObject** | 11 | `add_gameobject`, `get_components`, `set_transform` |
| **Script** | 6 | `create_script`, `edit_script`, `get_compilation_errors` |
| **Editor** | 5 | `get_console_logs`, `refresh_asset_db`, `execute_menu_item` |
| **Prefab** | 6 | `create_prefab`, `instantiate_prefab`, `unpack_prefab` |
| **Material** | 6 | `create_material`, `set_material_property`, `create_shader` |
| **Physics** | 6 | `add_collider`, `setup_rigidbody`, `raycast_test` |
| **Lighting** | 5 | `add_light`, `set_skybox`, `bake_lighting` |
| **UI** | 6 | `create_canvas`, `add_ui_element`, `set_ui_text` |
| **Animation** | 7 | `create_animation_clip`, `create_animator_controller` |
| **Build** | 5 | `build_player`, `get_build_settings`, `set_scripting_defines` |
| **Batch** | 6 | `batch_rename`, `batch_set_layer`, `batch_execute` |
| **Audio** | 5 | `add_audio_source`, `get_audio_mixer_info` |
| **Analysis** | 10 | `get_scene_statistics`, `find_missing_references`, `analyze_scripts` |
| **Navigation** | 5 | `bake_navmesh`, `add_navmesh_agent` |
| **Particle** | 5 | `create_particle_system`, `set_particle_module` |
| **Package** | 6 | `list_packages`, `add_package`, `import_unitypackage` |
| **Terrain** | 4 | `create_terrain`, `set_terrain_heightmap` |
| **Debug** | 5 | `get_play_state`, `inspect_runtime`, `call_method` |
| **Input** | 8 | `simulate_key`, `simulate_mouse`, `simulate_sequence` |
| **Screenshot** | 4 | `get_editor_screenshot`, `get_game_screenshot`, `compare_screenshots` |
| **Runtime** | 7 | `execute_editor_script`, `execute_game_script`, `find_ui_elements` |
| **Testing** | 6 | `run_tests`, `run_test_scenario`, `assert_node_state` |

---

## Dynamic C# Execution

`execute_editor_script` and `execute_game_script` allow running arbitrary C# code directly in the Unity Editor or at runtime. This enables AI agents to perform operations beyond the built-in 147 tools.

### Editor Script (runs in Edit mode)

```json
{
  "tool": "execute_editor_script",
  "arguments": {
    "code": "var go = Selection.activeGameObject; return new { name = go.name, position = go.transform.position };"
  }
}
```

### Game Script (runs at Runtime)

```json
{
  "tool": "execute_game_script",
  "arguments": {
    "code": "var player = GameObject.FindWithTag(\"Player\"); return new { hp = player.GetComponent<Health>().current };"
  }
}
```

These tools accept any valid C# expression or statement block and return the serialized result as JSON.

---

## Multi-Editor Support

Run multiple Unity editors simultaneously on ports `6605`-`6609`. Set the `UNITY_MCP_PORT` environment variable to target a specific instance:

```json
{
  "mcpServers": {
    "unity-project-a": {
      "command": "node",
      "args": ["<path>/server/build/index.js"],
      "env": { "UNITY_MCP_PORT": "6605" }
    },
    "unity-project-b": {
      "command": "node",
      "args": ["<path>/server/build/index.js"],
      "env": { "UNITY_MCP_PORT": "6606" }
    }
  }
}
```

---

## Development

```bash
cd server
npm install
npm run build    # Compile TypeScript
npm test         # Run tests
npm run watch    # Watch mode
```

---

## License

MIT
