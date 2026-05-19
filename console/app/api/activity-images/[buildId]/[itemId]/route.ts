import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ buildId: string; itemId: string }> }
): Promise<NextResponse | Response> {
  const { buildId, itemId } = await params;

  if (!buildId || !itemId) {
    return NextResponse.json({ error: 'buildId and itemId required' }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${INTERNAL_API}/activity-images/${encodeURIComponent(buildId)}/${encodeURIComponent(itemId)}`
    );

    if (!upstream.ok) {
      const text = await upstream.text();
      return new NextResponse(text, { status: upstream.status });
    }

    const buf = await upstream.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Internal API unreachable: ${msg}` },
      { status: 503 }
    );
  }
}
