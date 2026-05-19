import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

// GET /api/builds/[id] — proxy to WS server process
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;

  if (!id) {
    return NextResponse.json({ error: 'Build ID is required' }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${INTERNAL_API}/builds/${encodeURIComponent(id)}`
    );
    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Internal API unreachable: ${msg}` },
      { status: 503 }
    );
  }
}
