import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CURATED_DESTINATIONS,
  DEPARTURE_PRESETS,
} from '../src/core/destinations.js';
import { evaluateTravelDirections } from '../src/core/kyusei.js';
import { buildDirectionSectors } from '../src/core/geo.js';
import { JAPAN_MUNICIPALITIES, PREFECTURES } from '../src/data/japan-municipalities.js';
import { buildGoogleMapsMcpBridgePayload } from '../mcp/maps-prompt-bridge.js';
import {
  CURATED_DESTINATIONS_EN,
  PREFECTURES_EN_BY_PID,
  STAR_PROFILES_EN,
  STATION_EN_BY_ID,
  UI_COPY,
  formatMunicipalityFullEn,
  localizeDirectionEn,
  localizeSpotEn,
} from '../src/i18n/messages.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JA_CHAR_RE = /[ぁ-んァ-ヶ一-龥]/;

test('UI_COPY ja and en keys match identically and src/i18n/messages.js has zero decorative UI emojis', () => {
  assert.deepEqual(Object.keys(UI_COPY.en).sort(), Object.keys(UI_COPY.ja).sort());
  const src = fs.readFileSync(path.join(ROOT, 'src/i18n/messages.js'), 'utf8');
  const uiEmojiRe = /(?!↗)\p{Extended_Pictographic}/u;
  assert.equal(uiEmojiRe.test(src), false, 'src/i18n/messages.js must not contain decorative UI emojis');
});

test('All 47 prefectures, 1,916 municipalities, 12 stations, 9 personas, and 58 curated destinations localize cleanly to English', () => {
  for (const p of PREFECTURES) {
    const en = PREFECTURES_EN_BY_PID[p.pid];
    assert.ok(en && !JA_CHAR_RE.test(en), `Invalid EN prefecture for pid=${p.pid}: ${en}`);
  }

  assert.ok(JAPAN_MUNICIPALITIES.length >= 1900);
  for (const m of JAPAN_MUNICIPALITIES) {
    const en = formatMunicipalityFullEn(m);
    assert.ok(en.length > 3, `Empty EN municipality for ${m.id}`);
    assert.equal(JA_CHAR_RE.test(en), false, `Untranslated Japanese in EN municipality ${m.id}: ${en}`);
  }

  // Designated cities whose city or ward names contain "し" (Hiroshima, Kitakyushu, Shizuoka Shimizu)
  const hiroshimaNaka = JAPAN_MUNICIPALITIES.find((m) => m.id === 'muni-34101');
  const kitakyushuKokura = JAPAN_MUNICIPALITIES.find((m) => m.id === 'muni-40106');
  const shizuokaShimizu = JAPAN_MUNICIPALITIES.find((m) => m.id === 'muni-22103');
  assert.equal(formatMunicipalityFullEn(hiroshimaNaka), 'Hiroshima (Naka Ward), Hiroshima');
  assert.equal(formatMunicipalityFullEn(kitakyushuKokura), 'Kitakyushu (Kokurakita Ward), Fukuoka');
  assert.equal(formatMunicipalityFullEn(shizuokaShimizu), 'Shizuoka (Shimizu Ward), Shizuoka');

  // Regional fallback auto-anchor town spot suffix stripping ("今治市エリア" -> "Imabari City Area")
  const fallbackSpotEn = localizeSpotEn({
    id: 'town-muni-38202',
    name: '今治市エリア',
    kana: 'いまばりし',
    pref: '愛媛県',
  });
  assert.equal(fallbackSpotEn.name, 'Imabari City Area');
  assert.equal(fallbackSpotEn.pref, 'Ehime');

  for (const st of DEPARTURE_PRESETS) {
    const en = STATION_EN_BY_ID[st.id];
    assert.ok(en && !JA_CHAR_RE.test(en.name), `Missing EN station for ${st.id}`);
  }

  for (let s = 1; s <= 9; s++) {
    const p = STAR_PROFILES_EN[s];
    assert.ok(p && p.travelTypeTitle && !JA_CHAR_RE.test(p.travelTypeTitle));
    assert.equal(p.luckyMotifs.length, 3);
  }

  for (const spot of CURATED_DESTINATIONS) {
    assert.ok(CURATED_DESTINATIONS_EN[spot.id], `Missing CURATED_DESTINATIONS_EN entry for ${spot.id}`);
    const en = localizeSpotEn(spot);
    for (const field of [en.name, en.pref, en.catchphrase, en.highlights]) {
      assert.equal(JA_CHAR_RE.test(field), false, `Untranslated Japanese in EN spot ${spot.id}: ${field}`);
    }
  }
});

test('English directions and Google Maps MCP bridge prompt contain zero Japanese text and zero scary jargon', () => {
  const evalRes = evaluateTravelDirections({
    birthDate: '1997-05-15',
    travelDate: '2026-12-12',
    tripStyle: 'daytrip',
  });
  const sectors = buildDirectionSectors(35.681236, 139.767125, {
    northReference: 'magnetic',
    sectorSplit: '30_60',
    lineType: 'geodesic',
    radiusKm: 180,
    sampleDistancesKm: [85, 135],
  });

  const forbiddenEn = ['curse', 'doom', 'unlucky', 'misfortune', 'disaster'];
  for (const dir of evalRes.directions) {
    const dEn = localizeDirectionEn(dir);
    const joined = [dEn.label, dEn.badge, dEn.headline, dEn.story].join(' ');
    assert.equal(JA_CHAR_RE.test(joined), false, `Japanese leaked in EN direction ${dir.key}: ${joined}`);
    for (const word of forbiddenEn) {
      assert.equal(joined.toLowerCase().includes(word), false, `Forbidden word "${word}" in EN direction`);
    }
  }

  const bestDir = evalRes.topDirections[0];
  const sec = sectors.find((s) => s.key === bestDir.key);
  const { prompt, mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: { name: '東京都千代田区', nameEn: 'Chiyoda Ward, Tokyo', lat: 35.681236, lng: 139.767125 },
    travelDate: '2026-12-12',
    tripStyle: 'daytrip',
    transportMode: 'car',
    selectedMoodIds: ['shrine', 'onsen'],
    direction: bestDir,
    sectorGeo: sec,
    landAnchors: [{ name: '神奈川県湯河原町', nameEn: 'Yugawara Town, Kanagawa', lat: 35.145, lng: 139.107, distanceKm: 84 }],
    targetSpotName: 'Hakone, Gora & Lake Ashi, Kanagawa',
    lang: 'en',
  });

  assert.equal(mcpStructuredPayload.language, 'en');
  assert.equal(JA_CHAR_RE.test(prompt), false, `Japanese leaked into EN AI prompt: ${prompt}`);
  assert.equal(
    JA_CHAR_RE.test(JSON.stringify(mcpStructuredPayload)),
    false,
    `Japanese leaked into EN MCP JSON: ${JSON.stringify(mcpStructuredPayload)}`
  );
  assert.match(prompt, /Chiyoda Ward, Tokyo/);
  assert.match(prompt, /Yugawara Town, Kanagawa/);
});
