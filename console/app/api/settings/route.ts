import { NextRequest, NextResponse } from 'next/server';
import { readEnvFile, writeEnvFile } from '../../../server/env-file';

export const dynamic = 'force-dynamic';

export interface SettingsPayload {
  VRSEBOT_CWD: string;
  UNITY_MCP_SERVER_PATH?: string;
  WS_PORT: string;
  NEXT_PUBLIC_WS_URL: string;
  INTERNAL_API_URL: string;
  INTERNAL_API_PORT: string;
  CLAUDE_MODEL?: string;
  MAX_TURNS?: string;
}

// GET — return current settings
export async function GET(): Promise<NextResponse> {
  const env = readEnvFile();
  const settings: SettingsPayload = {
    VRSEBOT_CWD:              env.VRSEBOT_CWD              ?? '',
    UNITY_MCP_SERVER_PATH:    env.UNITY_MCP_SERVER_PATH    ?? '',
    WS_PORT:                  env.WS_PORT                  ?? '3001',
    NEXT_PUBLIC_WS_URL:       env.NEXT_PUBLIC_WS_URL       ?? 'ws://localhost:3001',
    INTERNAL_API_URL:         env.INTERNAL_API_URL         ?? 'http://localhost:3099',
    INTERNAL_API_PORT:        env.INTERNAL_API_PORT        ?? '3099',
    CLAUDE_MODEL:             env.CLAUDE_MODEL             ?? '',
    MAX_TURNS:                env.MAX_TURNS                ?? '100',
  };
  return NextResponse.json(settings);
}

// POST — save settings to .env.local
export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: Partial<SettingsPayload>;
  try {
    body = await req.json() as Partial<SettingsPayload>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body.VRSEBOT_CWD?.trim()) {
    return NextResponse.json({ error: 'VRSEBOT_CWD is required' }, { status: 400 });
  }

  // Merge with existing file so we don't wipe unknown keys
  const existing = readEnvFile();
  const merged: Record<string, string> = {
    ...existing,
    VRSEBOT_CWD:        body.VRSEBOT_CWD        ?? existing.VRSEBOT_CWD        ?? '',
    WS_PORT:            body.WS_PORT            ?? existing.WS_PORT            ?? '3001',
    NEXT_PUBLIC_WS_URL: body.NEXT_PUBLIC_WS_URL ?? existing.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:3001',
    INTERNAL_API_URL:   body.INTERNAL_API_URL   ?? existing.INTERNAL_API_URL   ?? 'http://localhost:3099',
    INTERNAL_API_PORT:  body.INTERNAL_API_PORT  ?? existing.INTERNAL_API_PORT  ?? '3099',
  };

  if (body.UNITY_MCP_SERVER_PATH?.trim()) merged.UNITY_MCP_SERVER_PATH = body.UNITY_MCP_SERVER_PATH.trim();
  else delete merged.UNITY_MCP_SERVER_PATH;

  if (body.CLAUDE_MODEL?.trim()) merged.CLAUDE_MODEL = body.CLAUDE_MODEL.trim();
  else delete merged.CLAUDE_MODEL;

  if (body.MAX_TURNS?.trim()) merged.MAX_TURNS = body.MAX_TURNS.trim();
  else delete merged.MAX_TURNS;

  try {
    writeEnvFile(merged);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to write .env.local: ${msg}` }, { status: 500 });
  }

  return NextResponse.json({ ok: true, message: 'Settings saved. Restart the dev server for changes to take effect.' });
}
