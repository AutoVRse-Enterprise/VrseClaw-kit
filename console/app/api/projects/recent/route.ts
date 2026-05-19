import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const url = new URL(req.url);
  const limit = url.searchParams.get('limit') ?? '';
  const qs = limit ? `?limit=${encodeURIComponent(limit)}` : '';

  try {
    const upstream = await fetch(`${INTERNAL_API}/projects/recent${qs}`);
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
