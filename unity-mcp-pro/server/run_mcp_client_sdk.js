import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function run() {
    console.log("Starting local MCP client...");
    const transport = new StdioClientTransport({
        command: "node",
        args: ["./build/index.js"]
    });

    const client = new Client({
        name: "test-client",
        version: "1.0.0"
    }, {
        capabilities: {}
    });

    try {
        await client.connect(transport);
        console.log("MCP Client connected to MCP Server!");

        console.log("Waiting 5 seconds for Unity to connect to the new WebSocket port...");
        await new Promise(r => setTimeout(r, 5000));

        let res;
        console.log("Creating Red Material...");
        res = await client.callTool({
            name: "create_material",
            arguments: {
                path: "Assets/RedMaterial.mat",
                properties: { "_BaseColor": "Color(1,0,0,1)", "_Color": "Color(1,0,0,1)" }
            }
        });
        console.log(res);

        console.log("Creating Animation Clip...");
        res = await client.callTool({
            name: "create_animation_clip",
            arguments: {
                path: "Assets/Bounce.anim",
                length: 1,
                loop: true
            }
        });
        console.log(res);

        console.log("Adding Keyframes (1/3)...");
        await client.callTool({
            name: "add_animation_keyframe",
            arguments: {
                clip_path: "Assets/Bounce.anim",
                property_path: "m_LocalPosition.y",
                component_type: "Transform",
                time: 0,
                value: 0
            }
        });
        console.log("Adding Keyframes (2/3)...");
        await client.callTool({
            name: "add_animation_keyframe",
            arguments: {
                clip_path: "Assets/Bounce.anim",
                property_path: "m_LocalPosition.y",
                component_type: "Transform",
                time: 0.5,
                value: 2
            }
        });
        console.log("Adding Keyframes (3/3)...");
        await client.callTool({
            name: "add_animation_keyframe",
            arguments: {
                clip_path: "Assets/Bounce.anim",
                property_path: "m_LocalPosition.y",
                component_type: "Transform",
                time: 1,
                value: 0
            }
        });

        console.log("Creating Animator Controller...");
        res = await client.callTool({
            name: "create_animator_controller",
            arguments: { path: "Assets/BounceController.controller" }
        });
        console.log(res);

        console.log("Adding Animator State...");
        res = await client.callTool({
            name: "add_animator_state",
            arguments: {
                controller_path: "Assets/BounceController.controller",
                state_name: "Bounce",
                clip_path: "Assets/Bounce.anim",
                layer: 0
            }
        });
        console.log(res);

        console.log("Creating Cylinder...");
        res = await client.callTool({
            name: "add_gameobject",
            arguments: { name: "BouncingCylinder", type: "Cylinder" }
        });
        console.log(res);

        console.log("Assigning Material...");
        res = await client.callTool({
            name: "assign_material",
            arguments: {
                game_object_path: "BouncingCylinder",
                material_path: "Assets/RedMaterial.mat"
            }
        });
        console.log(res);

        console.log("Adding Animator Component...");
        res = await client.callTool({
            name: "add_component",
            arguments: {
                path: "BouncingCylinder",
                component: "Animator"
            }
        });
        console.log(res);

        console.log("Updating Animator Controller...");
        res = await client.callTool({
            name: "update_component",
            arguments: {
                path: "BouncingCylinder",
                component: "Animator",
                property: "runtimeAnimatorController",
                value: "Assets/BounceController.controller"
            }
        }).catch(e => console.log("Failed to set runtime controller via MCP, requires manual assign or script: " + e));
        console.log(res);

        console.log("Done.");
    } catch (e) {
        console.error(e);
    } finally {
        await client.close();
    }
}
run();
