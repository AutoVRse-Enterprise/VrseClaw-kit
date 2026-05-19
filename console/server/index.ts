// Load environment variables from .env.local in development
import { readEnvFile } from './env-file';

// Push .env.local values into process.env without overriding pre-set vars.
function loadEnvLocal(): void {
  for (const [key, val] of Object.entries(readEnvFile())) {
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

import { initSchema } from './db/index';
import { startWsServer } from './ws-server';
import { startHttpApi } from './http-api';
import { initScannerMcp, shutdownScannerMcp } from './mcp-scanner';

// Initialise SQLite schema then start both servers
let wss: ReturnType<typeof startWsServer>;
let httpApi: ReturnType<typeof startHttpApi>;

(async () => {
  await initSchema();
  console.log('[Server] Database schema initialised.');
  wss = startWsServer();
  httpApi = startHttpApi();
  // Fire-and-forget: spawn the persistent scanner MCP client so Unity's plugin
  // can attach immediately. Must not block boot — if Unity is closed, the
  // scanner will retry on demand.
  initScannerMcp().then(() => {
    console.log('[Server] Scanner MCP server spawned — Unity can now connect.');
  }).catch((err) => {
    console.error('[Server] Scanner MCP init failed:', err instanceof Error ? err.message : err);
  });
})().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});

// Graceful shutdown
function shutdown(signal: string): void {
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);
  shutdownScannerMcp();
  const closeWs = new Promise<void>((resolve) => {
    if (wss) {
      wss.close(() => { console.log('[Server] WebSocket server closed.'); resolve(); });
    } else {
      resolve();
    }
  });
  const closeHttp = new Promise<void>((resolve) => {
    if (httpApi) {
      httpApi.close(() => { console.log('[Server] HTTP API closed.'); resolve(); });
    } else {
      resolve();
    }
  });
  Promise.all([closeWs, closeHttp]).then(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export { wss as default };
