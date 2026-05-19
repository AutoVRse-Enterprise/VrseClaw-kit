import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import { URL } from 'url';
import { buildManager } from './build-manager';

const WS_PORT = parseInt(process.env.WS_PORT ?? '3001', 10);

interface ClientMessage {
  action: string;
  buildId?: string;
  prompt?: string;
  storyboardName?: string;
}

export function startWsServer(): WebSocketServer {
  const wss = new WebSocketServer({ port: WS_PORT });

  console.log(`[WS] WebSocket server listening on port ${WS_PORT}`);

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    // Extract buildId from query string: ws://localhost:3001?buildId=<id>
    let buildId: string | null = null;

    try {
      const reqUrl = req.url ?? '/';
      const fullUrl = `ws://localhost:${WS_PORT}${reqUrl}`;
      const parsedUrl = new URL(fullUrl);
      buildId = parsedUrl.searchParams.get('buildId');
    } catch {
      // malformed URL – continue without buildId
    }

    if (buildId) {
      buildManager.registerClient(buildId, ws);
    } else {
      // No buildId = dashboard / global subscriber
      buildManager.registerGlobalClient(ws);
    }

    ws.on('message', async (raw: Buffer | string) => {
      let msg: ClientMessage;

      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendError(ws, 'Invalid JSON message');
        return;
      }

      switch (msg.action) {
        case 'cancel': {
          if (!msg.buildId) {
            sendError(ws, 'cancel requires buildId');
            break;
          }
          buildManager.cancelBuild(msg.buildId);
          send(ws, { type: 'ack', action: 'cancel', buildId: msg.buildId });
          break;
        }

        case 'create_build': {
          if (!msg.prompt) {
            sendError(ws, 'create_build requires prompt');
            break;
          }
          try {
            const newBuildId = await buildManager.enqueue(
              msg.prompt,
              msg.storyboardName
            );
            send(ws, { type: 'build_created', buildId: newBuildId });

            // Auto-subscribe this connection to the new build
            if (buildId) {
              buildManager.unregisterClient(buildId, ws);
            }
            buildId = newBuildId;
            buildManager.registerClient(newBuildId, ws);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            sendError(ws, `Failed to create build: ${errMsg}`);
          }
          break;
        }

        case 'subscribe': {
          // Allow subscribing to a different build on an existing connection
          if (!msg.buildId) {
            sendError(ws, 'subscribe requires buildId');
            break;
          }
          if (buildId) {
            buildManager.unregisterClient(buildId, ws);
          }
          buildId = msg.buildId;
          buildManager.registerClient(buildId, ws);
          send(ws, { type: 'subscribed', buildId });
          break;
        }

        case 'ping': {
          send(ws, { type: 'pong', timestamp: Date.now() });
          break;
        }

        default: {
          sendError(ws, `Unknown action: ${msg.action}`);
        }
      }
    });

    ws.on('close', () => {
      if (buildId) {
        buildManager.unregisterClient(buildId, ws);
      } else {
        buildManager.unregisterGlobalClient(ws);
      }
    });

    ws.on('error', (err) => {
      console.error('[WS] Client error:', err.message);
    });

    // Send a hello on connect — but only for build-specific connections;
    // global clients already receive this inside registerGlobalClient().
    if (buildId) {
      send(ws, {
        type: 'connected',
        buildId,
        queueDepth: buildManager.getQueueDepth(),
        activeBuildId: buildManager.getActiveBuildId(),
        timestamp: Date.now(),
      });
    }
  });

  wss.on('error', (err) => {
    console.error('[WS] Server error:', err);
  });

  return wss;
}

function send(ws: WebSocket, data: Record<string, unknown>): void {
  try {
    const typed = ws as unknown as { readyState: number; send: (d: string) => void };
    if (typed.readyState === 1) {
      typed.send(JSON.stringify(data));
    }
  } catch {
    // ignore
  }
}

function sendError(ws: WebSocket, message: string): void {
  send(ws, { type: 'error', message });
}
