#!/usr/bin/env node
/**
 * VRseClaw Kit — post-install verification
 *
 * Walks the installed skill folder and:
 *  1. Reports any remaining {{TOKEN}} placeholders (template gap).
 *  2. Reports any path-shaped strings (C:/..., /Users/...) that don't exist on disk.
 *
 * Can be invoked directly (`node verify.js`) or imported by setup.js.
 *
 * Exit codes:
 *   0 — zero errors (warnings OK)
 *   1 — one or more errors
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const c = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', cyan: '\x1b[36m',
};

// Path-shape regex — matches Windows drive paths and POSIX-style absolute paths.
// Captures things like `C:/foo/bar`, `D:\\foo\\bar`, `/Users/john/foo`, etc.
const PATH_RE = /(?:[A-Za-z]:[\\/][\w\-. \\/]+|\/(?:Users|home)\/[\w\-. /]+)/g;

// Only these tokens are PATH tokens managed by setup.js. Any other {{X}} in a
// skill file is a content placeholder (e.g. {{MOMENT_NAME}}, {{SLOT}}) used by
// the agent for template authoring — those are intentional and must not be flagged.
const PATH_TOKEN_RE = /\{\{(SKILLS_HOME|UNITY_PROJECT|CONSOLE_HOME|MCP_SERVER|USER_HOME)\}\}/g;

// Files where path-shaped strings are command snippets / examples, not load-bearing
// references that need to resolve on disk. Skip path-existence warnings for these.
const SKIP_PATH_CHECK_NAMES = new Set([
  'settings.local.json',  // bash command allow-list with snippets from past sessions
  'history.jsonl',
]);

function walkFiles(root) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  function recur(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) recur(abs);
      else if (ent.isFile()) out.push(abs);
    }
  }
  recur(root);
  return out;
}

export async function runVerify(opts = {}) {
  const SKILLS_HOME = opts.SKILLS_HOME || path.join(os.homedir(), '.claude', 'skills');
  const errors = [];
  const warnings = [];

  console.log(`\n${c.bold}Verifying ${SKILLS_HOME}${c.reset}`);

  const files = walkFiles(SKILLS_HOME).filter((f) => /\.(md|yaml|yml|json)$/i.test(f));
  if (files.length === 0) {
    console.log(`${c.yellow}!${c.reset} No skill files found at ${SKILLS_HOME}`);
    return { errors: 0, warnings: 1 };
  }

  for (const file of files) {
    let content;
    try { content = fs.readFileSync(file, 'utf-8'); } catch { continue; }

    const basename = path.basename(file);
    const isSkippableForPaths = SKIP_PATH_CHECK_NAMES.has(basename);

    // 1. Unresolved PATH tokens — content placeholders like {{MOMENT_NAME}} are
    //    intentional template slots used by the agent and are not flagged.
    const tokenMatches = content.match(PATH_TOKEN_RE);
    if (tokenMatches) {
      const unique = [...new Set(tokenMatches)];
      errors.push({ file, msg: `Unresolved path token(s): ${unique.join(', ')}` });
    }

    // 2. Path-shaped strings that don't exist (warnings, not errors)
    if (!isSkippableForPaths) {
      const pathMatches = content.match(PATH_RE);
      if (pathMatches) {
        const unique = [...new Set(pathMatches)];
        for (const p of unique) {
          // Skip obviously-non-existent example paths
          if (/Users\/(you|<.+>|john|jane|user)\b/i.test(p)) continue;
          if (/<[^>]+>/.test(p)) continue;
          // Try fs.existsSync; tolerate trailing punctuation
          const cleaned = p.replace(/[.,;:)"'\]]+$/, '');
          if (!fs.existsSync(cleaned)) {
            warnings.push({ file, msg: `Path not found on disk: ${cleaned}` });
          }
        }
      }
    }
  }

  // Output
  if (errors.length === 0 && warnings.length === 0) {
    console.log(`${c.green}✓${c.reset} ${files.length} file(s) verified, 0 errors, 0 warnings\n`);
    return { errors: 0, warnings: 0 };
  }

  if (errors.length > 0) {
    console.log(`\n${c.red}${c.bold}Errors:${c.reset}`);
    for (const { file, msg } of errors) {
      console.log(`  ${c.red}✗${c.reset} ${path.relative(SKILLS_HOME, file)}\n      ${msg}`);
    }
  }
  if (warnings.length > 0) {
    console.log(`\n${c.yellow}${c.bold}Warnings:${c.reset}`);
    for (const { file, msg } of warnings) {
      console.log(`  ${c.yellow}!${c.reset} ${path.relative(SKILLS_HOME, file)}\n      ${msg}`);
    }
  }
  console.log(`\nSummary: ${c.red}${errors.length} error(s)${c.reset}, ${c.yellow}${warnings.length} warning(s)${c.reset}\n`);

  return { errors: errors.length, warnings: warnings.length };
}

// Direct-invocation entry point
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  runVerify().then((r) => process.exit(r.errors > 0 ? 1 : 0));
}
