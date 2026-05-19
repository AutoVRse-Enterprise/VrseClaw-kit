const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");

// Icon imports
const {
  MdWarning, MdRocketLaunch, MdArchitecture, MdTimeline,
  MdPsychology, MdSmartToy, MdDescription, MdSavings,
  MdDashboard, MdExtension, MdVerified, MdAutoMode,
  MdStorage, MdStar, MdTrendingUp, MdCode, MdEditRoad,
  MdBuildCircle, MdSpeed, MdVisibility, MdReplay,
  MdPeople, MdSchool, MdQuiz, MdGamepad,
  MdViewInAr, MdMemory, MdHub, MdPlayCircle,
  MdCheckCircle, MdToken, MdBolt, MdAutoAwesome,
  MdFilterNone, MdLayers, MdAccountTree, MdSettings
} = require("react-icons/md");

const {
  FaRobot, FaCogs, FaLayerGroup, FaBrain, FaChartBar
} = require("react-icons/fa");

// ============================================================
// COLOR PALETTE — Midnight Cyber Theme
// ============================================================
const C = {
  bg:        "0B1120",  // deepest navy
  bgCard:    "131D35",  // card background
  bgLight:   "1A2744",  // lighter card / section
  accent1:   "00B4D8",  // electric cyan
  accent2:   "0077B6",  // deep blue
  accent3:   "00E5A0",  // mint green (for highlights)
  accent4:   "7B61FF",  // purple accent
  white:     "FFFFFF",
  textMain:  "E0E8F0",  // off-white body text
  textMuted: "7B8FA3",  // muted labels
  textDim:   "4A5C72",  // very dim
  orange:    "FF8C42",  // warm accent
  red:       "FF4D6D",  // error/problem
  green:     "00E5A0",  // success
  gold:      "FFD166",  // highlight numbers
};

// ============================================================
// HELPERS
// ============================================================
function renderIconSvg(IconComponent, color, size = 256) {
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(IconComponent, { color, size: String(size) })
  );
}

async function iconToBase64(IconComponent, color, size = 256) {
  const svg = renderIconSvg(IconComponent, color, size);
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

// Factory for fresh shadow objects (pptxgenjs mutates in-place)
const cardShadow = () => ({ type: "outer", blur: 8, offset: 3, angle: 135, color: "000000", opacity: 0.3 });
const softShadow = () => ({ type: "outer", blur: 4, offset: 2, angle: 135, color: "000000", opacity: 0.2 });

// Shape refs (set in main after pres is created)
let RECT, OVAL, LINE;

// Slide background helper
function darkBg(slide) {
  slide.background = { color: C.bg };
}

// Slide number helper
function addSlideNumber(slide, num, total) {
  slide.addText(`${num} / ${total}`, {
    x: 8.8, y: 5.25, w: 1, h: 0.3,
    fontSize: 8, color: C.textDim, align: "right", fontFace: "Calibri"
  });
}

// Title bar with accent line
function addTitle(slide, title, subtitle) {
  slide.addText(title, {
    x: 0.6, y: 0.25, w: 8.8, h: 0.55,
    fontSize: 28, fontFace: "Calibri", bold: true, color: C.white, margin: 0
  });
  // Accent bar under title
  slide.addShape(RECT, {
    x: 0.6, y: 0.82, w: 1.2, h: 0.04,
    fill: { color: C.accent1 }
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.6, y: 0.92, w: 8.8, h: 0.35,
      fontSize: 12, fontFace: "Calibri", color: C.textMuted, margin: 0
    });
  }
}

// Card shape helper
function addCard(slide, x, y, w, h, fillColor) {
  slide.addShape(RECT, {
    x, y, w, h,
    fill: { color: fillColor || C.bgCard },
    shadow: cardShadow()
  });
}

async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.author = "VRseBot";
  pres.title = "VRseBot Console — Pitch Deck";

  // Set shape refs
  RECT = pres.shapes.RECTANGLE;
  OVAL = pres.shapes.OVAL;
  LINE = pres.shapes.LINE;

  const TOTAL = 19;

  // Pre-render all icons
  const icons = {};
  const iconMap = {
    warning: [MdWarning, C.red],
    rocket: [MdRocketLaunch, C.accent1],
    arch: [MdArchitecture, C.accent1],
    timeline: [MdTimeline, C.accent1],
    brain: [MdPsychology, C.accent4],
    smart: [MdSmartToy, C.accent1],
    desc: [MdDescription, C.accent3],
    savings: [MdSavings, C.green],
    dash: [MdDashboard, C.accent1],
    ext: [MdExtension, C.accent4],
    verified: [MdVerified, C.green],
    auto: [MdAutoMode, C.accent1],
    storage: [MdStorage, C.accent1],
    star: [MdStar, C.gold],
    trending: [MdTrendingUp, C.green],
    code: [MdCode, C.accent1],
    road: [MdEditRoad, C.accent1],
    build: [MdBuildCircle, C.orange],
    speed: [MdSpeed, C.accent3],
    visibility: [MdVisibility, C.accent1],
    replay: [MdReplay, C.accent4],
    people: [MdPeople, C.accent1],
    robot: [FaRobot, C.accent1],
    cogs: [FaCogs, C.textMuted],
    layers: [MdLayers, C.accent1],
    check: [MdCheckCircle, C.green],
    token: [MdToken, C.gold],
    bolt: [MdBolt, C.gold],
    awesome: [MdAutoAwesome, C.accent3],
    filter: [MdFilterNone, C.accent1],
    tree: [MdAccountTree, C.accent1],
    settings: [MdSettings, C.textMuted],
    school: [MdSchool, C.accent1],
    quiz: [MdQuiz, C.orange],
    gamepad: [MdGamepad, C.accent4],
    view3d: [MdViewInAr, C.accent1],
    memory: [MdMemory, C.accent1],
    hub: [MdHub, C.accent4],
    play: [MdPlayCircle, C.green],
    layerGroup: [FaLayerGroup, C.accent1],
    chartBar: [FaChartBar, C.accent1],
    faBrain: [FaBrain, C.accent4],
  };

  for (const [key, [Comp, color]] of Object.entries(iconMap)) {
    icons[key] = await iconToBase64(Comp, `#${color}`);
  }

  // ============================================================
  // SLIDE 1: TITLE
  // ============================================================
  {
    const s = pres.addSlide();
    s.background = { color: C.bg };

    // Top accent bar
    s.addShape(RECT, { x: 0, y: 0, w: 10, h: 0.06, fill: { color: C.accent1 } });

    // Robot icon
    s.addImage({ data: icons.robot, x: 4.4, y: 0.7, w: 1.2, h: 1.2 });

    // Title
    s.addText("VRseBot Console", {
      x: 0.5, y: 2.0, w: 9, h: 0.8,
      fontSize: 44, fontFace: "Calibri", bold: true, color: C.white,
      align: "center", margin: 0
    });

    // Subtitle
    s.addText("AI-Powered VR Training Module Builder", {
      x: 0.5, y: 2.75, w: 9, h: 0.5,
      fontSize: 20, fontFace: "Calibri", color: C.accent1,
      align: "center", margin: 0
    });

    // Tagline
    s.addText("From Storyboard to Fully Interactive VR Module \u2014 Autonomously", {
      x: 1, y: 3.5, w: 8, h: 0.4,
      fontSize: 14, fontFace: "Calibri", color: C.textMain,
      align: "center", margin: 0
    });

    // Bottom pill badges
    const badges = ["Zero API Cost", "Real-Time Streaming", "Production-Ready"];
    const badgeW = 2.2;
    const totalW = badges.length * badgeW + (badges.length - 1) * 0.3;
    const startX = (10 - totalW) / 2;
    badges.forEach((txt, i) => {
      const bx = startX + i * (badgeW + 0.3);
      s.addShape(RECT, {
        x: bx, y: 4.5, w: badgeW, h: 0.38,
        fill: { color: C.bgCard },
        line: { color: C.accent1, width: 1 },
        rectRadius: 0.19
      });
      s.addText(txt, {
        x: bx, y: 4.5, w: badgeW, h: 0.38,
        fontSize: 10, fontFace: "Calibri", bold: true, color: C.accent1,
        align: "center", valign: "middle", margin: 0
      });
    });

    // Bottom bar
    s.addShape(RECT, { x: 0, y: 5.565, w: 10, h: 0.06, fill: { color: C.accent1 } });
  }

  // ============================================================
  // SLIDE 2: THE PROBLEM
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "The Problem");
    addSlideNumber(s, 2, TOTAL);

    const problems = [
      { icon: icons.warning, text: "Building VR training modules is manual, repetitive, and error-prone", color: C.red },
      { icon: icons.warning, text: "A single module with 10+ chapters takes 3\u20135 days of developer time", color: C.orange },
      { icon: icons.warning, text: "Scene setup, component wiring, Story JSON, validation \u2014 all done by hand", color: C.gold },
    ];

    problems.forEach((p, i) => {
      const cy = 1.4 + i * 1.1;
      addCard(s, 0.6, cy, 8.8, 0.9, C.bgCard);
      s.addShape(RECT, { x: 0.6, y: cy, w: 0.06, h: 0.9, fill: { color: p.color } });
      s.addImage({ data: p.icon, x: 0.9, y: cy + 0.2, w: 0.5, h: 0.5 });
      s.addText(p.text, {
        x: 1.6, y: cy, w: 7.6, h: 0.9,
        fontSize: 16, fontFace: "Calibri", color: C.textMain,
        valign: "middle", margin: 0
      });
    });

    // Callout box
    addCard(s, 0.6, 4.65, 8.8, 0.7, "0A1A2E");
    s.addShape(RECT, { x: 0.6, y: 4.65, w: 8.8, h: 0.7, fill: { color: C.accent1, transparency: 90 }, line: { color: C.accent1, width: 1.5 } });
    s.addText([
      { text: "Current workflow: 3\u20135 days per module  \u2192  ", options: { color: C.textMain } },
      { text: "We reduce this to under 1 hour", options: { color: C.accent3, bold: true } }
    ], {
      x: 0.8, y: 4.65, w: 8.4, h: 0.7,
      fontSize: 16, fontFace: "Calibri", align: "center", valign: "middle", margin: 0
    });
  }

  // ============================================================
  // SLIDE 3: THE SOLUTION
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "VRseBot Console: The Solution");
    addSlideNumber(s, 3, TOTAL);

    // Flow diagram
    const flowItems = ["Storyboard (.md)", "AI Pipeline", "Unity Scene + Story JSON + Variants"];
    const flowColors = [C.accent4, C.accent1, C.green];
    const fw = 2.6, fh = 0.55, gap = 0.5;
    const totalFw = flowItems.length * fw + (flowItems.length - 1) * gap;
    const fsx = (10 - totalFw) / 2;
    flowItems.forEach((txt, i) => {
      const fx = fsx + i * (fw + gap);
      s.addShape(RECT, {
        x: fx, y: 1.35, w: fw, h: fh,
        fill: { color: C.bgLight },
        line: { color: flowColors[i], width: 1.5 },
        rectRadius: 0.08
      });
      s.addText(txt, {
        x: fx, y: 1.35, w: fw, h: fh,
        fontSize: 12, fontFace: "Calibri", bold: true, color: flowColors[i],
        align: "center", valign: "middle", margin: 0
      });
      if (i < flowItems.length - 1) {
        s.addText("\u25B6", {
          x: fx + fw, y: 1.35, w: gap, h: fh,
          fontSize: 16, color: C.textDim, align: "center", valign: "middle", margin: 0
        });
      }
    });

    // Three pillars
    const pillars = [
      { icon: icons.desc, title: "Natural Language In", body: "Write storyboards in plain markdown with chapters, moments, and interactions", accent: C.accent4 },
      { icon: icons.auto, title: "Autonomous Build", body: "9-stage pipeline executes end-to-end with zero human intervention", accent: C.accent1 },
      { icon: icons.verified, title: "Production Output", body: "Scene hierarchy, wired components, validated Story JSON, 3 training variants", accent: C.green },
    ];
    const pw = 2.8, ph = 2.4, pgap = 0.3;
    const psx = (10 - (3 * pw + 2 * pgap)) / 2;
    pillars.forEach((p, i) => {
      const px = psx + i * (pw + pgap);
      addCard(s, px, 2.3, pw, ph, C.bgCard);
      s.addShape(RECT, { x: px, y: 2.3, w: pw, h: 0.05, fill: { color: p.accent } });
      s.addImage({ data: p.icon, x: px + pw / 2 - 0.3, y: 2.55, w: 0.6, h: 0.6 });
      s.addText(p.title, {
        x: px + 0.2, y: 3.25, w: pw - 0.4, h: 0.4,
        fontSize: 14, fontFace: "Calibri", bold: true, color: C.white,
        align: "center", margin: 0
      });
      s.addText(p.body, {
        x: px + 0.2, y: 3.65, w: pw - 0.4, h: 0.9,
        fontSize: 11, fontFace: "Calibri", color: C.textMuted,
        align: "center", margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 4: ARCHITECTURE
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Architecture Overview", "Two-process design with shared in-memory state");
    addSlideNumber(s, 4, TOTAL);

    // Architecture diagram boxes
    const boxes = [
      { x: 0.6, y: 1.5, w: 1.8, h: 0.7, label: "Browser", color: C.accent4 },
      { x: 3.0, y: 1.5, w: 2.2, h: 0.7, label: "Next.js (:3000)", color: C.accent1 },
      { x: 5.8, y: 1.5, w: 2.4, h: 0.7, label: "Internal API (:3099)", color: C.accent1 },
      { x: 0.6, y: 2.6, w: 1.8, h: 0.7, label: "Browser (WS)", color: C.accent4 },
      { x: 3.0, y: 2.6, w: 2.2, h: 0.7, label: "WS Server (:3001)", color: C.accent1 },
      { x: 5.8, y: 2.6, w: 2.4, h: 0.7, label: "BuildManager", color: C.green },
      { x: 5.8, y: 3.7, w: 2.4, h: 0.7, label: "Claude Agent SDK", color: C.accent4 },
      { x: 8.6, y: 3.7, w: 1.0, h: 0.7, label: "Unity", color: C.orange },
    ];
    boxes.forEach(b => {
      s.addShape(RECT, {
        x: b.x, y: b.y, w: b.w, h: b.h,
        fill: { color: C.bgCard },
        line: { color: b.color, width: 1.5 },
        rectRadius: 0.06
      });
      s.addText(b.label, {
        x: b.x, y: b.y, w: b.w, h: b.h,
        fontSize: 11, fontFace: "Calibri", bold: true, color: b.color,
        align: "center", valign: "middle", margin: 0
      });
    });

    // Arrows (simple text arrows between boxes)
    s.addText("\u2192 HTTP \u2192", { x: 2.4, y: 1.5, w: 0.7, h: 0.7, fontSize: 8, color: C.textDim, align: "center", valign: "middle", margin: 0 });
    s.addText("\u2192 proxy \u2192", { x: 5.15, y: 1.5, w: 0.7, h: 0.7, fontSize: 8, color: C.textDim, align: "center", valign: "middle", margin: 0 });
    s.addText("\u2192 WS \u2192", { x: 2.4, y: 2.6, w: 0.7, h: 0.7, fontSize: 8, color: C.textDim, align: "center", valign: "middle", margin: 0 });
    s.addText("\u2190 MCP \u2192", { x: 8.15, y: 3.7, w: 0.5, h: 0.7, fontSize: 8, color: C.textDim, align: "center", valign: "middle", margin: 0 });

    // Key points
    const points = [
      { icon: icons.hub, text: "Two-process arch: Next.js + Node backend share BuildManager singleton" },
      { icon: icons.dash, text: "WebSocket streaming for real-time build progress to any browser" },
      { icon: icons.savings, text: "Claude Agent SDK with Pro plan OAuth \u2014 zero API cost" },
      { icon: icons.ext, text: "Unity MCP Pro: 147 tools across 25 categories" },
    ];
    points.forEach((p, i) => {
      const py = 4.55 + i * 0.28;
      s.addImage({ data: p.icon, x: 0.6, y: py - 0.02, w: 0.22, h: 0.22 });
      s.addText(p.text, {
        x: 0.95, y: py, w: 8.5, h: 0.24,
        fontSize: 10, fontFace: "Calibri", color: C.textMain, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 5: 9-STAGE PIPELINE
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "9-Stage Autonomous Pipeline", "Forward-only progression ensures reliability");
    addSlideNumber(s, 5, TOTAL);

    const stages = [
      { name: "Preflight", desc: "Scene & source readiness checks", color: C.accent4 },
      { name: "Parse Spec", desc: "Read storyboard, extract chapters/moments", color: C.accent4 },
      { name: "Scene Setup", desc: "Create GameObjects, hierarchy, framework", color: C.accent1 },
      { name: "Conversion", desc: "Attach VRse scripts (Grabbable, Touchable, Pivot)", color: C.accent1 },
      { name: "Placement", desc: "Reparent into type-based hierarchy", color: C.accent1 },
      { name: "ID Harvest", desc: "Read GameObjectQuery instance IDs", color: C.orange },
      { name: "Story JSON", desc: "Generate complete TrainingStory.json", color: C.green },
      { name: "Validation", desc: "Check scene, JSON, references, compilation", color: C.green },
      { name: "Save", desc: "Final scene save, git diff capture", color: C.green },
    ];

    // Two columns of stages
    stages.forEach((st, i) => {
      const col = i < 5 ? 0 : 1;
      const row = i < 5 ? i : i - 5;
      const sx = col === 0 ? 0.6 : 5.2;
      const sy = 1.35 + row * 0.82;

      // Number circle
      s.addShape(OVAL, {
        x: sx, y: sy + 0.08, w: 0.5, h: 0.5,
        fill: { color: st.color },
      });
      s.addText(String(i + 1), {
        x: sx, y: sy + 0.08, w: 0.5, h: 0.5,
        fontSize: 14, fontFace: "Calibri", bold: true, color: C.bg,
        align: "center", valign: "middle", margin: 0
      });

      // Stage name
      s.addText(st.name, {
        x: sx + 0.65, y: sy + 0.02, w: 3.5, h: 0.3,
        fontSize: 14, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });

      // Description
      s.addText(st.desc, {
        x: sx + 0.65, y: sy + 0.32, w: 3.5, h: 0.3,
        fontSize: 10, fontFace: "Calibri", color: C.textMuted, margin: 0
      });

      // Connector line (vertical)
      if ((col === 0 && row < 4) || (col === 1 && row < 3)) {
        s.addShape(RECT, {
          x: sx + 0.23, y: sy + 0.58, w: 0.04, h: 0.24,
          fill: { color: C.textDim }
        });
      }
    });

    // Bottom note
    s.addText("\u26A1 Stages never regress \u2014 forward-only progression prevents false transitions", {
      x: 0.6, y: 5.05, w: 8.8, h: 0.35,
      fontSize: 11, fontFace: "Calibri", color: C.accent3, italic: true, margin: 0
    });
  }

  // ============================================================
  // SLIDE 6: STAGE INFERENCE ALGORITHM
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "3-Tier Stage Inference Algorithm", "Robust pipeline tracking from varied AI output");
    addSlideNumber(s, 6, TOTAL);

    const tiers = [
      { weight: "3", name: "Explicit Markers", desc: "Step numbers, pipeline headers (\u25C8), feature flags (F1\u2013F6)", color: C.green },
      { weight: "2\u20133", name: "Tool-Aware Inference", desc: "Analyzes MCP tool name + input context (file paths, menu items, method calls)", color: C.accent1 },
      { weight: "1\u20132", name: "NLP Pattern Matching", desc: "Descriptive phrases and weighted keyword matching from Claude's text output", color: C.accent4 },
    ];

    tiers.forEach((t, i) => {
      const ty = 1.35 + i * 1.0;
      addCard(s, 0.6, ty, 8.8, 0.85, C.bgCard);

      // Weight badge
      s.addShape(RECT, {
        x: 0.8, y: ty + 0.18, w: 0.8, h: 0.5,
        fill: { color: t.color, transparency: 80 },
        line: { color: t.color, width: 1 },
        rectRadius: 0.06
      });
      s.addText([
        { text: "W:", options: { fontSize: 8, color: C.textMuted, breakLine: true } },
        { text: t.weight, options: { fontSize: 16, bold: true, color: t.color } }
      ], {
        x: 0.8, y: ty + 0.12, w: 0.8, h: 0.6,
        align: "center", valign: "middle", fontFace: "Calibri", margin: 0
      });

      // Text
      s.addText(t.name, {
        x: 1.85, y: ty + 0.1, w: 7.3, h: 0.35,
        fontSize: 15, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(t.desc, {
        x: 1.85, y: ty + 0.45, w: 7.3, h: 0.35,
        fontSize: 11, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });

    // Key insight card
    addCard(s, 0.6, 4.5, 8.8, 0.9, "0A1A2E");
    s.addShape(RECT, { x: 0.6, y: 4.5, w: 0.06, h: 0.9, fill: { color: C.accent3 } });
    s.addImage({ data: icons.brain, x: 0.85, y: 4.65, w: 0.5, h: 0.5 });
    s.addText([
      { text: "Non-Regressing Stage Map: ", options: { bold: true, color: C.accent3 } },
      { text: "Once advanced, stages only move forward. Prevents false transitions from ambiguous tool calls (e.g., save_scene called in multiple stages).", options: { color: C.textMain } }
    ], {
      x: 1.5, y: 4.5, w: 7.7, h: 0.9,
      fontSize: 11, fontFace: "Calibri", valign: "middle", margin: 0
    });
  }

  // ============================================================
  // SLIDE 7: AI SKILLS SYSTEM
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Modular AI Skills Architecture", "7 specialized skills loaded dynamically at build time");
    addSlideNumber(s, 7, TOTAL);

    const skills = [
      { icon: icons.people, name: "VRse Greeter", desc: "Intelligent session onboarding & intent routing", accent: C.accent4 },
      { icon: icons.desc, name: "Storyboard Interpreter", desc: "Converts narrative markdown \u2192 actionable YAML spec", accent: C.accent1 },
      { icon: icons.rocket, name: "Module Pipeline", desc: "Master orchestrator, 8-step execution engine", accent: C.green },
      { icon: icons.view3d, name: "Scene Setup", desc: "Object creation, conversion, hierarchy wiring via MCP", accent: C.accent1 },
      { icon: icons.code, name: "Story JSON Creator", desc: "30 action types, 15 trigger types, lifecycle slots", accent: C.orange },
      { icon: icons.check, name: "Module Validator", desc: "Scene structure, JSON format, component refs, compilation", accent: C.green },
      { icon: icons.speed, name: "MCP Batch Optimizer", desc: "Intelligent batching rules for 147 Unity tools", accent: C.accent4 },
    ];

    // 2-column layout: 4 left, 3 right
    skills.forEach((sk, i) => {
      const col = i < 4 ? 0 : 1;
      const row = i < 4 ? i : i - 4;
      const sx = col === 0 ? 0.6 : 5.15;
      const sy = 1.4 + row * 0.9;

      addCard(s, sx, sy, 4.3, 0.75, C.bgCard);
      s.addShape(RECT, { x: sx, y: sy, w: 0.06, h: 0.75, fill: { color: sk.accent } });
      s.addImage({ data: sk.icon, x: sx + 0.25, y: sy + 0.15, w: 0.4, h: 0.4 });
      s.addText(sk.name, {
        x: sx + 0.8, y: sy + 0.05, w: 3.3, h: 0.3,
        fontSize: 12, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(sk.desc, {
        x: sx + 0.8, y: sy + 0.35, w: 3.3, h: 0.35,
        fontSize: 9, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });

    // Bottom note
    s.addText("Skills loaded via settingSources \u2014 Claude reads CLAUDE.md + skills/ directory at build time", {
      x: 0.6, y: 5.1, w: 8.8, h: 0.3,
      fontSize: 10, fontFace: "Calibri", color: C.textDim, italic: true, margin: 0
    });
  }

  // ============================================================
  // SLIDE 8: STORYBOARD LANGUAGE
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Human-Readable Storyboard Format", "Markdown with YAML frontmatter \u2014 writable by non-developers");
    addSlideNumber(s, 8, TOTAL);

    // Code block (left side)
    addCard(s, 0.6, 1.35, 5.0, 3.5, "0A0F1A");
    s.addShape(RECT, { x: 0.6, y: 1.35, w: 5.0, h: 0.04, fill: { color: C.accent4 } });

    const codeLines = [
      { text: "---", options: { color: C.accent4, breakLine: true } },
      { text: "module: Safety Door Procedure", options: { color: C.textMain, breakLine: true } },
      { text: "art_scene: Assets/Scenes/Art.unity", options: { color: C.textMain, breakLine: true } },
      { text: "---", options: { color: C.accent4, breakLine: true } },
      { text: "# Chapter 1 \u2014 Door Safety", options: { color: C.accent1, bold: true, breakLine: true } },
      { text: "## Objects", options: { color: C.accent1, breakLine: true } },
      { text: "- SafetyDoor_A [type: pivot]", options: { color: C.green, breakLine: true } },
      { text: "### Moment 1 \u2014 Open the Door", options: { color: C.orange, bold: true, breakLine: true } },
      { text: "**OnStart**", options: { color: C.gold, bold: true, breakLine: true } },
      { text: "- VoiceOver: \"Grab and open it\"", options: { color: C.textMain, breakLine: true } },
      { text: "- Highlight: SafetyDoor_A", options: { color: C.textMain, breakLine: true } },
      { text: "**OnRight**", options: { color: C.gold, bold: true, breakLine: true } },
      { text: "- Trigger: User rotates to max", options: { color: C.green } },
    ];

    s.addText(codeLines, {
      x: 0.85, y: 1.55, w: 4.5, h: 3.1,
      fontSize: 10, fontFace: "Consolas", valign: "top", margin: 0,
      paraSpaceAfter: 2
    });

    // Features (right side)
    const features = [
      { icon: icons.desc, text: "50+ action keywords", sub: "VoiceOver, Spawn, Highlight, Teleport, MCQ, HMISwap, GrabUnlock..." },
      { icon: icons.bolt, text: "15 trigger types", sub: "Grab, Place, Rotate, Touch, Click, Collision, UIButton, Forceps..." },
      { icon: icons.people, text: "Dual-role operators", sub: "Op1/Op2 support for multi-user VR training" },
      { icon: icons.faBrain, text: "Auto trigger detection", sub: "Natural language \u2192 trigger type mapping" },
      { icon: icons.layers, text: "Lifecycle sections", sub: "OnAwake, OnStart, OnRight, OnWrong, OnEnd + warnings" },
    ];

    features.forEach((f, i) => {
      const fy = 1.35 + i * 0.7;
      s.addImage({ data: f.icon, x: 5.9, y: fy + 0.08, w: 0.35, h: 0.35 });
      s.addText(f.text, {
        x: 6.4, y: fy + 0.02, w: 3.2, h: 0.25,
        fontSize: 12, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(f.sub, {
        x: 6.4, y: fy + 0.3, w: 3.2, h: 0.3,
        fontSize: 9, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 9: TOKEN OPTIMIZATION
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Token Optimization & Zero API Cost");
    addSlideNumber(s, 9, TOTAL);

    // Left: Key metrics
    addCard(s, 0.6, 1.35, 4.3, 3.7, C.bgCard);
    s.addText("Cost & Efficiency", {
      x: 0.8, y: 1.45, w: 3.9, h: 0.35,
      fontSize: 14, fontFace: "Calibri", bold: true, color: C.accent1, margin: 0
    });

    const metrics = [
      { label: "$0", desc: "API cost per build (Pro plan OAuth)" },
      { label: "250", desc: "Max turns per build (configurable)" },
      { label: "Live", desc: "Real-time token streaming (I/O + cache)" },
      { label: "\u221E", desc: "Resumable sessions \u2014 no context re-processing" },
    ];
    metrics.forEach((m, i) => {
      const my = 1.95 + i * 0.72;
      s.addText(m.label, {
        x: 0.85, y: my, w: 0.9, h: 0.35,
        fontSize: 22, fontFace: "Calibri", bold: true, color: C.gold, margin: 0
      });
      s.addText(m.desc, {
        x: 1.85, y: my, w: 2.8, h: 0.55,
        fontSize: 11, fontFace: "Calibri", color: C.textMain, margin: 0
      });
    });

    // Right: Optimization techniques
    addCard(s, 5.1, 1.35, 4.3, 3.7, C.bgCard);
    s.addText("Optimization Techniques", {
      x: 5.3, y: 1.45, w: 3.9, h: 0.35,
      fontSize: 14, fontFace: "Calibri", bold: true, color: C.accent3, margin: 0
    });

    const techs = [
      "Session persistence: claude_session_id in DB for resume/continue",
      "Context reuse: Resume = auto-restore; Continue = append message",
      "Selective skill loading via settingSources at build time",
      "Event buffer capping: 2000 events, 50 activity items max",
      "Screenshot throttling: 3-second minimum between captures",
      "Per-turn accumulation with final cumulative correction",
    ];
    techs.forEach((t, i) => {
      s.addText(t, {
        x: 5.3, y: 1.95 + i * 0.48, w: 3.9, h: 0.42,
        fontSize: 10, fontFace: "Calibri", color: C.textMain,
        bullet: true, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 10: REAL-TIME MONITORING
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Real-Time Build Monitoring", "Everything streamed live to the browser via WebSocket");
    addSlideNumber(s, 10, TOTAL);

    const features = [
      { icon: icons.bolt, title: "Live WebSocket Streaming", desc: "Every tool call, every result \u2014 instant", accent: C.accent1 },
      { icon: icons.dash, title: "Visual Activity Feed", desc: "Human-readable cards for every MCP operation", accent: C.accent1 },
      { icon: icons.timeline, title: "Pipeline Progress", desc: "9-stage timeline with glow/pulse animations", accent: C.green },
      { icon: icons.view3d, title: "Live Unity Screenshots", desc: "Editor captures streamed to browser in real-time", accent: C.accent4 },
      { icon: icons.token, title: "Token Telemetry", desc: "I/O tokens, cache hit %, turns, elapsed time", accent: C.gold },
      { icon: icons.tree, title: "Git Diff Capture", desc: "Full unified diff of all project changes post-build", accent: C.orange },
      { icon: icons.replay, title: "Build Queue & Replay", desc: "Serial queue with position tracking + full event replay", accent: C.accent4 },
      { icon: icons.storage, title: "Full Persistence", desc: "SQLite: build history, logs, diffs, artifacts, sessions", accent: C.accent1 },
    ];

    // 2x4 grid
    features.forEach((f, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const fx = col === 0 ? 0.6 : 5.1;
      const fy = 1.4 + row * 0.95;

      addCard(s, fx, fy, 4.3, 0.8, C.bgCard);
      s.addShape(RECT, { x: fx, y: fy, w: 4.3, h: 0.04, fill: { color: f.accent } });
      s.addImage({ data: f.icon, x: fx + 0.2, y: fy + 0.2, w: 0.4, h: 0.4 });
      s.addText(f.title, {
        x: fx + 0.75, y: fy + 0.1, w: 3.3, h: 0.3,
        fontSize: 12, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(f.desc, {
        x: fx + 0.75, y: fy + 0.4, w: 3.3, h: 0.3,
        fontSize: 10, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 11: UNITY MCP INTEGRATION
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Unity MCP Pro: 147 Tools, Full Editor Control", "JSON-RPC 2.0 over WebSocket \u2014 Multi-editor support (ports 6605\u20136609)");
    addSlideNumber(s, 11, TOTAL);

    const categories = [
      { name: "Scene", count: "6", desc: "create, open, save, hierarchy, stats" },
      { name: "GameObject", count: "11", desc: "add, delete, transform, move, copy, find" },
      { name: "Scripts", count: "6", desc: "create, edit, compile, execute" },
      { name: "Materials", count: "6", desc: "create, set properties, shaders" },
      { name: "Physics", count: "6", desc: "colliders, rigidbody, raycast" },
      { name: "UI", count: "6", desc: "canvas, elements, text, buttons" },
      { name: "Animation", count: "7", desc: "clips, controllers, states" },
      { name: "Batch", count: "6", desc: "rename, layer, execute, delete" },
      { name: "Analysis", count: "10", desc: "stats, missing refs, scripts, errors" },
      { name: "Screenshots", count: "4", desc: "editor, game, compare" },
      { name: "Testing", count: "6", desc: "run, assert, record, playback" },
      { name: "Spatial", count: "6", desc: "analyze, bounds, raycast, surface, probe" },
    ];

    // 4x3 grid of tool category cards
    categories.forEach((cat, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const cx = 0.6 + col * 2.3;
      const cy = 1.4 + row * 1.2;

      addCard(s, cx, cy, 2.1, 1.0, C.bgCard);
      s.addText(cat.count, {
        x: cx + 0.1, y: cy + 0.1, w: 0.6, h: 0.4,
        fontSize: 20, fontFace: "Calibri", bold: true, color: C.accent1, margin: 0
      });
      s.addText(cat.name, {
        x: cx + 0.7, y: cy + 0.12, w: 1.3, h: 0.3,
        fontSize: 12, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(cat.desc, {
        x: cx + 0.1, y: cy + 0.55, w: 1.9, h: 0.4,
        fontSize: 8.5, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });

    // Bottom: + more
    s.addText("+ Lighting, Navigation, Particles, Audio, Packages, Terrain, Debug, Input, Runtime, Build, Prefab, Editor (13 more categories)", {
      x: 0.6, y: 5.0, w: 8.8, h: 0.35,
      fontSize: 10, fontFace: "Calibri", color: C.textDim, italic: true, margin: 0
    });
  }

  // ============================================================
  // SLIDE 12: PRODUCTION PATTERNS
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "15 Battle-Tested Production Patterns", "Proven on a 27-chapter, 129-moment production module (AZ-AFT)");
    addSlideNumber(s, 12, TOTAL);

    const patterns = [
      "Guidance Arrow Lifecycle", "Checklist Integration", "Role-Based Multi-User",
      "Ghost Mesh Preview", "Tooltip Lifecycle", "Type-Based Hierarchy",
      "Variant Generation (3 modes)", "Compound Objects", "HMI Operational Structure",
      "Dual-Role Setup", "GrabLock Before Grab", "Hand-Specific Grab",
      "Duplicate Name Disambiguation", "Sequential Trigger Chains", "Scene Bootstrap Templates",
    ];

    const patternColors = [
      C.accent1, C.accent4, C.green, C.orange, C.accent1, C.accent4,
      C.green, C.orange, C.accent1, C.accent4, C.green, C.orange,
      C.accent1, C.accent4, C.green,
    ];

    // 5x3 grid
    patterns.forEach((p, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const px = 0.6 + col * 3.1;
      const py = 1.4 + row * 0.72;

      s.addShape(RECT, {
        x: px, y: py, w: 2.9, h: 0.58,
        fill: { color: C.bgCard },
        line: { color: patternColors[i], width: 1 },
        rectRadius: 0.06
      });
      s.addText([
        { text: `${i + 1}. `, options: { color: patternColors[i], bold: true } },
        { text: p, options: { color: C.textMain } }
      ], {
        x: px + 0.15, y: py, w: 2.6, h: 0.58,
        fontSize: 10, fontFace: "Calibri", valign: "middle", margin: 0
      });
    });

    // Bottom highlight
    s.addText("Each pattern is encoded as reusable skill knowledge \u2014 the AI applies them automatically during builds", {
      x: 0.6, y: 5.1, w: 8.8, h: 0.3,
      fontSize: 10, fontFace: "Calibri", color: C.accent3, italic: true, margin: 0
    });
  }

  // ============================================================
  // SLIDE 13: VARIANT GENERATION
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Automatic Training Variant Generation", "One storyboard \u2192 Three complete training experiences");
    addSlideNumber(s, 13, TOTAL);

    const variants = [
      {
        name: "Training", sub: "Full Guidance",
        items: "VoiceOver + Highlights + Arrows + Tooltips + Warnings",
        color: C.green, icon: icons.school
      },
      {
        name: "Partially Guided", sub: "Reduced Guidance",
        items: "Triggers intact, guidance stripped (no VO, no highlights, no arrows)",
        color: C.orange, icon: icons.quiz
      },
      {
        name: "Evaluation", sub: "Zero Guidance",
        items: "No guidance at all \u2014 pure assessment mode",
        color: C.red, icon: icons.gamepad
      },
    ];

    const vw = 2.8, vgap = 0.3;
    const vsx = (10 - (3 * vw + 2 * vgap)) / 2;
    variants.forEach((v, i) => {
      const vx = vsx + i * (vw + vgap);
      addCard(s, vx, 1.4, vw, 2.5, C.bgCard);
      s.addShape(RECT, { x: vx, y: 1.4, w: vw, h: 0.05, fill: { color: v.color } });

      s.addImage({ data: v.icon, x: vx + vw / 2 - 0.35, y: 1.65, w: 0.7, h: 0.7 });

      s.addText(v.name, {
        x: vx + 0.2, y: 2.45, w: vw - 0.4, h: 0.35,
        fontSize: 16, fontFace: "Calibri", bold: true, color: v.color,
        align: "center", margin: 0
      });
      s.addText(v.sub, {
        x: vx + 0.2, y: 2.75, w: vw - 0.4, h: 0.25,
        fontSize: 11, fontFace: "Calibri", color: C.textMuted,
        align: "center", margin: 0
      });
      s.addText(v.items, {
        x: vx + 0.2, y: 3.1, w: vw - 0.4, h: 0.7,
        fontSize: 10, fontFace: "Calibri", color: C.textMain,
        align: "center", margin: 0
      });
    });

    // Arrow flow
    s.addText("\u25B6", {
      x: vsx + vw, y: 2.2, w: vgap, h: 0.5,
      fontSize: 20, color: C.textDim, align: "center", valign: "middle", margin: 0
    });
    s.addText("\u25B6", {
      x: vsx + 2 * vw + vgap, y: 2.2, w: vgap, h: 0.5,
      fontSize: 20, color: C.textDim, align: "center", valign: "middle", margin: 0
    });

    // Algorithm description
    addCard(s, 0.6, 4.2, 8.8, 0.65, "0A1A2E");
    s.addShape(RECT, { x: 0.6, y: 4.2, w: 0.06, h: 0.65, fill: { color: C.accent1 } });
    s.addText([
      { text: "Algorithm: ", options: { bold: true, color: C.accent1 } },
      { text: "Build Training first \u2192 Deep-copy JSON structure \u2192 Strip guidance layers (VO, MetaLayer, Arrow, Tooltip, Warning) \u2192 Save as separate variant files", options: { color: C.textMain } }
    ], {
      x: 0.85, y: 4.2, w: 8.3, h: 0.65,
      fontSize: 11, fontFace: "Calibri", valign: "middle", margin: 0
    });
  }

  // ============================================================
  // SLIDE 14: DATABASE & PERSISTENCE
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Complete Build Telemetry & History", "SQLite via @libsql/client \u2014 zero native compilation, works everywhere");
    addSlideNumber(s, 14, TOTAL);

    const dataPoints = [
      { icon: icons.play, label: "Build Metadata", desc: "Status, duration, prompt, storyboard name, error messages", color: C.accent1 },
      { icon: icons.token, label: "Token Usage", desc: "Input, output, cache reads, cache hit %, turn count", color: C.gold },
      { icon: icons.timeline, label: "Stage Progression", desc: "Full stage map with timestamps and state transitions", color: C.green },
      { icon: icons.code, label: "Artifact Paths", desc: "Every file created or modified during the build", color: C.accent4 },
      { icon: icons.tree, label: "Git Diffs", desc: "Unified diff patches with line counts and summaries", color: C.orange },
      { icon: icons.replay, label: "Session IDs", desc: "Resumable and continuable builds via session persistence", color: C.accent1 },
      { icon: icons.storage, label: "Structured Logs", desc: "Every event typed and timestamped (text, tool_call, tool_result)", color: C.accent4 },
      { icon: icons.view3d, label: "Checkpoints", desc: "Mid-build scene snapshots for recovery", color: C.green },
    ];

    // 2x4 grid
    dataPoints.forEach((d, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const dx = col === 0 ? 0.6 : 5.1;
      const dy = 1.35 + row * 0.93;

      addCard(s, dx, dy, 4.3, 0.78, C.bgCard);
      s.addShape(RECT, { x: dx, y: dy, w: 0.06, h: 0.78, fill: { color: d.color } });
      s.addImage({ data: d.icon, x: dx + 0.25, y: dy + 0.18, w: 0.4, h: 0.4 });
      s.addText(d.label, {
        x: dx + 0.8, y: dy + 0.08, w: 3.3, h: 0.3,
        fontSize: 12, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(d.desc, {
        x: dx + 0.8, y: dy + 0.38, w: 3.3, h: 0.35,
        fontSize: 10, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 15: USP / KEY DIFFERENTIATORS
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Why VRseBot Console");
    addSlideNumber(s, 15, TOTAL);

    const usps = [
      { icon: icons.savings, title: "Zero API Cost", desc: "Pro plan OAuth, not metered API \u2014 unlimited builds at fixed cost", accent: C.green },
      { icon: icons.auto, title: "End-to-End Autonomous", desc: "Storyboard in, validated module out \u2014 zero human intervention required", accent: C.accent1 },
      { icon: icons.visibility, title: "Real-Time Visibility", desc: "Every tool call streamed live to the browser \u2014 full observability", accent: C.accent1 },
      { icon: icons.verified, title: "Production-Grade", desc: "15 proven patterns, 147 MCP tools, battle-tested on 129-moment modules", accent: C.gold },
      { icon: icons.replay, title: "Resumable & Continuable", desc: "Pick up where you left off, send corrections mid-build", accent: C.accent4 },
      { icon: icons.people, title: "Non-Developer Friendly", desc: "Markdown storyboards, visual dashboard \u2014 no Unity knowledge needed to author", accent: C.orange },
    ];

    // 2x3 grid with larger cards
    usps.forEach((u, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ux = col === 0 ? 0.6 : 5.1;
      const uy = 1.35 + row * 1.25;

      addCard(s, ux, uy, 4.3, 1.1, C.bgCard);
      s.addShape(RECT, { x: ux, y: uy, w: 4.3, h: 0.05, fill: { color: u.accent } });
      s.addImage({ data: u.icon, x: ux + 0.25, y: uy + 0.25, w: 0.5, h: 0.5 });
      s.addText(u.title, {
        x: ux + 0.95, y: uy + 0.15, w: 3.1, h: 0.35,
        fontSize: 15, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(u.desc, {
        x: ux + 0.95, y: uy + 0.5, w: 3.1, h: 0.5,
        fontSize: 11, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 16: IMPACT & ROI
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Impact");
    addSlideNumber(s, 16, TOTAL);

    const stats = [
      { big: "< 1hr", label: "Module build time", sub: "Down from 3\u20135 days", color: C.green },
      { big: "9", label: "Automated stages", sub: "Zero manual pipeline steps", color: C.accent1 },
      { big: "147", label: "MCP tools", sub: "Full Unity editor automation", color: C.accent1 },
      { big: "45", label: "Actions + Triggers", sub: "30 actions + 15 trigger types", color: C.accent4 },
      { big: "3", label: "Variants per build", sub: "Training + Partial + Evaluation", color: C.orange },
      { big: "100%", label: "Traceable", sub: "Every decision logged & diffed", color: C.gold },
    ];

    // 3x2 grid of big stat cards
    stats.forEach((st, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = 0.6 + col * 3.1;
      const sy = 1.35 + row * 1.9;

      addCard(s, sx, sy, 2.9, 1.7, C.bgCard);

      s.addText(st.big, {
        x: sx, y: sy + 0.15, w: 2.9, h: 0.7,
        fontSize: 36, fontFace: "Calibri", bold: true, color: st.color,
        align: "center", margin: 0
      });
      s.addText(st.label, {
        x: sx, y: sy + 0.85, w: 2.9, h: 0.3,
        fontSize: 13, fontFace: "Calibri", bold: true, color: C.white,
        align: "center", margin: 0
      });
      s.addText(st.sub, {
        x: sx, y: sy + 1.15, w: 2.9, h: 0.35,
        fontSize: 10, fontFace: "Calibri", color: C.textMuted,
        align: "center", margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 17: TECH STACK
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "Technology Stack");
    addSlideNumber(s, 17, TOTAL);

    const stack = [
      { icon: icons.code, layer: "Frontend", tech: "Next.js 15, React, TypeScript, Tailwind CSS", color: C.accent1 },
      { icon: icons.hub, layer: "Backend", tech: "Node.js, WebSocket (ws), Express HTTP API", color: C.accent4 },
      { icon: icons.faBrain, layer: "AI Engine", tech: "Claude Agent SDK (@anthropic-ai/claude-agent-sdk)", color: C.green },
      { icon: icons.storage, layer: "Database", tech: "SQLite (@libsql/client + Drizzle ORM)", color: C.orange },
      { icon: icons.ext, layer: "Unity Bridge", tech: "Unity MCP Pro (147 tools, JSON-RPC 2.0 over WebSocket)", color: C.accent1 },
      { icon: icons.gamepad, layer: "VR Platform", tech: "Meta Quest (VRse Framework)", color: C.accent4 },
      { icon: icons.settings, layer: "Build System", tech: "Concurrently (dual-process dev server)", color: C.textMuted },
    ];

    stack.forEach((st, i) => {
      const sy = 1.35 + i * 0.58;
      addCard(s, 0.6, sy, 8.8, 0.48, C.bgCard);
      s.addShape(RECT, { x: 0.6, y: sy, w: 0.06, h: 0.48, fill: { color: st.color } });
      s.addImage({ data: st.icon, x: 0.85, y: sy + 0.07, w: 0.34, h: 0.34 });
      s.addText(st.layer, {
        x: 1.35, y: sy, w: 1.6, h: 0.48,
        fontSize: 13, fontFace: "Calibri", bold: true, color: st.color, valign: "middle", margin: 0
      });
      s.addText(st.tech, {
        x: 3.0, y: sy, w: 6.2, h: 0.48,
        fontSize: 12, fontFace: "Calibri", color: C.textMain, valign: "middle", margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 18: ROADMAP
  // ============================================================
  {
    const s = pres.addSlide();
    darkBg(s);
    addTitle(s, "What's Next");
    addSlideNumber(s, 18, TOTAL);

    const roadmap = [
      { icon: icons.speed, title: "Multi-Build Parallelism", desc: "Multiple Unity editors via port range (6605\u20136609) for concurrent builds", color: C.accent1 },
      { icon: icons.hub, title: "Cloud Deployment", desc: "Remote builds with WebSocket streaming to any browser, anywhere", color: C.accent4 },
      { icon: icons.layers, title: "Template Library", desc: "Pre-built storyboard templates for common VR training scenarios", color: C.green },
      { icon: icons.chartBar, title: "Analytics Dashboard", desc: "Token usage trends, build success rates, time-to-completion metrics", color: C.gold },
      { icon: icons.tree, title: "CI/CD Integration", desc: "Automated module builds triggered on storyboard commit", color: C.orange },
      { icon: icons.ext, title: "Cross-Project Support", desc: "Multiple VRse projects managed from a single console", color: C.accent1 },
    ];

    // 2x3 grid
    roadmap.forEach((r, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = col === 0 ? 0.6 : 5.1;
      const ry = 1.35 + row * 1.2;

      addCard(s, rx, ry, 4.3, 1.0, C.bgCard);
      s.addShape(RECT, { x: rx, y: ry, w: 0.06, h: 1.0, fill: { color: r.color } });
      s.addImage({ data: r.icon, x: rx + 0.25, y: ry + 0.25, w: 0.45, h: 0.45 });
      s.addText(r.title, {
        x: rx + 0.85, y: ry + 0.1, w: 3.2, h: 0.3,
        fontSize: 13, fontFace: "Calibri", bold: true, color: C.white, margin: 0
      });
      s.addText(r.desc, {
        x: rx + 0.85, y: ry + 0.45, w: 3.2, h: 0.45,
        fontSize: 10, fontFace: "Calibri", color: C.textMuted, margin: 0
      });
    });
  }

  // ============================================================
  // SLIDE 19: CLOSING
  // ============================================================
  {
    const s = pres.addSlide();
    s.background = { color: C.bg };

    // Top accent bar
    s.addShape(RECT, { x: 0, y: 0, w: 10, h: 0.06, fill: { color: C.accent1 } });

    // Robot icon
    s.addImage({ data: icons.robot, x: 4.4, y: 0.6, w: 1.2, h: 1.2 });

    // Title
    s.addText("VRseBot Console", {
      x: 0.5, y: 1.9, w: 9, h: 0.7,
      fontSize: 40, fontFace: "Calibri", bold: true, color: C.white,
      align: "center", margin: 0
    });

    // Tagline
    s.addText("AI That Builds VR Training \u2014 So Your Team Doesn't Have To", {
      x: 1, y: 2.75, w: 8, h: 0.5,
      fontSize: 20, fontFace: "Calibri", color: C.accent1,
      align: "center", margin: 0
    });

    // Subtitle
    s.addText("From narrative storyboard to production-ready VR module in under an hour", {
      x: 1, y: 3.35, w: 8, h: 0.4,
      fontSize: 14, fontFace: "Calibri", color: C.textMain,
      align: "center", margin: 0
    });

    // Badge line
    const closeBadges = ["Built with Claude", "Powered by Unity MCP", "Zero API Cost"];
    const cbw = 2.4;
    const cbTotal = closeBadges.length * cbw + (closeBadges.length - 1) * 0.3;
    const cbsx = (10 - cbTotal) / 2;
    closeBadges.forEach((txt, i) => {
      const bx = cbsx + i * (cbw + 0.3);
      s.addShape(RECT, {
        x: bx, y: 4.2, w: cbw, h: 0.38,
        fill: { color: C.bgCard },
        line: { color: C.accent1, width: 1 },
        rectRadius: 0.19
      });
      s.addText(txt, {
        x: bx, y: 4.2, w: cbw, h: 0.38,
        fontSize: 10, fontFace: "Calibri", bold: true, color: C.accent1,
        align: "center", valign: "middle", margin: 0
      });
    });

    // Bottom bar
    s.addShape(RECT, { x: 0, y: 5.565, w: 10, h: 0.06, fill: { color: C.accent1 } });
  }

  // ============================================================
  // SAVE
  // ============================================================
  const outPath = "C:\\VrseBotConsole\\VRseBot_Console_Pitch_Deck.pptx";
  await pres.writeFile({ fileName: outPath });
  console.log(`Deck saved to: ${outPath}`);
}

main().catch(err => { console.error(err); process.exit(1); });
