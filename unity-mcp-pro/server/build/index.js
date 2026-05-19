#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { UnityConnection } from "./unity-connection.js";
import { registerProjectTools } from "./tools/project-tools.js";
import { registerSceneTools } from "./tools/scene-tools.js";
import { registerGameObjectTools } from "./tools/gameobject-tools.js";
import { registerScriptTools } from "./tools/script-tools.js";
import { registerEditorTools } from "./tools/editor-tools.js";
import { registerPrefabTools } from "./tools/prefab-tools.js";
import { registerMaterialTools } from "./tools/material-tools.js";
import { registerPhysicsTools } from "./tools/physics-tools.js";
import { registerLightingTools } from "./tools/lighting-tools.js";
import { registerUITools } from "./tools/ui-tools.js";
import { registerAnimationTools } from "./tools/animation-tools.js";
import { registerBuildTools } from "./tools/build-tools.js";
import { registerBatchTools } from "./tools/batch-tools.js";
import { registerAudioTools } from "./tools/audio-tools.js";
import { registerAnalysisTools } from "./tools/analysis-tools.js";
import { registerNavigationTools } from "./tools/navigation-tools.js";
import { registerParticleTools } from "./tools/particle-tools.js";
import { registerPackageTools } from "./tools/package-tools.js";
import { registerTerrainTools } from "./tools/terrain-tools.js";
import { registerDebugTools } from "./tools/debug-tools.js";
import { registerInputTools } from "./tools/input-tools.js";
import { registerScreenshotTools } from "./tools/screenshot-tools.js";
import { registerRuntimeTools } from "./tools/runtime-tools.js";
import { registerTestingTools } from "./tools/testing-tools.js";
import { registerSpatialTools } from "./tools/spatial-tools.js";
import { registerUnityResources } from "./resources/unity-resources.js";
const unity = new UnityConnection(parseInt(process.env.UNITY_MCP_PORT || "6605"));
const server = new McpServer({
    name: "unity-mcp-pro",
    version: "1.0.0",
});
// Register all tools — MVP (26 tools)
registerProjectTools(server, unity);
registerSceneTools(server, unity);
registerGameObjectTools(server, unity);
registerScriptTools(server, unity);
registerEditorTools(server, unity);
// Tier 1 (29 tools)
registerPrefabTools(server, unity);
registerMaterialTools(server, unity);
registerPhysicsTools(server, unity);
registerLightingTools(server, unity);
registerUITools(server, unity);
// Tier 2 (22 tools)
registerAnimationTools(server, unity);
registerBuildTools(server, unity);
registerBatchTools(server, unity);
registerAudioTools(server, unity);
// Tier 3 (15 tools)
registerAnalysisTools(server, unity);
registerNavigationTools(server, unity);
registerParticleTools(server, unity);
registerPackageTools(server, unity);
registerTerrainTools(server, unity);
// Debug (5 tools)
registerDebugTools(server, unity);
// Input Simulation (4 + 4 tools)
registerInputTools(server, unity);
// Screenshot & Visual (4 tools)
registerScreenshotTools(server, unity);
// Runtime Extended (7 tools)
registerRuntimeTools(server, unity);
// Testing & QA (6 tools)
registerTestingTools(server, unity);
// Spatial Intelligence (5 tools)
registerSpatialTools(server, unity);
// MCP Resources (6 read-only resources)
registerUnityResources(server, unity);
// Prevent unhandled errors from killing the process
process.on("uncaughtException", (err) => {
    console.error("[MCP] Uncaught exception:", err.message);
});
process.on("unhandledRejection", (err) => {
    console.error("[MCP] Unhandled rejection:", err);
});
// Start server
async function main() {
    const isTestMode = process.argv.includes("--test");
    // Attempt initial connection to Unity
    await unity.connect().catch((err) => {
        console.error(`[MCP] Initial Unity connection failed: ${err.message}. Will retry on first command.`);
    });
    if (isTestMode) {
        // Test mode: WebSocket only, no stdio transport
        console.error("[MCP] Unity MCP Pro server started (test mode — WebSocket only)");
        console.error("[MCP] Press Ctrl+C to exit");
    }
    else {
        // Production mode: stdio transport for MCP client
        const transport = new StdioServerTransport();
        await server.connect(transport);
        console.error("[MCP] Unity MCP Pro server started (stdio transport)");
    }
}
main().catch((err) => {
    console.error("[MCP] Fatal error:", err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map