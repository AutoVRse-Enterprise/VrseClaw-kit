import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { UnityConnection } from "../unity-connection.js";
import { formatErrorForMcp } from "../utils/errors.js";

export function registerScreenshotTools(
  server: McpServer,
  unity: UnityConnection
): void {
  server.tool(
    "get_editor_screenshot",
    "Capture a screenshot of the Scene view and return as base64 image",
    {
      width: z.number().optional().describe("Image width in pixels (default: 320)"),
      height: z.number().optional().describe("Image height in pixels (default: 240)"),
      format: z.string().optional().describe("Image format: 'jpg' or 'png' (default: 'jpg')"),
      quality: z.number().optional().describe("JPEG quality 1-100 (default: 75, ignored for PNG)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("get_editor_screenshot", params, 60000);
        const res = result as Record<string, unknown>;
        if (res.image) {
          const mimeType = (res.mimeType as string) || "image/jpeg";
          return {
            content: [
              { type: "image" as const, data: res.image as string, mimeType: mimeType as `image/${string}` },
              { type: "text" as const, text: JSON.stringify({ width: res.width, height: res.height, format: res.format }, null, 2) }
            ]
          };
        }
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "get_game_screenshot",
    "Capture a screenshot of the Game view (play mode not required) and return as base64 image",
    {
      width: z.number().optional().describe("Image width in pixels (default: 320)"),
      height: z.number().optional().describe("Image height in pixels (default: 240)"),
      format: z.string().optional().describe("Image format: 'jpg' or 'png' (default: 'jpg')"),
      quality: z.number().optional().describe("JPEG quality 1-100 (default: 75, ignored for PNG)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("get_game_screenshot", params, 60000);
        const res = result as Record<string, unknown>;
        if (res.image) {
          const mimeType = (res.mimeType as string) || "image/jpeg";
          return {
            content: [
              { type: "image" as const, data: res.image as string, mimeType: mimeType as `image/${string}` },
              { type: "text" as const, text: JSON.stringify({ width: res.width, height: res.height, format: res.format }, null, 2) }
            ]
          };
        }
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "compare_screenshots",
    "Compare two screenshots pixel-by-pixel and return diff statistics and diff image",
    {
      image_a: z.string().describe("Base64-encoded image of image A"),
      image_b: z.string().describe("Base64-encoded image of image B"),
      threshold: z.number().optional().describe("Per-pixel color difference threshold (0-255, default: 10)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("compare_screenshots", params, 60000);
        const res = result as Record<string, unknown>;
        if (res.diffImage) {
          return {
            content: [
              { type: "image" as const, data: res.diffImage as string, mimeType: "image/jpeg" as const },
              { type: "text" as const, text: JSON.stringify({
                totalPixels: res.totalPixels,
                differentPixels: res.differentPixels,
                differencePercent: res.differencePercent,
                identical: res.identical
              }, null, 2) }
            ]
          };
        }
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "capture_frames",
    "Capture multiple frames at intervals during play mode",
    {
      frame_count: z.number().optional().describe("Number of frames to capture (default: 5)"),
      interval: z.number().optional().describe("Interval between captures in seconds (default: 0.5)"),
      width: z.number().optional().describe("Image width (default: 320)"),
      height: z.number().optional().describe("Image height (default: 240)"),
      quality: z.number().optional().describe("JPEG quality 1-100 (default: 60)"),
    },
    async (params) => {
      try {
        const frameCount = params.frame_count ?? 5;
        const interval = params.interval ?? 0.5;
        const timeout = (frameCount * interval + 10) * 1000;
        const result = await unity.sendCommand("capture_frames", params, timeout);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );
}
