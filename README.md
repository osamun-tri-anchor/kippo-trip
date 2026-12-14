# ✨ Kippo Trip（きっぽうトリップ）

[![License: MIT](https://img.shields.io/badge/License-MIT-b84b39.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-18687a.svg)](./package.json)
[![MCP Compatible](https://img.shields.io/badge/MCP-stdio%20%7C%20HTTP%20%2B%20Google%20Maps%20MCP-876627.svg)](./docs/google-maps-mcp-guide.md)
[![Accessibility](https://img.shields.io/badge/A11y-WCAG%20AAA%20%2F%20CUD-323a46.svg)](./tests/a11y.test.mjs)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-b84b39.svg)](https://osamun-tri-anchor.github.io/kippo-trip/)
[![M8ven Score](https://m8ven.ai/badge/mcp/osamun-tri-anchor-kippo-trip-6knuau?v=459e863f80edaa8fb3bd78beab5a5883)](https://m8ven.ai/mcp/osamun-tri-anchor-kippo-trip-6knuau?s=readme)

> **Kippo Trip** is a free, open-source weekend travel compass for Japan,
> powered by deterministic Nine Star Ki (Kyusei Kigaku) calculation —
> solar terms verified against Japan's national ephemeris, real towns in
> every auspicious direction, zero dependencies, and an MCP server so AI
> agents never have to guess a bearing.
> 👉 Try it in your browser (no install): https://osamun-tri-anchor.github.io/kippo-trip/

> **「次の休み、どこ行こう？」に心地よい追い風を。**  
> 旅行雑誌をめくるような体験で吉方位エリアとご褒美旅プランが見つかる、**完全0円運営・外部依存ゼロ**のおでかけコンパス ＆ **Google Maps Platform 公式 MCP 連携サーバー**。
>
> 👉 **🌐 今すぐブラウザで試す（完全無料・インストール不要）**：**https://osamun-tri-anchor.github.io/kippo-trip/**

---

## 📸 スクリーンショット

| 関東エリア × 色覚サポート（くっきり表示） | 飛行機モード（日本列島・大圏航路スケール） |
| :---: | :---: |
| ![関東エリアの色覚サポート表示](./docs/images/demo-cud-map.png) | ![飛行機モードの日本列島スケール表示](./docs/images/demo-flight-map.png) |

<details>
<summary>🏠 地方・瀬戸内エリアでの「自宅ピン微調整＆実在の街アンカー」画面も見る</summary>

![四国・瀬戸内エリアの自宅ピン微調整と街アンカー](./docs/images/demo-regional-map.png)

</details>

---

## 🌿 なぜ作ったか（Architecture & Design Philosophy）

週末の旅行先や神社・温泉・カフェ巡りを決めるとき、従来の九星気学サイトと生成AIにはそれぞれ課題がありました。

1. **従来の占いサイトは専門用語だらけで怖い・使いにくい**  
   難解な漢字や流派設定がハードルになりやすく、さらに方位線を引いた後に Googleマップや天気予報を別タブで行き来する手間がありました。
2. **生成AI単体に聞くと暦・方位角でハルシネーションが起きる**  
   LLM だけでは二十四節気（立春などの節入り）や地球の丸み・磁北偏角を含む正確な方位判定を高確率で誤ります。

**Kippo Trip** は **「決定的な天文・幾何計算コード」と「Google Maps 公式 MCP × AIエージェント」の役割分担** でこれを解決します。

* **裏側の計算は本格派**：二十四節気（太陽視黄経・国立天文台暦要項と数分以内一致）、年盤・月盤・日盤（夏至・冬至の陽遁／陰遁切替）、国土地理院モデルに基づく地磁気偏角（磁北）、大圏航路／等角航路をコードで決定論的に算出。
* **表の体験は「旅行雑誌」**：怖い専門用語は一切出さず、「✨ いちおしの開運エリア」「🌿 心地いい追い風エリア」「☕ ふだん通り楽しめる方角」「🌙 今回はお休みの方角」の4区分を **CUD（カラーユニバーサルデザイン）配色＋線種＋斜線／ドット模様＋地図上ピルラベル** で案内（WCAG AAA 基準クリア）。
* **全国1,916自治体対応 ＆ 運用コスト0円**：47都道府県・全1,916市区町村（離島・町村含む）の CC0 オープンデータを同梱。市区町村リスト・地名かな検索・現在地取得（ローカル逆引き）・地図タップ／🏠ピンドラッグ・端末内保存は**外部通信ゼロ＆完全0円**で動作します（7桁郵便番号検索を使ったときのみ、無料の公開静的JSONへ郵便番号・市区町村名を照会します）。
* **飛行機・車・船・電車の4移動手段 ＆ 海上空振り防止**：開運方角の計算座標が海のど真ん中に落ちないよう、扇形内の実在の街・港町・離島へ自動スナップします。

---

## 🗺️ Google Maps Platform 公式 MCP との2台連携

外部パッケージ依存ゼロの MCP サーバー（`mcp/server.mjs`）を同梱しています。  
Google 公式のホスト型 MCP サーバー（`https://mapstools.googleapis.com/mcp`）と並べて Claude Desktop / Antigravity / Cursor に登録するだけで、AI が自動で **「正確な吉方位・実在拠点算出 → 実在スポット・ルート・天気検索 → 各スポットの方角検算 → 旅行雑誌風のしおり生成」** まで一気通貫で実行します。

```json
{
  "mcpServers": {
    "kippo-trip": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/kippo-trip/mcp/server.mjs"]
    },
    "maps-experience-agent-tools": {
      "url": "https://mapstools.googleapis.com/mcp",
      "headers": {
        "X-Goog-Api-Key": "YOUR_MAPS_DEMO_KEY_OR_API_KEY"
      }
    }
  }
}
```

* 🌐 **URL で公開する（Meta Muse などクラウドの AI 向け）**：Cloudflare Workers の無料プランに載せて、`https://…workers.dev/mcp` を登録するだけで使えます。受け取った生年月日・住所は保存しません → [docs/remote-mcp.md](./docs/remote-mcp.md)
* 📖 **0円検証ガイド（クレカ不要 Maps Demo Key 対応）**：[docs/google-maps-mcp-guide.md](./docs/google-maps-mcp-guide.md)
* 🌿 **実働デモ出力サンプル（東京→湯河原ドライブ特集）**：[docs/demo-yugawara-sample.md](./docs/demo-yugawara-sample.md)
* 🧰 **提供 MCP ツール**：`resolve_japan_origin` / `get_auspicious_travel_plan` / `check_destination_direction` / `list_curated_spots_in_direction`（＋プロンプト `plan_lucky_weekend_trip`、Maps API 呼び出し省エネ最適化ガイド付き）

---

## 🚀 すぐ試す（ローカル起動 / インストール不要）

ビルドも `npm install` も不要です。

```bash
# 1. ローカルWebプレビューを起動（http://localhost:8787）
python3 -m http.server 8787

# 2. テスト実行（暦要項検算・方位計算・WCAGコントラスト・トンマナ検証・MCP stdio 結合テスト）
npm test

# 3. CLIから開運エリアと実在拠点を取得（全国の市区町村・4移動手段に対応）
node bin/kippo-cli.mjs --birth 1997-05-15 --date 2026-12-12 --origin 今治 --transport ferry --json
```

### GitHub Pages での無料公開
リポジトリを Fork / Push し、`Settings > Pages > Source` で **`Deploy from a branch`（`main` / `/ (root)`）** を選ぶだけで、ビルド不要のまま無料Webアプリとして公開されます。

---

## 🧭 方角スタイルの切り替え（流派対応）

専門用語を知らなくても直感で選べる2つのスタイルに加え、こだわり派向けの個別調整にも対応しています。

| スタイル名 | 向いている人 | 内部の計算仕様 |
| :--- | :--- | :--- |
| **🧭 伝統の開運スタイル（初期値）** | 日本の定番の開運旅・気学の本と同じ感覚で見たい方 | 磁北（西偏補正あり）／東西南北30°・四隅60°／球面（大圏航路） |
| **🗺️ 地図アプリ直感スタイル** | スマホの地図の真上を北としてシンプルに8等分で見たい方 | 真北／8方位45°均等／メルカトル図法（等角航路） |

> **日盤の陽遁／陰遁と「閏（240日区間）」の仕様について**  
> 日盤は「冬至に最も近い甲子＝陽遁始め（一白から順行）」「夏至に最も近い甲子＝陰遁始め（九紫から逆行）」を基準に算出しています。太陽年と六十干支の周期差により約11年に1度発生する240日区間（次回：2031年5月24日〜2032年1月19日の陰遁区間）については、流派によって閏の扱いが分かれるため、本プロジェクトでは次の切替甲子日までそのまま継続計算する仕様を採用しています。

---

## ⚖️ 吉凶判定の方針（流派について）

九星気学は大正期に体系化されて以降、多くの会派・先生ごとに枝分かれしており、どれか一つが「正統」と決まっているわけではありません。Kippo Trip は**特定の流派には属さず**、次の方針で判定規則を選んでいます。

1. **主な流派で共通している規則だけを採用する**
2. **流派によって意見が分かれる点は、慎重な側（凶方位を避ける側）に寄せる**
3. **鑑定の厳密さを競う道具ではなく、旅のきっかけづくりを目的とする**（結果は娯楽・参考情報としてお楽しみください）

### 採用している共通規則

* **大凶方位**：五黄殺・暗剣殺・破（歳破／月破／日破）・本命殺・本命的殺
* **吉方位**：本命星に対して相生（生気・退気）または比和の星が回る方位。月命星とも相性が良い方位を「いちおし」とします
* **盤の重さ**：年盤 ＞ 月盤 ＞ 日盤。旅の長さに応じて主に見る盤を変えます

| 旅のスタイル | 主に見る盤（凶なら「お休み」） | 補助の盤 | 補助の盤が凶のとき |
| :--- | :--- | :--- | :--- |
| 日帰り | 日盤 | 月盤 | 「ふだん通り」に格下げ（おすすめから除外） |
| お泊まり（1泊〜） | 月盤 | 日盤（出発日） | 「お休み」 |

年盤は引越し・移住など長期の移転で重視される盤のため、短期の旅行判定には用いていません（内部の参考値としてのみ算出）。

### 流派で分かれる点と、本プロジェクトの選択

| 論点 | 本プロジェクトの選択 |
| :--- | :--- |
| お泊まり旅で出発日の日盤の凶をどこまで避けるか | 「お休み」にする（慎重側） |
| 月命殺・月命的殺の扱い | 小さな凶として扱い、「ふだん通り」に格下げ |
| 陰遁期間の日盤の星の配置 | 年盤・月盤と同じく順行で配置 |
| 約11年に1度の240日区間（閏）の扱い | 次の切替甲子日までそのまま継続計算（上記参照） |
| 小児殺・定位対冲など、その他の凶 | 判定に用いない |

お泊まり旅では、月盤と日盤の凶が重なって**8方位すべてが「お休み」になる日**があります（試算では約8%）。日盤は毎日変わるため、その場合は前後の近い日付からおすすめ方位が出る日を自動で案内します（多くは前後1日で解消します）。

---

## 🤝 コントリビュート歓迎

おすすめスポットの提案（非エンジニア大歓迎！）やコード改善の方法は [CONTRIBUTING.md](./CONTRIBUTING.md) をご覧ください。

---

## 🌍 English Summary

**Kippo Trip** is a zero-dependency open-source weekend travel compass and MCP server combining traditional Japanese **Nine Star Ki (*Kyusei Kigaku*)** astronomy with **Google Maps Platform's official Maps Experience agent tools (`https://mapstools.googleapis.com/mcp`)**:

- **Zero-Hallucination Core**: Deterministic *24 Sekki* solar-term calculation (verified within minutes against NAOJ ephemeris), Year/Month/Day boards (*Yoton/Inton*), Japanese geomagnetic declination, geodesic/rhumb-line polygons, and sea-avoiding real-town anchor snapping across all **1,916 Japanese municipalities** (CC0 data).
- **Editorial & Accessible Web UI**: Zero-cost static web app (GSI Pale Map + OpenStreetMap + offline SVG fallback), CUD colorblind-safe palette with distinct line/hatch/dot textures & on-map pill labels (WCAG AAA verified), supporting Car / Transit / Flight (up to 2,200 km) / Ferry modes.
- **School-Neutral Judgment Policy**: Not affiliated with any particular Kigaku school. Uses only rules shared across major schools (major taboo directions, element harmony, board weight Year > Month > Day); day trips are judged by the Day board (Month as secondary), overnight trips by the Month board (departure-day Day board as secondary). Where schools disagree, the cautious option is chosen. Intended for travel inspiration and entertainment.
- **Zero-Dependency MCP Server (`mcp/server.mjs`)**: Standard stdio JSON-RPC 2.0 server with 4 deterministic tools (`resolve_japan_origin`, `get_auspicious_travel_plan`, `check_destination_direction`, `list_curated_spots_in_direction`) and built-in Maps API call-budget optimization guidance (`kippo-trip.maps-mcp-request.v2`).
- **Remote MCP over Streamable HTTP (`worker/index.js`)**: The same tools can be deployed to Cloudflare Workers' free plan and registered by URL (`https://…workers.dev/mcp`) in cloud agents such as Meta Muse. Stateless, keyless, and no inputs are stored or logged. See [docs/remote-mcp.md](./docs/remote-mcp.md).

## 📄 License & Open Data Credits

* Source Code: [MIT License](./LICENSE)
* Municipality Coordinates Dataset: [`code4fukui/localgovjp`](https://github.com/code4fukui/localgovjp) (CC0 1.0 Universal / Public Domain)
* Optional Postal Code Lookup (static JSON, used only when searching by 7-digit postal code): [`jp-postal-code-api`](https://github.com/ttskch/jp-postal-code-api) / [Geolonia Japanese Addresses](https://github.com/geolonia/japanese-addresses)
* Map Tiles: 国土地理院（淡色地図） / OpenStreetMap contributors
