/**
 * 海上座標落下を防ぐ「実在の街・離島アンカー」スナップ解決モジュール
 *
 * 沿岸部・半島・離島を起点にした際、単純な距離計算（例：南東へ100km）だけだと
 * 探索座標が太平洋や日本海のど真ん中に落ちて Google Maps 検索が空振りする問題を防ぐ。
 * 全国1,916市区町村の座標と照合し、その吉方位扇形内に実在する街・港町・離島を優先抽出する。
 */

import { JAPAN_MUNICIPALITIES } from '../data/japan-municipalities.js';
import {
  calculateBearingAndDistance,
  isAzimuthInSector,
} from './geo.js';

// 政令指定都市の「市全体の代表行（例：札幌市）」と「区（例：札幌市 中央区）」の重複を避けるため、
// 区データが存在する政令市の親行をアンカー候補から除外したリストを用意
const PREF_CITY_PREFIXES_WITH_WARDS = new Set(
  JAPAN_MUNICIPALITIES.filter((m) => m.hasSubWardSpace).map(
    (m) => `${m.pref}:${m.city.split(' ')[0]}`
  )
);

const ANCHOR_CANDIDATE_MUNICIPALITIES = JAPAN_MUNICIPALITIES.filter(
  (m) => !PREF_CITY_PREFIXES_WITH_WARDS.has(`${m.pref}:${m.city}`)
);

/**
 * 指定された方位セクター内にある実在の市区町村アンカー（最大 maxCount 件）を抽出する
 *
 * @param {number} originLat
 * @param {number} originLng
 * @param {{ key: string, startAzimuth: number, endAzimuth: number, centerAzimuth: number, mcpSearchCoordinates: Array<{ distanceKm: number, lat: number, lng: number }> }} sector
 * @param {{ minKm: number, maxKm: number, sampleKm: number[] }} distanceBand
 * @param {'geodesic' | 'rhumb'} [lineType='geodesic']
 * @param {number} [maxCount=3]
 * @param {((muni: { pref: string, city: string }) => boolean) | null} [candidateFilter=null]
 *   候補にしてよい市区町村だけ true を返す関数（例：車・電車の旅で海の向こうの陸塊を除く）
 */
export function resolveLandAnchorsForSector(
  originLat,
  originLng,
  sector,
  distanceBand,
  lineType = 'geodesic',
  maxCount = 3,
  candidateFilter = null
) {
  const inBandMatches = [];
  const widerMatches = [];

  const minStrict = Math.max(8, distanceBand.minKm * 0.65);
  const maxStrict = distanceBand.maxKm * 1.35;
  const maxWide = Math.max(distanceBand.maxKm * 2.2, 260);

  for (const muni of ANCHOR_CANDIDATE_MUNICIPALITIES) {
    if (candidateFilter && !candidateFilter(muni)) continue;
    const { azimuthDeg, distanceKm } = calculateBearingAndDistance(
      originLat,
      originLng,
      muni.lat,
      muni.lng,
      lineType
    );
    if (distanceKm < 6 || distanceKm > maxWide) continue;
    if (!isAzimuthInSector(azimuthDeg, sector.startAzimuth, sector.endAzimuth)) {
      continue;
    }

    const entry = {
      id: muni.id,
      name: `${muni.pref}${muni.city.replace(/\s+/g, '')}`,
      shortName: muni.city.replace(/\s+/g, ''),
      pref: muni.pref,
      lat: muni.lat,
      lng: muni.lng,
      distanceKm: Number(distanceKm.toFixed(1)),
      azimuthDeg: Number(azimuthDeg.toFixed(1)),
    };

    if (distanceKm >= minStrict && distanceKm <= maxStrict) {
      inBandMatches.push(entry);
    } else if (distanceKm >= 8) {
      widerMatches.push(entry);
    }
  }

  const pool = inBandMatches.length > 0 ? inBandMatches : widerMatches;

  if (pool.length === 0) {
    // 扇形の延長線上が完全に外洋（陸地・離島なし）の場合
    return {
      hasLandAnchors: false,
      seaOnlyNotice:
        'この方角の沖合は広い海域になっているため、海沿いの岬・港町さんぽや、別のおすすめ方角を中心に探すのがおすすめです。',
      anchors: sector.mcpSearchCoordinates.map((pt) => ({
        name: `海上参考座標（約${pt.distanceKm}km）`,
        shortName: `約${pt.distanceKm}km地点`,
        pref: '',
        lat: pt.lat,
        lng: pt.lng,
        distanceKm: pt.distanceKm,
        isFallbackSeaPoint: true,
      })),
    };
  }

  // 目標サンプル距離（例: 85km, 135km, 中間値）に近く、かつ互いに15km以上離れた実在の街をバランスよく選ぶ
  const targetDistances = [
    ...distanceBand.sampleKm,
    (distanceBand.minKm + distanceBand.maxKm) / 2,
  ];

  const selected = [];
  for (const targetKm of targetDistances) {
    if (selected.length >= maxCount) break;
    const sorted = [...pool].sort((a, b) => {
      const distScoreA = Math.abs(a.distanceKm - targetKm);
      const distScoreB = Math.abs(b.distanceKm - targetKm);
      return distScoreA - distScoreB;
    });

    const pick = sorted.find(
      (cand) =>
        !selected.some((s) => {
          const d = calculateBearingAndDistance(s.lat, s.lng, cand.lat, cand.lng, 'geodesic');
          return s.id === cand.id || d.distanceKm < 15;
        })
    );
    if (pick) {
      selected.push(pick);
    }
  }

  // まだ枠が余っていて候補がある場合（狭い半島など）は重複なしで補完
  if (selected.length === 0 && pool.length > 0) {
    selected.push(pool[0]);
  }

  return {
    hasLandAnchors: true,
    seaOnlyNotice: null,
    usedWiderFallback: inBandMatches.length === 0,
    anchors: selected.sort((a, b) => a.distanceKm - b.distanceKm),
  };
}
