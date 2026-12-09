/**
 * Kippo Trip MCP — Streamable HTTP ハンドラー（Web 標準の Request / Response だけで実装）
 *
 * MCP 仕様の Streamable HTTP トランスポートのうち、ステートレスで JSON を返す最小構成:
 *   POST /mcp   … JSON-RPC メッセージ（単体またはバッチ）を受けて application/json で応答
 *               … 通知・応答メッセージだけなら 202 Accepted（本文なし）
 *   GET  /mcp   … サーバーからの SSE ストリームは提供しないので 405
 *   DELETE /mcp … セッションを持たないので 405
 *   GET  /      … 動作確認用の短い案内テキスト
 *
 * 受け取った生年月日・住所などはその場の計算にだけ使い、保存もログ出力もしない。
 * Cloudflare Workers（worker/index.js）とローカル用 Node サーバー（mcp/http-server.mjs）の両方から使う。
 */

import {
  handleJsonRpcMessage,
  jsonRpcError,
  SERVER_INFO,
  SUPPORTED_PROTOCOL_VERSIONS,
} from './protocol.js';

export const MCP_PATH = '/mcp';
export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

const CORS_ALLOW_HEADERS = 'Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID';

/** Origin ヘッダーがローカルホストのものか（DNS リバインディング対策用） */
export function isLocalOrigin(origin) {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname.endsWith('.localhost');
  } catch {
    return false;
  }
}

function baseHeaders(origin, allowed) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (origin && allowed) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', CORS_ALLOW_HEADERS);
    headers.set('Access-Control-Expose-Headers', 'Mcp-Session-Id');
    headers.set('Access-Control-Max-Age', '86400');
    headers.set('Vary', 'Origin');
  }
  return headers;
}

function jsonResponse(body, status, headers) {
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}

function emptyResponse(status, headers) {
  return new Response(null, { status, headers });
}

async function readBodyWithLimit(request, maxBytes) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { tooLarge: true };
  if (!request.body) return { text: '' };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return { tooLarge: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return { text: new TextDecoder().decode(bytes) };
}

/**
 * @param {Request} request
 * @param {{ allowOrigin?: (origin: string) => boolean, maxBodyBytes?: number }} [options]
 *   allowOrigin: Origin ヘッダー付きのリクエストを受け付けるか。既定はローカルホストのみ。
 * @returns {Promise<Response>}
 */
export async function handleMcpHttpRequest(request, options = {}) {
  const allowOrigin = options.allowOrigin || isLocalOrigin;
  const maxBodyBytes = options.maxBodyBytes || DEFAULT_MAX_BODY_BYTES;
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const originAllowed = !origin || allowOrigin(origin);
  const headers = baseHeaders(origin, originAllowed);

  if (!originAllowed) {
    return jsonResponse(jsonRpcError(null, -32000, 'Forbidden origin'), 403, headers);
  }

  if (request.method === 'OPTIONS') {
    return emptyResponse(204, headers);
  }

  if (url.pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    const body = `${SERVER_INFO.name} ${SERVER_INFO.version}\nMCP endpoint (Streamable HTTP): ${url.origin}${MCP_PATH}\nhttps://github.com/osamun-tri-anchor/kippo-trip\n`;
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
  }

  if (url.pathname !== MCP_PATH) {
    return jsonResponse({ error: 'Not Found' }, 404, headers);
  }

  if (request.method !== 'POST') {
    headers.set('Allow', 'POST, OPTIONS');
    return jsonResponse(jsonRpcError(null, -32000, 'Method Not Allowed: this server is stateless and only accepts POST'), 405, headers);
  }

  const protocolHeader = request.headers.get('mcp-protocol-version');
  if (protocolHeader && !SUPPORTED_PROTOCOL_VERSIONS.includes(protocolHeader)) {
    return jsonResponse(
      jsonRpcError(null, -32000, `Unsupported MCP-Protocol-Version: ${protocolHeader}`, { supported: SUPPORTED_PROTOCOL_VERSIONS }),
      400,
      headers,
    );
  }

  const { text, tooLarge } = await readBodyWithLimit(request, maxBodyBytes);
  if (tooLarge) {
    return jsonResponse(jsonRpcError(null, -32600, `Request body exceeds ${maxBodyBytes} bytes`), 413, headers);
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return jsonResponse(jsonRpcError(null, -32700, 'Parse error', String(err)), 400, headers);
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return jsonResponse(jsonRpcError(null, -32600, 'Invalid Request'), 400, headers);
    }
    const responses = parsed.map(handleJsonRpcMessage).filter(Boolean);
    return responses.length ? jsonResponse(responses, 200, headers) : emptyResponse(202, headers);
  }

  const response = handleJsonRpcMessage(parsed);
  return response ? jsonResponse(response, 200, headers) : emptyResponse(202, headers);
}
