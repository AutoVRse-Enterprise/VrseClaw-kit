import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export async function GET(): Promise<NextResponse> {
  try {
    const upstream = await fetch(`${INTERNAL_API}/art-catalog/scan`);
    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.error ?? `Scan failed: HTTP ${upstream.status}` },
        { status: upstream.status },
      );
    }
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}
