/**
 * Kippo Trip MCP — Cloudflare Workers エントリー
 *
 * `npx wrangler deploy` で https://kippo-trip-mcp.<あなたのサブドメイン>.workers.dev/mcp に公開される。
 * 計算だけを行い、Google Maps などの外部 API は呼ばない（APIキー不要・課金なし）。
 * 受け取った内容は保存もログ出力もしない。
 *
 * ブラウザ上の MCP クライアント（MCP Inspector など）からも使えるよう、どの Origin も受け付ける。
 * 秘密情報を扱わず、Cookie などの認証も使わないステートレスな公開 API のため。
 */

import { handleMcpHttpRequest } from '../mcp/http-handler.js';

export default {
  fetch(request) {
    return handleMcpHttpRequest(request, { allowOrigin: () => true });
  },
};
