import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const INTERNAL_API = process.env.INTERNAL_API_URL ?? 'http://localhost:3099';

export interface QueueStatus {
  queueDepth: number;
  activeBuildId: string | null;
  isRunning: boolean;
}

export async function GET(): Promise<NextResponse> {
  try {
    const upstream = await fetch(`${INTERNAL_API}/queue`);
    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Internal API unreachable: ${msg}` }, { status: 503 });
  }
}
