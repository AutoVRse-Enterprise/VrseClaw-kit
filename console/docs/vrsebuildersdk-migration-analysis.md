# VRseBuilderSDK Migration Analysis

> **Date:** 2026-04-08
> **Status:** Analysis complete — awaiting implementation decision
> **Team Repos:**
> - Server: https://github.com/Venkat-Swaraj-AutoVRse/vrsebuildersdk-unity-mcp-server
> - Plugin: https://github.com/Venkat-Swaraj-AutoVRse/VRseBuilderSDK-mcp-plugin (dev branch)

---

## Summary

The team has created a combined MCP server + Unity plugin that merges the generic AnkleBreaker unity-mcp ecosystem with VRse-specific functionality. After deep comparison with our current `unity-mcp-pro v1.0.0` setup, the recommendation is: **adopt their infrastructure (server + plugin), keep our skills-driven pipeline architecture.**

---

## Current Setup vs Team's Setup

### Server Comparison

| Aspect | Current (`unity-mcp-pro v1.0.0`) | Team's (`vrsebuildersdk v2.27.0`) |
|--------|----------------------------------|-----------------------------------|
| Transport to Unity | WebSocket (ports 6605-6609) | HTTP queue-based (ports 7890-7899) |
| During domain reload | **Connection drops** — must reconnect | **Queue survives** — processes after reload |
| During compilation | Blocked until done | Queue holds requests, processes after |
| Multi-instance | 5 hardcoded ports | Registry + heartbeat + auto-discovery |
| Crash recovery | Manual restart | 30s heartbeat detects, staleness cleanup |
| Tool count | 147 tools, 24 categories | 281 tools, 30+ categories |
| Tool loading | All at startup | Two-tier: 66 core + 215 via `unity_advanced_tool` proxy |
| Dependencies | `@modelcontextprotocol/sdk` + `ws` | `@modelcontextprotocol/sdk` only |
| Entry point | TypeScript compiled (`build/index.js`) | ES modules (`src/index.js`) |
| Session state | Stateless | File-based persistence (2hr TTL) |

### Plugin Comparison

| Aspect | Current (`unity-mcp-pro-plugin`) | Team's (`VRseBuilderSDK-mcp-plugin` dev) |
|--------|----------------------------------|------------------------------------------|
| Package name | `unity-mcp-pro-plugin` | `com.autovrse.vrsebuilder.unity-mcp` v0.0.3 |
| Story JSON tools | **None** — Claude skills generate entire JSON | Native: `story/read`, `story/apply`, `story/patch`, `story/validate`, `story/save` + chapter/moment CRUD |
| Building Blocks | **None** — hardcoded prefab paths in skill catalog | `building-blocks/list`, `building-blocks/instantiate` |
| Object conversion | `execute_menu_item` + TempVRseConverter C# | Native `interactable/convert` (grabbable, touchable, placepoint, ray) |
| Infinity Workshop | **Not available** | Full: asset download, smart placement, batch placement, collision avoidance |
| VO generation | **Not available** | `story/generate-vo`, `story/has-pending-vo` |
| Query objects | Manual scene inspection | `query-objects/list`, `scene/hierarchy-checkup` |
| Compilation errors | Via console logs (lost on clear) | Dedicated `compilation/errors` buffer (survives clear) |
| Removed features | Has terrain, shader graph, Amplify | Removed (reduces AI agent context overhead) |

---

## Area-by-Area Deep Dive

### 1. Transport & Reliability — Team Wins

**This is the #1 reason to adopt the team's server.**

Our builds are long (up to 250 turns). Unity recompiles mid-build when we write C# (TempVRseConverter menu items). The current WebSocket transport **drops during these domain reloads**, causing intermittent MCP failures that derail builds.

The team's HTTP queue-based transport:
- Survives domain reloads (queue holds requests)
- Survives compilation (processes after compile completes)
- Has heartbeat-based crash detection (30s interval)
- Uses registry for multi-instance coordination

### 2. Story JSON — Our Skills Win for Generation, Team Wins for Validation

**Current approach (keep):** Claude generates the entire Story JSON file in a single shot using action/trigger catalogs + ID_MAP. This takes 1-3 tool calls (write file + save).

**Team's approach (don't adopt for generation):** Incremental CRUD — `story/addChapter` → `story/addMoment` → `story/addAction` × N. For a typical module with 3 chapters, 12 moments, and 60+ actions, this means **50-100+ MCP tool calls** for the same output. This approach is designed for human-interactive editing, not AI pipeline generation.

**Cherry-pick from team:**
- `story/validate` — run after our single-shot generation to catch structural errors before runtime
- `story/save` — atomic save with automatic backup (safer than raw file write)
- `story/read` — useful for resume/edit scenarios where Claude needs current state

### 3. Object Conversion — Team Wins Decisively

**Current approach (replace):** Our most fragile workflow:
1. Write throwaway C# menu items in `TempVRseConverter.cs`
2. Wait for compilation (triggers domain reload → WebSocket drops!)
3. `refresh_asset_db`
4. `select_gameobject` (pre-selection required)
5. `execute_menu_item("VRseTemp/Convert To Grabbable")`
6. `save_scene`
7. `get_components` to verify

**Team's approach:** Single MCP call: `interactable/convert` with object path + type parameter. No C# writing, no compilation, no pre-selection, no domain reload.

**Open question:** Does `interactable/convert` auto-add `GameObjectQuery`? (Current converters do NOT — must be added separately.)

**Open question:** Does it handle the `DuplicateAndSetup` pattern (copy from art scene → reparent → convert)?

### 4. Building Blocks — Team Wins

**Current:** Hardcoded prefab paths in `building-blocks-catalog.md`:
```
Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/Forceps_Block.prefab
Assets/VRseBuilder/_Tools/Editor/BuildingBlocks/Prefabs/PivotRotateLimiter_Block.prefab
...
```
If these paths change across Unity project versions, our catalog breaks silently.

**Team's:** `building-blocks/list` returns live catalog with metadata. `building-blocks/instantiate` resolves paths dynamically.

### 5. Two-Tier Tool System — Mixed

The team's server hides 215+ tools behind a `unity_advanced_tool` proxy to reduce context bloat. Core tools (66) are directly accessible.

**Benefit:** Less noise in Claude's tool list → better tool selection.
**Risk:** If pipeline-critical tools are in the advanced tier, every call adds a lookup step.

**Needs verification:** Are these tools in the core tier?
- `unity_gameobject_create`, `unity_gameobject_set_transform`
- `unity_component_add`, `unity_component_set_property`
- `unity_scene_open`, `unity_scene_hierarchy`

### 6. Infinity Workshop — New Capability

Not available today. Team's plugin adds: asset download from library, smart placement (spiral search + collision avoidance), batch placement with exclusion zones, ground snapping.

Not critical for current pipeline (pre-placed art), but valuable for future workflows.

### 7. Compilation Error Tracking — Team Wins

Dedicated `compilation/errors` buffer that survives console clears. Strictly better than reading console logs.

---

## Recommendation: Hybrid Migration

### What to Adopt

| From Team's Repos | Why |
|---|---|
| HTTP queue server | Eliminates domain-reload MCP failures |
| `interactable/convert` | Replaces 7-step conversion workflow with 1 call |
| `building-blocks/list` + `instantiate` | Self-documenting, no brittle paths |
| `story/validate` | Catches errors pre-runtime |
| `story/save` | Atomic save with backup |
| `story/read` | Resume/edit scenarios |
| `compilation/errors` | Survives console clear |
| `query-objects/list` | Better hierarchy awareness |

### What to Keep from Current Approach

| Current Approach | Why |
|---|---|
| Single-shot Story JSON generation | 3 calls vs 100+ — dramatically faster |
| Skills-driven pipeline | Intelligence in prompts, not C# — can iterate without touching Unity |
| Holistic narrative awareness | Claude sees whole module for cross-moment optimization |
| Action/trigger catalogs | Rich documentation for Claude's generation |

### What NOT to Adopt

| Team Feature | Why Skip |
|---|---|
| Incremental Story CRUD | Too many tool calls for pipeline use |
| Infinity Workshop | Not needed yet (pre-placed art) |
| UMA avatar tools | Not relevant to VRse training |

---

## Migration Phases

### Phase 1: Server Swap (Low Risk, High Impact)

**Files to change:**

| File | Change |
|---|---|
| `.env.local` | `UNITY_MCP_SERVER_PATH=<new server>/src/index.js` |
| `.env.local` | Add `UNITY_BRIDGE_PORT=7890` |
| `server/build-manager.ts` (~line 436-447) | Pass bridge env vars, rename server key to `'unity-mcp'` |
| `server/mcp-scanner.ts` | Update tool names (e.g., `find_gameobjects` → new name) |

**Steps:**
```bash
cd C:/Users/bhara/Downloads
git clone https://github.com/Venkat-Swaraj-AutoVRse/vrsebuildersdk-unity-mcp-server.git
cd vrsebuildersdk-unity-mcp-server
npm install
```

### Phase 2: Plugin Swap (Medium Risk, High Impact)

**In Unity project:**
1. Remove `Packages/unity-mcp-pro-plugin/`
2. Add via UPM git URL:
   ```json
   "com.autovrse.vrsebuilder.unity-mcp": "https://github.com/Venkat-Swaraj-AutoVRse/VRseBuilderSDK-mcp-plugin.git#dev"
   ```
3. Verify C# dependencies exist:
   - `VRseBuilder.InfinityWorkshop.API`
   - `VRseBuilder.Platform.MetaXR.Editor`
4. Verify HTTP bridge starts on port 7890 (Unity console)

**Risk:** `VRSEBOT_CWD` currently points to `C:/AZ-AFT/az-aft-vrse-builder`. Plugin must be installed there too.

### Phase 3: Selective Skill Updates (Medium Risk, Medium Impact)

| Skill Area | Current → New |
|---|---|
| Object conversion | `execute_menu_item` → `interactable/convert` |
| Building blocks | Hardcoded `instantiate_prefab` → `building-blocks/instantiate` |
| Post-generation validation | None → `story/validate` |
| Story save | File write → `story/save` |
| Compilation check | Console logs → `compilation/errors` |
| ID harvesting | `get_components` on QueryObjectsIdManager → `query-objects/list` (if exposes IDs) |

---

## Tool Name Migration Map

| Current Tool Name | New Equivalent (verify) |
|---|---|
| `find_gameobjects` | `unity_gameobject_find` or `unity_advanced_tool` |
| `set_transform` | `unity_gameobject_set_transform` |
| `add_gameobject` | `unity_gameobject_create` |
| `delete_gameobject` | `unity_gameobject_delete` |
| `get_components` | `unity_component_get` |
| `add_component` | `unity_component_add` |
| `execute_menu_item` | `unity_editor_execute_menu` |
| `instantiate_prefab` | `unity_prefab_instantiate` or building-blocks tool |
| `save_scene` | `unity_scene_save` |
| `select_gameobject` | `unity_selection_set` |
| `refresh_asset_db` | `unity_editor_refresh_asset_db` (verify) |

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Tool names changed | Breaks `mcp-scanner.ts` + skills | Verify names from new server before code changes |
| Plugin C# deps missing | Plugin won't compile | Check deps exist in target Unity project first |
| Dev branch unstable | Build failures | Test one full build before committing |
| Two-tier hides needed tools | Extra indirection per call | Verify core tier contains pipeline tools |
| Port 7890 conflict | Can't connect | Remove old plugin before installing new |
| Both plugins active | Undefined behavior | Clean uninstall of old plugin first |

---

## Verification Checklist

- [ ] New server cloned and `npm install` succeeds
- [ ] `node src/index.js` starts without errors
- [ ] Unity plugin installed, no compilation errors
- [ ] HTTP bridge active on port 7890 (Unity console)
- [ ] VRseClaw `npm run dev` starts, MCP spawns correctly
- [ ] Basic tool call works (create object, set transform)
- [ ] Art catalog scan works (`mcp-scanner.ts`)
- [ ] `building-blocks/list` returns catalog
- [ ] `interactable/convert` converts object (verify GOQ added?)
- [ ] `story/validate` works on existing Story JSON
- [ ] Full pipeline build completes end-to-end
- [ ] No domain-reload MCP failures during compilation

---

## Questions for Team

1. Does `interactable/convert` auto-add `GameObjectQuery`?
2. Does it handle `DuplicateAndSetup` pattern (copy from art scene → convert)?
3. Is the `dev` branch considered stable for production builds?
4. Are spatial placement tools (`spatial_analyze_scene`, etc.) supported in the new server?
5. What's the tool name for `find_gameobjects` equivalent?
6. Which tools are in the core tier vs advanced tier?
