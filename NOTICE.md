# Third-party components referenced by this distribution

This kit references the following third-party components. Most are NOT bundled
— `setup.js` installs them from their upstream sources at install time.

## VrseBuilder MCP server + Unity plugin

- **NOT bundled and NOT cloned by this kit.** Each teammate clones and owns
  these two AutoVRse-Enterprise repos themselves (so they can edit + commit
  them in GitHub Desktop):
  - Server: https://github.com/AutoVRse-Enterprise/vrsebuildersdk-unity-mcp-server
  - Plugin: https://github.com/AutoVRse-Enterprise/VRseBuilderSDK-mcp-plugin
- `setup.js` only **wires** the kit to the local clones (console spawns the
  server's `src/index.js`; the plugin is junctioned into the Unity project's
  `Packages/`). The collaboration branch is `features/bharathan`.
- Both repos derive from the AnkleBreaker `unity-mcp-server` / `unity-mcp-plugin`
  upstream (see each repo's `LICENSE`).

## VRseBuilder SDK

- **NOT bundled.** Treated as a prerequisite — users install it separately
  into their Unity project before running `setup.js`.
- The installer hard-fails if `<unity_project>/Assets/VRseBuilder/_Core/` is
  missing, with a clear error message pointing users at the install docs.

## Claude Agent SDK & Claude Code

- **NOT bundled.** Users install the Claude Code CLI separately and log in
  with an Anthropic account that has access to `claude-opus-4-7`.
- See https://docs.claude.com/en/docs/claude-code for installation.

## Anthropic & Model Context Protocol

- The Model Context Protocol specification and SDK by Anthropic are MIT
  licensed. See https://modelcontextprotocol.io/.

---

For the license of the kit itself (the installer, the templater, the
distribution layout), see `LICENSE` at the repo root.
