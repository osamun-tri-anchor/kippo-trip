import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COMPASS_STYLE_PRESETS,
  getMagneticDeclinationOffsetDeg,
  calculateBearingAndDistance,
  computeDestinationPoint,
  buildDirectionSectors,
  classifyPointDirection,
} from '../src/core/geo.js';
import { buildGoogleMapsMcpBridgePayload } from '../mcp/maps-prompt-bridge.js';

test('日本各地の地磁気偏角オフセットが妥当な西偏レンジ（-5度〜-10度）に収まること', () => {
  const tokyoOffset = getMagneticDeclinationOffsetDeg(35.6812, 139.7671);
  assert.ok(tokyoOffset < -6.8 && tokyoOffset > -8.0, `Tokyo offset: ${tokyoOffset}`);

  const sapporoOffset = getMagneticDeclinationOffsetDeg(43.0686, 141.3507);
  assert.ok(sapporoOffset < -9.0 && sapporoOffset > -10.5, `Sapporo offset: ${sapporoOffset}`);

  const nahaOffset = getMagneticDeclinationOffsetDeg(26.2124, 127.6809);
  assert.ok(nahaOffset < -4.5 && nahaOffset > -5.8, `Naha offset: ${nahaOffset}`);
});

test('伝統の開運スタイル（30/60度分割）と地図アプリ直感スタイル（45度均等）の角度合計が360度であること', () => {
  const tradSectors = buildDirectionSectors(35.6812, 139.7671, COMPASS_STYLE_PRESETS.traditional);
  assert.equal(tradSectors.length, 8);
  const tradSum = tradSectors.reduce((acc, s) => acc + s.spanDeg, 0);
  assert.equal(tradSum, 360);
  assert.equal(tradSectors.find((s) => s.key === 'N').spanDeg, 30);
  assert.equal(tradSectors.find((s) => s.key === 'SE').spanDeg, 60);

  const intuitiveSectors = buildDirectionSectors(
    35.6812,
    139.7671,
    COMPASS_STYLE_PRESETS.map_intuitive
  );
  const intuitiveSum = intuitiveSectors.reduce((acc, s) => acc + s.spanDeg, 0);
  assert.equal(intuitiveSum, 360);
  for (const s of intuitiveSectors) {
    assert.equal(s.spanDeg, 45);
  }
});

test('出発地から進んだ目標地点の逆算距離・方位角が大圏航路および等角航路で一致すること', () => {
  const origin = { lat: 35.681236, lng: 139.767125 }; // 東京駅

  for (const lineType of ['geodesic', 'rhumb']) {
    const dest = computeDestinationPoint(origin.lat, origin.lng, 135, 120, lineType);
    const back = calculateBearingAndDistance(
      origin.lat,
      origin.lng,
      dest.lat,
      dest.lng,
      lineType
    );
    assert.ok(Math.abs(back.distanceKm - 120) < 0.6, `Distance diff (${lineType}): ${back.distanceKm}`);
    assert.ok(Math.abs(back.azimuthDeg - 135) < 0.2, `Azimuth diff (${lineType}): ${back.azimuthDeg}`);
  }
});

test('東京駅から見た鎌倉・日光の方角分類が正確であること', () => {
  const tokyo = { lat: 35.681236, lng: 139.767125 };
  const kamakura = { lat: 35.3192, lng: 139.5467 }; // 南西 (約206度, 約45km)
  const nikko = { lat: 36.7579, lng: 139.5988 }; // 北 (約353度, 約120km)

  const kamakuraClass = classifyPointDirection(
    tokyo.lat,
    tokyo.lng,
    kamakura.lat,
    kamakura.lng,
    COMPASS_STYLE_PRESETS.traditional
  );
  assert.equal(kamakuraClass.directionKey, 'SW');
  assert.ok(kamakuraClass.distanceKm > 40 && kamakuraClass.distanceKm < 50);

  const nikkoClass = classifyPointDirection(
    tokyo.lat,
    tokyo.lng,
    nikko.lat,
    nikko.lng,
    COMPASS_STYLE_PRESETS.traditional
  );
  assert.equal(nikkoClass.directionKey, 'N');
  assert.ok(nikkoClass.distanceKm > 115 && nikkoClass.distanceKm < 126);
});

test('Google Maps MCP 連携ペイロードが座標・方角情報を欠損なく生成すること', () => {
  const sectors = buildDirectionSectors(35.681236, 139.767125, COMPASS_STYLE_PRESETS.traditional);
  const seSector = sectors.find((s) => s.key === 'SE');

  const { prompt, mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: { name: '東京駅', lat: 35.681236, lng: 139.767125 },
    travelDate: '2026-12-12',
    tripStyle: 'daytrip',
    selectedMoodIds: ['shrine', 'cafe'],
    direction: {
      key: 'SE',
      label: '南東',
      badge: '✨ いちおしの開運エリア',
      headline: '南東は「良縁」の強い追い風が吹く方角',
      recommendedSpotTypes: ['縁結びの社', '海沿いカフェ'],
    },
    sectorGeo: seSector,
    targetSpotName: '勝浦・一宮',
  });

  assert.equal(mcpStructuredPayload.schema, 'kippo-trip.maps-mcp-request.v2');
  assert.equal(mcpStructuredPayload.auspiciousDirection.key, 'SE');
  assert.equal(mcpStructuredPayload.searchAnchors.length, 2);
  assert.ok(prompt.includes('東京駅'));
  assert.ok(prompt.includes('勝浦・一宮'));
});
