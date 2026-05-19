import { NextResponse } from 'next/server';
import fs from 'fs';

export const dynamic = 'force-dynamic';

export type McpStatus =
  | 'not_configured'  // UNITY_MCP_SERVER_PATH not set in env
  | 'file_not_found'  // path set but file doesn't exist on disk
  | 'ready';          // path set + file exists → server can be spawned

export interface McpStatusResponse {
  status: McpStatus;
  path: string | null;
  label: string;
}

export async function GET(): Promise<NextResponse<McpStatusResponse>> {
  const serverPath = process.env.UNITY_MCP_SERVER_PATH?.trim() || null;

  if (!serverPath) {
    return NextResponse.json({
      status: 'not_configured',
      path: null,
      label: 'MCP not configured',
    });
  }

  const exists = fs.existsSync(serverPath);

  if (!exists) {
    return NextResponse.json({
      status: 'file_not_found',
      path: serverPath,
      label: 'MCP file not found',
    });
  }

  return NextResponse.json({
    status: 'ready',
    path: serverPath,
    label: 'Unity MCP ready',
  });
}
