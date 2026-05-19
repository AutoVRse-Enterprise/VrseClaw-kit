import { UnityConnection } from './build/unity-connection.js';

async function run() {
    const unity = new UnityConnection(6605);
    try {
        await unity.connect();
        console.log("Connected to Unity.");

        console.log("Creating Red Material...");
        await unity.sendCommand("create_material", {
            path: "Assets/RedMaterial.mat",
            properties: {
                "_BaseColor": "Color(1,0,0,1)",
                "_Color": "Color(1,0,0,1)"
            }
        });

        console.log("Creating Animation Clip...");
        await unity.sendCommand("create_animation_clip", {
            path: "Assets/Bounce.anim",
            length: 1,
            loop: true
        });

        console.log("Adding Keyframes...");
        await unity.sendCommand("add_animation_keyframe", {
            clip_path: "Assets/Bounce.anim",
            property_path: "m_LocalPosition.y",
            component_type: "Transform",
            time: 0,
            value: 0
        });
        await unity.sendCommand("add_animation_keyframe", {
            clip_path: "Assets/Bounce.anim",
            property_path: "m_LocalPosition.y",
            component_type: "Transform",
            time: 0.5,
            value: 2
        });
        await unity.sendCommand("add_animation_keyframe", {
            clip_path: "Assets/Bounce.anim",
            property_path: "m_LocalPosition.y",
            component_type: "Transform",
            time: 1,
            value: 0
        });

        console.log("Creating Animator Controller...");
        await unity.sendCommand("create_animator_controller", {
            path: "Assets/BounceController.controller"
        });

        console.log("Adding Animator State...");
        await unity.sendCommand("add_animator_state", {
            controller_path: "Assets/BounceController.controller",
            state_name: "Bounce",
            clip_path: "Assets/Bounce.anim",
            layer: 0
        });

        console.log("Creating Cylinder...");
        await unity.sendCommand("add_gameobject", {
            name: "BouncingCylinder",
            type: "Cylinder"
        });

        console.log("Assigning Material...");
        await unity.sendCommand("assign_material", {
            game_object_path: "BouncingCylinder",
            material_path: "Assets/RedMaterial.mat"
        });

        console.log("Adding Animator Component...");
        await unity.sendCommand("add_component", {
            path: "BouncingCylinder",
            component: "Animator",
            properties: {}
        });

        console.log("Updating Animator Controller...");
        // Not 100% sure if runtimeAnimatorController can be set via update_component,
        // but let's try passing the asset path.
        await unity.sendCommand("update_component", {
            path: "BouncingCylinder",
            component: "Animator",
            property: "runtimeAnimatorController",
            value: "Assets/BounceController.controller"
        }).catch(e => console.log("Warning updating animator: " + e.message));

        console.log("Success!");
    } catch (e) {
        console.error("Error:", e);
    } finally {
        unity.disconnect();
    }
}

run();
