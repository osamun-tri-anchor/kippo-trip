/**
 * Google Maps Platform MCP / AIエージェント連携ブリッジ
 *
 * 決定的な計算コアが出力した「開運エリアの正確な角度範囲」と
 * 海上落下を回避した「実在の街・離島アンカー座標」を受け取り、
 * 移動手段（車・船・電車）に応じた Google Maps MCP / AIチャット用オーダーを生成する。
 */

import { MOOD_TAGS, TRANSPORT_MODES } from '../src/core/destinations.js?v=4';

/**
 * 選択された吉方位・出発地・移動手段・希望タグから、AI旅プラン生成用のプロンプトとMCP用JSONペイロードを構築
 *
 * @param {object} params
 * @param {{ name: string, lat: number, lng: number }} params.origin
 * @param {string} params.travelDate "YYYY-MM-DD"
 * @param {'daytrip' | 'overnight'} params.tripStyle
 * @param {'car' | 'transit' | 'flight' | 'ferry'} [params.transportMode='car']
 * @param {string[]} params.selectedMoodIds
 * @param {{ key: string, label: string, badge: string, headline: string, recommendedSpotTypes: string[] }} params.direction
 * @param {{ centerAzimuth: number, startAzimuth: number, endAzimuth: number, mcpSearchCoordinates: Array<{ distanceKm: number, lat: number, lng: number }> }} params.sectorGeo
 * @param {Array<{ name: string, lat: number, lng: number, distanceKm: number, isFallbackSeaPoint?: boolean }>} [params.landAnchors]
 * @param {string} [params.targetSpotName] 特定エリア名（指定がある場合）
 */
export function buildGoogleMapsMcpBridgePayload({
  origin,
  travelDate,
  tripStyle,
  transportMode = 'car',
  selectedMoodIds = [],
  direction,
  sectorGeo,
  landAnchors = [],
  targetSpotName = '',
}) {
  const moodLabels = selectedMoodIds
    .map((id) => MOOD_TAGS.find((t) => t.id === id)?.label)
    .filter(Boolean);

  const moodText =
    moodLabels.length > 0
      ? moodLabels.join('、')
      : '神社・カフェ・温泉など心地よくリフレッシュできるスポット';

  const tripStyleText =
    tripStyle === 'overnight' ? '1泊2日のお泊まりご褒美旅' : '日帰りおでかけ旅';

  const transportInfo = TRANSPORT_MODES[transportMode] || TRANSPORT_MODES.car;

  const effectiveAnchors =
    landAnchors.length > 0
      ? landAnchors
      : sectorGeo.mcpSearchCoordinates.map((pt) => ({
          name: `出発地から約${pt.distanceKm}km地点`,
          lat: pt.lat,
          lng: pt.lng,
          distanceKm: pt.distanceKm,
        }));

  const coordListText = effectiveAnchors
    .map(
      (pt) =>
        `- ${pt.name}（直線約${Math.round(pt.distanceKm)}km / 緯度 ${pt.lat}, 経度 ${pt.lng}）`
    )
    .join('\n');

  const areaFocusLine = targetSpotName
    ? `特に「${targetSpotName}」周辺を軸に検討してください。`
    : '上記の実在エリア拠点（陸上・島しょ部アンカー）の周辺から、無理なく行ける魅力的な街・観光スポットを選んでください。';

  const prompt = `あなたは旅行雑誌の編集者兼おでかけコンシェルジュです。
以下の「計算済みの開運エリア条件」と Google Maps の場所・ルート・天気情報を使って、ときめく「${tripStyleText}」のモデルコース（旅のしおり）を1つ提案してください。

【おでかけ基本条件】
- 出発地: ${origin.name}（緯度 ${origin.lat}, 経度 ${origin.lng}）
- 予定日: ${travelDate}（${tripStyleText}）
- 主な移動手段: ${transportInfo.label}
- 今回の開運方角: ${direction.label}（${direction.badge} / 真北基準 ${sectorGeo.startAzimuth.toFixed(1)}°〜${sectorGeo.endAzimuth.toFixed(1)}°）
- 旅のテーマ: ${direction.headline}
- 気分・やりたいこと: ${moodText}

【Google Maps 探索対象拠点（海上を除外した開運方角内の実在エリア）】
${coordListText}
${areaFocusLine}

【お願いしたいこと】
1. ${transportInfo.routePromptInstruction}
2. 上記の方角範囲内にある実在のスポット（口コミ評価が高く女性ひとり旅や友人との旅で心地よい神社・カフェ・温泉・道の駅など）を3〜4箇所ピックアップしてください。
3. 現地の天気予報・服装アドバイスも添えて、専門的な占い用語や難しい漢字は使わず、旅行雑誌の特集ページのようにワクワクする言葉づかいでタイムスケジュールにまとめてください。
（※Google Maps ツールを使う場合は、代表エリア1箇所に絞って場所検索2〜3回・天気1回・ルート2〜3回程度にまとめると効率的です。）`;

  const mcpStructuredPayload = {
    schema: 'kippo-trip.maps-mcp-request.v2',
    origin: {
      name: origin.name,
      lat: origin.lat,
      lng: origin.lng,
    },
    travelDate,
    tripStyle,
    transportMode,
    auspiciousDirection: {
      key: direction.key,
      label: direction.label,
      badge: direction.badge,
      azimuthRangeDeg: [
        Number(sectorGeo.startAzimuth.toFixed(2)),
        Number(sectorGeo.endAzimuth.toFixed(2)),
      ],
      centerAzimuthDeg: Number(sectorGeo.centerAzimuth.toFixed(2)),
    },
    searchAnchors: effectiveAnchors,
    preferredCategories:
      selectedMoodIds.length > 0 ? selectedMoodIds : ['shrine', 'onsen', 'cafe'],
    recommendedSpotMotifs: direction.recommendedSpotTypes,
    targetAreaHint: targetSpotName || null,
  };

  return {
    prompt,
    mcpStructuredPayload,
  };
}
