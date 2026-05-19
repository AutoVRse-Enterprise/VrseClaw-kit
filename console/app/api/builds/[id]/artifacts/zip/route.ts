import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';
const VRSEBOT_CWD  = process.env.VRSEBOT_CWD ?? '';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;

  if (!id) {
    return NextResponse.json({ error: 'Build ID required' }, { status: 400 });
  }

  // Fetch build record to get artifact_paths + storyboard name
  let artifactPaths: string[] = [];
  let storyboardName = 'build';
  try {
    const upstream = await fetch(`${INTERNAL_API}/builds/${encodeURIComponent(id)}`);
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Build not found' }, { status: 404 });
    }
    const build = await upstream.json() as {
      artifact_paths?: string | null;
      storyboard_name?: string | null;
    };
    if (build.artifact_paths) {
      try {
        artifactPaths = JSON.parse(build.artifact_paths) as string[];
      } catch {
        artifactPaths = [];
      }
    }
    if (build.storyboard_name) {
      storyboardName = build.storyboard_name.replace(/[^\w\-. ]/g, '_');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }

  if (artifactPaths.length === 0) {
    return NextResponse.json({ error: 'No artifact files for this build' }, { status: 404 });
  }

  // Build ZIP
  const zip = new JSZip();
  const TEXT_EXTS = new Set(['json', 'cs', 'md', 'yaml', 'yml', 'txt', 'js', 'ts', 'unity', 'asset']);

  let filesAdded = 0;
  for (const relPath of artifactPaths) {
    const absPath = path.isAbsolute(relPath)
      ? relPath
      : path.join(VRSEBOT_CWD, relPath);

    try {
      const stat = fs.statSync(absPath);
      if (!stat.isFile()) continue;

      const ext = path.extname(absPath).replace('.', '').toLowerCase();
      const zipPath = relPath.replace(/\\/g, '/'); // normalise to forward slashes

      if (TEXT_EXTS.has(ext) && stat.size < 500_000) {
        const content = fs.readFileSync(absPath, 'utf-8');
        zip.file(zipPath, content);
      } else if (stat.size < 10_000_000) {
        // Binary files up to 10 MB (e.g. .unity scene)
        const content = fs.readFileSync(absPath);
        zip.file(zipPath, content);
      }
      // Skip files > 10 MB silently
      filesAdded++;
    } catch {
      // File missing — skip
    }
  }

  if (filesAdded === 0) {
    return NextResponse.json({ error: 'No readable artifact files found on disk' }, { status: 404 });
  }

  // Generate ZIP buffer
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const shortId = id.slice(0, 8);
  const filename = `${storyboardName}-${shortId}.zip`;

  // Wrap in Blob — cast needed because Node Buffer's underlying ArrayBufferLike
  // can technically be SharedArrayBuffer, which TS's BlobPart doesn't accept.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = new Blob([buffer as any], { type: 'application/zip' });

  return new NextResponse(blob as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(buffer.length),
    },
  });
}
