#!/usr/bin/env node
/**
 * VRseClaw Kit — installer
 *
 * Reads the templated artifacts from this distribution folder and installs them
 * onto the user's machine with their paths substituted in. Every overwritten
 * file gets a .pre-vrse-install.bak sibling so recovery is always possible.
 *
 * The MCP server + Unity plugin are NOT vendored and NOT cloned by this script.
 * They are independent AutoVRse-Enterprise repos that each teammate clones and
 * owns themselves (so they can edit + commit them in GitHub Desktop). This
 * installer only WIRES the kit to those existing clones:
 *   - the console spawns the server from  <server clone>/src/index.js
 *   - the Unity plugin is junctioned into  <unity>/Packages/anklebreaker-unity-mcp
 *     (a live link → edits in the clone show up in Unity immediately)
 *
 * Zero npm dependencies. Built-in `readline`, `fs`, `path`, `os`, `url`.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const DIST_ROOT = path.dirname(fileURLToPath(import.meta.url));

// ─── MCP source references (for instructions only — this script never clones) ──
// The two repos teammates clone + collaborate on. If a clone path is missing,
// the installer prints these so the teammate knows exactly what to clone.
const MCP_SERVER_REPO = 'https://github.com/AutoVRse-Enterprise/vrsebuildersdk-unity-mcp-server.git';
const MCP_PLUGIN_REPO = 'https://github.com/AutoVRse-Enterprise/VRseBuilderSDK-mcp-plugin.git';
const MCP_BRANCH      = 'features/bharathan';
// Dir name created inside Unity's Packages/ for the plugin (junction target name).
const PLUGIN_PACKAGE_DIR = 'anklebreaker-unity-mcp';

// ─── OpenRouter (optional dual-mode) ───────────────────────────────────────
// The console drives builds via the Claude Agent SDK, which reads
// ANTHROPIC_BASE_URL + ANTHROPIC_AUTH_TOKEN from the environment at runtime.
// OpenRouter exposes an Anthropic-compatible endpoint, so an opt-in teammate can
// route the whole pipeline through OpenRouter with NO console code change — we
// just write two extra lines + an OpenRouter model slug into .env.local. The
// default (Claude-direct) path leaves .env.local byte-identical to today.
// Override the default model at the prompt or via the OPENROUTER_MODEL env var.
const OPENROUTER_DEFAULT_MODEL = 'anthropic/claude-sonnet-4.5';
const OPENROUTER_BASE_URL      = 'https://openrouter.ai/api/v1';

// ─── Pretty-print helpers ──────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', cyan: '\x1b[36m',
};
const log   = (msg) => console.log(msg);
const info  = (msg) => console.log(`${c.cyan}${msg}${c.reset}`);
const ok    = (msg) => console.log(`${c.green}✓${c.reset} ${msg}`);
const warn  = (msg) => console.log(`${c.yellow}!${c.reset} ${msg}`);
const fail  = (msg) => { console.log(`${c.red}✗ ${msg}${c.reset}`); process.exit(1); };
const head  = (msg) => console.log(`\n${c.bold}${c.cyan}${msg}${c.reset}`);

// ─── Token substitution ───────────────────────────────────────────────────
function substitute(content, tokens) {
  let out = content;
  for (const [k, v] of Object.entries(tokens)) {
    // Forward-slash variant
    out = out.replaceAll(`{{${k}}}`, v.replace(/\\/g, '/'));
  }
  return out;
}

// ─── File ops with backup ─────────────────────────────────────────────────
function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function backupIfExists(p) {
  if (fs.existsSync(p)) {
    const bak = `${p}.pre-vrse-install.bak`;
    // Don't overwrite an existing backup — keep the oldest pristine version.
    if (!fs.existsSync(bak)) {
      fs.copyFileSync(p, bak);
      return bak;
    }
  }
  return null;
}

function writeWithBackup(destPath, content) {
  ensureDir(path.dirname(destPath));
  const bak = backupIfExists(destPath);
  fs.writeFileSync(destPath, content);
  return bak;
}

function copyWithBackup(srcPath, destPath) {
  ensureDir(path.dirname(destPath));
  const bak = backupIfExists(destPath);
  fs.copyFileSync(srcPath, destPath);
  return bak;
}

// Walk a directory recursively, returning [absSrc, relPath] tuples.
function walkFiles(root) {
  const out = [];
  function recur(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) recur(abs);
      else if (ent.isFile()) out.push([abs, path.relative(root, abs).replace(/\\/g, '/')]);
    }
  }
  recur(root);
  return out;
}

// Recursively copy a directory tree, skipping the given names. (Fallback only.)
function copyTree(src, dest, skipNames = new Set()) {
  let count = 0;
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(ent.name)) continue;
    const absSrc = path.join(src, ent.name);
    const absDest = path.join(dest, ent.name);
    if (ent.isDirectory()) {
      ensureDir(absDest);
      count += copyTree(absSrc, absDest, skipNames);
    } else if (ent.isFile()) {
      ensureDir(path.dirname(absDest));
      fs.copyFileSync(absSrc, absDest);
      count++;
    }
  }
  return count;
}

// Current git branch of a clone, or null if not a repo / git unavailable.
function gitBranch(dir) {
  try {
    const r = spawnSync('git', ['-C', dir, 'rev-parse', '--abbrev-ref', 'HEAD'],
      { stdio: 'pipe', shell: true, encoding: 'utf-8' });
    if (r.status === 0) return r.stdout.trim();
  } catch { /* ignore */ }
  return null;
}

/**
 * Link the plugin clone into the Unity project's Packages/ as a live junction.
 * Falls back to a recursive copy if the filesystem refuses symlinks/junctions.
 * Backs up any pre-existing real directory at dest. Returns { mode, files? }.
 */
function linkPluginIntoUnity(srcDir, destDir) {
  // Remove an existing link, or back up an existing real directory.
  let stat = null;
  try { stat = fs.lstatSync(destDir); } catch { /* not present */ }
  if (stat) {
    if (stat.isSymbolicLink()) {
      fs.unlinkSync(destDir);
    } else {
      const bak = `${destDir}.pre-vrse-install.bak`;
      if (!fs.existsSync(bak)) fs.renameSync(destDir, bak);
      else fs.rmSync(destDir, { recursive: true, force: true });
    }
  }
  ensureDir(path.dirname(destDir));
  try {
    // 'junction' is a Windows directory junction (no admin needed); on POSIX
    // Node falls back to a normal directory symlink.
    fs.symlinkSync(srcDir, destDir, 'junction');
    return { mode: 'junction' };
  } catch (err) {
    const files = copyTree(srcDir, destDir, new Set(['.git', '.github']));
    return { mode: 'copy', files, error: err };
  }
}

// ─── Interactive prompts ──────────────────────────────────────────────────
async function prompt(rl, label, defaultValue) {
  const suffix = defaultValue ? ` ${c.dim}[${defaultValue}]${c.reset}` : '';
  const answer = (await rl.question(`  ${label}${suffix}: `)).trim();
  return answer || defaultValue || '';
}

// ─── Main ─────────────────────────────────────────────────────────────────
async function main() {
  head('VRseClaw Kit — installer');
  log(`${c.dim}Distribution root: ${DIST_ROOT}${c.reset}`);

  const HOME = os.homedir();
  const defaultConsole = path.join(DIST_ROOT, 'console');

  // Non-interactive mode: if all required env vars present OR --yes flag, skip prompts.
  // CONSOLE_HOME falls back to a default; UNITY_PROJECT, MCP_SERVER_DIR and
  // MCP_PLUGIN_DIR are all required (paths to the teammate's own clones).
  const nonInteractive = process.argv.includes('--yes') || !!process.env.UNITY_PROJECT;

  let CONSOLE_HOME, UNITY_PROJECT, MCP_SERVER_DIR, MCP_PLUGIN_DIR;
  let useOpenRouter = false, OPENROUTER_KEY = '', OPENROUTER_MODEL = OPENROUTER_DEFAULT_MODEL;

  if (nonInteractive) {
    head('1. Configure paths (from env vars, non-interactive)');
    CONSOLE_HOME   = path.resolve(process.env.CONSOLE_HOME    || defaultConsole);
    UNITY_PROJECT  = path.resolve(process.env.UNITY_PROJECT   || '');
    MCP_SERVER_DIR = path.resolve(process.env.MCP_SERVER_DIR  || '');
    MCP_PLUGIN_DIR = path.resolve(process.env.MCP_PLUGIN_DIR  || '');
    log(`  CONSOLE_HOME   = ${CONSOLE_HOME}`);
    log(`  UNITY_PROJECT  = ${UNITY_PROJECT}`);
    log(`  MCP_SERVER_DIR = ${MCP_SERVER_DIR}`);
    log(`  MCP_PLUGIN_DIR = ${MCP_PLUGIN_DIR}`);
    // Opt into OpenRouter non-interactively by setting OPENROUTER_KEY (presence = on).
    OPENROUTER_KEY   = (process.env.OPENROUTER_KEY || '').trim();
    useOpenRouter    = !!OPENROUTER_KEY;
    OPENROUTER_MODEL = (process.env.OPENROUTER_MODEL || OPENROUTER_DEFAULT_MODEL).trim();
    if (useOpenRouter) log(`  OpenRouter     = ON (model ${OPENROUTER_MODEL}, key ****${OPENROUTER_KEY.slice(-4)})`);
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    head('1. Configure paths');
    log(`  ${c.dim}Clone these two repos first (e.g. in GitHub Desktop), checkout ${MCP_BRANCH},${c.reset}`);
    log(`  ${c.dim}then point the installer at your local clones:${c.reset}`);
    log(`  ${c.dim}  ${MCP_SERVER_REPO}${c.reset}`);
    log(`  ${c.dim}  ${MCP_PLUGIN_REPO}${c.reset}`);
    CONSOLE_HOME   = path.resolve(await prompt(rl, 'Where should the console be installed?', defaultConsole));
    UNITY_PROJECT  = path.resolve(await prompt(rl, 'Path to your Unity project (required)', ''));
    MCP_SERVER_DIR = path.resolve(await prompt(rl, 'Path to your vrsebuildersdk-unity-mcp-server clone (required)', ''));
    MCP_PLUGIN_DIR = path.resolve(await prompt(rl, 'Path to your VRseBuilderSDK-mcp-plugin clone (required)', ''));
    // Optional: route builds through OpenRouter instead of Claude-direct.
    const orAns = (await prompt(rl, 'Use OpenRouter instead of Claude-direct? (y/N)', 'N')).toLowerCase();
    useOpenRouter = orAns === 'y' || orAns === 'yes';
    if (useOpenRouter) {
      OPENROUTER_KEY   = await prompt(rl, 'OpenRouter API key (sk-or-...)', '');
      OPENROUTER_MODEL = await prompt(rl, 'OpenRouter model slug', OPENROUTER_DEFAULT_MODEL);
      if (!OPENROUTER_KEY) {
        // Fat-fingered "y" with no key → fall back to Claude-direct (no .env.local change).
        useOpenRouter = false;
        warn('No OpenRouter key entered — falling back to Claude-direct (.env.local unchanged).');
      }
    }
    rl.close();
  }

  // Derived: the MCP server's entry point inside the teammate's clone.
  const MCP_SERVER = path.join(MCP_SERVER_DIR, 'src', 'index.js');

  // ─── Prerequisite checks ────────────────────────────────────────────────
  head('2. Prerequisite check');

  if (!UNITY_PROJECT) {
    fail('No Unity project path given. Aborting.');
  }
  const assets = path.join(UNITY_PROJECT, 'Assets');
  if (!fs.existsSync(assets)) {
    fail(`Unity project missing Assets/ folder: ${assets}\n   Did you give the right path?`);
  }
  ok(`Unity project found: ${UNITY_PROJECT}`);

  const sdkPath = path.join(UNITY_PROJECT, 'Assets', 'VRseBuilder', '_Core');
  if (!fs.existsSync(sdkPath)) {
    fail(`VRseBuilder SDK not found at: ${sdkPath}\n   Install VRseBuilder into the Unity project first (see README → Prerequisites).`);
  }
  ok(`VRseBuilder SDK present: ${sdkPath}`);

  // MCP server clone must exist and contain src/index.js.
  if (!MCP_SERVER_DIR || !fs.existsSync(MCP_SERVER)) {
    fail(
      `MCP server clone not found (looked for ${MCP_SERVER}).\n` +
      `   Clone it yourself, then re-run and point MCP_SERVER_DIR at it:\n` +
      `     git clone ${MCP_SERVER_REPO}\n` +
      `     cd vrsebuildersdk-unity-mcp-server && git checkout ${MCP_BRANCH}`
    );
  }
  ok(`MCP server clone: ${MCP_SERVER_DIR}`);

  // MCP plugin clone must exist and look like a UPM package (package.json at root).
  if (!MCP_PLUGIN_DIR || !fs.existsSync(path.join(MCP_PLUGIN_DIR, 'package.json'))) {
    fail(
      `MCP plugin clone not found (looked for ${path.join(MCP_PLUGIN_DIR || '<unset>', 'package.json')}).\n` +
      `   Clone it yourself, then re-run and point MCP_PLUGIN_DIR at it:\n` +
      `     git clone ${MCP_PLUGIN_REPO}\n` +
      `     cd VRseBuilderSDK-mcp-plugin && git checkout ${MCP_BRANCH}`
    );
  }
  ok(`MCP plugin clone: ${MCP_PLUGIN_DIR}`);

  // Soft branch check — warn (don't fail) if a clone isn't on the expected branch.
  for (const [label, dir] of [['server', MCP_SERVER_DIR], ['plugin', MCP_PLUGIN_DIR]]) {
    const br = gitBranch(dir);
    if (br && br !== MCP_BRANCH) {
      warn(`MCP ${label} clone is on branch "${br}", not "${MCP_BRANCH}". Switch it if that's unintended.`);
    }
  }

  // ─── Build the token map ────────────────────────────────────────────────
  // SKILLS_HOME defaults to ~/.claude/skills/ (canonical Claude Code skills location).
  // Override via env var for testing — DO NOT set this in production unless you know
  // exactly what you're doing; Claude Code looks for skills in ~/.claude/skills/ only.
  const SKILLS_HOME = path.resolve(process.env.SKILLS_HOME || path.join(HOME, '.claude', 'skills'));
  const tokens = {
    USER_HOME:      HOME.replace(/\\/g, '/'),
    SKILLS_HOME:    SKILLS_HOME.replace(/\\/g, '/'),
    CONSOLE_HOME:   CONSOLE_HOME.replace(/\\/g, '/'),
    UNITY_PROJECT:  UNITY_PROJECT.replace(/\\/g, '/'),
    MCP_SERVER:     MCP_SERVER.replace(/\\/g, '/'),
  };

  head('3. Token map');
  for (const [k, v] of Object.entries(tokens)) {
    log(`  ${c.dim}{{${k}}}${c.reset} → ${v}`);
  }

  // ─── Counters ──────────────────────────────────────────────────────────
  let skillsInstalled = 0, helpersInstalled = 0, templates = 0, backups = 0;

  // ─── Install skills ────────────────────────────────────────────────────
  head('4. Installing skills');
  const skillSrc = path.join(DIST_ROOT, 'skills');
  if (fs.existsSync(skillSrc)) {
    for (const [src, rel] of walkFiles(skillSrc)) {
      const dest = path.join(SKILLS_HOME, rel);
      const raw = fs.readFileSync(src, 'utf-8');
      const rendered = substitute(raw, tokens);
      const bak = writeWithBackup(dest, rendered);
      if (bak) backups++;
      skillsInstalled++;
    }
    ok(`Installed ${skillsInstalled} skill file(s) to ${SKILLS_HOME}`);
  } else {
    warn(`skills/ folder is empty — run tools/extract-templates.js first to populate it.`);
  }

  // ─── Install console (only if not installing in place) ─────────────────
  head('5. Installing console');
  const consoleSrc = path.join(DIST_ROOT, 'console');
  const consoleInPlace = path.resolve(consoleSrc) === path.resolve(CONSOLE_HOME);
  if (consoleInPlace) {
    log(`  Using console in place at ${CONSOLE_HOME} (no copy needed).`);
  } else if (fs.existsSync(consoleSrc)) {
    let consoleFiles = 0;
    for (const [src, rel] of walkFiles(consoleSrc)) {
      // Skip regenerable files
      if (rel.startsWith('node_modules/') || rel.startsWith('.next/') ||
          rel.startsWith('data/') || rel === '.env.local' ||
          rel.startsWith('build-log-') || rel === 'tsconfig.tsbuildinfo') continue;
      const dest = path.join(CONSOLE_HOME, rel);
      ensureDir(path.dirname(dest));
      fs.copyFileSync(src, dest);
      consoleFiles++;
    }
    ok(`Copied ${consoleFiles} console file(s) to ${CONSOLE_HOME}`);
  } else {
    warn(`console/ folder is empty — run tools/extract-templates.js first to populate it.`);
  }

  // ─── Render templates ──────────────────────────────────────────────────
  head('6. Rendering templates');
  const tmplPairs = [
    ['env-local.template',                  path.join(CONSOLE_HOME, '.env.local')],
    ['console-CLAUDE.md.template',          path.join(CONSOLE_HOME, 'CLAUDE.md')],
    ['unity-CLAUDE.md.template',            path.join(UNITY_PROJECT, 'CLAUDE.md')],
    ['mcp.json.template',                   path.join(UNITY_PROJECT, '.mcp.json')],
    ['unity-settings.local.json.template',  path.join(UNITY_PROJECT, '.claude', 'settings.local.json')],
  ];
  for (const [srcName, destPath] of tmplPairs) {
    const src = path.join(DIST_ROOT, 'templates', srcName);
    if (!fs.existsSync(src)) {
      warn(`Template missing: templates/${srcName} — skipping ${destPath}`);
      continue;
    }
    const raw = fs.readFileSync(src, 'utf-8');
    let rendered = substitute(raw, tokens);
    // OpenRouter opt-in: redirect ONLY .env.local at render time. The key is
    // interpolated straight into this string and is NEVER added to `tokens`, so
    // it cannot leak into other templates or the Token-map debug print above.
    if (srcName === 'env-local.template' && useOpenRouter && OPENROUTER_KEY) {
      rendered = rendered.replace(/^CLAUDE_MODEL=.*$/m, `CLAUDE_MODEL=${OPENROUTER_MODEL}`);
      rendered = rendered.trimEnd()
        + `\nANTHROPIC_BASE_URL=${OPENROUTER_BASE_URL}`
        + `\nANTHROPIC_AUTH_TOKEN=${OPENROUTER_KEY}\n`;
    }
    const bak = writeWithBackup(destPath, rendered);
    if (bak) backups++;
    templates++;
    ok(`Rendered ${srcName} → ${destPath}`);
  }

  // ─── Install MCP server dependencies (in the teammate's clone) ──────────
  head('7. Installing MCP server dependencies');
  let mcpDepsInstalled = false;
  if (fs.existsSync(path.join(MCP_SERVER_DIR, 'package.json'))) {
    log(`  Running npm install in ${MCP_SERVER_DIR} ...`);
    const result = spawnSync('npm', ['install', '--silent', '--no-audit', '--no-fund'], {
      cwd: MCP_SERVER_DIR,
      stdio: 'inherit',
      shell: true,
    });
    if (result.status === 0) {
      ok('MCP server dependencies installed');
      mcpDepsInstalled = true;
    } else {
      warn(`npm install failed in ${MCP_SERVER_DIR} (exit code ${result.status}).`);
      warn(`The MCP server WILL NOT WORK until you run this manually:`);
      warn(`  cd "${MCP_SERVER_DIR}" && npm install`);
    }
  } else {
    warn(`No package.json in ${MCP_SERVER_DIR} — skipping npm install.`);
  }

  // ─── Link Unity MCP plugin (live junction → the teammate's clone) ───────
  head('8. Linking Unity MCP plugin');
  const pluginDest = path.join(UNITY_PROJECT, 'Packages', PLUGIN_PACKAGE_DIR);
  let pluginMode = 'none';
  try {
    const res = linkPluginIntoUnity(MCP_PLUGIN_DIR, pluginDest);
    pluginMode = res.mode;
    if (res.mode === 'junction') {
      ok(`Junctioned ${pluginDest} → ${MCP_PLUGIN_DIR} (edits in your clone are live in Unity)`);
    } else {
      warn(`Symlink not permitted — copied ${res.files} plugin file(s) into ${pluginDest} instead.`);
      warn(`Edits to your plugin clone won't reach Unity until you re-run setup.js.`);
    }
  } catch (err) {
    warn(`Failed to link/copy the Unity plugin: ${err.message}`);
  }

  // ─── Install VRseBot editor helpers ────────────────────────────────────
  head('9. Installing VRseBot editor helpers');
  const helpersSrc = path.join(DIST_ROOT, 'vrse-editor-helpers');
  if (fs.existsSync(helpersSrc)) {
    for (const [src, rel] of walkFiles(helpersSrc)) {
      const dest = path.join(UNITY_PROJECT, 'Assets', 'Editor', rel);
      const raw = fs.readFileSync(src);
      // Helpers MAY contain tokens — try substitution if file is text-ish
      const ext = path.extname(rel).toLowerCase();
      const isText = ['.cs', '.py', '.json', '.txt', '.md', '.meta'].includes(ext);
      if (isText) {
        const rendered = substitute(raw.toString('utf-8'), tokens);
        const bak = writeWithBackup(dest, rendered);
        if (bak) backups++;
      } else {
        const bak = copyWithBackup(src, dest);
        if (bak) backups++;
      }
      helpersInstalled++;
    }
    ok(`Installed ${helpersInstalled} editor helper(s) to ${UNITY_PROJECT}/Assets/Editor/`);
  } else {
    warn(`vrse-editor-helpers/ folder is empty — run tools/extract-templates.js first.`);
  }

  // ─── Summary ───────────────────────────────────────────────────────────
  head('Summary');
  ok(`${skillsInstalled} skill file(s) installed`);
  ok(`${helpersInstalled} editor helper(s) installed`);
  ok(`MCP server: wired to ${MCP_SERVER_DIR} (${mcpDepsInstalled ? 'deps installed' : 'deps SKIPPED — install manually'})`);
  ok(`MCP plugin: ${pluginMode === 'junction' ? 'junctioned (live)' : pluginMode === 'copy' ? 'copied (snapshot)' : 'NOT linked'} → Packages/${PLUGIN_PACKAGE_DIR}`);
  ok(`${templates} template(s) rendered`);
  if (useOpenRouter) ok(`OpenRouter mode: .env.local points the SDK at ${OPENROUTER_BASE_URL} (model ${OPENROUTER_MODEL})`);
  ok(`${backups} file(s) backed up (.pre-vrse-install.bak)`);

  // ─── Run verify.js ─────────────────────────────────────────────────────
  head('10. Running verify.js');
  try {
    const verify = await import('./verify.js');
    const result = await verify.runVerify({ SKILLS_HOME, CONSOLE_HOME, UNITY_PROJECT });
    if (result.errors > 0) {
      warn(`Verification reported ${result.errors} error(s) and ${result.warnings} warning(s).`);
      warn(`Review the output above and re-run setup.js if needed.`);
    } else {
      ok(`Verification passed (0 errors, ${result.warnings} warning(s))`);
    }
  } catch (err) {
    warn(`verify.js failed to run: ${err.message}`);
  }

  // ─── Next steps ────────────────────────────────────────────────────────
  head('Next steps');
  log(`  1. cd "${CONSOLE_HOME}"`);
  log(`  2. npm install   (installs the console's dependencies)`);
  log(`  3. Open Unity on ${UNITY_PROJECT} and wait for the plugin + editor helpers to compile.`);
  log(`     Look for the AnkleBreaker.UnityMCP init line in the Unity Console.`);
  log(`     Confirm the menu "VRseBatch → Run Batch Tasks" exists (proves editor helpers compiled).`);
  log(`  4. npm run dev`);
  log(`  5. Browse to http://localhost:3000`);
  log(`  6. Start any build → the console spawns the MCP server (mcp__vrsebuilder__*) from your clone.`);
  if (!mcpDepsInstalled) {
    log('');
    warn(`MCP server deps were NOT installed automatically. The console will fail to connect`);
    warn(`to Unity until you run: cd "${MCP_SERVER_DIR}" && npm install`);
  }
  log('');
}

main().catch((err) => {
  console.error(`${c.red}\nInstaller failed:${c.reset}`, err);
  process.exit(1);
});
