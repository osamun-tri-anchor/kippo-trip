/**
 * Kippo Trip MCP — 通信方式に依存しない JSON-RPC 2.0 ハンドラー
 *
 * stdio（mcp/server.mjs）と Streamable HTTP（mcp/http-handler.js）の両方から使う共通部分。
 * 受け取ったメッセージ 1 件に対する応答オブジェクトを返す（通知には null を返す）。
 * Node.js 専用モジュールに依存しないため、Cloudflare Workers などでもそのまま動く。
 */

import {
  MCP_TOOLS,
  MCP_PROMPTS,
  executeMcpTool,
  buildMcpPromptResult,
} from './tools.js';

export const SERVER_INFO = {
  name: 'kippo-trip-mcp',
  version: '0.3.0',
};

export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
export const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

function result(id, value) {
  return { jsonrpc: '2.0', id, result: value };
}

export function jsonRpcError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return { jsonrpc: '2.0', id, error: err };
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * JSON-RPC メッセージ 1 件を処理する。
 * @param {unknown} msg パース済みのメッセージ
 * @returns {object|null} 応答（通知・クライアントからの応答メッセージには null）
 */
export function handleJsonRpcMessage(msg) {
  if (!isPlainObject(msg) || msg.jsonrpc !== '2.0') {
    const reqId = isPlainObject(msg) && msg.id !== undefined ? msg.id : null;
    return jsonRpcError(reqId, -32600, 'Invalid Request');
  }

  // クライアントからの応答メッセージ（result / error を持ち method を持たない）は受け流す
  if (typeof msg.method !== 'string') {
    if (msg.id !== undefined && ('result' in msg || 'error' in msg)) return null;
    return jsonRpcError(msg.id !== undefined ? msg.id : null, -32600, 'Invalid Request');
  }

  const { id, method, params } = msg;

  // JSON-RPC 2.0 通知（id なし）にはレスポンスを返さない
  if (id === undefined) {
    return null;
  }

  if (method === 'initialize') {
    const requestedVersion = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
      ? requestedVersion
      : DEFAULT_PROTOCOL_VERSION;

    return result(id, {
      protocolVersion,
      capabilities: {
        tools: {},
        prompts: {},
      },
      serverInfo: SERVER_INFO,
    });
  }

  if (method === 'ping') {
    return result(id, {});
  }

  if (method === 'tools/list') {
    return result(id, { tools: MCP_TOOLS });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const rawArgs = params?.arguments;
    if (typeof toolName !== 'string' || !toolName) {
      return jsonRpcError(id, -32602, 'Invalid params: tool name is required');
    }
    if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
      return jsonRpcError(id, -32602, 'Invalid params: arguments must be a JSON object');
    }
    const toolArgs = rawArgs || {};

    try {
      const data = executeMcpTool(toolName, toolArgs);
      return result(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify(data, null, 2),
          },
        ],
        isError: false,
      });
    } catch (err) {
      return result(id, {
        content: [
          {
            type: 'text',
            text: err instanceof Error ? err.message : String(err),
          },
        ],
        isError: true,
      });
    }
  }

  if (method === 'prompts/list') {
    return result(id, { prompts: MCP_PROMPTS });
  }

  if (method === 'prompts/get') {
    const promptName = params?.name;
    const rawArgs = params?.arguments;
    if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
      return jsonRpcError(id, -32602, 'Invalid params: arguments must be a JSON object');
    }
    const promptArgs = rawArgs || {};
    try {
      return result(id, buildMcpPromptResult(promptName, promptArgs));
    } catch (err) {
      return jsonRpcError(id, -32602, err instanceof Error ? err.message : String(err));
    }
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
