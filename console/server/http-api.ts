/**
 * Internal HTTP API server — runs inside the WS server process on port 3099.
 * Next.js API routes proxy here so they share the same BuildManager instance
 * as the WebSocket server. This avoids the two-process state isolation problem.
 */

import * as http from 'http';
import * as fs from 'fs';
import { buildManager } from './build-manager';
import {
  listBuilds,
  getBuild,
  getLogsForBuild,
  clearBuilds,
  getBuildThread,
  getActivityForBuild,
  resolveActivityImagePath,
  listRecentProjects,
} from './db/index';
import { scanArtCatalog, scanEnhancedCatalog, scanFullCatalog } from './mcp-scanner';
import type { ActivityItem } from '../lib/types';

const HTTP_API_PORT = parseInt(process.env.INTERNAL_API_PORT ?? '3099', 10);

function json(res: http.ServerResponse, status: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': 'http://localhost:3000',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk: Buffer) => { data += chunk.toString(); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export function startHttpApi(): http.Server {
  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    const url = req.url ?? '/';

    // CORS preflight
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': 'http://localhost:3000',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    try {
      // POST /builds — create a new build
      if (method === 'POST' && url === '/builds') {
        const raw = await readBody(req);
        let body: { prompt?: string; storyboardName?: string };
        try {
          body = JSON.parse(raw) as { prompt?: string; storyboardName?: string };
        } catch {
          return json(res, 400, { error: 'Invalid JSON body' });
        }

        const { prompt, storyboardName } = body;
        if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
          return json(res, 400, { error: 'prompt is required' });
        }

        const buildId = await buildManager.enqueue(
          prompt.trim(),
          storyboardName?.trim() || undefined
        );
        return json(res, 201, { buildId });
      }

      // POST /generate-storyboard — SOP → VRse storyboard generation session
      if (method === 'POST' && url === '/generate-storyboard') {
        const raw = await readBody(req);
        let body: { sop?: string; name?: string; project?: string; artScene?: string; devScene?: string; storyJson?: string };
        try {
          body = JSON.parse(raw) as typeof body;
        } catch {
          return json(res, 400, { error: 'Invalid JSON body' });
        }
        const sop = body.sop;
        if (!sop || typeof sop !== 'string' || sop.trim().length === 0) {
          return json(res, 400, { error: 'sop is required' });
        }
        // art_scene is mandatory — without the real scene path the scan and the build
        // both break, and the model must not guess it.
        const artScene = (body.artScene ?? '').trim();
        if (!artScene) {
          return json(res, 400, { error: 'artScene is required — set the project scene paths before generating' });
        }
        // Sanitize the requested filename → safe storyboard slug.
        const rawName = (body.name ?? '').trim() || 'Generated Storyboard';
        const name = rawName.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'Generated Storyboard';
        const scene = {
          project: body.project?.trim() || undefined,
          artScene,
          devScene: body.devScene?.trim() || undefined,
          storyJson: body.storyJson?.trim() || undefined,
        };
        try {
          const buildId = await buildManager.generateStoryboard(sop.trim(), name, scene);
          return json(res, 201, { buildId, name });
        } catch (err) {
          // Duplicate (a generate for this name is already queued/running) → 409, not 500.
          if (err instanceof Error && (err as Error & { code?: string }).code === 'DUPLICATE_GENERATE') {
            return json(res, 409, { error: err.message });
          }
          throw err;
        }
      }

      // DELETE /builds — clear terminal builds (completed/failed/cancelled)
      if (method === 'DELETE' && url === '/builds') {
        const deleted = await clearBuilds();
        return json(res, 200, { deleted });
      }

      // GET /builds — list recent builds
      if (method === 'GET' && url.startsWith('/builds') && !url.match(/\/builds\/.+/)) {
        const urlObj = new URL(url, `http://localhost:${HTTP_API_PORT}`);
        const limitParam = urlObj.searchParams.get('limit');
        const limit = limitParam ? Math.min(parseInt(limitParam, 10), 200) : 50;
        const rawBuilds = await listBuilds(isNaN(limit) ? 50 : limit);
        const builds = rawBuilds.map((b) => {
          let stages: Record<string, string> = {};
          try { stages = JSON.parse(b.stages) as Record<string, string>; } catch { /* */ }
          return { ...b, stages };
        });
        return json(res, 200, { builds });
      }

      // GET /queue — queue status
      if (method === 'GET' && url === '/queue') {
        return json(res, 200, {
          queueDepth: buildManager.getQueueDepth(),
          activeBuildId: buildManager.getActiveBuildId(),
          isRunning: buildManager.isRunning(),
        });
      }

      // GET /builds/:id/diff — return parsed diff output
      const diffMatch = url.match(/^\/builds\/([^/?]+)\/diff$/);
      if (method === 'GET' && diffMatch) {
        const id = decodeURIComponent(diffMatch[1]);
        const build = await getBuild(id);
        if (!build) return json(res, 404, { error: 'Build not found' });
        let diff = null;
        if (build.diff_output) {
          try { diff = JSON.parse(build.diff_output); } catch { /* */ }
        }
        return json(res, 200, { diff });
      }

      // POST /builds/:id/cancel — abort a queued/running build
      const cancelMatch = url.match(/^\/builds\/([^/?]+)\/cancel$/);
      if (method === 'POST' && cancelMatch) {
        const id = decodeURIComponent(cancelMatch[1]);
        buildManager.cancelBuild(id);
        return json(res, 200, { ok: true });
      }

      // POST /builds/:id/retry — re-enqueue with same prompt (fresh session)
      const retryMatch = url.match(/^\/builds\/([^/?]+)\/retry$/);
      if (method === 'POST' && retryMatch) {
        const id = decodeURIComponent(retryMatch[1]);
        const newId = await buildManager.retry(id);
        if (!newId) return json(res, 404, { error: 'Source build not found' });
        return json(res, 201, { buildId: newId });
      }

      // POST /builds/:id/resume — continue the same Claude session
      const resumeMatch = url.match(/^\/builds\/([^/?]+)\/resume$/);
      if (method === 'POST' && resumeMatch) {
        const id = decodeURIComponent(resumeMatch[1]);
        const source = await getBuild(id);
        if (!source) return json(res, 404, { error: 'Build not found' });
        if (!source.claude_session_id) {
          return json(res, 422, { error: 'No Claude session ID recorded for this build — use Retry instead' });
        }
        const newId = await buildManager.resumeSession(id);
        if (!newId) return json(res, 500, { error: 'Failed to create resume build' });
        return json(res, 201, { buildId: newId });
      }

      // POST /builds/:id/continue — send correction message to same Claude session
      const continueMatch = url.match(/^\/builds\/([^/?]+)\/continue$/);
      if (method === 'POST' && continueMatch) {
        const id = decodeURIComponent(continueMatch[1]);
        const raw = await readBody(req);
        let body: { message?: string };
        try { body = JSON.parse(raw) as { message?: string }; } catch {
          return json(res, 400, { error: 'Invalid JSON body' });
        }
        const { message } = body;
        if (!message || typeof message !== 'string' || message.trim().length === 0) {
          return json(res, 400, { error: 'message is required' });
        }
        const newId = await buildManager.continueRun(id, message.trim());
        if (!newId) return json(res, 422, { error: 'Build not found or has no Claude session ID — use Retry instead' });
        return json(res, 201, { buildId: newId });
      }

      // GET /builds/:id — get build details + logs + activity
      const buildMatch = url.match(/^\/builds\/([^/?]+)$/);
      if (method === 'GET' && buildMatch) {
        const id = decodeURIComponent(buildMatch[1]);
        const build = await getBuild(id);
        if (!build) {
          return json(res, 404, { error: 'Build not found' });
        }
        const [logs, activityRows] = await Promise.all([
          getLogsForBuild(id),
          getActivityForBuild(id),
        ]);
        const activity: ActivityItem[] = activityRows.map((row) => {
          let metadata: Record<string, unknown> | undefined;
          if (row.metadata) {
            try { metadata = JSON.parse(row.metadata) as Record<string, unknown>; } catch { /* */ }
          }
          const item: ActivityItem & { imageUrl?: string } = {
            id: row.id,
            category: row.category as ActivityItem['category'],
            title: row.title,
            detail: row.detail ?? undefined,
            metadata,
            toolName: row.tool_name ?? undefined,
            stage: row.stage ?? undefined,
            timestamp: row.timestamp,
          };
          if (row.image_path) {
            item.imageUrl = `/api/activity-images/${encodeURIComponent(id)}/${encodeURIComponent(row.id)}`;
          }
          return item;
        });
        let stages: Record<string, string> = {};
        try { stages = JSON.parse(build.stages) as Record<string, string>; } catch { /* */ }
        const queuePosition = buildManager.getQueuePosition(id);
        return json(res, 200, { ...build, stages, logs, activity, queuePosition });
      }

      // GET /projects/recent — list recent projects (grouped by art scene path)
      if (method === 'GET' && (url === '/projects/recent' || url.startsWith('/projects/recent?'))) {
        const urlObj = new URL(url, `http://localhost:${HTTP_API_PORT}`);
        const limitParam = urlObj.searchParams.get('limit');
        const limit = limitParam ? Math.min(parseInt(limitParam, 10), 100) : 20;
        const projects = await listRecentProjects(isNaN(limit) ? 20 : limit);
        return json(res, 200, { projects });
      }

      // POST /projects/prime — kick off an Open Project prime (load state, no build)
      if (method === 'POST' && url === '/projects/prime') {
        const raw = await readBody(req);
        let body: { artScene?: string; devScene?: string; storyJson?: string };
        try { body = JSON.parse(raw) as { artScene?: string; devScene?: string; storyJson?: string }; }
        catch { return json(res, 400, { error: 'Invalid JSON body' }); }

        const artScene = (body.artScene ?? '').trim();
        if (!artScene) return json(res, 400, { error: 'artScene is required' });

        const buildId = await buildManager.primeProject({
          artScene,
          devScene:  body.devScene  ? body.devScene.trim()  : undefined,
          storyJson: body.storyJson ? body.storyJson.trim() : undefined,
        });
        return json(res, 201, { buildId });
      }

      // GET /builds/:id/thread — full chain of builds linked via parent_build_id,
      // with logs + activity items for each, ordered oldest → newest.
      const threadMatch = url.match(/^\/builds\/([^/?]+)\/thread$/);
      if (method === 'GET' && threadMatch) {
        const id = decodeURIComponent(threadMatch[1]);
        const chainBuilds = await getBuildThread(id);
        if (chainBuilds.length === 0) {
          return json(res, 404, { error: 'Build not found' });
        }

        const chain = await Promise.all(
          chainBuilds.map(async (build) => {
            const [logs, activityRows] = await Promise.all([
              getLogsForBuild(build.id),
              getActivityForBuild(build.id),
            ]);

            const activity: ActivityItem[] = activityRows.map((row) => {
              let metadata: Record<string, unknown> | undefined;
              if (row.metadata) {
                try { metadata = JSON.parse(row.metadata) as Record<string, unknown>; } catch { /* */ }
              }
              const item: ActivityItem & { imageUrl?: string } = {
                id: row.id,
                category: row.category as ActivityItem['category'],
                title: row.title,
                detail: row.detail ?? undefined,
                metadata,
                toolName: row.tool_name ?? undefined,
                stage: row.stage ?? undefined,
                timestamp: row.timestamp,
              };
              if (row.image_path) {
                item.imageUrl = `/api/activity-images/${encodeURIComponent(build.id)}/${encodeURIComponent(row.id)}`;
              }
              return item;
            });

            let stages: Record<string, string> = {};
            try { stages = JSON.parse(build.stages) as Record<string, string>; } catch { /* */ }

            return { build: { ...build, stages }, logs, activity };
          })
        );

        return json(res, 200, { rootId: chainBuilds[0].id, chain });
      }

      // GET /activity-images/:buildId/:itemId — serve PNG file
      const imgMatch = url.match(/^\/activity-images\/([^/?]+)\/([^/?]+)$/);
      if (method === 'GET' && imgMatch) {
        const buildId = decodeURIComponent(imgMatch[1]);
        const itemId  = decodeURIComponent(imgMatch[2]);
        const relPath = `activity-images/${buildId}/${itemId}.png`;
        const abs = resolveActivityImagePath(relPath);
        if (!abs || !fs.existsSync(abs)) {
          return json(res, 404, { error: 'Image not found' });
        }
        try {
          const buf = fs.readFileSync(abs);
          res.writeHead(200, {
            'Content-Type': 'image/png',
            'Content-Length': buf.length,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'Access-Control-Allow-Origin': 'http://localhost:3000',
          });
          res.end(buf);
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return json(res, 500, { error: msg });
        }
      }

      // GET /art-catalog/scan — scan Unity scene for art objects via MCP
      if (method === 'GET' && url === '/art-catalog/scan') {
        if (buildManager.getActiveBuildId()) {
          return json(res, 409, {
            error: 'Cannot scan while a build is running — the scanner would switch scenes out from under the build. Wait for the build to finish and retry.',
          });
        }
        const catalog = await scanArtCatalog();
        return json(res, 200, catalog);
      }

      // GET /art-catalog/scan-enhanced — deep scan with components + children
      if (method === 'GET' && (url === '/art-catalog/scan-enhanced' || url.startsWith('/art-catalog/scan-enhanced?'))) {
        if (buildManager.getActiveBuildId()) {
          return json(res, 409, {
            error: 'Cannot scan while a build is running — the scanner would switch scenes out from under the build. Wait for the build to finish and retry.',
          });
        }
        const urlObj = new URL(url, `http://localhost:${HTTP_API_PORT}`);
        const force = urlObj.searchParams.get('force') === 'true';
        const scenePath = urlObj.searchParams.get('scenePath') || undefined;
        // all=true → prefix-agnostic full scan (every renderer-bearing object), for the source picker.
        const all = urlObj.searchParams.get('all') === 'true';
        const catalog = all
          ? await scanFullCatalog(force, scenePath)
          : await scanEnhancedCatalog(force, scenePath);
        return json(res, 200, catalog);
      }

      // 404
      json(res, 404, { error: 'Not found' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[HttpApi] Error:', msg);
      json(res, 500, { error: msg });
    }
  });

  server.listen(HTTP_API_PORT, '127.0.0.1', () => {
    console.log(`[HttpApi] Internal API listening on port ${HTTP_API_PORT}`);
  });

  server.on('error', (err) => {
    console.error('[HttpApi] Server error:', err);
  });

  return server;
}
