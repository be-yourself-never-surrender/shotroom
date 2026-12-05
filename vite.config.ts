import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Local development relay middleware for AI APIs and custom OpenAI-compatible gateways
 * (e.g., 9router, OpenRouter, LiteLLM, Anthropic, Kling, Runway, Luma, Replicate, ComfyUI).
 * Only active during local `vite` dev sessions.
 */
function localAiProxyPlugin(): Plugin {
  return {
    name: 'shotroom-local-ai-proxy',
    configureServer(server) {
      server.middlewares.use('/api/ai-proxy', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const payload = JSON.parse(rawBody) as {
            url: string;
            method?: string;
            headers?: Record<string, string>;
            body?: unknown;
            responseType?: 'json' | 'base64';
          };

          const targetUrl = new URL(payload.url);
          if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: 'Only http:// and https:// endpoints are supported.',
              })
            );
            return;
          }

          const upstream = await fetch(targetUrl.toString(), {
            method: payload.method || 'POST',
            headers: payload.headers || {},
            body:
              payload.body === undefined
                ? undefined
                : typeof payload.body === 'string'
                  ? payload.body
                  : JSON.stringify(payload.body),
          });

          const contentType =
            upstream.headers.get('content-type') || 'application/octet-stream';

          if (payload.responseType === 'base64') {
            const arrayBuf = await upstream.arrayBuffer();
            const base64 = Buffer.from(arrayBuf).toString('base64');
            res.statusCode = upstream.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: upstream.ok,
                status: upstream.status,
                contentType,
                base64,
              })
            );
            return;
          }

          const text = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', contentType);
          res.end(text);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error:
                err instanceof Error ? err.message : 'Local AI proxy failure',
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localAiProxyPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
