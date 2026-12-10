import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleMcpHttpRequest, isLocalOrigin } from '../mcp/http-handler.js';
import worker from '../worker/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'https://kippo.example.workers.dev';

function post(body, { headers = {}, url = `${BASE}/mcp`, handler = handleMcpHttpRequest } = {}) {
  return handler(
    new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } },
};

const PLAN_ARGS = { birthDate: '1997-05-15', travelDate: '2026-12-12', origin: '今治市', transportMode: 'car' };

test('HTTP: initialize は JSON で応答し、セッション ID を発行しない（ステートレス）', async () => {
  const res = await post(INIT);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(res.headers.get('mcp-session-id'), null);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.equal(body.id, 1);
  assert.equal(body.result.protocolVersion, '2025-06-18');
  assert.equal(body.result.serverInfo.name, 'kippo-trip-mcp');
});

test('HTTP: 通知だけのリクエストには 202 Accepted（本文なし）', async () => {
  const res = await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, { headers: { 'MCP-Protocol-Version': '2025-06-18' } });
  assert.equal(res.status, 202);
  assert.equal(await res.text(), '');
});

test('HTTP: tools/list と tools/call が stdio 版と同じ結果を返す', async () => {
  const list = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
  const names = list.result.tools.map((t) => t.name);
  assert.deepEqual(names, ['resolve_japan_origin', 'get_auspicious_travel_plan', 'check_destination_direction', 'list_curated_spots_in_direction']);

  const call = await (
    await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_auspicious_travel_plan', arguments: PLAN_ARGS } })
  ).json();
  assert.equal(call.result.isError, false);
  const data = JSON.parse(call.result.content[0].text);
  assert.ok(Array.isArray(data.auspiciousDirections) && data.auspiciousDirections.length > 0);
});

test('HTTP: 不正なツール引数は isError で返し、未知メソッドは -32601', async () => {
  const bad = await (
    await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_auspicious_travel_plan', arguments: { birthDate: 'x' } } })
  ).json();
  assert.equal(bad.result.isError, true);
  const unknown = await (await post({ jsonrpc: '2.0', id: 5, method: 'resources/list' })).json();
  assert.equal(unknown.error.code, -32601);
});

test('HTTP: バッチは応答の配列、通知だけのバッチは 202、空バッチは 400', async () => {
  const res = await post([{ jsonrpc: '2.0', id: 6, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), [{ jsonrpc: '2.0', id: 6, result: {} }]);
  assert.equal((await post([{ jsonrpc: '2.0', method: 'notifications/initialized' }])).status, 202);
  assert.equal((await post([])).status, 400);
});

test('HTTP: 壊れた JSON は 400 / -32700、大きすぎる本文は 413', async () => {
  const parse = await post('{not json');
  assert.equal(parse.status, 400);
  assert.equal((await parse.json()).error.code, -32700);
  const big = await post({ jsonrpc: '2.0', id: 7, method: 'ping', params: { pad: 'x'.repeat(70 * 1024) } });
  assert.equal(big.status, 413);
});

test('HTTP: 未対応の MCP-Protocol-Version は 400', async () => {
  const res = await post({ jsonrpc: '2.0', id: 8, method: 'ping' }, { headers: { 'MCP-Protocol-Version': '1999-01-01' } });
  assert.equal(res.status, 400);
});

test('HTTP: GET/DELETE /mcp は 405、未知のパスは 404、/ は案内テキスト', async () => {
  for (const method of ['GET', 'DELETE']) {
    const res = await handleMcpHttpRequest(new Request(`${BASE}/mcp`, { method }));
    assert.equal(res.status, 405);
    assert.match(res.headers.get('allow'), /POST/);
  }
  assert.equal((await handleMcpHttpRequest(new Request(`${BASE}/nope`))).status, 404);
  const root = await handleMcpHttpRequest(new Request(`${BASE}/`));
  assert.equal(root.status, 200);
  assert.match(await root.text(), /kippo-trip-mcp .*\nMCP endpoint \(Streamable HTTP\): https:\/\/kippo\.example\.workers\.dev\/mcp/);
});

test('HTTP: 既定ではローカルホスト以外の Origin を拒否する（ローカル実行時の DNS リバインディング対策）', async () => {
  assert.equal(isLocalOrigin('http://localhost:6274'), true);
  assert.equal(isLocalOrigin('http://127.0.0.1:3000'), true);
  assert.equal(isLocalOrigin('https://evil.example'), false);
  const denied = await post({ jsonrpc: '2.0', id: 9, method: 'ping' }, { headers: { Origin: 'https://evil.example' } });
  assert.equal(denied.status, 403);
  const ok = await post({ jsonrpc: '2.0', id: 9, method: 'ping' }, { headers: { Origin: 'http://localhost:6274' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:6274');
});

test('Worker: どの Origin からも呼べ、CORS プリフライトに応答する', async () => {
  const handler = (req) => worker.fetch(req);
  const res = await post({ jsonrpc: '2.0', id: 10, method: 'ping' }, { handler, headers: { Origin: 'https://inspector.example' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://inspector.example');
  const pre = await worker.fetch(
    new Request(`${BASE}/mcp`, { method: 'OPTIONS', headers: { Origin: 'https://inspector.example', 'Access-Control-Request-Method': 'POST' } }),
  );
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /Mcp-Protocol-Version/);
});

test('ローカル HTTP サーバー（mcp/http-server.mjs）を起動して initialize → tools/call が通る', async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '../mcp/http-server.mjs')], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error(`server did not start: ${buf}`)), 5000);
      child.stderr.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const m = buf.match(/listening on (http:\/\/\S+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      child.on('exit', (code) => reject(new Error(`server exited (${code}): ${buf}`)));
    });
    const send = (body) =>
      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify(body),
      });
    const init = await send(INIT);
    assert.equal(init.status, 200);
    assert.equal((await init.json()).result.serverInfo.name, 'kippo-trip-mcp');
    const call = await (
      await send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'resolve_japan_origin', arguments: { query: '今治市' } } })
    ).json();
    assert.equal(call.result.isError, false);
    const getRes = await fetch(endpoint);
    assert.equal(getRes.status, 405);
  } finally {
    child.kill();
  }
});
