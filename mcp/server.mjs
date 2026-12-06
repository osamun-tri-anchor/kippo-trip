#!/usr/bin/env node
/**
 * Kippo Trip MCP Server (Zero-dependency stdio JSON-RPC 2.0)
 *
 * 外部パッケージのインストール不要（Node.js 20+ 標準モジュールのみ）で動作する
 * Model Context Protocol (MCP) サーバー。
 * Google 公式の Maps Experience agent tools (`https://mapstools.googleapis.com/mcp`) と
 * 並べて登録することで、正確な吉方位・実在拠点計算と最新Googleマップ検索をシームレスに連携できる。
 */

import readline from 'node:readline';
import {
  MCP_TOOLS,
  MCP_PROMPTS,
  executeMcpTool,
  buildMcpPromptResult,
} from './tools.js';

const SERVER_INFO = {
  name: 'kippo-trip-mcp',
  version: '0.2.0',
};

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

function sendJsonRpc(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(id, result) {
  sendJsonRpc({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  sendJsonRpc({ jsonrpc: '2.0', id, error: err });
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function handleMessage(msg) {
  if (!isPlainObject(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    const reqId = isPlainObject(msg) && msg.id !== undefined ? msg.id : null;
    sendError(reqId, -32600, 'Invalid Request');
    return;
  }

  const { id, method, params } = msg;

  // JSON-RPC 2.0 通知（id が未定義または null で method が notifications/ 等）にはレスポンスを返さない
  if (id === undefined) {
    return;
  }

  if (method === 'initialize') {
    const requestedVersion = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
      ? requestedVersion
      : '2025-03-26';

    sendResult(id, {
      protocolVersion,
      capabilities: {
        tools: {},
        prompts: {},
      },
      serverInfo: SERVER_INFO,
    });
    return;
  }

  if (method === 'ping') {
    sendResult(id, {});
    return;
  }

  if (method === 'tools/list') {
    sendResult(id, { tools: MCP_TOOLS });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const rawArgs = params?.arguments;
    if (typeof toolName !== 'string' || !toolName) {
      sendError(id, -32602, 'Invalid params: tool name is required');
      return;
    }
    if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
      sendError(id, -32602, 'Invalid params: arguments must be a JSON object');
      return;
    }
    const toolArgs = rawArgs || {};

    try {
      const data = executeMcpTool(toolName, toolArgs);
      sendResult(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data, null, 2),
          },
        ],
        isError: false,
      });
    } catch (err) {
      sendResult(id, {
        content: [
          {
            type: 'text',
            text: err instanceof Error ? err.message : String(err),
          },
        ],
        isError: true,
      });
    }
    return;
  }

  if (method === 'prompts/list') {
    sendResult(id, { prompts: MCP_PROMPTS });
    return;
  }

  if (method === 'prompts/get') {
    const promptName = params?.name;
    const rawArgs = params?.arguments;
    if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
      sendError(id, -32602, 'Invalid params: arguments must be a JSON object');
      return;
    }
    const promptArgs = rawArgs || {};
    try {
      const promptResult = buildMcpPromptResult(promptName, promptArgs);
      sendResult(id, promptResult);
    } catch (err) {
      sendError(id, -32602, err instanceof Error ? err.message : String(err));
    }
    return;
  }

  sendError(id, -32601, `Method not found: ${method}`);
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
    sendError(null, -32700, 'Parse error', String(err));
    return;
  }
  handleMessage(parsed);
});
