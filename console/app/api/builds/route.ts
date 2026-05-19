import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

// ── GET /api/builds — list recent builds ──────────────────────────────────────
export async function GET(req: NextRequest): Promise<NextResponse> {
  const limit = req.nextUrl.searchParams.get('limit') ?? '200';

  try {
    const upstream = await fetch(`${INTERNAL_API}/builds?limit=${limit}`);
    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Internal API error: HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }
    const data = await upstream.json() as { builds: unknown[] };
    return NextResponse.json({ builds: data.builds });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}

// ── DELETE /api/builds — clear terminal build history ─────────────────────────
export async function DELETE(): Promise<NextResponse> {
  try {
    const upstream = await fetch(`${INTERNAL_API}/builds`, { method: 'DELETE' });
    const data = await upstream.json() as { deleted?: number; error?: string };
    if (!upstream.ok) {
      return NextResponse.json({ error: data.error ?? 'Internal API error' }, { status: upstream.status });
    }
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}

// ── POST /api/builds — create a new build ─────────────────────────────────────
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${INTERNAL_API}/builds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await upstream.json() as { buildId?: string; error?: string };

    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.error ?? `Internal API error: HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}
