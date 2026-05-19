---
name: batching-vrse-mcp-operations
description: "Use for understanding batch_execute patterns, debugging batch failures, or optimizing a set of independent MCP calls. Triggers on questions about batching, partial failures, or sequential vs parallel MCP calls. NOT for full module builds (use vrse-module-pipeline instead)."
user-invocable: true
disable-model-invocation: true
allowed-tools: Read
---

# Batching VRse MCP Operations

## Rules (always apply)

- **NEVER batch dependent operations** — if step N needs the result of step N-1, make them sequential calls
- `refresh_asset_db` → `attach_script` must be sequential (never batched)
- `open_scene` changes context — never batch commands across different scenes
- Keep batches under 10 commands to avoid timeouts

## When to Batch

- Creating multiple independent objects in one call
- Scene bootstrap (all three root objects have no dependencies on each other)
- Validation sweeps (no dependencies between checks)
- Checkpoint snapshots (save + screenshot + hierarchy)

## Patterns

### Scene Bootstrap (once per new scene)

```json
{ "method": "batch_execute", "params": { "commands": [
  { "method": "instantiate_prefab", "params": { "prefabPath": "Assets/VRseBuilder/_Core/Runtime/Prefabs/FRAMEWORK SYSTEMS.prefab" } },
  { "method": "add_gameobject", "params": { "type": "empty", "name": "QueryObjects" } },
  { "method": "add_gameobject", "params": { "type": "empty", "name": "PlayerSpawnManager" } },
  { "method": "save_scene" }
]}}
```

Then add spawn point (sequential — depends on PlayerSpawnManager existing):
```json
{ "method": "add_gameobject", "params": { "type": "empty", "name": "SpawnPoint", "parent": "PlayerSpawnManager" }}
```

### Validation Sweep

```json
{ "method": "batch_execute", "params": { "commands": [
  { "method": "get_compilation_errors" },
  { "method": "find_missing_references" },
  { "method": "get_hierarchy" }
]}}
```

### Checkpoint (save + screenshot + hierarchy)

```json
{ "method": "batch_execute", "params": { "commands": [
  { "method": "save_scene" },
  { "method": "get_editor_screenshot" },
  { "method": "get_hierarchy" }
]}}
```

### Multiple Chapter Containers (independent — safe to batch)

```json
{ "method": "batch_execute", "params": { "commands": [
  { "method": "add_gameobject", "params": { "type": "empty", "name": "CHAPTER 1 - PICKUP", "parent": "QueryObjects" } },
  { "method": "add_gameobject", "params": { "type": "empty", "name": "CHAPTER 2 - USE", "parent": "QueryObjects" } }
]}}
```

## Handling Partial Failures

When a `batch_execute` returns mixed results (some commands succeed, some fail):

1. **Do NOT retry the entire batch** — successful commands would run again and may create duplicates or errors
2. **Identify failed commands** from the response — each result corresponds by index to the input commands array
3. **Run failed commands individually** with error context to diagnose the root cause
4. **Rerun dependent commands** — if command N failed and command N+1 depended on its result (which shouldn't happen in a properly constructed batch, but mistakes occur), N+1's result is also invalid and needs rerunning after N is fixed
```
