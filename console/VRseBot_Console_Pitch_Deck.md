# VRseBot Console
### AI-Powered VR Training Module Builder

**From Storyboard to Interactive VR Module — Autonomously | Zero API Cost**

---

## The Problem

- A single VR training module takes **3–5 days** of manual developer work
- Scene setup, component wiring, Story JSON authoring, validation — all by hand
- Only specialists who know Unity + VRse internals can build modules
- No real-time visibility, no build history, no traceability

---

## The Solution

```
Markdown Storyboard  →  9-Stage AI Pipeline  →  Production VR Module
```

Write a storyboard in plain English. VRseBot builds the entire module autonomously — scene objects, scripts, Story JSON, and 3 training variants. **Under 1 hour, zero human intervention.**

---

## How It Works

**Two-process architecture** sharing a BuildManager singleton:

- **Next.js (:3000)** — UI + stateless API proxies
- **Node backend (:3001/:3099)** — WebSocket streaming + HTTP API + BuildManager
- **Claude Agent SDK** — AI engine (Pro plan OAuth = $0 per build)
- **Unity MCP Pro** — 147 tools controlling the Unity Editor over WebSocket

---

## 9-Stage Pipeline

| # | Stage | What Happens |
|---|---|---|
| 1 | Preflight | Scene & source readiness checks |
| 2 | Parse Spec | Extract chapters, moments, objects from storyboard |
| 3 | Scene Setup | Create GameObjects + framework hierarchy |
| 4 | Conversion | Attach VRse scripts (Grabbable, Touchable, Pivot) |
| 5 | Placement | Reparent into type-based hierarchy |
| 6 | ID Harvest | Read GameObjectQuery instance IDs |
| 7 | Story JSON | Generate complete TrainingStory.json |
| 8 | Validation | Check scene, JSON, references, compilation |
| 9 | Save | Final save + git diff capture |

Stages **never regress** — forward-only progression via a 3-tier weighted inference algorithm (explicit markers → tool-aware context → NLP patterns).

---

## Key Features

### Storyboard-Driven Input
Markdown with YAML frontmatter. **50+ action keywords**, **15 trigger types**, dual-role operator support (`op1`/`op2`), auto trigger detection from natural language. Writable by non-developers.

### 7 AI Skills
Greeter, Storyboard Interpreter, Module Pipeline, Scene Setup, Story JSON Creator, Validator, MCP Batch Optimizer — loaded dynamically at build time via `settingSources`.

### 147 MCP Tools
Full Unity Editor control: Scene, GameObject, Scripts, Materials, Physics, UI, Animation, Analysis, Screenshots, Testing, Spatial, and 13 more categories. JSON-RPC 2.0 over WebSocket.

### Real-Time Monitoring
Every tool call streamed live via WebSocket. Visual activity feed, pipeline progress, live Unity screenshots, token telemetry (I/O + cache hit %), git diff capture, full event replay on reconnect.

### 3 Automatic Variants
One build produces **Training** (full guidance), **Partially Guided** (triggers only), and **Evaluation** (zero guidance) — via automated JSON stripping algorithm.

### 15 Production Patterns
Battle-tested on a 27-chapter, 129-moment module: guidance arrows, ghost meshes, dual-role setup, compound objects, HMI structure, GrabLock sequencing, variant generation, and more.

### Session Continuity
**Resume** (restore context), **Continue** (send corrections), or **Retry** (fresh start). `claude_session_id` persisted in SQLite.

### Full Persistence
SQLite stores build history, structured logs, token usage, stage maps, artifact paths, git diffs, and mid-build checkpoints.

---

## Token Optimization

| | |
|---|---|
| **$0 per build** | Pro plan OAuth — unlimited builds at fixed cost |
| **Session reuse** | Resume/continue without re-processing context |
| **Buffer capping** | 2,000 events max, 50 activity items, screenshot throttling (3s min) |
| **Selective loading** | Only relevant skills loaded per build |
| **Accurate tracking** | Per-turn accumulation + final cumulative correction |

---

## Impact

| < 1 hour | 9 stages | 147 tools | 45 actions+triggers | 3 variants | 100% traceable |
|---|---|---|---|---|---|
| Down from 3–5 days | Fully autonomous | Full Unity control | 30 actions + 15 triggers | Per build | Every decision logged & diffed |

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 15, React, TypeScript, Tailwind |
| Backend | Node.js, WebSocket, HTTP API |
| AI | Claude Agent SDK (Pro OAuth) |
| DB | SQLite (@libsql/client + Drizzle) |
| Unity | MCP Pro (147 tools, JSON-RPC 2.0) |
| VR | Meta Quest (VRse Framework) |

---

## What's Next

- **Multi-build parallelism** — concurrent Unity editors (ports 6605–6609)
- **Cloud deployment** — remote builds, stream to any browser
- **Template library** — pre-built storyboards for common scenarios
- **CI/CD** — auto-build on storyboard commit
- **Analytics** — token trends, success rates, time-to-completion

---

> **VRseBot Console** — AI that builds VR training so your team doesn't have to.
>
> `Built with Claude` · `Powered by Unity MCP` · `Zero API Cost`
