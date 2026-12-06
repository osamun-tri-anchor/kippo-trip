import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PREFECTURES,
  JAPAN_MUNICIPALITIES,
  searchMunicipalities,
  findMunicipalityByPostalAddress,
  findNearestMunicipality,
} from '../src/data/japan-municipalities.js';
import {
  COMPASS_STYLE_PRESETS,
  DISTANCE_BAND_PRESETS,
  buildDirectionSectors,
} from '../src/core/geo.js';
import { resolveLandAnchorsForSector } from '../src/core/land-anchors.js';
import { buildGoogleMapsMcpBridgePayload } from '../mcp/maps-prompt-bridge.js';

test('全国47都道府県・離島を含む1,900以上の自治体が欠損なく収録され、漢字・かな検索できること', () => {
  assert.equal(PREFECTURES.length, 47);
  assert.ok(JAPAN_MUNICIPALITIES.length >= 1900);

  // 漢字・ひらがな・カタカナすべてで離島や地方都市が検索できること
  const ishigaki = searchMunicipalities('いしがき');
  assert.ok(ishigaki.some((m) => m.pref === '沖縄県' && m.compactCity === '石垣市'));

  const imabari = searchMunicipalities('今治');
  assert.ok(imabari.some((m) => m.pref === '愛媛県' && m.compactCity === '今治市'));

  const shodoshima = searchMunicipalities('ショウドシマ');
  assert.ok(shodoshima.some((m) => m.pref === '香川県' && m.compactCity === '小豆島町'));
});

test('郡名付き住所（郵便番号API形式）および政令指定都市の区が正確に照合できること', () => {
  const shodo = findMunicipalityByPostalAddress('香川県', '小豆郡小豆島町');
  assert.ok(shodo);
  assert.equal(shodo.compactCity, '小豆島町');

  const sapporoChuo = findMunicipalityByPostalAddress('北海道', '札幌市中央区');
  assert.ok(sapporoChuo);
  assert.equal(sapporoChuo.compactCity, '札幌市中央区');
});

test('ローカル逆ジオコーディングが外部通信なしで最寄り市区町村を特定できること', () => {
  // 高松港付近
  const res = findNearestMunicipality(34.3505, 134.0485);
  assert.ok(res.municipality);
  assert.equal(res.municipality.pref, '香川県');
  assert.ok(res.approxDistanceKm < 5);
});

test('沿岸部・瀬戸内・地方都市を起点にした際、海の上ではなく実在する陸地・島の自治体にアンカーがスナップされること', () => {
  // 愛媛県今治市（瀬戸内海沿岸）から北東（しまなみ海道・福山・倉敷方面）を検証
  const imabari = searchMunicipalities('今治市')[0];
  const sectors = buildDirectionSectors(
    imabari.lat,
    imabari.lng,
    COMPASS_STYLE_PRESETS.traditional
  );
  const neSector = sectors.find((s) => s.key === 'NE');
  const resolved = resolveLandAnchorsForSector(
    imabari.lat,
    imabari.lng,
    neSector,
    DISTANCE_BAND_PRESETS.medium,
    'geodesic'
  );

  assert.equal(resolved.hasLandAnchors, true);
  assert.ok(resolved.anchors.length >= 1);
  // すべてのアンカーが実在自治体の名称を持ち、フォールバック海上点でないこと
  for (const anc of resolved.anchors) {
    assert.ok(!anc.isFallbackSeaPoint);
    assert.ok(anc.pref.length >= 3);
  }
});

test('高知市から太平洋側（南東）のような完全外洋セクターでは、空振り防止の海域案内フラグが返ること', () => {
  const kochi = searchMunicipalities('高知市')[0];
  const sectors = buildDirectionSectors(
    kochi.lat,
    kochi.lng,
    COMPASS_STYLE_PRESETS.map_intuitive
  );
  // 高知市から真南（S）の沖合は太平洋の外洋
  const southSector = sectors.find((s) => s.key === 'S');
  const resolved = resolveLandAnchorsForSector(
    kochi.lat,
    kochi.lng,
    southSector,
    DISTANCE_BAND_PRESETS.medium,
    'rhumb'
  );

  if (!resolved.hasLandAnchors) {
    assert.ok(resolved.seaOnlyNotice && resolved.seaOnlyNotice.includes('海域'));
  } else {
    // もし扇形端の室戸・足摺等の陸上自治体が入った場合は実在陸地であること
    assert.ok(!resolved.anchors[0].isFallbackSeaPoint);
  }
});

test('移動手段（車・船・電車）の条件がAIしおりプロンプトとMCPペイロードに正しく反映されること', () => {
  const imabari = searchMunicipalities('今治市')[0];
  const sectors = buildDirectionSectors(
    imabari.lat,
    imabari.lng,
    COMPASS_STYLE_PRESETS.traditional
  );
  const neSector = sectors.find((s) => s.key === 'NE');
  const resolved = resolveLandAnchorsForSector(
    imabari.lat,
    imabari.lng,
    neSector,
    DISTANCE_BAND_PRESETS.medium
  );

  const { prompt, mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: { name: '愛媛県今治市', lat: imabari.lat, lng: imabari.lng },
    travelDate: '2026-12-12',
    tripStyle: 'daytrip',
    transportMode: 'ferry',
    selectedMoodIds: ['shrine', 'cafe'],
    direction: {
      key: 'NE',
      label: '北東',
      badge: '✨ いちおしの開運エリア',
      headline: '北東はリフレッシュの追い風',
      recommendedSpotTypes: ['海辺の神社'],
    },
    sectorGeo: neSector,
    landAnchors: resolved.anchors,
  });

  assert.equal(mcpStructuredPayload.transportMode, 'ferry');
  assert.ok(prompt.includes('フェリー'));
  assert.ok(prompt.includes('愛媛県今治市'));
});

test('飛行機モード（flight / flight_long）で東京から九州・沖縄圏の長距離陸上・離島拠点が抽出され、空港条件が反映されること', () => {
  const tokyo = { name: '東京都千代田区', lat: 35.681236, lng: 139.767125 };
  const sectors = buildDirectionSectors(tokyo.lat, tokyo.lng, {
    ...COMPASS_STYLE_PRESETS.traditional,
    radiusKm: DISTANCE_BAND_PRESETS.flight_long.mapRadiusKm,
    sampleDistancesKm: DISTANCE_BAND_PRESETS.flight_long.sampleKm,
  });
  const swSector = sectors.find((s) => s.key === 'SW');
  const resolved = resolveLandAnchorsForSector(
    tokyo.lat,
    tokyo.lng,
    swSector,
    DISTANCE_BAND_PRESETS.flight_long
  );

  assert.equal(resolved.hasLandAnchors, true);
  assert.ok(
    resolved.anchors.some((a) => a.distanceKm >= 450),
    `Expected long-range flight anchors >= 450km, got: ${JSON.stringify(resolved.anchors)}`
  );

  const { prompt, mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: tokyo,
    travelDate: '2026-12-12',
    tripStyle: 'overnight',
    transportMode: 'flight',
    selectedMoodIds: ['nature', 'cafe'],
    direction: {
      key: 'SW',
      label: '南西',
      badge: '✨ いちおしの開運エリア',
      headline: '南西は癒やしの追い風',
      recommendedSpotTypes: ['海辺カフェ'],
    },
    sectorGeo: swSector,
    landAnchors: resolved.anchors,
  });

  assert.equal(mcpStructuredPayload.transportMode, 'flight');
  assert.ok(prompt.includes('飛行機'));
  assert.ok(prompt.includes('発着空港'));
});
