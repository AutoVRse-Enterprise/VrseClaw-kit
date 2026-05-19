#!/usr/bin/env node
/**
 * VRseClaw Kit — extract-templates (DEV TOOL, not shipped to users)
 *
 * Read-only against your live install. Walks the source locations on this
 * machine, applies the REVERSE token substitution (absolute paths → tokens),
 * and writes the templated copies into the distribution's source folders:
 *
 *   ~/.claude/skills/      → vrseclaw-kit/skills/
 *   <console>/CLAUDE.md    → vrseclaw-kit/templates/console-CLAUDE.md.template
 *   <unity>/CLAUDE.md      → vrseclaw-kit/templates/unity-CLAUDE.md.template
 *   <console>/.env.local   → vrseclaw-kit/templates/env-local.template
 *   <console>/             → vrseclaw-kit/console/
 *   <mcp dir>/             → vrseclaw-kit/unity-mcp-pro/
 *   <unity>/Assets/Editor  → vrseclaw-kit/vrse-editor-helpers/ (filtered)
 *
 * Configurable via env vars or CLI prompts. Run from the repo root:
 *   node tools/extract-templates.js
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TOOLS_DIR, '..');

const c = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', cyan: '\x1b[36m',
};
const log  = (m) => console.log(m);
const ok   = (m) => console.log(`${c.green}✓${c.reset} ${m}`);
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
const head = (m) => console.log(`\n${c.bold}${c.cyan}${m}${c.reset}`);

// Files to exclude from the editor helpers extraction — these are per-build
// runtime artifacts, NOT helpers we want to ship.
const HELPER_EXCLUDE = new Set([
  'LastGOQIds.json', 'LastGOQIds.json.meta',
  'art_summary.json', 'art_summary.json.meta',
  'batch_tasks.json', 'batch_tasks.json.meta',
  'BuildConfig.json', 'BuildConfig.json.meta',
  'BuildContext.json', 'BuildContext.json.meta',
  'build_moments.json', 'build_moments.json.meta',
  'CurrentBuildStoryboard.md', 'CurrentBuildStoryboard.md.meta',
  'ArtSceneObjects.txt', 'ArtSceneObjects.txt.meta',
]);

// Console dirs to skip (regenerable)
const CONSOLE_SKIP_DIRS = new Set(['node_modules', '.next', 'data']);
const CONSOLE_SKIP_FILES = new Set(['.env.local', 'tsconfig.tsbuildinfo']);
const CONSOLE_SKIP_PREFIX = ['build-log-'];

// MCP dirs to skip
const MCP_SKIP_DIRS = new Set(['node_modules']);

function walkFiles(root, opts = {}) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  const { skipDirs = new Set(), skipFiles = new Set(), skipPrefixes = [] } = opts;
  function recur(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name)) continue;
        recur(path.join(dir, ent.name));
      } else if (ent.isFile()) {
        if (skipFiles.has(ent.name)) continue;
        if (skipPrefixes.some((p) => ent.name.startsWith(p))) continue;
        out.push(path.join(dir, ent.name));
      }
    }
  }
  recur(root);
  return out;
}

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

async function prompt(rl, label, defaultValue) {
  const suffix = defaultValue ? ` ${c.dim}[${defaultValue}]${c.reset}` : '';
  const answer = (await rl.question(`  ${label}${suffix}: `)).trim();
  return answer || defaultValue || '';
}

// Substitution pairs: order matters (longest first so we don't accidentally
// shorten a path that contains a substring of another path).
function buildSubstitutions(sources) {
  const pairs = [];
  // Specific-first
  pairs.push([sources.SKILLS_HOME,   '{{SKILLS_HOME}}']);
  pairs.push([sources.UNITY_PROJECT, '{{UNITY_PROJECT}}']);
  pairs.push([sources.CONSOLE_HOME,  '{{CONSOLE_HOME}}']);
  pairs.push([sources.MCP_SERVER,    '{{MCP_SERVER}}']);
  // User home is more general — must come LAST so it doesn't gobble paths
  // that contain it as a prefix.
  pairs.push([sources.USER_HOME, '{{USER_HOME}}']);
  return pairs;
}

function tokenize(content, subs) {
  let out = content;
  for (const [from, to] of subs) {
    // Try both slash styles since SKILL.md files may contain either
    const forward = from.replace(/\\/g, '/');
    const back    = from.replace(/\//g, '\\');
    out = out.replaceAll(forward, to);
    if (back !== forward) out = out.replaceAll(back, to);
    // Also Windows escaped backslash variant in JSON-like files
    const escaped = back.replace(/\\/g, '\\\\');
    if (escaped !== back && escaped !== forward) out = out.replaceAll(escaped, to);
  }
  return out;
}

async function main() {
  head('VRseClaw Kit — extract-templates');
  log(`${c.dim}Repo root: ${REPO_ROOT}${c.reset}`);

  const HOME = os.homedir();
  const defaults = {
    SKILLS_HOME:   path.join(HOME, '.claude', 'skills'),
    CONSOLE_HOME:  'C:/VrseBotConsole',
    UNITY_PROJECT: 'C:/Philips BGS/Philips BGS vrse-builder',
    MCP_DIR:       'C:/Users/bhara/Downloads/unity-mcp-pro-v1.0.0/unity-mcp-pro-v1.0.0',
  };

  // Non-interactive mode: if all env vars present OR --yes flag, skip prompts.
  const nonInteractive = process.argv.includes('--yes') ||
    (process.env.SKILLS_HOME && process.env.CONSOLE_HOME &&
     process.env.UNITY_PROJECT && process.env.MCP_DIR);

  let SKILLS_HOME, CONSOLE_HOME, UNITY_PROJECT, MCP_DIR;

  if (nonInteractive) {
    head('1. Source paths (from env vars, non-interactive)');
    SKILLS_HOME   = path.resolve(process.env.SKILLS_HOME   || defaults.SKILLS_HOME);
    CONSOLE_HOME  = path.resolve(process.env.CONSOLE_HOME  || defaults.CONSOLE_HOME);
    UNITY_PROJECT = path.resolve(process.env.UNITY_PROJECT || defaults.UNITY_PROJECT);
    MCP_DIR       = path.resolve(process.env.MCP_DIR       || defaults.MCP_DIR);
    log(`  SKILLS_HOME   = ${SKILLS_HOME}`);
    log(`  CONSOLE_HOME  = ${CONSOLE_HOME}`);
    log(`  UNITY_PROJECT = ${UNITY_PROJECT}`);
    log(`  MCP_DIR       = ${MCP_DIR}`);
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    head('1. Source paths on this machine');
    SKILLS_HOME   = path.resolve(await prompt(rl, 'Path to your skills folder',   process.env.SKILLS_HOME   || defaults.SKILLS_HOME));
    CONSOLE_HOME  = path.resolve(await prompt(rl, 'Path to your VrseBotConsole',  process.env.CONSOLE_HOME  || defaults.CONSOLE_HOME));
    UNITY_PROJECT = path.resolve(await prompt(rl, 'Path to your Unity project',   process.env.UNITY_PROJECT || defaults.UNITY_PROJECT));
    MCP_DIR       = path.resolve(await prompt(rl, 'Path to your Unity MCP install (dir, not the build/index.js)',
                                              process.env.MCP_DIR || defaults.MCP_DIR));
    rl.close();
  }

  const MCP_SERVER = path.join(MCP_DIR, 'server', 'build', 'index.js');

  // Validation
  if (!fs.existsSync(SKILLS_HOME))   { warn(`Skills folder not found: ${SKILLS_HOME}`); }
  if (!fs.existsSync(CONSOLE_HOME))  { warn(`Console folder not found: ${CONSOLE_HOME}`); }
  if (!fs.existsSync(UNITY_PROJECT)) { warn(`Unity project not found: ${UNITY_PROJECT}`); }
  if (!fs.existsSync(MCP_DIR))       { warn(`MCP install not found: ${MCP_DIR}`); }

  const subs = buildSubstitutions({
    SKILLS_HOME, CONSOLE_HOME, UNITY_PROJECT, MCP_SERVER, USER_HOME: HOME,
  });
  head('2. Token substitutions (longest first)');
  for (const [from, to] of subs) log(`  ${from} → ${to}`);

  // ─── Extract: skills ────────────────────────────────────────────────────
  head('3. Extracting skills');
  const skillDst = path.join(REPO_ROOT, 'skills');
  let nSkills = 0;
  if (fs.existsSync(SKILLS_HOME)) {
    // Skip any nested .claude/ inside skills folder (these are local settings)
    for (const abs of walkFiles(SKILLS_HOME, { skipDirs: new Set(['.claude']) })) {
      const rel = path.relative(SKILLS_HOME, abs).replace(/\\/g, '/');
      const dest = path.join(skillDst, rel);
      ensureDir(path.dirname(dest));
      const ext = path.extname(rel).toLowerCase();
      const isText = ['.md', '.yaml', '.yml', '.json', '.txt'].includes(ext);
      if (isText) {
        const raw = fs.readFileSync(abs, 'utf-8');
        fs.writeFileSync(dest, tokenize(raw, subs));
      } else {
        fs.copyFileSync(abs, dest);
      }
      nSkills++;
    }
    ok(`Extracted ${nSkills} skill file(s) → vrseclaw-kit/skills/`);
  } else {
    warn(`Skipping skills (source missing)`);
  }

  // ─── Extract: console ───────────────────────────────────────────────────
  head('4. Extracting console source');
  const consoleDst = path.join(REPO_ROOT, 'console');
  let nConsole = 0;
  if (fs.existsSync(CONSOLE_HOME)) {
    for (const abs of walkFiles(CONSOLE_HOME, {
      skipDirs: CONSOLE_SKIP_DIRS,
      skipFiles: CONSOLE_SKIP_FILES,
      skipPrefixes: CONSOLE_SKIP_PREFIX,
    })) {
      const rel = path.relative(CONSOLE_HOME, abs).replace(/\\/g, '/');
      // Skip the console CLAUDE.md — handled as a template separately
      if (rel === 'CLAUDE.md') continue;
      const dest = path.join(consoleDst, rel);
      ensureDir(path.dirname(dest));
      fs.copyFileSync(abs, dest);
      nConsole++;
    }
    ok(`Extracted ${nConsole} console file(s) → vrseclaw-kit/console/`);
  } else {
    warn(`Skipping console (source missing)`);
  }

  // ─── Extract: MCP server + plugin ───────────────────────────────────────
  head('5. Extracting Unity MCP Pro');
  const mcpDst = path.join(REPO_ROOT, 'unity-mcp-pro');
  let nMcp = 0;
  if (fs.existsSync(MCP_DIR)) {
    for (const abs of walkFiles(MCP_DIR, { skipDirs: MCP_SKIP_DIRS })) {
      const rel = path.relative(MCP_DIR, abs).replace(/\\/g, '/');
      const dest = path.join(mcpDst, rel);
      ensureDir(path.dirname(dest));
      fs.copyFileSync(abs, dest);
      nMcp++;
    }
    ok(`Extracted ${nMcp} MCP file(s) → vrseclaw-kit/unity-mcp-pro/`);
  } else {
    warn(`Skipping MCP (source missing)`);
  }

  // ─── Extract: editor helpers ────────────────────────────────────────────
  // Top-level only — subdirectories under Assets/Editor/ are usually third-party
  // (e.g., Bakery lighting plugin) and should not ship as part of VRseBot.
  head('6. Extracting VRseBot editor helpers (top-level only)');
  const helperDst = path.join(REPO_ROOT, 'vrse-editor-helpers');
  const editorDir = path.join(UNITY_PROJECT, 'Assets', 'Editor');
  let nHelpers = 0, nSkipped = 0;
  if (fs.existsSync(editorDir)) {
    for (const ent of fs.readdirSync(editorDir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        nSkipped++;
        log(`  ${c.dim}↳ skipping subdir ${ent.name}/ (likely third-party)${c.reset}`);
        continue;
      }
      if (!ent.isFile()) continue;
      const name = ent.name;
      if (HELPER_EXCLUDE.has(name)) continue;
      const ext = path.extname(name).toLowerCase();
      const isHelper = ['.cs', '.py'].includes(ext) ||
                       (ext === '.meta' && /\.(cs|py)\.meta$/i.test(name));
      if (!isHelper) continue;

      const abs = path.join(editorDir, name);
      const dest = path.join(helperDst, name);
      ensureDir(path.dirname(dest));
      const isText = ['.cs', '.py', '.meta'].includes(ext);
      if (isText) {
        const raw = fs.readFileSync(abs, 'utf-8');
        fs.writeFileSync(dest, tokenize(raw, subs));
      } else {
        fs.copyFileSync(abs, dest);
      }
      nHelpers++;
    }
    ok(`Extracted ${nHelpers} editor helper(s) → vrseclaw-kit/vrse-editor-helpers/`);
    if (nSkipped > 0) log(`  ${c.dim}(${nSkipped} subdirectory/ies skipped — third-party tooling)${c.reset}`);
  } else {
    warn(`Skipping editor helpers (source missing): ${editorDir}`);
  }

  // ─── Templates ──────────────────────────────────────────────────────────
  head('7. Generating templates');
  const tmplDst = path.join(REPO_ROOT, 'templates');
  ensureDir(tmplDst);

  // env-local.template — write a canonical version
  const envContent = `VRSEBOT_CWD={{UNITY_PROJECT}}
UNITY_MCP_SERVER_PATH={{MCP_SERVER}}
NEXT_PUBLIC_WS_URL=ws://localhost:3001
INTERNAL_API_URL=http://localhost:3099
WS_PORT=3001
INTERNAL_API_PORT=3099
MAX_TURNS=300
CLAUDE_MODEL=claude-opus-4-7
`;
  fs.writeFileSync(path.join(tmplDst, 'env-local.template'), envContent);
  ok(`Wrote templates/env-local.template`);

  // console-CLAUDE.md.template — tokenized copy of CONSOLE_HOME/CLAUDE.md
  const consoleClaude = path.join(CONSOLE_HOME, 'CLAUDE.md');
  if (fs.existsSync(consoleClaude)) {
    const raw = fs.readFileSync(consoleClaude, 'utf-8');
    fs.writeFileSync(path.join(tmplDst, 'console-CLAUDE.md.template'), tokenize(raw, subs));
    ok(`Wrote templates/console-CLAUDE.md.template`);
  } else {
    warn(`No CLAUDE.md at ${consoleClaude}, skipping console-CLAUDE.md.template`);
  }

  // unity-CLAUDE.md.template — tokenized copy of UNITY_PROJECT/CLAUDE.md
  const unityClaude = path.join(UNITY_PROJECT, 'CLAUDE.md');
  if (fs.existsSync(unityClaude)) {
    const raw = fs.readFileSync(unityClaude, 'utf-8');
    fs.writeFileSync(path.join(tmplDst, 'unity-CLAUDE.md.template'), tokenize(raw, subs));
    ok(`Wrote templates/unity-CLAUDE.md.template`);
  } else {
    warn(`No CLAUDE.md at ${unityClaude}, skipping unity-CLAUDE.md.template`);
  }

  // ─── Summary ────────────────────────────────────────────────────────────
  head('Summary');
  ok(`Skills:            ${nSkills} files`);
  ok(`Console:           ${nConsole} files`);
  ok(`MCP Pro:           ${nMcp} files`);
  ok(`Editor helpers:    ${nHelpers} files`);
  log('');
  log(`${c.dim}Next steps:${c.reset}`);
  log(`  1. Review the contents of vrseclaw-kit/skills/ and confirm no absolute paths remain.`);
  log(`     Tip: grep -r "C:/Users/" skills/`);
  log(`  2. Test with: node setup.js  (point at a sandbox target dir!)`);
  log(`  3. git init && git add . && git commit -m "Initial extract"`);
  log('');
}

main().catch((err) => {
  console.error(`${c.red}\nextract-templates failed:${c.reset}`, err);
  process.exit(1);
});
