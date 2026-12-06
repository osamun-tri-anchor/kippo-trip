import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(__dirname, '../mcp/server.mjs');

/**
 * 実際に mcp/server.mjs を子プロセスとして起動し、改行区切り JSON-RPC 2.0 メッセージ群をやり取りするヘルパー
 */
function runMcpSession(linesToSend) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [serverPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', reject);
    child.on('close', (code) => {
      const messages = stdout
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      resolve({ code, messages, stderr });
    });

    for (const line of linesToSend) {
      child.stdin.write(typeof line === 'string' ? `${line}\n` : `${JSON.stringify(line)}\n`);
    }
    child.stdin.end();
  });
}

test('Kippo Trip MCP サーバーの stdio ハンドシェイク・4ツール・プロンプト・エラー処理が仕様通り動作すること', async () => {
  const { code, messages, stderr } = await runMcpSession([
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      },
    },
    // 通知（id なし）にはレスポンスを返さないこと
    { jsonrpc: '2.0', method: 'notifications/initialized', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'resolve_japan_origin', arguments: { query: 'いしがき' } },
    },
    {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'get_auspicious_travel_plan',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          originQuery: '東京駅',
          tripStyle: 'overnight',
          transportMode: 'flight',
          moods: ['onsen', 'nature'],
        },
      },
    },
    {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'check_destination_direction',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          originQuery: '東京駅',
          destinationQuery: '屋久島',
          tripStyle: 'overnight',
        },
      },
    },
    {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'list_curated_spots_in_direction',
        arguments: {
          originQuery: '今治',
          directionKey: 'NE',
          transportMode: 'ferry',
        },
      },
    },
    {
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'resolve_japan_origin',
        arguments: { query: '存在しない架空の街XYZ' },
      },
    },
    { jsonrpc: '2.0', id: 9, method: 'prompts/list' },
    {
      jsonrpc: '2.0',
      id: 10,
      method: 'prompts/get',
      params: {
        name: 'plan_lucky_weekend_trip',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          origin: '愛媛県今治市',
          transportMode: 'ferry',
        },
      },
    },
    { jsonrpc: '2.0', id: 11, method: 'unknown/method' },
    '{not valid json',
  ]);

  assert.equal(code, 0);
  assert.equal(stderr, '');
  // 通知1件を除く12件のリクエスト/不正JSONに対し12件のレスポンスが返ること
  assert.equal(messages.length, 12);

  const byId = Object.fromEntries(messages.filter((m) => m.id !== null).map((m) => [m.id, m]));

  // 1: initialize
  assert.equal(byId[1].result.protocolVersion, '2025-03-26');
  assert.equal(byId[1].result.serverInfo.name, 'kippo-trip-mcp');

  // 2: ping
  assert.deepEqual(byId[2].result, {});

  // 3: tools/list
  assert.equal(byId[3].result.tools.length, 4);

  // 4: resolve_japan_origin
  assert.equal(byId[4].result.isError, false);
  const ishigaki = JSON.parse(byId[4].result.content[0].text);
  assert.equal(ishigaki.name, '沖縄県石垣市');

  // 5: get_auspicious_travel_plan (flight + Google公式Maps MCP 連携ガイド)
  assert.equal(byId[5].result.isError, false);
  const rawPlanText = byId[5].result.content[0].text;
  const plan = JSON.parse(rawPlanText);
  assert.equal(plan.schema, 'kippo-trip.mcp-response.v2');
  assert.equal(plan.transportMode, 'flight');
  assert.equal(
    plan.nextGoogleMapsMcpSteps.targetServerEndpoint,
    'https://mapstools.googleapis.com/mcp'
  );
  assert.equal(plan.nextGoogleMapsMcpSteps.costOptimizationGuidance.targetMaxMapsCalls, 8);
  assert.ok(plan.nextGoogleMapsMcpSteps.costOptimizationGuidance.rules.length >= 3);
  assert.ok(plan.auspiciousDirections.length >= 2);
  // 禁止専門用語がレスポンス文字列に一切含まれないこと
  for (const forbidden of ['五黄殺', '暗剣殺', '歳破', '月破', '本命殺', '的殺', '祐気取り']) {
    assert.ok(!rawPlanText.includes(forbidden), `Forbidden term leaked: ${forbidden}`);
  }

  // 6: check_destination_direction (東京 -> 屋久島)
  assert.equal(byId[6].result.isError, false);
  const yakushimaCheck = JSON.parse(byId[6].result.content[0].text);
  assert.equal(yakushimaCheck.directionKey, 'SW');
  assert.equal(yakushimaCheck.tier, 'good');
  assert.ok(yakushimaCheck.distanceKm > 950 && yakushimaCheck.distanceKm < 1100);

  // 7: list_curated_spots_in_direction (今治 -> 北東)
  assert.equal(byId[7].result.isError, false);
  const imabariNe = JSON.parse(byId[7].result.content[0].text);
  assert.equal(imabariNe.hasLandAnchors, true);
  assert.ok(imabariNe.landAnchors.length >= 1);

  // 8: 存在しない地名でもクラッシュせず isError: true で丁寧に返すこと
  assert.equal(byId[8].result.isError, true);
  assert.ok(byId[8].result.content[0].text.includes('見つかりませんでした'));

  // 9 & 10: prompts
  assert.equal(byId[9].result.prompts[0].name, 'plan_lucky_weekend_trip');
  assert.ok(byId[10].result.messages[0].content.text.includes('愛媛県今治市'));

  // 11: Method not found (-32601)
  assert.equal(byId[11].error.code, -32601);

  // Parse error (-32700)
  const parseErr = messages.find((m) => m.id === null);
  assert.equal(parseErr.error.code, -32700);
});

test('MCP 入力バリデーション：緯度経度逆転・片側欠損・不正enum・自治体優先一致・不正JSON-RPC型を適切に処理すること', async () => {
  const { code, messages } = await runMcpSession([
    // 1: 緯度・経度が逆（GeoJSON順の取り違え）→ isError: true で自己修正ヒントを返すこと
    {
      jsonrpc: '2.0',
      id: 101,
      method: 'tools/call',
      params: {
        name: 'get_auspicious_travel_plan',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          originLat: 139.767125,
          originLng: 35.681236,
        },
      },
    },
    // 2: originLat のみ指定（originLng 欠損）→ 無言フォールバックせず isError: true
    {
      jsonrpc: '2.0',
      id: 102,
      method: 'tools/call',
      params: {
        name: 'get_auspicious_travel_plan',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          originLat: 35.681236,
        },
      },
    },
    // 3: 不正な transportMode enum → isError: true
    {
      jsonrpc: '2.0',
      id: 103,
      method: 'tools/call',
      params: {
        name: 'get_auspicious_travel_plan',
        arguments: {
          birthDate: '1997-05-15',
          travelDate: '2026-12-12',
          transportMode: 'rocket',
        },
      },
    },
    // 4: "一宮" が観光スポット部分一致ではなく自治体（愛知県一宮市）に優先解決されること
    {
      jsonrpc: '2.0',
      id: 104,
      method: 'tools/call',
      params: {
        name: 'resolve_japan_origin',
        arguments: { query: '一宮' },
      },
    },
    // 5: arguments に配列を渡した不正パラメータ → -32602
    {
      jsonrpc: '2.0',
      id: 105,
      method: 'tools/call',
      params: { name: 'resolve_japan_origin', arguments: ['invalid'] },
    },
    // 6: JSON-RPC の method 欠損 → -32600
    { jsonrpc: '2.0', id: 106 },
  ]);

  assert.equal(code, 0);
  const byId = Object.fromEntries(messages.map((m) => [m.id, m]));

  assert.equal(byId[101].result.isError, true);
  assert.ok(byId[101].result.content[0].text.includes('-90〜90'));

  assert.equal(byId[102].result.isError, true);
  assert.ok(byId[102].result.content[0].text.includes('両方セット'));

  assert.equal(byId[103].result.isError, true);
  assert.ok(byId[103].result.content[0].text.includes('transportMode'));

  assert.equal(byId[104].result.isError, false);
  const ichinomiya = JSON.parse(byId[104].result.content[0].text);
  assert.equal(ichinomiya.name, '愛知県一宮市');

  assert.equal(byId[105].error.code, -32602);
  assert.equal(byId[106].error.code, -32600);
});
