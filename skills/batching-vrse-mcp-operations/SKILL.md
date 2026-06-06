---
name: batching-vrse-mcp-operations
description: "Use for understanding unity_batch_execute patterns, debugging batch failures, or optimizing a set of independent MCP calls. Triggers on questions about batching, partial failures, or sequential vs parallel MCP calls. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
allowed-tools: Read
---

# Batching VRse MCP Operations

## Rules (always apply)

- **NEVER batch dependent operations** — if step N needs the result of step N-1, make them sequential calls
- `unity_execute_menu_item("Assets/Refresh")` → `unity_component_add` must be sequential (never batched)
- `unity_scene_open` changes context — never batch commands across different scenes
- Keep batches under 10 commands to avoid timeouts

## When to Batch

- Creating multiple independent objects in one call
- Scene bootstrap (all three root objects have no dependencies on each other)
- Validation sweeps (no dependencies between checks)
- Checkpoint snapshots (save + screenshot + hierarchy)

## Patterns

### Scene Bootstrap (once per new scene)

```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_asset_instantiate_prefab", "params": { "prefabPath": "Assets/VRseBuilder/_Core/Runtime/Prefabs/FRAMEWORK SYSTEMS.prefab" } },
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "QueryObjects" } },
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "PlayerSpawnManager" } },
  { "method": "unity_scene_save" }
]}}
```

Then add spawn point (sequential — depends on PlayerSpawnManager existing):
```json
{ "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "SpawnPoint", "parent": "PlayerSpawnManager" }}
```

### Validation Sweep

```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_get_compilation_errors" },
  { "method": "unity_search_missing_references" },
  { "method": "unity_scene_hierarchy" }
]}}
```

### Checkpoint (save + screenshot + hierarchy)

```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_scene_save" },
  { "method": "unity_screenshot_inline" },
  { "method": "unity_scene_hierarchy" }
]}}
```

### Multiple Chapter Containers (independent — safe to batch)

```json
{ "method": "unity_batch_execute", "params": { "commands": [
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "CHAPTER 1 - PICKUP", "parent": "QueryObjects" } },
  { "method": "unity_gameobject_create", "params": { "primitiveType": "Empty", "name": "CHAPTER 2 - USE", "parent": "QueryObjects" } }
]}}
```

## Handling Partial Failures

When a `unity_batch_execute` returns mixed results (some commands succeed, some fail):

1. **Do NOT retry the entire batch** — successful commands would run again and may create duplicates or errors
2. **Identify failed commands** from the response — each result corresponds by index to the input commands array
3. **Run failed commands individually** with error context to diagnose the root cause
4. **Rerun dependent commands** — if command N failed and command N+1 depended on its result (which shouldn't happen in a properly constructed batch, but mistakes occur), N+1's result is also invalid and needs rerunning after N is fixed
```
