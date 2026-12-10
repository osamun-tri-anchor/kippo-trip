# 🗺️ Google 公式 Maps MCP × Kippo Trip 連携ガイド（0円検証対応）

2026年12月に正式提供された Google Maps Platform の公式 MCP サーバー（`https://mapstools.googleapis.com/mcp`）と、**Kippo Trip MCP サーバー**を並べてAIエージェントに登録することで、**「正確な吉方位・海上回避座標」×「最新のGoogleマップ場所・ルート・天気・花粉」**が一体となった開運ご褒美旅コンシェルジュが動きます。

---

## 💡 この2台構成がすごい理由

| MCPサーバー | 担当する役割 | 料金・リスク |
| :--- | :--- | :--- |
| **`kippo-trip`**（本リポジトリ） | 二十四節気・九星盤・磁北補正・大圏航路・海上回避した全国1,916自治体の拠点座標を**ハルシネーションゼロ**で算出 | **完全0円**（ローカル実行なら外部通信ゼロ。クラウドの AI 向けに URL で公開する方法は [remote-mcp.md](./remote-mcp.md)） |
| **`maps-experience-agent-tools`**（Google公式） | `search_places` / `compute_routes` / `search_along_route` / `lookup_weather`（花粉は `capabilities` に `POLLEN` を指定）で実在の神社・温泉・カフェ・移動時間・天気・花粉を取得 | **Maps Demo Key（クレカ不要・日次上限で自動停止）** または **Essentials 月10,000回無料枠** |

---

## 🚀 3ステップで始める（お財布ノーダメージ構成）

### Step 1：Google の「Maps Demo Key」を用意する（クレカ不要）
まずは手元のテストやデモ動画撮影用に、個人の Google アカウント（`@gmail.com`）で発行できる **Maps Demo Key** を利用するのが一番安全です。

* クレジットカードや請求先アカウントを紐づけずに発行でき、1日の上限に達すると翌日まで安全に停止するため、**意図しない課金事故が物理的にゼロ**です。
* ※口コミ要約や `search_along_route`（ルート沿い検索）などの Pro 機能も試したい場合は、ご自身の Google Cloud プロジェクトで月間無料枠（Essentials 月10,000回／Pro 月5,000回）の範囲内＋予算アラート設定のうえ標準 API キーをご利用ください。

### Step 2：MCPクライアントに設定を貼り付ける
Claude Desktop / Cursor / Antigravity などの MCP 設定ファイルに、[mcp-config.example.json](../mcp/mcp-config.example.json) の内容を貼り付け、パスとAPIキーを自分の環境に書き換えます。

```json
{
  "mcpServers": {
    "kippo-trip": {
      "command": "node",
      "args": ["/あなたのパス/kippo-trip/mcp/server.mjs"]
    },
    "maps-experience-agent-tools": {
      "url": "https://mapstools.googleapis.com/mcp",
      "headers": {
        "X-Goog-Api-Key": "ここにMaps Demo KeyまたはAPIキー"
      }
    }
  }
}
```

> **ポイント**: `kippo-trip` は Node.js 標準モジュールのみで動くため、`npm install` は一切不要です。

---

## ✨ 試して楽しいプロンプト例

設定できたら、AIチャットにそのまま話しかけてみてください。

1. **週末の車ドライブ＋寄り道スポット**
   > 1997年5月15日生まれです。今度の土曜日（2026-12-12）に愛媛県今治市から車で日帰りドライブに行きたい！Kippo Trip で開運エリアを調べて、Google Maps で評価の高い神社とカフェ、道中の寄り道スポットと天気込みの旅のしおりを作って。
2. **飛行機で遠くへご褒美ステイ**
   > 1997年5月15日生まれ、東京発で12月12日から1泊2日の飛行機旅をしたいです。追い風が吹く方角のリゾートを Kippo Trip と Google Maps で調べて、温泉と絶景カフェのモデルコースを提案して！
3. **行きたい場所の方角チェック**
   > 1997年5月15日生まれです。2026-12-12に東京から「屋久島」に1泊旅行したいんだけど、私にとって追い風の方角かな？

---

## 🛡️ OSSメンテナー向け：0円運営を守る鉄則

* **Web公開版に自分の課金APIキーを埋め込まない**：一般公開するWeb画面（`index.html`）は完全0円の国土地理院地図＋ローカル自治体データのまま維持し、Google Maps MCP 連携は「各ユーザーが自分のAI環境＆自分のキーで繋ぐ（BYOK）」形を守ることで、バズっても維持費0円をキープできます。
* **APIキーは絶対にGitにコミットしない**：設定ファイルのキー部分はプレースホルダーのまま管理してください。
