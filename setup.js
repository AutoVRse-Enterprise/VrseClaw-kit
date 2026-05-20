#!/usr/bin/env node
/**
 * VRseClaw Kit — installer
 *
 * Reads the templated artifacts from this distribution folder and installs them
 * onto the user's machine with their paths substituted in. Every overwritten
 * file gets a .pre-vrse-install.bak sibling so recovery is always possible.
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
  const defaultMcp = path.join(DIST_ROOT, 'unity-mcp-pro', 'server', 'build', 'index.js');

  // Non-interactive mode: if all required env vars present OR --yes flag, skip prompts.
  // CONSOLE_HOME and MCP_SERVER fall back to defaults; UNITY_PROJECT is required.
  const nonInteractive = process.argv.includes('--yes') || !!process.env.UNITY_PROJECT;

  let CONSOLE_HOME, UNITY_PROJECT, MCP_SERVER;

  if (nonInteractive) {
    head('1. Configure paths (from env vars, non-interactive)');
    CONSOLE_HOME  = path.resolve(process.env.CONSOLE_HOME  || defaultConsole);
    UNITY_PROJECT = path.resolve(process.env.UNITY_PROJECT || '');
    MCP_SERVER    = path.resolve(process.env.MCP_SERVER    || defaultMcp);
    log(`  CONSOLE_HOME  = ${CONSOLE_HOME}`);
    log(`  UNITY_PROJECT = ${UNITY_PROJECT}`);
    log(`  MCP_SERVER    = ${MCP_SERVER}`);
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    head('1. Configure paths');
    CONSOLE_HOME  = path.resolve(await prompt(rl, 'Where should the console be installed?', defaultConsole));
    UNITY_PROJECT = path.resolve(await prompt(rl, 'Path to your Unity project (required)', ''));
    MCP_SERVER    = path.resolve(await prompt(rl, 'Path to Unity MCP server build/index.js', defaultMcp));
    rl.close();
  }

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

  if (!fs.existsSync(MCP_SERVER)) {
    warn(`Unity MCP server not found at: ${MCP_SERVER}`);
    warn(`The console will still install, but builds will fail until the MCP path is correct.`);
  } else {
    ok(`Unity MCP server present: ${MCP_SERVER}`);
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
  let skillsInstalled = 0, helpersInstalled = 0, mcpFiles = 0, templates = 0, backups = 0;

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
    ['env-local.template',          path.join(CONSOLE_HOME, '.env.local')],
    ['console-CLAUDE.md.template',  path.join(CONSOLE_HOME, 'CLAUDE.md')],
    ['unity-CLAUDE.md.template',    path.join(UNITY_PROJECT, 'CLAUDE.md')],
  ];
  for (const [srcName, destPath] of tmplPairs) {
    const src = path.join(DIST_ROOT, 'templates', srcName);
    if (!fs.existsSync(src)) {
      warn(`Template missing: templates/${srcName} — skipping ${destPath}`);
      continue;
    }
    const raw = fs.readFileSync(src, 'utf-8');
    const rendered = substitute(raw, tokens);
    const bak = writeWithBackup(destPath, rendered);
    if (bak) backups++;
    templates++;
    ok(`Rendered ${srcName} → ${destPath}`);
  }

  // ─── Install Unity MCP plugin ──────────────────────────────────────────
  head('7. Installing Unity MCP plugin');
  const pluginSrc = path.join(DIST_ROOT, 'unity-mcp-pro', 'plugin');
  if (fs.existsSync(pluginSrc)) {
    for (const [src, rel] of walkFiles(pluginSrc)) {
      const dest = path.join(UNITY_PROJECT, 'Assets', 'plugin', rel);
      const bak = copyWithBackup(src, dest);
      if (bak) backups++;
      mcpFiles++;
    }
    ok(`Installed ${mcpFiles} MCP plugin file(s) to ${UNITY_PROJECT}/Assets/plugin/`);
  } else {
    warn(`unity-mcp-pro/plugin/ folder is empty — run tools/extract-templates.js first.`);
  }

  // ─── Install MCP server dependencies ───────────────────────────────────
  // The MCP server is shipped pre-built (build/index.js) but its node_modules
  // are gitignored — they MUST be installed locally before the console can
  // spawn the server. Skipping this is the #1 cause of "Waiting for MCP server".
  head('8. Installing MCP server dependencies');
  const mcpServerDir = path.join(DIST_ROOT, 'unity-mcp-pro', 'server');
  const mcpServerPkg = path.join(mcpServerDir, 'package.json');
  let mcpDepsInstalled = false;
  if (fs.existsSync(mcpServerPkg)) {
    log(`  Running npm install in ${mcpServerDir} ...`);
    log(`  (this is a one-time step — installs @modelcontextprotocol/sdk + ws)`);
    const result = spawnSync('npm', ['install', '--silent', '--no-audit', '--no-fund'], {
      cwd: mcpServerDir,
      stdio: 'inherit',
      shell: true,
    });
    if (result.status === 0) {
      ok('MCP server dependencies installed');
      mcpDepsInstalled = true;
    } else {
      warn(`npm install failed in ${mcpServerDir} (exit code ${result.status}).`);
      warn(`The MCP server WILL NOT WORK until you run this manually:`);
      warn(`  cd "${mcpServerDir}" && npm install`);
    }
  } else {
    warn(`unity-mcp-pro/server/package.json not found — MCP server not bundled.`);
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
  ok(`${mcpFiles} MCP plugin file(s) installed`);
  ok(`${mcpDepsInstalled ? 'MCP server dependencies installed' : 'MCP server dependencies SKIPPED (install manually)'}`);
  ok(`${templates} template(s) rendered`);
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
  log(`     Look for "[MCP] Unity MCP Pro plugin initialized" in the Unity Console.`);
  log(`     Open Window → Unity MCP Pro — status should be "Waiting for MCP server..." (yellow).`);
  log(`     Confirm the menu "VRseBatch → Run Batch Tasks" exists (proves editor helpers compiled).`);
  log(`  4. npm run dev`);
  log(`  5. Browse to http://localhost:3000`);
  log(`  6. Start any build → within 3 seconds the Unity MCP Pro window flips to "Connected".`);
  if (!mcpDepsInstalled) {
    log('');
    warn(`MCP server deps were NOT installed automatically. The console will fail to connect`);
    warn(`to Unity until you run: cd "${mcpServerDir}" && npm install`);
  }
  log('');
}

main().catch((err) => {
  console.error(`${c.red}\nInstaller failed:${c.reset}`, err);
  process.exit(1);
});
