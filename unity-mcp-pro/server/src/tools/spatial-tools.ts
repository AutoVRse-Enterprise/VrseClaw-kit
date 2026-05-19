import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { UnityConnection } from "../unity-connection.js";
import { formatErrorForMcp } from "../utils/errors.js";

export function registerSpatialTools(
  server: McpServer,
  unity: UnityConnection
): void {
  server.tool(
    "spatial_analyze_scene",
    "Analyze scene spatial layout: world-space bounds, surface detection, object classification, and child hierarchy for all renderable objects",
    {
      filter_tag: z.string().optional().describe("Only scan objects with this tag"),
      filter_radius: z.number().optional().describe("Only scan within this radius of center"),
      center: z.string().optional().describe("Center point for radius filter as 'x,y,z'"),
      include_surfaces: z.boolean().optional().describe("Raycast grid for surface discovery (default: true)"),
      grid_resolution: z.number().optional().describe("NxN raycast grid resolution (default: 10)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_analyze_scene", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "spatial_get_bounds",
    "Get world-space bounds and 6 surface face centers for a specific GameObject (includes all child renderers by default)",
    {
      game_object_path: z.string().describe("Path or name of the GameObject"),
      include_children: z.boolean().optional().describe("Include child renderers in bounds calculation (default: true)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_get_bounds", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "spatial_raycast",
    "Physics raycast with automatic temporary MeshCollider support — hits objects even without colliders",
    {
      origin: z.string().describe("Ray origin as 'x,y,z'"),
      direction: z.string().describe("Ray direction as 'x,y,z'"),
      max_distance: z.number().optional().describe("Maximum raycast distance (default: 1000)"),
      add_temp_colliders: z.boolean().optional().describe("Add temporary MeshColliders to objects without colliders (default: true)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_raycast", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "spatial_find_surface",
    "Find the closest surface point on a target object from a given direction (e.g., top surface via direction '0,-1,0')",
    {
      target_object: z.string().describe("Path or name of the target GameObject"),
      direction: z.string().optional().describe("Direction to cast from as 'x,y,z' (default: '0,-1,0' for top surface)"),
      offset: z.number().optional().describe("How far beyond bounds to start ray (default: 1.0)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_find_surface", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "spatial_check_placement",
    "Validate object placement: checks if resting on surface, overlapping other objects, or penetrating floor",
    {
      game_object_path: z.string().describe("Path or name of the GameObject to check"),
      check_surface: z.boolean().optional().describe("Check if object is on a surface below (default: true)"),
      check_overlap: z.boolean().optional().describe("Check if object overlaps other objects (default: true)"),
      check_floor: z.boolean().optional().describe("Check if object penetrates floor plane (default: true)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_check_placement", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );

  server.tool(
    "spatial_probe_surfaces",
    "Probe all internal surfaces of an object using RaycastAll — discovers shelves, racks, compartments, dividers, and other internal geometry in a single call",
    {
      target_object: z.string().describe("Path or name of the GameObject to probe"),
      probe_resolution: z.number().optional().describe("NxN probe grid resolution (default: 5, max: 20). Higher = more detail but slower"),
      axis: z.string().optional().describe("Probe direction: 'vertical' (horizontal surfaces like shelves), 'horizontal_x' (vertical surfaces along X), 'horizontal_z' (vertical surfaces along Z), 'all' (every direction). Default: 'vertical'"),
      cluster_tolerance: z.number().optional().describe("Distance threshold for grouping hits into one surface (default: 0.05m)"),
    },
    async (params) => {
      try {
        const result = await unity.sendCommand("spatial_probe_surfaces", params);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: formatErrorForMcp(e) }], isError: true };
      }
    }
  );
}
