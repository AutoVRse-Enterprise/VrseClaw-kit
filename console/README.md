# VRseBot Console

A production-grade Next.js 15 web UI for running VRseBot Unity module builds via Claude Code.

The backend spawns Claude Code sessions programmatically using `@anthropic-ai/claude-agent-sdk` and streams all events to the browser in real time over WebSocket.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v3 (dark theme) |
| WebSocket server | `ws` (port 3001, separate from Next.js) |
| Claude integration | `@anthropic-ai/claude-agent-sdk` (Pro plan OAuth) |
| Database | SQLite via `better-sqlite3` + `drizzle-orm` |
| Migrations | `drizzle-kit` |

---

## Prerequisites

- **Node.js 20+**
- **Claude Pro plan** with OAuth credentials configured for `claude-agent-sdk`
- **VRseBot Unity project** at `C:/VrseBot` (or override via `VRSEBOT_CWD` env var)
- Unity editor open with the VrseBuilder MCP plugin loaded (server key `vrsebuilder`, tool prefix `mcp__vrsebuilder__*`)

---

## Setup

### 1. Install dependencies

```bash
cd C:/VrseBotConsole
npm install
```

> `better-sqlite3` requires a native build. If it fails on Windows, ensure you have
> Visual Studio Build Tools installed, then re-run `npm install`.

### 2. Configure environment

Copy `.env.local` (already present) and edit if needed:

```env
VRSEBOT_CWD=C:/VrseBot          # Path to VRseBot Unity project
WS_PORT=3001                     # WebSocket server port
NEXT_PUBLIC_WS_URL=ws://localhost:3001
```

### 3. Initialise the database

The schema is created automatically on first server start (no manual migration needed). To use Drizzle Kit for explicit migrations:

```bash
npm run db:generate   # generate migration files from schema
npm run db:migrate    # apply migrations
npm run db:studio     # open Drizzle Studio (browser-based DB explorer)
```

### 4. Start in development

```bash
npm run dev
```

This starts both servers concurrently:
- **Next.js** on `http://localhost:3000`
- **WebSocket server** on `ws://localhost:3001`

---

## Usage

1. Open `http://localhost:3000`
2. Click **+ New Build**
3. Enter a prompt describing the VRseBot module (and optionally a storyboard file name)
4. Click **Start Build** — you are redirected to the live build view
5. Watch each pipeline stage complete in real time:
   - Pre-flight Check → Parse Storyboard → Scene Objects → VRse Conversion →
     Hierarchy Placement → ID Harvest → Story JSON → Validation → Save Scene
6. The live log streams all Claude text output, tool calls, and tool results

---

## Architecture

```
Browser
  │
  ├── HTTP (Next.js App Router)
  │     ├── GET  /              → Dashboard (server component)
  │     ├── GET  /new           → New build form
  │     ├── GET  /build/[id]    → Live build view (client component + WebSocket)
  │     ├── POST /api/builds    → Create build
  │     ├── GET  /api/builds    → List builds
  │     └── GET  /api/builds/[id] → Build detail + logs
  │
  └── WebSocket ws://localhost:3001?buildId=<id>
        ├── server → client: replay, event, stage_update, build_complete
        └── client → server: create_build, cancel, subscribe, ping

server/
  ├── index.ts          — entry point, starts WS server, inits DB
  ├── ws-server.ts      — WebSocket server, routes messages
  ├── build-manager.ts  — orchestrator (queue, run, broadcast)
  ├── stage-parser.ts   — maps tools/text → pipeline stages
  └── db/
        ├── schema.ts   — Drizzle table definitions
        └── index.ts    — DB connection + helper functions
```

### Build lifecycle

```
enqueue() → queue → processQueue() → run()
  │
  ├── update DB status: running
  ├── for await (message of query({ prompt, options }))
  │     ├── parse message → ClaudeEvent[]
  │     ├── infer stage from tool name / text
  │     ├── broadcast via WS to connected clients
  │     └── persist to SQLite logs table
  └── update DB status: completed | failed | cancelled
```

### WebSocket message protocol

**Server → Client:**

| Type | Description |
|---|---|
| `connected` | Sent immediately on connect; includes queue depth |
| `replay` | Full event buffer for the build (sent on subscribe) |
| `event` | Single `ClaudeEvent` (text, tool_call, tool_result, error, done, stage_change) |
| `stage_update` | New stage map when a stage transition occurs |
| `build_complete` | Final status + stage map |
| `build_cancelled` | Build was cancelled |
| `error` | Protocol-level error message |

**Client → Server:**

| Action | Payload |
|---|---|
| `create_build` | `{ prompt, storyboardName? }` |
| `cancel` | `{ buildId }` |
| `subscribe` | `{ buildId }` — switch to a different build |
| `ping` | — |

---

## Production build

```bash
npm run build
npm start
```

The standalone Next.js output is at `.next/standalone/server.js`.
Start the WebSocket server separately with `ts-node` or compile it first.

---

## Database schema

| Table | Purpose |
|---|---|
| `builds` | One row per build — status, prompt, stages JSON, timing |
| `logs` | All events emitted during a build (streamed events + stage changes) |
| `checkpoints` | Optional mid-build snapshots (id_map, completed_objects) |

---

## Troubleshooting

**`better-sqlite3` native build fails on Windows**
```
npm install --global windows-build-tools
npm rebuild better-sqlite3
```

**WebSocket connection refused**
- Ensure the server process (`ts-node server/index.ts`) is running
- Check `WS_PORT` in `.env.local` matches `NEXT_PUBLIC_WS_URL`

**Claude agent SDK authentication error**
- The SDK uses Pro plan OAuth — run `claude login` in the terminal to authenticate
- The OAuth session is stored in `~/.claude/` and picked up automatically by the SDK

**Build stuck / no events**
- The watchdog timer fires after 5 minutes of silence with a warning in the log
- Check Unity Editor is open and the MCP server is running
- Use the Cancel button to terminate the build
