/**
 * Google Maps Platform MCP / AIエージェント連携ブリッジ（JP / EN対応）
 *
 * 決定的な計算コアが出力した「開運エリアの正確な角度範囲」と
 * 海上落下を回避した「実在の街・離島アンカー座標」を受け取り、
 * 移動手段（車・船・電車・飛行機）に応じた Google Maps MCP / AIチャット用オーダーを生成する。
 */

import { MOOD_TAGS, TRANSPORT_MODES } from '../src/core/destinations.js?v=4';
import {
  DIRECTION_EN,
  MOOD_EN,
  TRANSPORT_EN,
  getEnglishMotifsForDirection,
  localizeDirectionEn,
} from '../src/i18n/messages.js';

/**
 * 選択された吉方位・出発地・移動手段・希望タグから、AI旅プラン生成用のプロンプトとMCP用JSONペイロードを構築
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
  lang = 'ja',
}) {
  const isEn = lang === 'en';
  const dirEn = isEn ? localizeDirectionEn(direction) : null;

  const moodLabels = selectedMoodIds
    .map((id) =>
      isEn
        ? MOOD_EN[id]?.label
        : MOOD_TAGS.find((t) => t.id === id)?.label
    )
    .filter(Boolean);

  const moodText =
    moodLabels.length > 0
      ? moodLabels.join(isEn ? ', ' : '、')
      : isEn
        ? 'shrines, specialty cafés, hot springs, and scenic walks'
        : '神社・カフェ・温泉など心地よくリフレッシュできるスポット';

  const tripStyleText = isEn
    ? tripStyle === 'overnight'
      ? 'overnight retreat (1+ night)'
      : 'day trip'
    : tripStyle === 'overnight'
      ? '1泊2日のお泊まりご褒美旅'
      : '日帰りおでかけ旅';

  const transportInfo = isEn
    ? TRANSPORT_EN[transportMode] || TRANSPORT_EN.car
    : TRANSPORT_MODES[transportMode] || TRANSPORT_MODES.car;

  const effectiveAnchors =
    landAnchors.length > 0
      ? landAnchors
      : sectorGeo.mcpSearchCoordinates.map((pt) => ({
          name: isEn
            ? `Target area ~${pt.distanceKm} km from origin`
            : `出発地から約${pt.distanceKm}km地点`,
          lat: pt.lat,
          lng: pt.lng,
          distanceKm: pt.distanceKm,
        }));

  const coordListText = effectiveAnchors
    .map((pt) => {
      const displayName = isEn && pt.nameEn ? pt.nameEn : pt.name;
      return isEn
        ? `- ${displayName} (~${Math.round(pt.distanceKm)} km straight-line / lat ${pt.lat}, lng ${pt.lng})`
        : `- ${pt.name}（直線約${Math.round(pt.distanceKm)}km / 緯度 ${pt.lat}, 経度 ${pt.lng}）`;
    })
    .join('\n');

  const areaFocusLine = targetSpotName
    ? isEn
      ? `Please center the itinerary around "${targetSpotName}".`
      : `特に「${targetSpotName}」周辺を軸に検討してください。`
    : isEn
      ? 'Please choose an inviting town or scenic retreat near the verified land/island anchors above.'
      : '上記の実在エリア拠点（陸上・島しょ部アンカー）の周辺から、無理なく行ける魅力的な街・観光スポットを選んでください。';

  const originDisplayName = isEn && origin.nameEn ? origin.nameEn : origin.name;
  const dirLabel = isEn ? dirEn.label : direction.label;
  const dirBadge = isEn ? dirEn.badge : direction.badge;
  const dirHeadline = isEn ? dirEn.headline : direction.headline;

  const prompt = isEn
    ? `You are an editor for a refined Japanese travel magazine and personal trip concierge.
Using the verified auspicious direction geometry below together with live Google Maps data (real venues, routes, ratings, and weather), craft one uplifting "${tripStyleText}" itinerary.

[Journey Details]
- Origin: ${originDisplayName} (lat ${origin.lat}, lng ${origin.lng})
- Date & Style: ${travelDate} (${tripStyleText})
- Primary Transport: ${transportInfo.label}
- Auspicious Direction: ${dirLabel} (${dirBadge} / True-North Azimuth ${sectorGeo.startAzimuth.toFixed(1)}°–${sectorGeo.endAzimuth.toFixed(1)}°)
- Travel Theme: ${dirHeadline}
- Preferred Moods: ${moodText}

[Verified Land/Island Search Anchors Inside This Compass Sector]
${coordListText}
${areaFocusLine}

[Please Include]
1. ${transportInfo.routePromptInstruction}
2. Pick 3 to 4 real, well-reviewed venues within this direction sector (shrines, cafés, hot springs, or scenic stops suited to a solo or friends' getaway).
3. Include local weather and attire guidance, written in a warm, serene travel-magazine tone without intimidating fortune-telling jargon.
(Tip for Google Maps MCP tools: focus on one anchor area and keep total calls around 6–8 — 2–3 place searches, 1 weather lookup, and 2–3 routes.)`
    : `あなたは旅行雑誌の編集者兼おでかけコンシェルジュです。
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
2. 上記の方角範囲内にある実在のスポット（口コミ評価が高く、ひとり旅でも友人・家族との旅でも心地よい神社・カフェ・温泉・道の駅など）を3〜4箇所ピックアップしてください。
3. 現地の天気予報・服装アドバイスも添えて、専門的な占い用語や難しい漢字は使わず、旅行雑誌の特集ページのようにワクワクする言葉づかいでタイムスケジュールにまとめてください。
（※Google Maps ツールを使う場合は、代表エリア1箇所に絞って場所検索2〜3回・天気1回・ルート2〜3回程度にまとめると効率的です。）`;

  const mcpStructuredPayload = {
    schema: 'kippo-trip.maps-mcp-request.v2',
    language: lang,
    origin: {
      name: originDisplayName,
      lat: origin.lat,
      lng: origin.lng,
    },
    travelDate,
    tripStyle,
    transportMode,
    auspiciousDirection: {
      key: direction.key,
      label: isEn ? (DIRECTION_EN[direction.key]?.label || direction.key) : direction.label,
      badge: dirBadge,
      azimuthRangeDeg: [
        Number(sectorGeo.startAzimuth.toFixed(2)),
        Number(sectorGeo.endAzimuth.toFixed(2)),
      ],
      centerAzimuthDeg: Number(sectorGeo.centerAzimuth.toFixed(2)),
    },
    searchAnchors: isEn
      ? effectiveAnchors.map((pt) => ({
          name: pt.nameEn || pt.name,
          lat: pt.lat,
          lng: pt.lng,
          distanceKm: pt.distanceKm,
        }))
      : effectiveAnchors,
    preferredCategories:
      selectedMoodIds.length > 0 ? selectedMoodIds : ['shrine', 'onsen', 'cafe'],
    recommendedSpotMotifs: isEn
      ? getEnglishMotifsForDirection(direction)
      : direction.recommendedSpotTypes,
    targetAreaHint: targetSpotName || null,
  };

  return {
    prompt,
    mcpStructuredPayload,
  };
}
