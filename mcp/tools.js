/**
 * Kippo Trip MCP ツール・プロンプト定義 ＆ 実行ハンドラ
 *
 * 決定的な天文・九星・幾何・海上回避計算を MCP ツールとして公開し、
 * Google 公式の Maps Experience agent tools (`https://mapstools.googleapis.com/mcp`)
 * へ安全にバトンタッチできる構造化データを返す。
 */

import { evaluateTravelDirections, findNearbyOpenDates } from '../src/core/kyusei.js';
import {
  COMPASS_STYLE_PRESETS,
  DISTANCE_BAND_PRESETS,
  buildDirectionSectors,
  classifyPointDirection,
} from '../src/core/geo.js';
import { resolveLandAnchorsForSector } from '../src/core/land-anchors.js';
import {
  landmassAt,
  landmassOfPref,
  isReachableOverland,
  isSpotReachable,
} from '../src/core/landmass.js';
import {
  DEPARTURE_PRESETS,
  MOOD_TAGS,
  TRANSPORT_MODES,
  CURATED_DESTINATIONS,
} from '../src/core/destinations.js';
import {
  searchMunicipalities,
  findNearestMunicipality,
} from '../src/data/japan-municipalities.js';
import { buildGoogleMapsMcpBridgePayload } from './maps-prompt-bridge.js';

const VALID_DIRECTION_KEYS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

const EDITORIAL_TONE_GUIDANCE =
  '回答では専門的な占い用語や怖い漢字表現は一切使わず、旅行雑誌の編集者のようにワクワクする言葉づかいで提案してください。';

const DIRECTION_COVERAGE_NOTE =
  '8方位は「おすすめ」（auspiciousDirections）・「ふつう」（neutralDirections：出かけても差し支えないが、後押しは弱い方角）・「お休み」（restDirections）のどれか1つに分類されます。';

/** 気分タグを紹介文に反映するための言い回し */
const MOOD_STORY_PHRASES = {
  shrine: '神社やパワースポット',
  onsen: '温泉やスパ',
  cafe: 'カフェやスイーツ',
  nature: '海や自然の絶景',
};

/** 気分タグが指定されたときは、紹介文の「何を目的に出かけるか」を選ばれた気分に差し替える */
function applyMoodFocusToStory(story, moods) {
  const phrases = moods.map((m) => MOOD_STORY_PHRASES[m]).filter(Boolean);
  if (phrases.length === 0) return story;
  const [firstSentence] = story.split('。');
  return `${firstSentence}。今回は${phrases.join('、')}を目当てに出かけると、心まで軽やかに満たされます。`;
}

/** 車・電車の旅で、海の向こう（フェリーが必要な陸塊）の市区町村を候補から外すフィルター */
function buildAnchorFilter(originLandmass, transportMode) {
  return (muni) =>
    isReachableOverland(originLandmass, [landmassOfPref(muni.pref)], transportMode);
}

/**
 * 方角・距離帯・気分・移動手段に合うおすすめスポットを絞り込む。
 * 距離の許容幅は実在拠点（landAnchors）と同じく、距離帯の 0.65〜1.35 倍。
 */
function selectCuratedSpots({ origin, originLandmass, directionKey, opts }) {
  const minKm = Math.max(10, opts.distanceBand.minKm * 0.65);
  const maxKm = opts.distanceBand.maxKm * 1.35;
  return CURATED_DESTINATIONS.map((spot) => ({
    spot,
    ...classifyPointDirection(origin.lat, origin.lng, spot.lat, spot.lng, opts.geoOptions),
  })).filter(
    (item) =>
      item.directionKey === directionKey &&
      item.distanceKm >= minKm &&
      item.distanceKm <= maxKm &&
      (opts.moods.length === 0 || item.spot.tags.some((t) => opts.moods.includes(t))) &&
      isSpotReachable(item.spot, originLandmass, opts.transportMode)
  );
}

/** 文字列または緯度経度から出発地・目的地を解決する */
function resolveLocationArg({ query, lat, lng, fallbackDefault = true }) {
  const hasLat = lat !== undefined && lat !== null;
  const hasLng = lng !== undefined && lng !== null;

  if (hasLat || hasLng) {
    if (!hasLat || !hasLng) {
      throw new Error(
        '緯度（lat）と経度（lng）は必ず両方セットで数値指定してください。'
      );
    }
    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      throw new Error('緯度（lat）と経度（lng）は有効な数値で指定してください。');
    }
    if (lat < -90 || lat > 90) {
      throw new Error(
        `緯度 lat (${lat}) が範囲外です（-90〜90 で指定してください。緯度と経度が逆になっていませんか？）。`
      );
    }
    if (lng < -180 || lng > 180) {
      throw new Error(
        `経度 lng (${lng}) が範囲外です（-180〜180 で指定してください）。`
      );
    }

    const nearest = findNearestMunicipality(lat, lng);
    const label =
      query ||
      (nearest.municipality && nearest.approxDistanceKm < 45
        ? `${nearest.municipality.fullName}付近`
        : `指定座標（${lat.toFixed(3)}, ${lng.toFixed(3)}）`);
    return {
      name: label,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      resolvedBy: 'coordinates',
    };
  }

  const q = String(query || '').trim();
  if (q) {
    const station = DEPARTURE_PRESETS.find(
      (d) => d.id === q.toLowerCase() || d.name === q || d.name.includes(q)
    );
    if (station) {
      return {
        name: station.name,
        lat: station.lat,
        lng: station.lng,
        resolvedBy: 'station_preset',
      };
    }

    const munis = searchMunicipalities(q, 5);
    if (munis.length > 0) {
      const top = munis[0];
      return {
        name: top.fullName,
        lat: top.lat,
        lng: top.lng,
        resolvedBy: 'municipality',
        alternativeMatches: munis.slice(1).map((m) => ({
          name: m.fullName,
          lat: m.lat,
          lng: m.lng,
        })),
      };
    }

    const spot = CURATED_DESTINATIONS.find((s) => s.name.includes(q) || s.id === q);
    if (spot) {
      return {
        name: `${spot.pref} ${spot.name}`,
        lat: spot.lat,
        lng: spot.lng,
        resolvedBy: 'curated_destination',
      };
    }

    throw new Error(
      `指定された場所「${q}」が日本の市区町村・主要駅・観光エリアから見つかりませんでした。都道府県名やひらがな、または緯度経度でお試しください。`
    );
  }

  if (fallbackDefault) {
    const tokyo = DEPARTURE_PRESETS[0];
    return {
      name: tokyo.name,
      lat: tokyo.lat,
      lng: tokyo.lng,
      resolvedBy: 'default_tokyo',
    };
  }

  throw new Error('場所の名前（query）または緯度・経度（lat, lng）を指定してください。');
}

function resolveOptions(args = {}) {
  if (args.tripStyle !== undefined && !['daytrip', 'overnight'].includes(args.tripStyle)) {
    throw new Error(
      `tripStyle "${args.tripStyle}" は無効です。"daytrip" または "overnight" を指定してください。`
    );
  }
  const tripStyle = args.tripStyle || 'daytrip';

  if (args.transportMode !== undefined && !Object.hasOwn(TRANSPORT_MODES, args.transportMode)) {
    throw new Error(
      `transportMode "${args.transportMode}" は無効です。${Object.keys(TRANSPORT_MODES).join(', ')} のいずれかを指定してください。`
    );
  }
  const transportMode = args.transportMode || 'car';

  if (args.distanceBand !== undefined && !Object.hasOwn(DISTANCE_BAND_PRESETS, args.distanceBand)) {
    throw new Error(
      `distanceBand "${args.distanceBand}" は無効です。${Object.keys(DISTANCE_BAND_PRESETS).join(', ')} のいずれかを指定してください。`
    );
  }
  const defaultDistKey = transportMode === 'flight' ? 'flight_long' : 'medium';
  const distanceBand = DISTANCE_BAND_PRESETS[args.distanceBand || defaultDistKey];

  if (args.compassPreset !== undefined && !Object.hasOwn(COMPASS_STYLE_PRESETS, args.compassPreset)) {
    throw new Error(
      `compassPreset "${args.compassPreset}" は無効です。${Object.keys(COMPASS_STYLE_PRESETS).join(', ')} のいずれかを指定してください。`
    );
  }
  const compassPreset = COMPASS_STYLE_PRESETS[args.compassPreset || 'traditional'];

  const moods = Array.isArray(args.moods)
    ? args.moods.filter((id) => MOOD_TAGS.some((t) => t.id === id))
    : [];

  return {
    tripStyle,
    transportMode,
    distanceBand,
    compassPreset,
    moods,
    geoOptions: {
      northReference: compassPreset.northReference,
      sectorSplit: compassPreset.sectorSplit,
      lineType: compassPreset.lineType,
      radiusKm: distanceBand.mapRadiusKm,
      sampleDistancesKm: distanceBand.sampleKm,
    },
  };
}

/** 公開MCPツール一覧（JSON Schema） */
export const MCP_TOOLS = [
  {
    name: 'resolve_japan_origin',
    description:
      '日本の市区町村名（漢字・ひらがな・離島含む全1,916自治体）、主要駅名、または緯度経度から、外部APIを使わず正確な出発地座標を特定する。',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: '市区町村名・かな・駅名（例: "今治", "いしがき", "小豆島", "東京駅"）',
        },
        lat: { type: 'number', description: '緯度（任意・指定時は最寄り自治体をローカル逆引き）' },
        lng: { type: 'number', description: '経度（任意・指定時は最寄り自治体をローカル逆引き）' },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'get_auspicious_travel_plan',
    description:
      '生年月日・旅行日・出発地・移動手段（車/電車/飛行機/船）から、決定的な九星気学・天文・方位角計算を行い、開運方角・海上回避済みの実在拠点（街・島）座標・おすすめエリア・Google公式Maps MCP連携用の次ステップ指示を返す。',
    inputSchema: {
      type: 'object',
      properties: {
        birthDate: { type: 'string', description: '生年月日（YYYY-MM-DD形式。例: "1997-05-15"）' },
        travelDate: { type: 'string', description: 'お出かけ予定日（YYYY-MM-DD形式。例: "2026-12-12"）' },
        originQuery: {
          type: 'string',
          description: '出発エリア名（市区町村名・かな・主要駅。省略時は東京駅）',
        },
        originLat: { type: 'number', description: '出発地の緯度（任意）' },
        originLng: { type: 'number', description: '出発地の経度（任意）' },
        tripStyle: {
          type: 'string',
          enum: ['daytrip', 'overnight'],
          description: '日帰り（daytrip）か1泊以上（overnight）か',
        },
        transportMode: {
          type: 'string',
          enum: ['car', 'transit', 'flight', 'ferry'],
          description: '移動手段: car（車）, transit（電車・バス）, flight（飛行機）, ferry（船・フェリー含む）',
        },
        distanceBand: {
          type: 'string',
          enum: ['short', 'medium', 'long', 'flight_long'],
          description: '距離帯（short: 20-60km, medium: 60-180km, long: 150-380km, flight_long: 300-2200km）',
        },
        compassPreset: {
          type: 'string',
          enum: ['traditional', 'map_intuitive'],
          description: 'traditional（磁北・30/60度・球面）または map_intuitive（真北・45度均等・平面）',
        },
        moods: {
          type: 'array',
          items: { type: 'string', enum: ['shrine', 'onsen', 'cafe', 'nature'] },
          description: '旅の気分タグ（複数可）',
        },
      },
      required: ['birthDate', 'travelDate'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'check_destination_direction',
    description:
      '行きたい目的地（例: 箱根、出雲大社、石垣島など）が、出発地から見てどの方角・何km先にあり、指定日に追い風が吹く開運方角かどうかを正確に判定する。',
    inputSchema: {
      type: 'object',
      properties: {
        birthDate: { type: 'string', description: '生年月日（YYYY-MM-DD）' },
        travelDate: { type: 'string', description: 'お出かけ予定日（YYYY-MM-DD）' },
        originQuery: { type: 'string', description: '出発地名（市区町村・駅名）' },
        originLat: { type: 'number', description: '出発地の緯度（任意）' },
        originLng: { type: 'number', description: '出発地の経度（任意）' },
        destinationQuery: { type: 'string', description: '目的地名（例: "箱根", "出雲", "屋久島"）' },
        destinationLat: { type: 'number', description: '目的地の緯度（任意）' },
        destinationLng: { type: 'number', description: '目的地の経度（任意）' },
        tripStyle: { type: 'string', enum: ['daytrip', 'overnight'] },
        compassPreset: { type: 'string', enum: ['traditional', 'map_intuitive'] },
      },
      required: ['birthDate', 'travelDate'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_curated_spots_in_direction',
    description:
      '出発地から特定の8方位（N/NE/E/SE/S/SW/W/NW）にある収録おすすめ旅先スポットと、海上を避けた実在の街・島アンカーを一覧取得する。',
    inputSchema: {
      type: 'object',
      properties: {
        originQuery: { type: 'string', description: '出発地名（省略時は東京駅）' },
        originLat: { type: 'number' },
        originLng: { type: 'number' },
        directionKey: {
          type: 'string',
          enum: VALID_DIRECTION_KEYS,
          description: '対象の方角キー（N, NE, E, SE, S, SW, W, NW）',
        },
        transportMode: { type: 'string', enum: ['car', 'transit', 'flight', 'ferry'] },
        distanceBand: { type: 'string', enum: ['short', 'medium', 'long', 'flight_long'] },
        compassPreset: { type: 'string', enum: ['traditional', 'map_intuitive'] },
        moods: {
          type: 'array',
          items: { type: 'string', enum: ['shrine', 'onsen', 'cafe', 'nature'] },
        },
      },
      required: ['directionKey'],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
];

/** 公開MCPプロンプト一覧 */
export const MCP_PROMPTS = [
  {
    name: 'plan_lucky_weekend_trip',
    description:
      'Kippo Trip MCP と Google Maps Platform 公式 MCP（mapstools.googleapis.com/mcp）を組み合わせて、旅行雑誌風の開運ご褒美旅しおりを作るワークフロー指示。',
    arguments: [
      { name: 'birthDate', description: '生年月日（YYYY-MM-DD）', required: true },
      { name: 'travelDate', description: 'お出かけ予定日（YYYY-MM-DD）', required: true },
      { name: 'origin', description: '出発地（市区町村や駅名。例: 東京駅, 愛媛県今治市）', required: true },
      { name: 'transportMode', description: 'car / transit / flight / ferry', required: false },
    ],
  },
];

/**
 * MCP ツールを実行して構造化JSONオブジェクトを返す
 */
export function executeMcpTool(toolName, args = {}) {
  if (toolName === 'resolve_japan_origin') {
    const resolved = resolveLocationArg({
      query: args.query,
      lat: args.lat,
      lng: args.lng,
      fallbackDefault: false,
    });
    return resolved;
  }

  if (toolName === 'get_auspicious_travel_plan') {
    if (!args.birthDate || !args.travelDate) {
      throw new Error('birthDate と travelDate（YYYY-MM-DD形式）は必須です。');
    }
    const origin = resolveLocationArg({
      query: args.originQuery,
      lat: args.originLat,
      lng: args.originLng,
      fallbackDefault: true,
    });
    const opts = resolveOptions(args);

    const evaluation = evaluateTravelDirections({
      birthDate: args.birthDate,
      travelDate: args.travelDate,
      tripStyle: opts.tripStyle,
    });

    const sectors = buildDirectionSectors(origin.lat, origin.lng, opts.geoOptions);
    const sectorByKey = Object.fromEntries(sectors.map((s) => [s.key, s]));
    const originLandmass = landmassAt(origin.lat, origin.lng);
    const anchorFilter = buildAnchorFilter(originLandmass, opts.transportMode);

    const auspiciousDirections = evaluation.topDirections.map((dir) => {
      const sec = sectorByKey[dir.key];
      const anchorRes = resolveLandAnchorsForSector(
        origin.lat,
        origin.lng,
        sec,
        opts.distanceBand,
        opts.geoOptions.lineType,
        3,
        anchorFilter
      );

      const matchingSpots = selectCuratedSpots({
        origin,
        originLandmass,
        directionKey: dir.key,
        opts,
      })
        .sort((a, b) => {
          const scoreA =
            (opts.transportMode === 'flight' && a.spot.airportFriendly ? 25 : 0) +
            (opts.transportMode === 'ferry' && a.spot.ferryFriendly ? 20 : 0);
          const scoreB =
            (opts.transportMode === 'flight' && b.spot.airportFriendly ? 25 : 0) +
            (opts.transportMode === 'ferry' && b.spot.ferryFriendly ? 20 : 0);
          return scoreB - scoreA || a.distanceKm - b.distanceKm;
        })
        .slice(0, 5)
        .map((item) => ({
          name: item.spot.name,
          pref: item.spot.pref,
          distanceKm: item.distanceKm,
          lat: item.spot.lat,
          lng: item.spot.lng,
          catchphrase: item.spot.catchphrase,
          highlights: item.spot.highlights,
        }));

      const { mcpStructuredPayload } = buildGoogleMapsMcpBridgePayload({
        origin,
        travelDate: args.travelDate,
        tripStyle: opts.tripStyle,
        transportMode: opts.transportMode,
        selectedMoodIds: opts.moods,
        direction: dir,
        sectorGeo: sec,
        landAnchors: anchorRes.anchors,
      });

      return {
        key: dir.key,
        label: dir.label,
        tier: dir.tier,
        badge: dir.badge,
        headline: dir.headline,
        story: applyMoodFocusToStory(dir.story, opts.moods),
        azimuthRangeDeg: mcpStructuredPayload.auspiciousDirection.azimuthRangeDeg,
        hasLandAnchors: anchorRes.hasLandAnchors,
        seaOnlyNotice: anchorRes.seaOnlyNotice,
        landAnchors: anchorRes.anchors,
        curatedSpots: matchingSpots,
      };
    });

    const restDirections = evaluation.directions
      .filter((d) => d.tier === 'rest')
      .map((d) => ({ key: d.key, label: d.label, badge: d.badge, story: d.story }));

    const neutralDirections = evaluation.directions
      .filter((d) => d.tier === 'neutral')
      .map((d) => ({ key: d.key, label: d.label, badge: d.badge, story: d.story }));

    const transportMeta = TRANSPORT_MODES[opts.transportMode];

    return {
      schema: 'kippo-trip.mcp-response.v2',
      editorialToneGuidance: EDITORIAL_TONE_GUIDANCE,
      origin,
      travelDate: args.travelDate,
      tripStyle: opts.tripStyle,
      transportMode: opts.transportMode,
      transportLabel: transportMeta.label,
      distanceBand: opts.distanceBand.label,
      compassStyle: opts.compassPreset.title,
      personTravelType: {
        title: evaluation.person.travelTypeTitle,
        subtitle: evaluation.person.travelTypeSubtitle,
        luckyMotifs: evaluation.person.luckyMotifs,
      },
      directionCoverageNote: DIRECTION_COVERAGE_NOTE,
      auspiciousDirections,
      neutralDirections,
      restDirections,
      allDirectionsResting: evaluation.allResting,
      // 全方位お休みの日は、前後の近い日付でおすすめ方位が出る日を提案材料として返す
      nearbyOpenDates: evaluation.allResting
        ? findNearbyOpenDates({
            birthDate: args.birthDate,
            travelDate: args.travelDate,
            tripStyle: opts.tripStyle,
          })
        : [],
      nextGoogleMapsMcpSteps: {
        targetServerEndpoint: 'https://mapstools.googleapis.com/mcp',
        recommendedToolSequence: [
          '1. search_places: 代表となる1つの開運エリア（最優先の landAnchor または curatedSpot 周辺）に絞り、カテゴリ別に2〜3回以内で神社・温泉・カフェを検索',
          '2. check_destination_direction (kippo-trip): 最終候補に選んだ3〜4スポットだけを対象に方角内であることを検算（ローカル無料）',
          '3. compute_routes: 出発地→第1スポット→最終スポット→帰路の主要区間を2〜3回以内で計算',
          '4. search_along_route (Pro利用時・車/船のみ): 往路または復路の1回だけに絞って寄り道スポットを1〜2件抽出',
          '5. lookup_weather: 代表拠点エリアに対して1回だけ取得し、服装や屋内外アドバイスに反映（花粉が気になる季節は capabilities に "POLLEN" を加える。pollen という単独ツールはありません）',
        ],
        costOptimizationGuidance: {
          targetMaxMapsCalls: 8,
          rules: [
            'search_places は2〜3回以内に抑え、1エリアに絞って深掘りする',
            'lookup_weather は代表エリアの1回のみ呼び出し、近隣スポットへの重複呼び出しを避ける',
            'compute_routes は主要区間2〜3回以内にまとめる',
            'search_along_route は車・フェリー移動時の最大1回までに抑える（Essentials無料枠重視時は省略可）',
          ],
        },
        routeInstruction: transportMeta.routePromptInstruction,
      },
    };
  }

  if (toolName === 'check_destination_direction') {
    if (!args.birthDate || !args.travelDate) {
      throw new Error('birthDate と travelDate（YYYY-MM-DD形式）は必須です。');
    }
    const origin = resolveLocationArg({
      query: args.originQuery,
      lat: args.originLat,
      lng: args.originLng,
      fallbackDefault: true,
    });
    const destination = resolveLocationArg({
      query: args.destinationQuery,
      lat: args.destinationLat,
      lng: args.destinationLng,
      fallbackDefault: false,
    });
    const opts = resolveOptions(args);

    const classified = classifyPointDirection(
      origin.lat,
      origin.lng,
      destination.lat,
      destination.lng,
      opts.geoOptions
    );

    const evaluation = evaluateTravelDirections({
      birthDate: args.birthDate,
      travelDate: args.travelDate,
      tripStyle: opts.tripStyle,
    });

    const dirInfo = evaluation.directions.find((d) => d.key === classified.directionKey);

    return {
      origin,
      destination,
      travelDate: args.travelDate,
      tripStyle: opts.tripStyle,
      compassStyle: opts.compassPreset.title,
      directionKey: classified.directionKey,
      directionLabel: dirInfo.label,
      distanceKm: classified.distanceKm,
      azimuthDeg: classified.azimuthDeg,
      tier: dirInfo.tier,
      badge: dirInfo.badge,
      headline: dirInfo.headline,
      story: dirInfo.story,
      personTravelType: evaluation.person.travelTypeTitle,
    };
  }

  if (toolName === 'list_curated_spots_in_direction') {
    if (!VALID_DIRECTION_KEYS.includes(args.directionKey)) {
      throw new Error(
        `directionKey は ${VALID_DIRECTION_KEYS.join(', ')} のいずれかを指定してください。`
      );
    }
    const origin = resolveLocationArg({
      query: args.originQuery,
      lat: args.originLat,
      lng: args.originLng,
      fallbackDefault: true,
    });
    const opts = resolveOptions(args);
    const sectors = buildDirectionSectors(origin.lat, origin.lng, opts.geoOptions);
    const sector = sectors.find((s) => s.key === args.directionKey);
    const originLandmass = landmassAt(origin.lat, origin.lng);
    const anchorRes = resolveLandAnchorsForSector(
      origin.lat,
      origin.lng,
      sector,
      opts.distanceBand,
      opts.geoOptions.lineType,
      3,
      buildAnchorFilter(originLandmass, opts.transportMode)
    );

    const spots = selectCuratedSpots({
      origin,
      originLandmass,
      directionKey: args.directionKey,
      opts,
    })
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .map((item) => ({
        name: item.spot.name,
        pref: item.spot.pref,
        distanceKm: item.distanceKm,
        lat: item.spot.lat,
        lng: item.spot.lng,
        catchphrase: item.spot.catchphrase,
        highlights: item.spot.highlights,
      }));

    return {
      origin,
      directionKey: args.directionKey,
      distanceBand: opts.distanceBand.label,
      hasLandAnchors: anchorRes.hasLandAnchors,
      seaOnlyNotice: anchorRes.seaOnlyNotice,
      landAnchors: anchorRes.anchors,
      curatedSpots: spots,
    };
  }

  throw new Error(`Unknown tool: ${toolName}`);
}

/**
 * MCP プロンプト取得ハンドラ
 */
export function buildMcpPromptResult(promptName, args = {}) {
  if (promptName !== 'plan_lucky_weekend_trip') {
    throw new Error(`Unknown prompt: ${promptName}`);
  }
  const birthDate = args.birthDate || '1997-05-15';
  const travelDate = args.travelDate || '2026-12-12';
  const origin = args.origin || '東京駅';
  const transportMode = args.transportMode || 'car';

  return {
    description: 'Kippo Trip MCP + Google Maps 公式 MCP で開運ご褒美旅しおりを作成する手順',
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `あなたは旅行雑誌の編集者兼コンシェルジュです。以下の2ステップで、心ときめく開運ご褒美旅のしおりを作ってください。

Step 1: まず Kippo Trip MCP の \`get_auspicious_travel_plan\` ツールを、birthDate="${birthDate}", travelDate="${travelDate}", originQuery="${origin}", transportMode="${transportMode}" で呼び出し、正確な開運方角と海上回避済みの実在拠点座標を取得してください（方角や暦を推測で計算しないでください）。

Step 2: 取得した開運方角の実在拠点座標をもとに、Google Maps 公式 MCP（\`search_places\`, \`compute_routes\`, \`lookup_weather\` 等）を呼び出して、実在する口コミ高評価の神社・温泉・カフェ、実際の移動時間、当日の天気・服装アドバイスを調べ、専門的な占い用語を一切使わずにタイムスケジュール付きの旅のしおりとして提案してください。
（※API呼び出し回数を節約するため、対象エリアを1つに絞り、\`search_places\` は2〜3回、\`lookup_weather\` は代表地点1回、\`compute_routes\` は主要2〜3区間を目安に、Google Maps 呼び出し合計8回以内で効率よくまとめてください。）`,
        },
      },
    ],
  };
}
