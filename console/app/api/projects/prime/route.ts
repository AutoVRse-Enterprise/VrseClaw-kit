import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.text();
    const upstream = await fetch(`${INTERNAL_API}/projects/prime`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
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
