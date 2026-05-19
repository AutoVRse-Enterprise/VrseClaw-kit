import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';
const VRSEBOT_CWD  = process.env.VRSEBOT_CWD ?? '';

export interface ArtifactFile {
  path: string;         // relative path as stored (e.g. "Assets/StudioProjects/...")
  absPath: string;      // absolute path on disk
  filename: string;     // basename
  ext: string;          // e.g. "json", "cs", "md"
  sizeBytes: number;
  exists: boolean;
  content: string | null;  // null if file missing or binary
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;

  if (!id) {
    return NextResponse.json({ error: 'Build ID required' }, { status: 400 });
  }

  // Fetch the build record from the internal API to get artifact_paths
  let artifactPaths: string[] = [];
  try {
    const upstream = await fetch(`${INTERNAL_API}/builds/${encodeURIComponent(id)}`);
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Build not found' }, { status: 404 });
    }
    const build = await upstream.json() as { artifact_paths?: string | null };
    if (build.artifact_paths) {
      try {
        artifactPaths = JSON.parse(build.artifact_paths) as string[];
      } catch {
        artifactPaths = [];
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }

  if (artifactPaths.length === 0) {
    return NextResponse.json({ artifacts: [] });
  }

  // Read each file
  const artifacts: ArtifactFile[] = artifactPaths.map((relPath) => {
    // Paths may be absolute (C:/VrseBot/...) or relative (Assets/...)
    const absPath = path.isAbsolute(relPath)
      ? relPath
      : path.join(VRSEBOT_CWD, relPath);

    const filename = path.basename(absPath);
    const ext = path.extname(filename).replace('.', '').toLowerCase();

    // Text extensions we'll read inline
    const TEXT_EXTS = new Set(['json', 'cs', 'md', 'yaml', 'yml', 'txt', 'js', 'ts', 'unity', 'asset']);

    let exists = false;
    let sizeBytes = 0;
    let content: string | null = null;

    try {
      const stat = fs.statSync(absPath);
      exists = true;
      sizeBytes = stat.size;

      if (TEXT_EXTS.has(ext) && stat.size < 500_000) {  // cap at 500 KB
        content = fs.readFileSync(absPath, 'utf-8');
      }
    } catch {
      exists = false;
    }

    return { path: relPath, absPath, filename, ext, sizeBytes, exists, content };
  });

  return NextResponse.json({ artifacts });
}
