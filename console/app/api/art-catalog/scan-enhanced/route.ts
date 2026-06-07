import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const params = new URLSearchParams();
    if (req.nextUrl.searchParams.get('force') === 'true') params.set('force', 'true');
    if (req.nextUrl.searchParams.get('all') === 'true') params.set('all', 'true');
    const scenePath = req.nextUrl.searchParams.get('scenePath');
    if (scenePath) params.set('scenePath', scenePath);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const upstream = await fetch(`${INTERNAL_API}/art-catalog/scan-enhanced${qs}`);
    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.error ?? `Enhanced scan failed: HTTP ${upstream.status}` },
        { status: upstream.status },
      );
    }
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}
