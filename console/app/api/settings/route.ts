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
  // Provider / OpenRouter — the Claude Agent SDK reads these from the environment
  // at runtime. Set them to route builds through OpenRouter (or any Anthropic-
  // compatible gateway); leave them blank for Claude-direct.
  ANTHROPIC_BASE_URL?: string;
  ANTHROPIC_AUTH_TOKEN?: string;
  // GET-only: whether an auth token is currently stored. The secret itself is
  // never returned to the browser.
  ANTHROPIC_AUTH_TOKEN_SET?: boolean;
}

// GET — return current settings (the auth token value is never exposed)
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
    ANTHROPIC_BASE_URL:       env.ANTHROPIC_BASE_URL       ?? '',
    ANTHROPIC_AUTH_TOKEN:     '',                          // never expose the secret
    ANTHROPIC_AUTH_TOKEN_SET: !!env.ANTHROPIC_AUTH_TOKEN,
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

  // ── Provider / OpenRouter ──────────────────────────────────────────────
  // Base URL: a value → write it (OpenRouter / custom gateway); blank → remove
  // it (back to Claude-direct).
  // Auth token: a value → write it; blank → KEEP the existing key (so you can
  // change the model without re-pasting it) UNLESS we're switching back to
  // Claude-direct (base URL cleared), in which case clear the token too so a
  // stale OpenRouter key can't be sent to api.anthropic.com.
  const baseUrl = body.ANTHROPIC_BASE_URL?.trim();
  if (baseUrl) merged.ANTHROPIC_BASE_URL = baseUrl;
  else delete merged.ANTHROPIC_BASE_URL;

  const authToken = body.ANTHROPIC_AUTH_TOKEN?.trim();
  if (authToken) merged.ANTHROPIC_AUTH_TOKEN = authToken;
  else if (!baseUrl) delete merged.ANTHROPIC_AUTH_TOKEN;
  // else: base URL set but no new token entered → preserve existing (already in ...existing)

  try {
    writeEnvFile(merged);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to write .env.local: ${msg}` }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    message: 'Settings saved. Model & max-turns apply on the next build; project/port and provider/key changes need a dev-server restart.',
  });
}
