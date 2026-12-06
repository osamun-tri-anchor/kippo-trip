/**
 * 方位角・磁北偏角・扇形ポリゴン・探索ターゲット座標の幾何計算モジュール
 *
 * 「伝統の開運スタイル（磁北・東西南北30度/四隅60度・球面大圏航路）」と
 * 「地図アプリ直感スタイル（真北・8方位45度均等・メルカトル等角航路）」の両プリセット、
 * および個別カスタマイズに対応する。
 */

const EARTH_RADIUS_KM = 6371.0088;

/** ユーザー向けのやさしい方角スタイルプリセット定義 */
export const COMPASS_STYLE_PRESETS = {
  traditional: {
    id: 'traditional',
    title: '🧭 伝統の開運スタイル（おすすめ）',
    description:
      '昔から日本の開運旅で大切にされてきた、コンパス（磁北）の向きと伝統の角度でじっくり見る定番スタイルです。',
    northReference: 'magnetic',
    sectorSplit: '30_60',
    lineType: 'geodesic',
  },
  map_intuitive: {
    id: 'map_intuitive',
    title: '🗺️ 地図アプリ直感スタイル',
    description:
      'スマホの地図の真上を北として、8つの方角にシンプルに分けて見るわかりやすいスタイルです。',
    northReference: 'true',
    sectorSplit: 'equal_45',
    lineType: 'rhumb',
  },
};

/** 距離帯プリセット */
export const DISTANCE_BAND_PRESETS = {
  short: {
    id: 'short',
    label: '気軽におでかけ（20〜60km）',
    minKm: 20,
    maxKm: 60,
    mapRadiusKm: 65,
    sampleKm: [30, 50],
  },
  medium: {
    id: 'medium',
    label: 'しっかり開運旅（60〜180km）',
    minKm: 60,
    maxKm: 180,
    mapRadiusKm: 180,
    sampleKm: [85, 135],
  },
  long: {
    id: 'long',
    label: '遠くへご褒美旅（150〜380km）',
    minKm: 150,
    maxKm: 380,
    mapRadiusKm: 360,
    sampleKm: [200, 310],
  },
  flight_long: {
    id: 'flight_long',
    label: '空の旅・全国リゾート（300〜2,200km）',
    minKm: 300,
    maxKm: 2200,
    mapRadiusKm: 1650,
    sampleKm: [500, 900, 1550],
  },
};

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function normalizeAzimuth(deg) {
  return ((deg % 360) + 360) % 360;
}

/**
 * 日本周辺の緯度・経度から西偏角度（度・正の値＝真北より西へズレる角度）を近似算出
 * 国土地理院の地磁気偏角分布に基づく一次近似（北海道〜沖縄で概ね±0.4度以内）
 * 日本国外の座標の場合は緩やかにクランプする。
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {number} 真北に対する方位オフセット度（例: 東京付近で約 -7.3 度）
 */
export function getMagneticDeclinationOffsetDeg(lat, lng) {
  if (lat < 20 || lat > 50 || lng < 120 || lng > 155) {
    return 0;
  }
  const dLat = lat - 37.0;
  const dLng = lng - 138.0;
  const westDeg = 7.95 + 0.348 * dLat - 0.082 * dLng;
  const clampedWest = Math.max(3.5, Math.min(11.0, westDeg));
  return -Number(clampedWest.toFixed(2));
}

/**
 * 2点間の真北基準方位角（0〜360度）と距離（km）を算出
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @param {'geodesic' | 'rhumb'} [lineType='geodesic']
 */
export function calculateBearingAndDistance(
  lat1,
  lng1,
  lat2,
  lng2,
  lineType = 'geodesic'
) {
  const phi1 = degToRad(lat1);
  const phi2 = degToRad(lat2);
  const dPhi = degToRad(lat2 - lat1);
  const dLambda = degToRad(lng2 - lng1);

  // Haversine 距離 (km)
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const distanceKm = EARTH_RADIUS_KM * c;

  if (distanceKm < 1e-4) {
    return { azimuthDeg: 0, distanceKm: 0 };
  }

  if (lineType === 'rhumb') {
    const dPsi = Math.log(
      Math.tan(Math.PI / 4 + phi2 / 2) / Math.tan(Math.PI / 4 + phi1 / 2)
    );
    let dLon = dLambda;
    if (Math.abs(dLon) > Math.PI) {
      dLon = dLon > 0 ? -(2 * Math.PI - dLon) : 2 * Math.PI + dLon;
    }
    const brng = radToDeg(Math.atan2(dLon, dPsi));
    return {
      azimuthDeg: normalizeAzimuth(brng),
      distanceKm,
    };
  }

  // Geodesic (大圏航路の初期方位角)
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const brng = radToDeg(Math.atan2(y, x));

  return {
    azimuthDeg: normalizeAzimuth(brng),
    distanceKm,
  };
}

/**
 * 出発地から指定した真北基準方位角・距離だけ進んだ地点の緯度経度を算出
 * @param {number} lat
 * @param {number} lng
 * @param {number} azimuthDeg 真北基準の角度 (0〜360)
 * @param {number} distanceKm 距離 (km)
 * @param {'geodesic' | 'rhumb'} [lineType='geodesic']
 * @returns {{ lat: number, lng: number }}
 */
export function computeDestinationPoint(
  lat,
  lng,
  azimuthDeg,
  distanceKm,
  lineType = 'geodesic'
) {
  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = degToRad(azimuthDeg);
  const phi1 = degToRad(lat);
  const lambda1 = degToRad(lng);

  if (lineType === 'rhumb') {
    const dPhi = delta * Math.cos(theta);
    let phi2 = phi1 + dPhi;
    if (Math.abs(phi2) > Math.PI / 2) {
      phi2 = phi2 > 0 ? Math.PI - phi2 : -Math.PI - phi2;
    }
    const dPsi = Math.log(
      Math.tan(Math.PI / 4 + phi2 / 2) / Math.tan(Math.PI / 4 + phi1 / 2)
    );
    const q = Math.abs(dPsi) > 1e-12 ? dPhi / dPsi : Math.cos(phi1);
    const dLambda = (delta * Math.sin(theta)) / q;
    const lambda2 = ((lambda1 + dLambda + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;

    return {
      lat: Number(radToDeg(phi2).toFixed(6)),
      lng: Number(radToDeg(lambda2).toFixed(6)),
    };
  }

  // Geodesic (大圏航路)
  const sinPhi2 =
    Math.sin(phi1) * Math.cos(delta) +
    Math.cos(phi1) * Math.sin(delta) * Math.cos(theta);
  const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
  const y = Math.sin(theta) * Math.sin(delta) * Math.cos(phi1);
  const x = Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2);
  const lambda2 =
    ((lambda1 + Math.atan2(y, x) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;

  return {
    lat: Number(radToDeg(phi2).toFixed(6)),
    lng: Number(radToDeg(lambda2).toFixed(6)),
  };
}

/**
 * 設定に応じた8方位それぞれの角度範囲（真北基準の startAzimuth, endAzimuth, centerAzimuth, spanDeg）を返す
 * @param {number} originLat
 * @param {number} originLng
 * @param {object} [options]
 * @param {'magnetic' | 'true'} [options.northReference='magnetic']
 * @param {'30_60' | 'equal_45'} [options.sectorSplit='30_60']
 * @param {'geodesic' | 'rhumb'} [options.lineType='geodesic']
 * @param {number} [options.radiusKm=180]
 * @param {number[]} [options.sampleDistancesKm=[85, 135]]
 */
export function buildDirectionSectors(originLat, originLng, options = {}) {
  const {
    northReference = 'magnetic',
    sectorSplit = '30_60',
    lineType = 'geodesic',
    radiusKm = 180,
    sampleDistancesKm = [85, 135],
  } = options;

  const declinationOffset =
    northReference === 'magnetic'
      ? getMagneticDeclinationOffsetDeg(originLat, originLng)
      : 0;

  const baseDefs = [
    { key: 'N', baseCenter: 0, halfSpan: sectorSplit === '30_60' ? 15 : 22.5 },
    { key: 'NE', baseCenter: 45, halfSpan: sectorSplit === '30_60' ? 30 : 22.5 },
    { key: 'E', baseCenter: 90, halfSpan: sectorSplit === '30_60' ? 15 : 22.5 },
    { key: 'SE', baseCenter: 135, halfSpan: sectorSplit === '30_60' ? 30 : 22.5 },
    { key: 'S', baseCenter: 180, halfSpan: sectorSplit === '30_60' ? 15 : 22.5 },
    { key: 'SW', baseCenter: 225, halfSpan: sectorSplit === '30_60' ? 30 : 22.5 },
    { key: 'W', baseCenter: 270, halfSpan: sectorSplit === '30_60' ? 15 : 22.5 },
    { key: 'NW', baseCenter: 315, halfSpan: sectorSplit === '30_60' ? 30 : 22.5 },
  ];

  return baseDefs.map((def) => {
    const centerAzimuth = normalizeAzimuth(def.baseCenter + declinationOffset);
    const startAzimuth = normalizeAzimuth(def.baseCenter - def.halfSpan + declinationOffset);
    const endAzimuth = normalizeAzimuth(def.baseCenter + def.halfSpan + declinationOffset);
    const spanDeg = def.halfSpan * 2;

    // 地図描画用の扇形ポリゴン頂点列 [lat, lng][]
    const polygonLatLngs = [[originLat, originLng]];
    const raySamples = 14;
    // 出発地→開始境界線（大圏航路の場合は途中の曲線を滑らかに刻む）
    for (let r = 1; r <= 6; r++) {
      const pt = computeDestinationPoint(
        originLat,
        originLng,
        startAzimuth,
        (radiusKm * r) / 6,
        lineType
      );
      polygonLatLngs.push([pt.lat, pt.lng]);
    }
    // 外周円弧
    for (let s = 1; s < raySamples; s++) {
      const az = normalizeAzimuth(
        def.baseCenter - def.halfSpan + (spanDeg * s) / raySamples + declinationOffset
      );
      const pt = computeDestinationPoint(originLat, originLng, az, radiusKm, lineType);
      polygonLatLngs.push([pt.lat, pt.lng]);
    }
    // 終了境界線→出発地へ戻る
    for (let r = 6; r >= 1; r--) {
      const pt = computeDestinationPoint(
        originLat,
        originLng,
        endAzimuth,
        (radiusKm * r) / 6,
        lineType
      );
      polygonLatLngs.push([pt.lat, pt.lng]);
    }
    polygonLatLngs.push([originLat, originLng]);

    // Google Maps MCP にそのまま渡せる探索ターゲット中心座標リスト
    const mcpSearchCoordinates = sampleDistancesKm.map((distKm) => ({
      distanceKm: distKm,
      ...computeDestinationPoint(originLat, originLng, centerAzimuth, distKm, lineType),
    }));

    return {
      key: def.key,
      centerAzimuth,
      startAzimuth,
      endAzimuth,
      spanDeg,
      declinationOffset,
      polygonLatLngs,
      mcpSearchCoordinates,
    };
  });
}

/**
 * ある角度 az が [startAzimuth, endAzimuth] の扇形に含まれるか判定（0度跨ぎ対応）
 */
export function isAzimuthInSector(az, startAzimuth, endAzimuth) {
  const a = normalizeAzimuth(az);
  const s = normalizeAzimuth(startAzimuth);
  const e = normalizeAzimuth(endAzimuth);
  if (s <= e) {
    return a >= s && a < e;
  }
  return a >= s || a < e;
}

/**
 * 出発地から見た目的地の8方位キーと距離(km)・方位角を判定
 */
export function classifyPointDirection(
  originLat,
  originLng,
  destLat,
  destLng,
  options = {}
) {
  const { lineType = 'geodesic' } = options;
  const { azimuthDeg, distanceKm } = calculateBearingAndDistance(
    originLat,
    originLng,
    destLat,
    destLng,
    lineType
  );
  const sectors = buildDirectionSectors(originLat, originLng, options);
  const matched =
    sectors.find((sec) => isAzimuthInSector(azimuthDeg, sec.startAzimuth, sec.endAzimuth)) ||
    sectors[0];

  return {
    directionKey: matched.key,
    azimuthDeg: Number(azimuthDeg.toFixed(2)),
    distanceKm: Number(distanceKm.toFixed(1)),
  };
}
