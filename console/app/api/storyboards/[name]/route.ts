import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const { name } = await params;
  const dir = path.join(
    process.env.VRSEBOT_CWD ?? '',
    'Assets',
    'Storyboards'
  );

  // Try each extension
  const extensions = ['.md', '.yaml', '.yml'];
  for (const ext of extensions) {
    const candidate = path.join(dir, name + ext);
    if (fs.existsSync(candidate)) {
      try {
        const content = fs.readFileSync(candidate, 'utf-8');
        return NextResponse.json({ content, filename: name + ext });
      } catch {
        return NextResponse.json({ error: 'Failed to read file' }, { status: 500 });
      }
    }
  }

  // Also try the name as-is (if extension was already included)
  const asIs = path.join(dir, name);
  if (fs.existsSync(asIs)) {
    try {
      const content = fs.readFileSync(asIs, 'utf-8');
      return NextResponse.json({ content, filename: name });
    } catch {
      return NextResponse.json({ error: 'Failed to read file' }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
