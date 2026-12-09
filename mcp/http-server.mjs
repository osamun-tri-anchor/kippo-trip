#!/usr/bin/env node
/**
 * Kippo Trip MCP — ローカル用 Streamable HTTP サーバー（Node.js 標準モジュールのみ）
 *
 *   node mcp/http-server.mjs            # http://127.0.0.1:8788/mcp
 *   PORT=9000 node mcp/http-server.mjs
 *
 * Cloudflare Workers に公開する前の動作確認や、URL 登録しか受け付けない MCP クライアントの検証用。
 * 127.0.0.1 だけで待ち受け、ローカルホスト以外の Origin からのリクエストは拒否する。
 */

import http from 'node:http';
import { Readable } from 'node:stream';
import { handleMcpHttpRequest, MCP_PATH } from './http-handler.js';

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 8788);

const server = http.createServer(async (req, res) => {
  try {
    const url = `http://${req.headers.host || `${HOST}:${PORT}`}${req.url}`;
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? 'half' : undefined,
    });
    const response = await handleMcpHttpRequest(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    process.stderr.write(`Port ${PORT} is already in use. Try another port, e.g. PORT=18788 node mcp/http-server.mjs\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  const { port } = server.address();
  process.stderr.write(`kippo-trip MCP (Streamable HTTP) listening on http://${HOST}:${port}${MCP_PATH}\n`);
});
