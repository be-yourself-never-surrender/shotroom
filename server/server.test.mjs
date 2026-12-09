import test from 'node:test';
import assert from 'node:assert/strict';
import { createShotroomServer } from './index.mjs';

test('Shotroom Node production server health & SSRF proxy security', async (t) => {
  const server = createShotroomServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  await t.test('GET /api/health returns 200 ok JSON', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.service, 'shotroom-studio');
  });

  await t.test('GET /api/ai-proxy rejects non-POST with 405', async () => {
    const res = await fetch(`${baseUrl}/api/ai-proxy`);
    assert.equal(res.status, 405);
  });

  await t.test('POST /api/ai-proxy rejects missing url with 400', async () => {
    const res = await fetch(`${baseUrl}/api/ai-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'GET' }),
    });
    assert.equal(res.status, 400);
  });

  await t.test('POST /api/ai-proxy blocks AWS/GCP metadata SSRF with 403', async () => {
    const res = await fetch(`${baseUrl}/api/ai-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'http://169.254.169.254/latest/meta-data/',
        method: 'GET',
      }),
    });
    assert.equal(res.status, 403);
  });

  await t.test('POST /api/ai-proxy blocks loopback 127.0.0.1 by default with 403', async () => {
    const res = await fetch(`${baseUrl}/api/ai-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'http://127.0.0.1:8080/internal',
        method: 'GET',
      }),
    });
    assert.equal(res.status, 403);
  });

  await t.test('POST /api/ai-proxy rejects file:// protocol with 400', async () => {
    const res = await fetch(`${baseUrl}/api/ai-proxy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'file:///etc/passwd',
        method: 'GET',
      }),
    });
    assert.equal(res.status, 400);
  });
});
