"""
VRseBot Console — Pitch Deck PDF Generator
Uses reportlab to create a polished, dark-themed pitch deck.
"""
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib.units import inch, mm
from reportlab.lib.colors import HexColor, white, black
from reportlab.pdfgen import canvas
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
import os

W, H = landscape(A4)  # 841.89 x 595.28

# ── Colors ──────────────────────────────────────────────────────
BG       = HexColor("#0B1120")
BG_CARD  = HexColor("#131D35")
BG_LIGHT = HexColor("#1A2744")
CYAN     = HexColor("#00B4D8")
BLUE     = HexColor("#0077B6")
MINT     = HexColor("#00E5A0")
PURPLE   = HexColor("#7B61FF")
ORANGE   = HexColor("#FF8C42")
RED      = HexColor("#FF4D6D")
GOLD     = HexColor("#FFD166")
WHITE    = HexColor("#FFFFFF")
TEXT     = HexColor("#E0E8F0")
MUTED    = HexColor("#7B8FA3")
DIM      = HexColor("#4A5C72")

OUT = os.path.join(os.path.dirname(__file__), "VRseBot_Console_Pitch_Deck.pdf")

def bg(c):
    c.setFillColor(BG)
    c.rect(0, 0, W, H, fill=1, stroke=0)

def accent_bar(c, y, w=W, color=CYAN, h=4):
    c.setFillColor(color)
    c.rect(0, y, w, h, fill=1, stroke=0)

def card(c, x, y, w, h, color=BG_CARD, radius=6):
    c.setFillColor(color)
    c.roundRect(x, y, w, h, radius, fill=1, stroke=0)

def slide_num(c, num, total):
    c.setFont("Helvetica", 7)
    c.setFillColor(DIM)
    c.drawRightString(W - 30, 18, f"{num} / {total}")

def title_block(c, title, subtitle=None, y_title=H-70):
    c.setFont("Helvetica-Bold", 26)
    c.setFillColor(WHITE)
    c.drawString(50, y_title, title)
    c.setFillColor(CYAN)
    c.rect(50, y_title - 8, 90, 3, fill=1, stroke=0)
    if subtitle:
        c.setFont("Helvetica", 11)
        c.setFillColor(MUTED)
        c.drawString(50, y_title - 26, subtitle)

def icon_circle(c, x, y, r, color, symbol=None):
    c.setFillColor(color)
    c.circle(x, y, r, fill=1, stroke=0)
    if symbol:
        c.setFont("Helvetica-Bold", int(r * 1.1))
        c.setFillColor(WHITE)
        c.drawCentredString(x, y - r * 0.35, symbol)

def wrap_text(c, text, x, y, max_w, font="Helvetica", size=10, color=TEXT, leading=14):
    """Simple word-wrap text drawing. Returns final y."""
    c.setFont(font, size)
    c.setFillColor(color)
    words = text.split()
    line = ""
    cur_y = y
    for word in words:
        test = f"{line} {word}".strip()
        if c.stringWidth(test, font, size) > max_w:
            c.drawString(x, cur_y, line)
            cur_y -= leading
            line = word
        else:
            line = test
    if line:
        c.drawString(x, cur_y, line)
        cur_y -= leading
    return cur_y

TOTAL = 19

def slide_01_title(c):
    bg(c)
    accent_bar(c, H - 6, color=CYAN)
    accent_bar(c, 2, color=CYAN)
    # Big centered title
    c.setFont("Helvetica-Bold", 42)
    c.setFillColor(WHITE)
    c.drawCentredString(W/2, H/2 + 60, "VRseBot Console")
    c.setFont("Helvetica", 16)
    c.setFillColor(CYAN)
    c.drawCentredString(W/2, H/2 + 25, "AI-Powered VR Training Module Builder")
    c.setFont("Helvetica", 12)
    c.setFillColor(MUTED)
    c.drawCentredString(W/2, H/2 - 10, "From Storyboard to Fully Interactive VR Module \u2014 Autonomously")
    # 3 badges
    badges = [("Zero API Cost", MINT), ("Real-Time Streaming", CYAN), ("Production-Ready", PURPLE)]
    bw = 150
    start_x = W/2 - (len(badges) * bw) / 2
    for i, (label, col) in enumerate(badges):
        bx = start_x + i * bw + bw/2
        card(c, bx - 65, H/2 - 70, 130, 30, color=BG_CARD)
        c.setFillColor(col)
        c.circle(bx - 48, H/2 - 55, 4, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(TEXT)
        c.drawCentredString(bx + 5, H/2 - 60, label)

def slide_02_problem(c):
    bg(c)
    title_block(c, "The Problem", "Building VR training modules is manual, repetitive, and error-prone")
    slide_num(c, 2, TOTAL)
    # 3 pain-point cards
    pains = [
        ("\u23f1", RED, "3\u20135 Days Per Module", "A single module with 10+ chapters takes 3\u20135 days of developer time \u2014 painstaking manual work across scene setup, wiring, and JSON authoring."),
        ("\u26a0", ORANGE, "Manual & Error-Prone", "Scene setup, component wiring, Story JSON, validation \u2014 all done by hand. Missed references and typos cause runtime failures."),
        ("\u274c", RED, "No Visibility or Tracking", "No real-time progress, no token tracking, no build history. Developers work blind with no observability into the pipeline."),
    ]
    cw = 230
    gap = 20
    start_x = (W - 3 * cw - 2 * gap) / 2
    for i, (sym, col, head, desc) in enumerate(pains):
        cx = start_x + i * (cw + gap)
        card(c, cx, 80, cw, 310, BG_CARD)
        icon_circle(c, cx + cw/2, 350, 22, col, sym)
        c.setFont("Helvetica-Bold", 12)
        c.setFillColor(WHITE)
        c.drawCentredString(cx + cw/2, 300, head)
        wrap_text(c, desc, cx + 15, 275, cw - 30, size=9, color=MUTED, leading=13)
    # Bottom callout
    card(c, 50, 35, W - 100, 30, BG_LIGHT)
    c.setFont("Helvetica-Bold", 10)
    c.setFillColor(CYAN)
    c.drawCentredString(W/2, 45, "Current workflow: 3\u20135 days per module  \u2192  We reduce this to under 1 hour")

def slide_03_solution(c):
    bg(c)
    title_block(c, "VRseBot Console: The Solution")
    slide_num(c, 3, TOTAL)
    # Flow: Storyboard -> AI Pipeline -> Output
    boxes = [
        (MINT, "Storyboard (.md)", "Natural Language In", "Write storyboards in plain markdown with chapters, moments, and interactions"),
        (CYAN, "AI Pipeline", "Autonomous Build", "9-stage pipeline executes end-to-end with zero human intervention"),
        (PURPLE, "Unity Scene + JSON", "Production Output", "Scene hierarchy, wired components, validated Story JSON, 3 training variants"),
    ]
    bw = 220
    gap = 30
    start_x = (W - 3 * bw - 2 * gap) / 2
    for i, (col, head, sub, desc) in enumerate(boxes):
        bx = start_x + i * (bw + gap)
        card(c, bx, 140, bw, 280, BG_CARD)
        c.setFillColor(col)
        c.rect(bx, 414, bw, 6, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 13)
        c.setFillColor(WHITE)
        c.drawCentredString(bx + bw/2, 385, head)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(col)
        c.drawCentredString(bx + bw/2, 365, sub)
        wrap_text(c, desc, bx + 15, 340, bw - 30, size=9, color=MUTED, leading=13)
        # Arrow between boxes
        if i < 2:
            ax = bx + bw + gap/2
            c.setFillColor(CYAN)
            c.setFont("Helvetica-Bold", 20)
            c.drawCentredString(ax, 280, "\u2192")

def slide_04_architecture(c):
    bg(c)
    title_block(c, "Architecture Overview", "Two-process design with shared in-memory state")
    slide_num(c, 4, TOTAL)
    # Architecture diagram as cards
    components = [
        (50,  340, 160, 50, "Browser", MUTED, "HTTP + WebSocket"),
        (260, 370, 150, 40, "Next.js (:3000)", BLUE, "Proxy layer"),
        (260, 310, 150, 40, "WS Server (:3001)", CYAN, "Real-time stream"),
        (460, 340, 160, 50, "Internal API (:3099)", PURPLE, "Shared process"),
        (460, 270, 160, 40, "BuildManager", MINT, "Singleton orchestrator"),
        (670, 340, 130, 50, "Claude SDK", ORANGE, "Agent execution"),
        (670, 270, 130, 40, "Unity MCP", GOLD, "147 tools"),
    ]
    for x, y, w, h, label, col, sub in components:
        card(c, x, y, w, h, BG_CARD)
        c.setFillColor(col)
        c.rect(x, y + h - 3, w, 3, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(WHITE)
        c.drawCentredString(x + w/2, y + h/2 - 2, label)
        c.setFont("Helvetica", 7)
        c.setFillColor(MUTED)
        c.drawCentredString(x + w/2, y + 5, sub)
    # Draw arrows
    c.setStrokeColor(CYAN)
    c.setLineWidth(1.5)
    c.setDash(3, 3)
    c.line(210, 365, 260, 380)
    c.line(210, 345, 260, 330)
    c.line(410, 380, 460, 365)
    c.line(410, 330, 460, 350)
    c.line(620, 360, 670, 365)
    c.line(620, 290, 670, 290)
    c.setDash()
    # Bottom key points
    points = [
        ("\u2713", "Two-process arch: Next.js + Node backend share BuildManager singleton"),
        ("\u2713", "WebSocket streaming for real-time build progress to any browser"),
        ("\u2713", "Claude Agent SDK with Pro plan OAuth \u2014 zero API cost"),
        ("\u2713", "Unity MCP Pro: 147 tools across 25 categories"),
    ]
    for i, (sym, txt) in enumerate(points):
        y = 210 - i * 40
        card(c, 50, y, W - 100, 32, BG_CARD)
        c.setFillColor(MINT)
        c.setFont("Helvetica-Bold", 10)
        c.drawString(65, y + 10, sym)
        c.setFillColor(TEXT)
        c.setFont("Helvetica", 9)
        c.drawString(85, y + 10, txt)

def slide_05_pipeline(c):
    bg(c)
    title_block(c, "9-Stage Autonomous Pipeline", "Forward-only progression ensures reliability")
    slide_num(c, 5, TOTAL)
    stages = [
        ("1", "Preflight", "Scene & source readiness checks", MINT),
        ("2", "Parse Spec", "Read storyboard, extract chapters/moments", CYAN),
        ("3", "Scene Setup", "Create GameObjects, hierarchy, framework", BLUE),
        ("4", "Conversion", "Attach VRse scripts (Grabbable, Touchable, Pivot)", PURPLE),
        ("5", "Placement", "Reparent into type-based hierarchy", ORANGE),
        ("6", "ID Harvest", "Read GameObjectQuery instance IDs", GOLD),
        ("7", "Story JSON", "Generate complete TrainingStory.json", CYAN),
        ("8", "Validation", "Check scene, JSON, references, compilation", MINT),
        ("9", "Save", "Final scene save, git diff capture", PURPLE),
    ]
    # Two columns
    col_w = 350
    left_x = 50
    right_x = W/2 + 20
    for i, (num, name, desc, col) in enumerate(stages):
        if i < 5:
            cx, row = left_x, i
        else:
            cx, row = right_x, i - 5
        cy = 380 - row * 62
        card(c, cx, cy, col_w, 52, BG_CARD)
        # Number circle
        icon_circle(c, cx + 25, cy + 26, 16, col, num)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(cx + 50, cy + 30, name)
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        c.drawString(cx + 50, cy + 14, desc)
    # Bottom note
    card(c, 50, 40, W - 100, 28, BG_LIGHT)
    c.setFillColor(CYAN)
    c.setFont("Helvetica-Bold", 9)
    c.drawCentredString(W/2, 49, "\u2192 Stages never regress \u2014 forward-only progression prevents false transitions")

def slide_06_inference(c):
    bg(c)
    title_block(c, "3-Tier Stage Inference Algorithm", "Robust pipeline tracking from varied AI output")
    slide_num(c, 6, TOTAL)
    tiers = [
        ("Weight 3", "Explicit Markers", 'Step numbers, pipeline headers (\u25c8), feature flags (F1\u2013F6)', MINT, "Highest confidence. Direct stage declarations from Claude's structured output."),
        ("Weight 2\u20133", "Tool-Aware Inference", 'Analyzes MCP tool name + input context (file paths, menu items, method calls)', CYAN, "Examines tool_use blocks: e.g. execute_menu_item(\"DupSetup_X\") \u2192 conversion stage."),
        ("Weight 1\u20132", "NLP Pattern Matching", 'Descriptive phrases and weighted keyword matching from Claude\u2019s text output', PURPLE, "Fallback: \"writing story JSON\" \u2192 story-json stage. Lower weight avoids false positives."),
    ]
    for i, (weight, name, desc, col, detail) in enumerate(tiers):
        cy = 350 - i * 110
        card(c, 50, cy, W - 100, 95, BG_CARD)
        # Weight badge
        card(c, 65, cy + 60, 70, 22, col)
        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(BG)
        c.drawCentredString(100, cy + 66, weight)
        c.setFont("Helvetica-Bold", 14)
        c.setFillColor(WHITE)
        c.drawString(150, cy + 63, name)
        c.setFont("Helvetica", 9)
        c.setFillColor(TEXT)
        c.drawString(65, cy + 40, desc)
        c.setFillColor(MUTED)
        c.setFont("Helvetica", 8)
        c.drawString(65, cy + 18, detail)
    # Bottom callout
    card(c, 50, 35, W - 100, 35, BG_LIGHT)
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(GOLD)
    c.drawCentredString(W/2, 48, "Non-Regressing Stage Map: Once advanced, stages only move forward. Prevents false transitions from ambiguous tool calls.")

def slide_07_skills(c):
    bg(c)
    title_block(c, "Modular AI Skills Architecture", "7 specialized skills loaded dynamically at build time")
    slide_num(c, 7, TOTAL)
    skills = [
        ("VRse Greeter", "Intelligent session onboarding & intent routing", MINT),
        ("Storyboard Interpreter", "Converts narrative markdown \u2192 actionable YAML spec", CYAN),
        ("Module Pipeline", "Master orchestrator, 8-step execution engine", PURPLE),
        ("Scene Setup", "Object creation, conversion, hierarchy wiring via MCP", BLUE),
        ("Story JSON Creator", "30 action types, 15 trigger types, lifecycle slots", ORANGE),
        ("Module Validator", "Scene structure, JSON format, component refs, compilation", MINT),
        ("MCP Batch Optimizer", "Intelligent batching rules for 147 Unity tools", GOLD),
    ]
    cw = 340
    for i, (name, desc, col) in enumerate(skills):
        if i < 4:
            cx, row = 50, i
        else:
            cx, row = W/2 + 10, i - 4
        cy = 370 - row * 65
        card(c, cx, cy, cw, 55, BG_CARD)
        c.setFillColor(col)
        c.circle(cx + 20, cy + 28, 6, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(cx + 35, cy + 32, name)
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        c.drawString(cx + 35, cy + 14, desc)
    # Bottom note
    card(c, 50, 40, W - 100, 28, BG_LIGHT)
    c.setFillColor(CYAN)
    c.setFont("Helvetica-Bold", 9)
    c.drawCentredString(W/2, 49, "Skills loaded via settingSources \u2014 Claude reads CLAUDE.md + skills/ directory at build time")

def slide_08_storyboard(c):
    bg(c)
    title_block(c, "Human-Readable Storyboard Format", "Markdown with YAML frontmatter \u2014 writable by non-developers")
    slide_num(c, 8, TOTAL)
    # Code block
    code_lines = [
        "---",
        "module: Safety Door Procedure",
        "art_scene: Assets/Scenes/Art.unity",
        "---",
        "# Chapter 1 \u2014 Door Safety",
        "## Objects",
        "- SafetyDoor_A [type: pivot]",
        "### Moment 1 \u2014 Open the Door",
        "**OnStart**",
        "- VoiceOver: \"Grab and open the door\"",
        "- Highlight: SafetyDoor_A",
        "**OnRight**",
        "- Trigger: User rotates SafetyDoor to max",
    ]
    card(c, 50, 100, 380, 370, HexColor("#0D1628"))
    c.setFillColor(CYAN)
    c.rect(50, 464, 380, 6, fill=1, stroke=0)
    c.setFont("Courier", 8.5)
    for i, line in enumerate(code_lines):
        color = MINT if line.startswith("#") or line.startswith("---") else GOLD if line.startswith("**") else MUTED if line.startswith("-") else TEXT
        c.setFillColor(color)
        c.drawString(65, 445 - i * 24, line)
    # Feature cards on right
    features = [
        ("50+ Action Keywords", "VoiceOver, Spawn, Highlight, Teleport, MCQ, HMISwap, GrabUnlock...", CYAN),
        ("15 Trigger Types", "Grab, Place, Rotate, Touch, Click, Collision, UIButton, Forceps...", PURPLE),
        ("Dual-Role Operators", "Op1/Op2 support for multi-user VR training", ORANGE),
        ("Auto Trigger Detection", "Natural language \u2192 trigger type mapping", MINT),
        ("Lifecycle Sections", "OnAwake, OnStart, OnRight, OnWrong, OnEnd + warnings", GOLD),
    ]
    for i, (head, desc, col) in enumerate(features):
        cy = 400 - i * 65
        card(c, 460, cy, 330, 55, BG_CARD)
        c.setFillColor(col)
        c.circle(475, cy + 35, 5, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(WHITE)
        c.drawString(490, cy + 32, head)
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        c.drawString(490, cy + 14, desc)

def slide_09_tokens(c):
    bg(c)
    title_block(c, "Token Optimization & Zero API Cost")
    slide_num(c, 9, TOTAL)
    # Left: big stats
    stats = [
        ("$0", "API cost per build", "Pro plan OAuth", MINT),
        ("250", "Max turns per build", "Configurable via env", CYAN),
        ("Live", "Real-time token streaming", "I/O + cache hit %", PURPLE),
        ("\u221e", "Resumable sessions", "No context re-processing", GOLD),
    ]
    for i, (val, label, sub, col) in enumerate(stats):
        cy = 370 - i * 72
        card(c, 50, cy, 350, 62, BG_CARD)
        c.setFont("Helvetica-Bold", 28)
        c.setFillColor(col)
        c.drawString(70, cy + 22, val)
        x_off = 70 + c.stringWidth(val, "Helvetica-Bold", 28) + 15
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(x_off, cy + 32, label)
        c.setFont("Helvetica", 8)
        c.setFillColor(MUTED)
        c.drawString(x_off, cy + 16, sub)
    # Right: techniques
    card(c, 440, 80, 350, 370, BG_CARD)
    c.setFillColor(CYAN)
    c.rect(440, 444, 350, 6, fill=1, stroke=0)
    c.setFont("Helvetica-Bold", 13)
    c.setFillColor(WHITE)
    c.drawString(460, 420, "Optimization Techniques")
    techniques = [
        "Session persistence: claude_session_id stored in DB",
        "Context reuse: Resume = auto-restore full context",
        "Continue = append message to same session",
        "Selective skill loading via settingSources",
        "Event buffer capping: 2000 events, 50 activity max",
        "Screenshot throttling: 3s minimum between captures",
        "Per-turn accumulation + final cumulative correction",
        "Replay optimization: strip imageData from old items",
    ]
    for i, t in enumerate(techniques):
        cy = 390 - i * 35
        c.setFillColor(MINT)
        c.setFont("Helvetica-Bold", 8)
        c.drawString(460, cy, "\u2713")
        c.setFillColor(TEXT)
        c.setFont("Helvetica", 8.5)
        c.drawString(478, cy, t)

def slide_10_monitoring(c):
    bg(c)
    title_block(c, "Real-Time Build Monitoring", "Everything streamed live to the browser via WebSocket")
    slide_num(c, 10, TOTAL)
    features = [
        ("Live WS Streaming", "Every tool call, every result \u2014 instant", CYAN),
        ("Visual Activity Feed", "Human-readable cards for every MCP operation", PURPLE),
        ("Pipeline Progress", "9-stage timeline with glow/pulse animations", MINT),
        ("Live Unity Screenshots", "Editor captures streamed to browser in real-time", ORANGE),
        ("Token Telemetry", "I/O tokens, cache hit %, turns, elapsed time", GOLD),
        ("Git Diff Capture", "Full unified diff of all project changes post-build", BLUE),
        ("Build Queue & Replay", "Serial queue with position tracking + full event replay", CYAN),
        ("Full Persistence", "SQLite: build history, logs, diffs, artifacts, sessions", PURPLE),
    ]
    cw = 350
    gap = 18
    for i, (head, desc, col) in enumerate(features):
        if i < 4:
            cx, row = 50, i
        else:
            cx, row = W/2 + 15, i - 4
        cy = 380 - row * 72
        card(c, cx, cy, cw, 62, BG_CARD)
        c.setFillColor(col)
        c.circle(cx + 20, cy + 35, 6, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(cx + 35, cy + 36, head)
        c.setFont("Helvetica", 8.5)
        c.setFillColor(MUTED)
        c.drawString(cx + 35, cy + 16, desc)

def slide_11_mcp(c):
    bg(c)
    title_block(c, "Unity MCP Pro: 147 Tools, Full Editor Control", "JSON-RPC 2.0 over WebSocket \u2014 Multi-editor support (ports 6605\u20136609)")
    slide_num(c, 11, TOTAL)
    cats = [
        ("6", "Scene", "create, open, save, hierarchy", CYAN),
        ("11", "GameObject", "add, delete, transform, move, find", BLUE),
        ("6", "Scripts", "create, edit, compile, execute", PURPLE),
        ("6", "Materials", "create, set properties, shaders", ORANGE),
        ("6", "Physics", "colliders, rigidbody, raycast", RED),
        ("6", "UI", "canvas, elements, text, buttons", GOLD),
        ("7", "Animation", "clips, controllers, states", MINT),
        ("6", "Batch", "rename, layer, execute, delete", CYAN),
        ("10", "Analysis", "stats, missing refs, scripts, errors", PURPLE),
        ("4", "Screenshots", "editor, game, compare", ORANGE),
        ("6", "Testing", "run, assert, record, playback", MINT),
        ("6", "Spatial", "analyze, bounds, raycast, surface", BLUE),
    ]
    cols = 4
    rows = 3
    cw = 185
    ch = 75
    gap_x = 10
    gap_y = 12
    start_x = (W - cols * cw - (cols - 1) * gap_x) / 2
    for i, (count, name, desc, col) in enumerate(cats):
        col_idx = i % cols
        row_idx = i // cols
        cx = start_x + col_idx * (cw + gap_x)
        cy = 360 - row_idx * (ch + gap_y)
        card(c, cx, cy, cw, ch, BG_CARD)
        c.setFont("Helvetica-Bold", 22)
        c.setFillColor(col)
        c.drawString(cx + 10, cy + 38, count)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(WHITE)
        c.drawString(cx + 42, cy + 42, name)
        c.setFont("Helvetica", 7.5)
        c.setFillColor(MUTED)
        c.drawString(cx + 10, cy + 14, desc)
    # Bottom
    card(c, 50, 40, W - 100, 28, BG_LIGHT)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8)
    c.drawCentredString(W/2, 49, "+ Lighting, Navigation, Particles, Audio, Packages, Terrain, Debug, Input, Runtime, Build, Prefab, Editor (13 more categories)")

def slide_12_patterns(c):
    bg(c)
    title_block(c, "15 Battle-Tested Production Patterns", "Proven on a 27-chapter, 129-moment production module (AZ-AFT)")
    slide_num(c, 12, TOTAL)
    patterns = [
        "Guidance Arrow Lifecycle", "Checklist Integration", "Role-Based Multi-User",
        "Ghost Mesh Preview", "Tooltip Lifecycle", "Type-Based Hierarchy",
        "Variant Generation (3 modes)", "Compound Objects", "HMI Operational Structure",
        "Dual-Role Setup", "GrabLock Before Grab", "Hand-Specific Grab",
        "Duplicate Name Disambiguation", "Sequential Trigger Chains", "Scene Bootstrap Templates",
    ]
    cols = 3
    cw = 240
    ch = 40
    gap_x = 14
    gap_y = 10
    start_x = (W - cols * cw - (cols - 1) * gap_x) / 2
    colors = [MINT, CYAN, PURPLE, ORANGE, GOLD, BLUE, MINT, CYAN, PURPLE, ORANGE, GOLD, BLUE, MINT, CYAN, PURPLE]
    for i, p in enumerate(patterns):
        col_idx = i % cols
        row_idx = i // cols
        cx = start_x + col_idx * (cw + gap_x)
        cy = 400 - row_idx * (ch + gap_y)
        card(c, cx, cy, cw, ch, BG_CARD)
        c.setFillColor(colors[i])
        c.setFont("Helvetica-Bold", 9)
        c.drawString(cx + 12, cy + 20, f"{i+1}.")
        c.setFillColor(TEXT)
        c.setFont("Helvetica", 9.5)
        c.drawString(cx + 32, cy + 20, p)
    card(c, 50, 40, W - 100, 30, BG_LIGHT)
    c.setFillColor(CYAN)
    c.setFont("Helvetica-Bold", 9)
    c.drawCentredString(W/2, 50, "Each pattern is encoded as reusable skill knowledge \u2014 the AI applies them automatically during builds")

def slide_13_variants(c):
    bg(c)
    title_block(c, "Automatic Training Variant Generation", "One storyboard \u2192 Three complete training experiences")
    slide_num(c, 13, TOTAL)
    variants = [
        ("Training", "Full Guidance", "VoiceOver + Highlights + Arrows + Tooltips + Warnings", MINT),
        ("Partially Guided", "Reduced Guidance", "Triggers intact, guidance stripped (no VO, highlights, arrows)", CYAN),
        ("Evaluation", "Zero Guidance", "No guidance at all \u2014 pure assessment mode", PURPLE),
    ]
    vw = 230
    gap = 25
    start_x = (W - 3 * vw - 2 * gap) / 2
    for i, (name, sub, desc, col) in enumerate(variants):
        vx = start_x + i * (vw + gap)
        card(c, vx, 160, vw, 240, BG_CARD)
        c.setFillColor(col)
        c.rect(vx, 394, vw, 6, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 16)
        c.setFillColor(WHITE)
        c.drawCentredString(vx + vw/2, 365, name)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(col)
        c.drawCentredString(vx + vw/2, 345, sub)
        wrap_text(c, desc, vx + 15, 310, vw - 30, size=9, color=MUTED, leading=13)
        # Arrow between
        if i < 2:
            ax = vx + vw + gap/2
            c.setFillColor(DIM)
            c.setFont("Helvetica-Bold", 20)
            c.drawCentredString(ax, 280, "\u2192")
    # Algorithm box
    card(c, 50, 60, W - 100, 65, BG_LIGHT)
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(GOLD)
    c.drawString(65, 100, "Algorithm:")
    c.setFillColor(TEXT)
    c.setFont("Helvetica", 8.5)
    c.drawString(130, 100, "Build Training first \u2192 Deep-copy JSON \u2192 Strip guidance layers (VO, MetaLayer, Arrow, Tooltip, Warning)")
    c.drawString(130, 82, "\u2192 Save as separate variant files: _TrainingStory.json, _PartiallyGuided.json, _Evaluation.json")

def slide_14_telemetry(c):
    bg(c)
    title_block(c, "Complete Build Telemetry & History", "SQLite via @libsql/client \u2014 zero native compilation, works everywhere")
    slide_num(c, 14, TOTAL)
    items = [
        ("Build Metadata", "Status, duration, prompt, storyboard, errors", CYAN),
        ("Token Usage", "Input, output, cache reads, cache hit %, turns", MINT),
        ("Stage Progression", "Full stage map with timestamps and states", PURPLE),
        ("Artifact Paths", "Every file created or modified during build", ORANGE),
        ("Git Diffs", "Unified diff patches with line counts, summaries", GOLD),
        ("Session IDs", "Resumable + continuable via session persistence", BLUE),
        ("Structured Logs", "Every event typed & timestamped (text, tool, result)", CYAN),
        ("Checkpoints", "Mid-build scene snapshots for recovery", MINT),
    ]
    cw = 350
    for i, (head, desc, col) in enumerate(items):
        if i < 4:
            cx, row = 50, i
        else:
            cx, row = W/2 + 15, i - 4
        cy = 380 - row * 72
        card(c, cx, cy, cw, 62, BG_CARD)
        c.setFillColor(col)
        c.circle(cx + 20, cy + 35, 6, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(cx + 35, cy + 36, head)
        c.setFont("Helvetica", 8.5)
        c.setFillColor(MUTED)
        c.drawString(cx + 35, cy + 16, desc)

def slide_15_why(c):
    bg(c)
    title_block(c, "Why VRseBot Console")
    slide_num(c, 15, TOTAL)
    reasons = [
        ("Zero API Cost", "Pro plan OAuth, not metered API \u2014 unlimited builds at fixed cost", MINT),
        ("End-to-End Autonomous", "Storyboard in, validated module out \u2014 zero human intervention", CYAN),
        ("Real-Time Visibility", "Every tool call streamed live \u2014 full observability", PURPLE),
        ("Production-Grade", "15 proven patterns, 147 MCP tools, battle-tested on 129-moment modules", ORANGE),
        ("Resumable & Continuable", "Pick up where you left off, send corrections mid-build", GOLD),
        ("Non-Developer Friendly", "Markdown storyboards, visual dashboard \u2014 no Unity knowledge to author", BLUE),
    ]
    cw = 350
    for i, (head, desc, col) in enumerate(reasons):
        if i < 3:
            cx, row = 50, i
        else:
            cx, row = W/2 + 15, i - 3
        cy = 370 - row * 85
        card(c, cx, cy, cw, 75, BG_CARD)
        c.setFillColor(col)
        c.circle(cx + 22, cy + 48, 8, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 8)
        c.setFillColor(BG)
        c.drawCentredString(cx + 22, cy + 45, "\u2713")
        c.setFont("Helvetica-Bold", 12)
        c.setFillColor(WHITE)
        c.drawString(cx + 40, cy + 44, head)
        c.setFont("Helvetica", 8.5)
        c.setFillColor(MUTED)
        wrap_text(c, desc, cx + 40, cy + 28, cw - 55, size=8.5, color=MUTED, leading=12)

def slide_16_impact(c):
    bg(c)
    title_block(c, "Impact")
    slide_num(c, 16, TOTAL)
    metrics = [
        ("< 1hr", "Module build time", "Down from 3\u20135 days", MINT),
        ("9", "Automated stages", "Zero manual pipeline steps", CYAN),
        ("147", "MCP tools", "Full Unity editor automation", PURPLE),
        ("45", "Actions + Triggers", "30 actions + 15 trigger types", ORANGE),
        ("3", "Variants per build", "Training + Partial + Evaluation", GOLD),
        ("100%", "Traceable", "Every decision logged & diffed", BLUE),
    ]
    cols = 3
    cw = 240
    ch = 140
    gap_x = 15
    gap_y = 20
    start_x = (W - cols * cw - (cols-1) * gap_x) / 2
    for i, (val, label, sub, col) in enumerate(metrics):
        col_idx = i % cols
        row_idx = i // cols
        cx = start_x + col_idx * (cw + gap_x)
        cy = 340 - row_idx * (ch + gap_y)
        card(c, cx, cy, cw, ch, BG_CARD)
        c.setFont("Helvetica-Bold", 36)
        c.setFillColor(col)
        c.drawCentredString(cx + cw/2, cy + ch - 50, val)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawCentredString(cx + cw/2, cy + ch - 75, label)
        c.setFont("Helvetica", 8.5)
        c.setFillColor(MUTED)
        c.drawCentredString(cx + cw/2, cy + 15, sub)

def slide_17_techstack(c):
    bg(c)
    title_block(c, "Technology Stack")
    slide_num(c, 17, TOTAL)
    stack = [
        ("Frontend", "Next.js 15, React, TypeScript, Tailwind CSS", CYAN),
        ("Backend", "Node.js, WebSocket (ws), Express HTTP API", BLUE),
        ("AI Engine", "Claude Agent SDK (@anthropic-ai/claude-agent-sdk)", PURPLE),
        ("Database", "SQLite (@libsql/client + Drizzle ORM)", MINT),
        ("Unity Bridge", "Unity MCP Pro (147 tools, JSON-RPC 2.0 / WebSocket)", ORANGE),
        ("VR Platform", "Meta Quest (VRse Framework)", GOLD),
        ("Build System", "Concurrently (dual-process dev server)", BLUE),
    ]
    for i, (name, desc, col) in enumerate(stack):
        cy = 400 - i * 50
        card(c, 50, cy, W - 100, 42, BG_CARD)
        c.setFillColor(col)
        c.rect(50, cy, 5, 42, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 11)
        c.setFillColor(WHITE)
        c.drawString(70, cy + 22, name)
        c.setFont("Helvetica", 9.5)
        c.setFillColor(TEXT)
        c.drawString(220, cy + 22, desc)

def slide_18_roadmap(c):
    bg(c)
    title_block(c, "What's Next")
    slide_num(c, 18, TOTAL)
    items = [
        ("Multi-Build Parallelism", "Multiple Unity editors via port range (6605\u20136609) for concurrent builds", CYAN),
        ("Cloud Deployment", "Remote builds with WebSocket streaming to any browser, anywhere", PURPLE),
        ("Template Library", "Pre-built storyboard templates for common VR training scenarios", MINT),
        ("Analytics Dashboard", "Token usage trends, build success rates, time-to-completion metrics", ORANGE),
        ("CI/CD Integration", "Automated module builds triggered on storyboard commit", GOLD),
        ("Cross-Project Support", "Multiple VRse projects managed from a single console", BLUE),
    ]
    cw = 350
    for i, (head, desc, col) in enumerate(items):
        if i < 3:
            cx, row = 50, i
        else:
            cx, row = W/2 + 15, i - 3
        cy = 370 - row * 85
        card(c, cx, cy, cw, 75, BG_CARD)
        c.setFillColor(col)
        c.circle(cx + 22, cy + 48, 8, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 12)
        c.setFillColor(WHITE)
        c.drawString(cx + 40, cy + 44, head)
        wrap_text(c, desc, cx + 40, cy + 28, cw - 55, size=8.5, color=MUTED, leading=12)

def slide_19_closing(c):
    bg(c)
    accent_bar(c, H - 6, color=CYAN)
    accent_bar(c, 2, color=CYAN)
    c.setFont("Helvetica-Bold", 42)
    c.setFillColor(WHITE)
    c.drawCentredString(W/2, H/2 + 70, "VRseBot Console")
    c.setFont("Helvetica", 14)
    c.setFillColor(CYAN)
    c.drawCentredString(W/2, H/2 + 35, "AI That Builds VR Training \u2014 So Your Team Doesn't Have To")
    c.setFont("Helvetica", 11)
    c.setFillColor(MUTED)
    c.drawCentredString(W/2, H/2, "From narrative storyboard to production-ready VR module in under an hour")
    # Badges
    badges = [("Built with Claude", PURPLE), ("Powered by Unity MCP", CYAN), ("Zero API Cost", MINT)]
    bw = 160
    start_x = W/2 - (len(badges) * bw) / 2
    for i, (label, col) in enumerate(badges):
        bx = start_x + i * bw + bw/2
        card(c, bx - 70, H/2 - 65, 140, 32, BG_CARD)
        c.setFillColor(col)
        c.circle(bx - 52, H/2 - 49, 4, fill=1, stroke=0)
        c.setFont("Helvetica-Bold", 10)
        c.setFillColor(TEXT)
        c.drawCentredString(bx + 5, H/2 - 54, label)


# ── BUILD PDF ──────────────────────────────────────────────────
def main():
    c = canvas.Canvas(OUT, pagesize=landscape(A4))
    c.setTitle("VRseBot Console \u2014 Pitch Deck")
    c.setAuthor("VRseBot")
    c.setSubject("AI-Powered VR Training Module Builder")

    slides = [
        slide_01_title, slide_02_problem, slide_03_solution,
        slide_04_architecture, slide_05_pipeline, slide_06_inference,
        slide_07_skills, slide_08_storyboard, slide_09_tokens,
        slide_10_monitoring, slide_11_mcp, slide_12_patterns,
        slide_13_variants, slide_14_telemetry, slide_15_why,
        slide_16_impact, slide_17_techstack, slide_18_roadmap,
        slide_19_closing,
    ]

    for i, fn in enumerate(slides):
        fn(c)
        if i < len(slides) - 1:
            c.showPage()

    c.save()
    print(f"PDF saved to: {OUT}")

if __name__ == "__main__":
    main()
