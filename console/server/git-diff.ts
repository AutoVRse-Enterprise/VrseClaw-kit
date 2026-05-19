import { spawnSync } from 'child_process';
import * as path from 'path';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FileSummary {
  file: string;        // relative path
  status: 'M' | 'A' | 'D' | 'R' | '?'; // Modified/Added/Deleted/Renamed/Untracked
  additions: number;
  deletions: number;
}

export interface FilePatch {
  file: string;
  status: FileSummary['status'];
  patch: string;       // raw unified diff for this file (empty for untracked new files)
  newContent?: string; // full content for untracked new files (capped at 100 KB)
}

export interface DiffOutput {
  summary: FileSummary[];
  patches: FilePatch[];
  isGitRepo: boolean;
  error?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function run(cmd: string, args: string[], cwd: string): { stdout: string; ok: boolean } {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf-8',
    timeout: 15_000,
    maxBuffer: 10 * 1024 * 1024, // 10 MB
  });
  return {
    stdout: (result.stdout ?? '') as string,
    ok: result.status === 0,
  };
}

function parseNumstat(line: string): { additions: number; deletions: number } {
  const parts = line.split('\t');
  return {
    additions: parseInt(parts[0] ?? '0', 10) || 0,
    deletions: parseInt(parts[1] ?? '0', 10) || 0,
  };
}

// ─── Main capture function ────────────────────────────────────────────────────

/**
 * Capture git diff state after a build.
 * Returns a structured diff of all changes in `cwd` relative to HEAD.
 */
export function captureGitDiff(cwd: string): DiffOutput {
  // Check if this is a git repo
  const isGit = run('git', ['rev-parse', '--is-inside-work-tree'], cwd);
  if (!isGit.ok) {
    return { summary: [], patches: [], isGitRepo: false, error: 'Not a git repository' };
  }

  // --- Tracked modified/deleted files ---
  const statusResult = run('git', ['status', '--porcelain', '-u'], cwd);
  if (!statusResult.ok) {
    return { summary: [], patches: [], isGitRepo: true, error: 'git status failed' };
  }

  const statusLines = statusResult.stdout.split('\n').filter(Boolean);
  const trackedFiles: string[] = [];
  const untrackedFiles: string[] = [];

  for (const line of statusLines) {
    const xy = line.slice(0, 2);
    const filePart = line.slice(3).trim();
    // Handle renames: "R  old -> new"
    const file = filePart.includes(' -> ') ? filePart.split(' -> ')[1] : filePart;

    if (xy.trim() === '?') {
      // Untracked new file
      const ext = path.extname(file).toLowerCase();
      const TEXT_EXTS = new Set(['.json', '.cs', '.md', '.yaml', '.yml', '.txt', '.js', '.ts']);
      if (TEXT_EXTS.has(ext)) {
        untrackedFiles.push(file);
      }
    } else {
      trackedFiles.push(file);
    }
  }

  // --- Numstat for tracked files (line counts) ---
  const numstatResult = run('git', ['diff', 'HEAD', '--numstat'], cwd);
  const numstatMap = new Map<string, { additions: number; deletions: number }>();
  for (const line of numstatResult.stdout.split('\n').filter(Boolean)) {
    const parts = line.split('\t');
    if (parts.length >= 3) {
      const file = parts[2];
      numstatMap.set(file, parseNumstat(line));
    }
  }

  // --- Full unified diff for tracked files ---
  const diffResult = run('git', ['diff', 'HEAD', '--'], cwd);
  const rawDiff = diffResult.stdout;

  // Split the unified diff into per-file patches
  const filePatches = new Map<string, string>();
  const diffSections = rawDiff.split(/(?=^diff --git )/m);
  for (const section of diffSections) {
    if (!section.trim()) continue;
    const match = section.match(/^diff --git a\/.+ b\/(.+)$/m);
    if (match) {
      filePatches.set(match[1].trim(), section);
    }
  }

  // --- Assemble summary ---
  const summary: FileSummary[] = [];
  const patches: FilePatch[] = [];

  for (const line of statusLines) {
    const xy = line.slice(0, 2);
    const filePart = line.slice(3).trim();
    const file = filePart.includes(' -> ') ? filePart.split(' -> ')[1] : filePart;

    if (xy.trim() === '?') continue; // handled separately below

    let status: FileSummary['status'] = 'M';
    if (xy.includes('A')) status = 'A';
    else if (xy.includes('D')) status = 'D';
    else if (xy.includes('R')) status = 'R';

    const nums = numstatMap.get(file) ?? { additions: 0, deletions: 0 };
    const patch = filePatches.get(file) ?? '';

    summary.push({ file, status, ...nums });
    patches.push({ file, status, patch });
  }

  // --- Untracked new files ---
  for (const file of untrackedFiles) {
    const absPath = path.join(cwd, file);
    let newContent: string | undefined;
    try {
      const fs = require('fs') as typeof import('fs');
      const stat = fs.statSync(absPath);
      if (stat.size < 100_000) {
        newContent = fs.readFileSync(absPath, 'utf-8');
      }
    } catch { /* ignore */ }

    const lines = newContent?.split('\n').length ?? 0;
    summary.push({ file, status: '?', additions: lines, deletions: 0 });
    patches.push({ file, status: '?', patch: '', newContent });
  }

  // Sort: modified first, then added, then deleted, then untracked
  const ORDER: Record<FileSummary['status'], number> = { M: 0, A: 1, R: 1, D: 2, '?': 3 };
  summary.sort((a, b) => (ORDER[a.status] ?? 4) - (ORDER[b.status] ?? 4));
  patches.sort((a, b) => (ORDER[a.status] ?? 4) - (ORDER[b.status] ?? 4));

  return { summary, patches, isGitRepo: true };
}
