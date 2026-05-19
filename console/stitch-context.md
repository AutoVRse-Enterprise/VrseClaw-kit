# VRseClaw — Design Brief for Google Stitch

> **Goal:** Design a completely new, visually stunning UI for this app. Do NOT replicate the current design — reimagine it as a **premium AI product**. Be creative with layout, visual hierarchy, micro-interactions, and information density. Think OpenAI, Anthropic, Midjourney, or Vercel's v0. The aesthetic MUST feature a **deep black and violet gradient**, delivering a futuristic and high-end AI feel. Make sure to embed styling context to achieve this aesthetic using Tailwind CSS.

---

## What This App Does

**VRseClaw** is an advanced, AI-driven CI/CD-style dashboard for building VR training modules. Users upload storyboard documents, then AI builds their Unity VR scenes automatically through a 9-stage pipeline. Everything streams in real time.

**Target users:** VR content creators and instructional designers.

**Core workflows:**
1. Upload a storyboard file (.md / .yaml) or type a build prompt
2. Watch a 9-stage build pipeline execute live (real-time WebSocket streaming)
3. Review generated artifacts (JSON files, scene files) and git diffs
4. Manage build history — filter, search, retry failed builds, cancel running ones

---

## Tech Constraints (must keep)

- **Next.js 15 App Router** + React 19 + TypeScript
- **Tailwind CSS** (utility-first, advanced dark mode styling, custom gradients)
- Output should be **React + Tailwind components**
- Dark theme is strictly required — specifically, a premium **black-to-violet gradient** base with polished UI details (glass/blur, subtle borders).

---

## Pages to Design

### 1. Landing Page (NEW — does not exist yet)

**Purpose:** A striking, immersive entryway into the application that commands attention.

**Layout & Required elements:**
- **Single-Screen Immersive Design (100vh Layout):** No clutter or long scrolling sections. The entire experience should fit elegantly on a single minimalist screen above the fold.
- **Centerpiece:** The VRseClaw company logo flawlessly centered on the screen.
- **Headline/Phrase:** A brief, compelling phrase directly below the logo (e.g., "Build Realities at the Speed of Thought" or "AI-Driven VR Generation").
- **Call to Action (CTA):** A sleek, glowing "Enter Console" or "Get Started" button below the phrase to invite users in.
- **Visuals:** Let the deep black-violet gradient shine. Consider incorporating a subtle animated background (like a subtle breathing glow or particle mesh) behind the central content.

**Vibe:** Premium AI tool. Think OpenAI's sleekness, Anthropic's console, or Vercel's deep dark mode. Use **black violet gradients** as the base background (e.g., `bg-gradient-to-br from-black via-purple-950/20 to-black`), subtle neon violet glows for active elements, and frosted glass cards (`backdrop-blur-md bg-white/5`). Avoid generic flat SaaS templates.

---

### 2. Dashboard — Build History

**Purpose:** Show all past and active builds at a glance.

**Data per build:**
- Build name/label (string)
- Status: queued | running | completed | failed | cancelled
- 9-stage progress (each stage is: pending | active | done | error)
- Created timestamp
- Duration (seconds)
- Error message (if failed)
- Token usage stats (input/output/cache tokens, number of turns)

**Required interactions:**
- Filter by status
- Search builds
- Click to open build detail
- See queue position for waiting builds
- Real-time updates (running builds animate/update live)

**Design freedom:** Cards, table rows, kanban, timeline — whatever looks best. Current design uses a simple card list, but feel free to reimagine completely.

---

### 3. New Build Form

**Purpose:** User creates a new build by selecting/uploading a storyboard and optionally adding instructions.

**Required elements:**
- **File selection** — browse project storyboards (list of .md/.yaml files with name, size, date) OR drag-and-drop upload
- **Build label** — short text input (auto-filled from filename)
- **Prompt textarea** — free-text instructions, monospace, large
- **Character counter** (100K limit)
- **Submit button** with loading state
- **Info section** — brief explanation of what happens after submission

**Design freedom:** Could be a modal, a slide-over panel, a full page, a multi-step wizard — whatever feels cleanest.

---

### 4. Live Build View

**Purpose:** Real-time monitoring of an active build. This is the most complex and important page.

**Data streams (all update live via WebSocket):**
- **Pipeline progress** — 9 named stages, each in one of 4 states:
  - Pre-flight Check, Parse Storyboard, Scene Objects, VRse Conversion, Hierarchy Placement, ID Harvest, Story JSON, Validation, Save Scene
  - States: pending, active (with spinner/animation), done (checkmark), error (X)
- **Event log** — streaming feed of events, each typed as:
  - `text` — AI thinking/output
  - `tool_call` — AI calling a Unity tool (show tool name + parameters)
  - `tool_result` — result from tool execution
  - `error` — error messages
  - `stage_change` — pipeline advanced to next stage
- **Build stats** — token counts (input/output/cache), number of turns, elapsed time
- **Artifacts** — list of generated files after build completes
- **Git diff** — code changes made during build

**Required actions:**
- Cancel running build
- Retry failed build
- Resume paused build
- Download artifacts as zip

**Design freedom:** The current design is a basic two-column layout (pipeline left, log right). This could be much more interesting — collapsible panels, a terminal-style log, a visual pipeline graph, tabbed sections, floating stats overlay, etc. Make it feel like mission control.

---

### 5. Navigation / App Shell

**Elements:**
- App logo + name ("VRseClaw")
- Nav links: Dashboard, Settings
- MCP connection status indicator (green = Unity connected, red = disconnected)
- "+ New Build" action button
- Queue depth indicator (how many builds waiting)

**Design freedom:** Top nav, sidebar, command palette — whatever fits the overall design language.

---

## Data Types (for component props)

```typescript
type Stage = 'preflight' | 'parse-spec' | 'scene-setup' | 'conversion' |
             'placement' | 'id-harvest' | 'story-json' | 'validation' | 'save';

type StageState = 'pending' | 'active' | 'done' | 'error';
type BuildStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

interface BuildSummary {
  id: string;
  status: BuildStatus;
  prompt: string;
  storyboard_name: string | null;
  stages: Record<Stage, StageState>;
  created_at: number;          // unix ms
  completed_at: number | null;
  duration: number | null;     // seconds
  error_message: string | null;
  retry_count: number;
  input_tokens: number | null;
  output_tokens: number | null;
  cache_read_tokens: number | null;
  num_turns: number | null;
}

interface LogEntry {
  type: 'text' | 'tool_call' | 'tool_result' | 'error' | 'stage_change';
  stage: string | null;
  tool_name: string | null;
  content: string | null;
  timestamp: number;
}

interface StoryboardMeta {
  name: string;        // display name
  filename: string;    // with extension
  ext: string;         // 'md' | 'yaml' | 'yml'
  sizeBytes: number;
  modified: string;    // ISO date
  preview: string;     // first 200 chars
}
```

---

## Design Direction

**DO:**
- Make it visually premium — this is a showcase AI product.
- **Color Palette:** Centralize the theme around deep **black to violet gradients** for backgrounds (`bg-gradient-to-br from-black via-purple-950/20 to-black` or similar).
- **Materiality:** Extensively use glassmorphism for cards, sidebars, and panels (`backdrop-blur-xl bg-white/5 border border-white/10`).
- **Accents:** Incorporate subtle neon violet/purple glows for active, interactive, or highlighted states (`shadow-[0_0_15px_rgba(139,92,246,0.2)]` or `ring-1 ring-purple-500/50`).
- Make the live build view feel like an advanced AI command center with smooth micro-animations for streaming text and status changes.
- Provide comprehensive, self-contained components with dummy data that render perfectly out of the box when pasted, highlighting the premium aesthetic.

**DON'T:**
- Don't use bright/light themes — this must be a deep dark/violet theme.
- Don't use completely flat colors without subtle gradient overlays, depth, or glow effects.
- Don't copy generic SaaS dashboard templates; reimagine the layout.
- Don't make it look like a basic admin panel — infuse it with AI-first personality.

**Inspiration:** OpenAI developer platform, Anthropic console, Vercel design system, Linear app, Midjourney portal.
