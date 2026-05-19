import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import type { StoryboardMeta } from '@/lib/types';

export async function GET() {
  const dir = path.join(
    process.env.VRSEBOT_CWD ?? '',
    'Assets',
    'Storyboards'
  );

  try {
    if (!fs.existsSync(dir)) {
      return NextResponse.json([] as StoryboardMeta[]);
    }

    const allowed = new Set(['.md', '.yaml', '.yml']);
    const files = fs.readdirSync(dir).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return allowed.has(ext) && !f.endsWith('.meta');
    });

    const storyboards: StoryboardMeta[] = files
      .map((filename) => {
        const full = path.join(dir, filename);
        const stat = fs.statSync(full);
        const ext = path.extname(filename).replace('.', '').toLowerCase();
        const name = filename.slice(0, filename.length - path.extname(filename).length);

        let preview = '';
        try {
          const content = fs.readFileSync(full, 'utf-8');
          preview = content.slice(0, 200).trim();
        } catch {
          preview = '';
        }

        return {
          name,
          filename,
          ext,
          sizeBytes: stat.size,
          modified: stat.mtime.toISOString(),
          preview,
        };
      })
      .sort((a, b) => b.modified.localeCompare(a.modified)); // newest first

    return NextResponse.json(storyboards);
  } catch (err) {
    console.error('[/api/storyboards]', err);
    return NextResponse.json([] as StoryboardMeta[]);
  }
}
