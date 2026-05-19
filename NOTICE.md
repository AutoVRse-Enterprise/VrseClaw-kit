# Third-party components bundled in this distribution

This kit bundles or depends on the following third-party components. Their
licenses and credits are preserved below.

## Unity MCP Pro

- **Location in this repo:** `unity-mcp-pro/`
- **Purpose:** MCP server + Unity Editor plugin that lets Claude Code drive
  Unity scenes via the Model Context Protocol over WebSocket.
- **Redistribution:** Permitted per the project owner of this kit.
- **Upstream:** See `unity-mcp-pro/README.md` and `unity-mcp-pro/INSTALL.md`
  for the original project documentation.

If a `LICENSE` is added by the upstream project in the future, its text should
be preserved verbatim in `unity-mcp-pro/LICENSE` and referenced here.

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
