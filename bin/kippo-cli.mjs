#!/usr/bin/env node
/**
 * Kippo Trip CLI — 全国の市区町村または主要駅を起点に、吉方位＆海上除外済みの実在探索拠点を取得するCLI
 * 例:
 *   node bin/kippo-cli.mjs --birth 1997-05-15 --date 2026-12-12 --origin 今治 --transport ferry
 *   node bin/kippo-cli.mjs --birth 1997-05-15 --date 2026-12-12 --origin 石垣 --json
 */

import { parseArgs } from 'node:util';
import { evaluateTravelDirections } from '../src/core/kyusei.js';
import {
  COMPASS_STYLE_PRESETS,
  DISTANCE_BAND_PRESETS,
  buildDirectionSectors,
} from '../src/core/geo.js';
import { resolveLandAnchorsForSector } from '../src/core/land-anchors.js';
import { DEPARTURE_PRESETS } from '../src/core/destinations.js';
import { searchMunicipalities } from '../src/data/japan-municipalities.js';
import { buildGoogleMapsMcpBridgePayload } from '../mcp/maps-prompt-bridge.js';

const { values } = parseArgs({
  options: {
    birth: { type: 'string', default: '1997-05-15' },
    date: { type: 'string', default: '2026-12-12' },
    origin: { type: 'string', default: 'tokyo' },
    style: { type: 'string', default: 'daytrip' },
    transport: { type: 'string', default: 'car' },
    distance: { type: 'string', default: '' },
    preset: { type: 'string', default: 'traditional' },
    json: { type: 'boolean', default: false },
  },
});

function resolveCliOrigin(originArg) {
  const presetStation = DEPARTURE_PRESETS.find(
    (d) => d.id === originArg || d.name === originArg
  );
  if (presetStation) return presetStation;

  const muniMatches = searchMunicipalities(originArg, 1);
  if (muniMatches.length > 0) {
    const m = muniMatches[0];
    return { id: m.id, name: m.fullName, lat: m.lat, lng: m.lng };
  }
  return DEPARTURE_PRESETS[0];
}

const originObj = resolveCliOrigin(values.origin);
const presetObj =
  COMPASS_STYLE_PRESETS[values.preset] || COMPASS_STYLE_PRESETS.traditional;
const transportMode = ['car', 'transit', 'flight', 'ferry'].includes(values.transport)
  ? values.transport
  : 'car';
const defaultDistanceKey =
  values.distance || (transportMode === 'flight' ? 'flight_long' : 'medium');
const distanceBand =
  DISTANCE_BAND_PRESETS[defaultDistanceKey] || DISTANCE_BAND_PRESETS.medium;

const evaluation = evaluateTravelDirections({
  birthDate: values.birth,
  travelDate: values.date,
  tripStyle: values.style === 'overnight' ? 'overnight' : 'daytrip',
});

const sectors = buildDirectionSectors(originObj.lat, originObj.lng, {
  ...presetObj,
  radiusKm: distanceBand.mapRadiusKm,
  sampleDistancesKm: distanceBand.sampleKm,
});
const sectorByKey = Object.fromEntries(sectors.map((s) => [s.key, s]));

const enrichedTop = evaluation.topDirections.map((dir) => {
  const sec = sectorByKey[dir.key];
  const anchorRes = resolveLandAnchorsForSector(
    originObj.lat,
    originObj.lng,
    sec,
    distanceBand,
    presetObj.lineType
  );
  const { mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
    origin: originObj,
    travelDate: values.date,
    tripStyle: evaluation.tripStyle,
    transportMode,
    selectedMoodIds: ['shrine', 'onsen', 'cafe'],
    direction: dir,
    sectorGeo: sec,
    landAnchors: anchorRes.anchors,
  });
  return {
    direction: dir.label,
    badge: dir.badge,
    headline: dir.headline,
    hasLandAnchors: anchorRes.hasLandAnchors,
    mcpSearchAnchors: mcpStructuredPayload.searchAnchors,
  };
});

if (values.json) {
  console.log(
    JSON.stringify(
      {
        travelType: evaluation.person.travelTypeTitle,
        origin: originObj.name,
        transportMode,
        travelDate: values.date,
        recommendations: enrichedTop,
      },
      null,
      2
    )
  );
} else {
  console.log(`\n✨ Kippo Trip (${originObj.name}発 / ${values.date} / ${transportMode})`);
  console.log(`旅タイプ: ${evaluation.person.travelTypeTitle}`);
  if (enrichedTop.length === 0) {
    console.log('この日は近場でゆったり過ごすのがおすすめの日です。');
  } else {
    for (const item of enrichedTop) {
      const towns = item.mcpSearchAnchors.map((a) => a.name).join('・');
      console.log(`- [${item.direction}] ${item.badge} : ${item.headline}`);
      console.log(`  📍 実在エリア拠点: ${towns}`);
    }
  }
}
