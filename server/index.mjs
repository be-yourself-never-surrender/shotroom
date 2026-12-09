import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOW_PRIVATE_PROXY = process.env.SHOTROOM_ALLOW_LOCAL_PROXY === 'true';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '169.254.169.254',
  'metadata.google.internal',
]);

function isBlockedHost(hostname) {
  if (ALLOW_PRIVATE_PROXY) return false;
  const h = hostname.toLowerCase();
  return BLOCKED_HOSTS.has(h) || h.startsWith('127.') || h.startsWith('169.254.');
}

async function handleAiProxy(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!payload || typeof payload.url !== 'string') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing target url' }));
      return;
    }

    const target = new URL(payload.url);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Only http:// and https:// endpoints are supported.' }));
      return;
    }

    if (isBlockedHost(target.hostname)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Target host is blocked by proxy policy.' }));
      return;
    }

    const forwardHeaders = {};
    if (payload.headers && typeof payload.headers === 'object') {
      for (const [k, v] of Object.entries(payload.headers)) {
        const lk = k.toLowerCase();
        if (['host', 'content-length', 'connection', 'transfer-encoding'].includes(lk)) continue;
        forwardHeaders[k] = String(v);
      }
    }

    const method = String(payload.method || 'POST').toUpperCase();
    const upstream = await fetch(target.toString(), {
      method,
      headers: forwardHeaders,
      body:
        payload.body === undefined || payload.body === null || method === 'GET'
          ? undefined
          : typeof payload.body === 'string'
            ? payload.body
            : JSON.stringify(payload.body),
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';

    if (payload.responseType === 'base64') {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: upstream.ok,
          status: upstream.status,
          contentType,
          base64: buf.toString('base64'),
        })
      );
      return;
    }

    const text = await upstream.text();
    res.writeHead(upstream.status, { 'Content-Type': contentType });
    res.end(text);
  } catch (err) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy relay error' }));
  }
}

async function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  const decoded = decodeURIComponent(urlPath);
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, normalized === '/' ? 'index.html' : normalized);

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const isHashedAsset = filePath.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache, no-store, must-revalidate',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Build output not found. Run "yarn build" first.');
  }
}

export function createShotroomServer() {
  return http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'shotroom-studio' }));
      return;
    }
    if (urlPath === '/api/ai-proxy' || urlPath === '/api/ai-proxy/') {
      void handleAiProxy(req, res);
      return;
    }
    void serveStatic(req, res);
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const server = createShotroomServer();
  server.listen(PORT, HOST, () => {
    console.log(`Shotroom production server listening at http://${HOST}:${PORT}`);
  });
}
