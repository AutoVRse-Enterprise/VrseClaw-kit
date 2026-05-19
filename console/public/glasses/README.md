# VRseBot Console — Glasses Companion

A **read-only, non-invasive** sidecar that mirrors live build status onto Meta Ray-Ban Display glasses (or any 600×600 web view).

Zero changes to the rest of the console. Entirely contained in `public/glasses/`.
Static files, no React, no Next.js route — served at `/glasses/` automatically.

## What it shows

Four screens, cycled by ArrowLeft/ArrowRight (which is what Meta's Neural Band swipes map to):

| # | Screen | Content |
|---|---|---|
| 0 | **NOW** | Stage X/9, stage name, big elapsed clock, IN/OUT/TURNS token stats |
| 1 | **PIPELINE** | 9-dot timeline of the canonical stages (preflight → save) |
| 2 | **ACTIVITY** | Last 8 `ActivityItem`s (no screenshots — text only) |
| 3 | **LOG** | Last 16 raw events (mono, color-coded `[TOOL_CALL]` / `[TOOL_RESULT]` / `[STAGE_CHANGE]` / etc.) |

ArrowUp/ArrowDown scrolls inside ACTIVITY and LOG. Escape returns to NOW.

When no build is active, the view shows the **most recent completed build** with a `LAST BUILD` tag in the top chrome. When the queue picks up a new build, the view auto-switches to live mode.

## Local testing (Chrome simulator)

```bash
# In one terminal — start the console as usual
cd C:\VrseBotConsole
npm run dev
```

Then in Chrome:

1. Open DevTools (`F12`) → Device Mode (`Ctrl+Shift+M`).
2. Set custom resolution **600 × 600**, DPR 1.
3. Navigate to `http://localhost:3000/glasses/`.
4. Use keyboard: `←` / `→` to cycle screens, `↑` / `↓` to scroll, `Esc` to return to NOW.

Trigger a real build via `/new` in a separate tab and watch the glasses view track it live.

### Connection states (top-right dot)

- 🟢 green = WebSocket open, streaming
- 🟡 amber = connecting
- 🔴 red = disconnected (auto-reconnects every 2s while a build is active)

## Device testing (Meta Ray-Ban Display)

### 1. Expose the console over HTTPS

The glasses load apps from public HTTPS URLs. The fastest path:

```bash
# Cloudflare Tunnel — install once, then run from the console dir
cloudflared tunnel --url http://localhost:3000
```

Cloudflare prints a `https://<random>.trycloudflare.com` URL. The `/glasses/` page is reachable at that URL.

### 2. Expose the WebSocket (port 3001)

Cloudflare's quick tunnel only proxies one port. Run a second tunnel for the WS:

```bash
cloudflared tunnel --url http://localhost:3001
```

Note both URLs. Load the glasses view with the WS URL passed as a query param:

```
https://<http-tunnel>.trycloudflare.com/glasses/?ws=wss://<ws-tunnel>.trycloudflare.com
```

(The `glasses.js` defaults to `ws(s)://<host>:3001`, which works for localhost but not for tunneled HTTPS where port 3001 isn't reachable on the same host. The `?ws=` override solves this without modifying any other file.)

### 3. Register with the Wearables Developer Center

1. Sign in at <https://wearables.developer.meta.com>.
2. Create a new Web App. Provide the full URL from step 2 (including `?ws=...`).
3. Upload `icon-96.png` (already in this folder).
4. Generate a password-protected access link. Up to 100 testers.

### 4. Load on the glasses

Open the Meta wearables companion app on your phone, accept the test access, and the Web App appears in the glasses' app drawer. Launch → arrow-key gestures (Neural Band swipes) navigate the carousel.

### 5. Iterate

Likely first-pass adjustments after on-device test:

- Bump base font from 20 → 22-24px if anything looks small
- Increase contrast on `--dim` (`#888`) if it disappears in the additive display
- Verify the 1Hz pulse on the active stage dot is visible (not too subtle, not jittery)

All tweaks happen in `glasses.css`. No backend changes ever needed.

## Files

```
public/glasses/
├── index.html      ← markup, viewport, 4 screen containers
├── glasses.css     ← additive-display palette, 600×600 layout, 1Hz pulse
├── glasses.js      ← WS client + state + carousel router + 4 renderers
├── manifest.json   ← Web App manifest for Meta Wearables registry
├── icon-96.png     ← 96×96 PNG, derived from public/logo.png
└── README.md       ← this file
```

## What's intentionally out of scope

- **Triggering builds.** Ray-Ban Display has no text input; build creation stays on the desktop UI.
- **Unity scene screenshots.** The `ActivityItem.imageData` field is ignored — at 600×600 monocular on an additive display, scene thumbnails are unreadable noise.
- **Dashboard / build history.** Single-build live focus only. The desktop console at `/dashboard` covers that.
- **Notifications on build complete.** Not supported in Meta's developer preview.
- **Multi-build navigation.** Glasses always follow the active build, or the most recent completed.

## Wire format reference

All WS messages handled in `glasses.js` mirror `lib/types.ts` exactly:

- `connected`, `replay`, `event`, `stage_update`, `stats_update`,
  `build_complete`, `build_cancelled`, `activity`, `activity_replay`
- `queue_position`, `queue_depth_update` — received but ignored (no queue UI on glasses)

HTTP endpoints used:

- `GET /api/queue` — every 5s to discover active build
- `GET /api/builds?limit=1` — to load the most recent build for the idle state
- `GET /api/builds/:id` — to hydrate the idle-state build snapshot
