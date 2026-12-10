#!/usr/bin/env node
/**
 * Kippo Trip MCP Server (Zero-dependency stdio JSON-RPC 2.0)
 *
 * 外部パッケージのインストール不要（Node.js 20+ 標準モジュールのみ）で動作する
 * Model Context Protocol (MCP) サーバー（stdio 版）。
 * URL で公開する Streamable HTTP 版は mcp/http-handler.js / worker/index.js を参照。
 * Google 公式の Maps Experience agent tools (`https://mapstools.googleapis.com/mcp`) と
 * 並べて登録することで、正確な吉方位・実在拠点計算と最新Googleマップ検索をシームレスに連携できる。
 */

import readline from 'node:readline';
import { handleJsonRpcMessage, jsonRpcError } from './protocol.js';

function sendJsonRpc(payload) {
  if (payload) process.stdout.write(`${JSON.stringify(payload)}\n`);
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    sendJsonRpc(jsonRpcError(null, -32700, 'Parse error', String(err)));
    return;
  }
  sendJsonRpc(handleJsonRpcMessage(parsed));
});
