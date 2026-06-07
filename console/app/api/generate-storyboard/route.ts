import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

/** Proxy a SOP → storyboard generation request to the internal build server. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.text();
    const upstream = await fetch(`${INTERNAL_API}/generate-storyboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.error ?? `Generation failed: HTTP ${upstream.status}` },
        { status: upstream.status },
      );
    }
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}
