# 🌐 Kippo Trip MCP を URL で公開する（Streamable HTTP）

Meta Muse のようにクラウド上で動く AI エージェントは、利用者の PC 上で `node mcp/server.mjs` を起動できません。
URL で登録できる「リモート MCP サーバー」しか使えないため、Kippo Trip には URL で呼べる入り口も用意しています。

| 使い方 | 入り口 | 向いている場面 |
| :--- | :--- | :--- |
| **ローカル（stdio）** | `mcp/server.mjs` | Claude Code / Claude Desktop / Cursor / Antigravity など、手元の PC で AI を使う。外部通信ゼロ |
| **ローカル（HTTP）** | `mcp/http-server.mjs` | URL 登録しか受け付けないクライアントの動作確認。`127.0.0.1` だけで待ち受け |
| **公開（HTTP）** | `worker/index.js`（Cloudflare Workers） | Meta Muse・claude.ai のカスタムコネクタなど、クラウドの AI から使う |

どの入り口も同じ計算コード（`mcp/protocol.js` → `mcp/tools.js`）を使うので、結果は同じです。

---

## 🔒 プライバシーと費用の考え方

* **保存しない・記録しない**：受け取った生年月日・出発地・旅行日はその場の計算にだけ使い、保存もログ出力もしません。`wrangler.toml` では Workers Logs を無効にしています。
* **Google Maps は中継しない**：Kippo Trip の URL 版は九星気学と地理の計算だけを行い、Google Maps API は呼びません。実在スポットの検索は、利用者の AI 側に登録した Google 公式 Maps MCP（利用者自身のキー）や、AI 自身のブラウザ・検索機能に任せます。運営者のキーが他人の検索に使われることはありません。
* **無料プランなら課金されない**：Cloudflare Workers の無料プランは上限に達するとエラーを返して止まるだけで、請求は発生しません（上限は Cloudflare の料金ページで確認してください）。1 回の計算は数ミリ秒です。
* **認証なしで公開**：秘密情報を扱わないため、API キーなしで誰でも呼べる形にしています。

---

## 🚀 Cloudflare Workers に公開する

必要なもの：Cloudflare アカウント（無料）、Node.js 20 以上。

```bash
# 1. Cloudflare にログイン（ブラウザが開きます）
npx wrangler login

# 2. 公開（wrangler.toml の設定で worker/index.js が配置されます）
npx wrangler deploy
```

完了すると `https://kippo-trip-mcp.<あなたのサブドメイン>.workers.dev` が表示されます。

* ブラウザでその URL を開くと、サーバー名と MCP エンドポイントの案内が表示されます。
* **MCP クライアントに登録する URL は末尾に `/mcp` を付けたもの**です。

### 公開前にローカルで確かめる

```bash
node mcp/http-server.mjs            # http://127.0.0.1:8788/mcp
PORT=18788 node mcp/http-server.mjs # 8788 が使用中なら別のポートで
```

---

## 🔌 AI エージェントに登録する

### Claude Code

```bash
claude mcp add --transport http kippo-trip https://kippo-trip-mcp.<あなたのサブドメイン>.workers.dev/mcp
```

### 設定ファイル（Claude Desktop / Cursor など）

[mcp-config.remote.example.json](../mcp/mcp-config.remote.example.json) を参照してください。Google 公式 Maps MCP と並べて登録します。

### Meta Muse など、チャットで MCP を追加するエージェント

チャットで次のように頼みます（認証ヘッダーは不要です）。

> この MCP サーバーを追加して: `https://kippo-trip-mcp.<あなたのサブドメイン>.workers.dev/mcp`

実在スポットの検索に Google 公式 Maps MCP（`https://mapstools.googleapis.com/mcp`）も使う場合は、利用者自身の API キーを `X-Goog-Api-Key` ヘッダーとして登録します。

---

## 🧩 仕様メモ（Streamable HTTP）

* `POST /mcp`：JSON-RPC メッセージ（単体またはバッチ）を受け、`application/json` で応答します。通知だけなら `202 Accepted`。
* `GET /mcp`・`DELETE /mcp`：サーバーからのストリームもセッションも持たないため `405`。
* セッション ID（`Mcp-Session-Id`）は発行しません（ステートレス）。
* `MCP-Protocol-Version` ヘッダーは `2025-06-18` / `2025-03-26` / `2024-11-05` に対応。それ以外は `400`。
* 本文は 64KB まで（超えると `413`）。
* Origin：ローカル版はローカルホストの Origin だけを受け付けます（DNS リバインディング対策）。Workers 版はブラウザ上のクライアントからも使えるよう、どの Origin も受け付けます。
