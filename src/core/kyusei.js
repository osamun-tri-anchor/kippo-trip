/**
 * 九星気学コア計算エンジン ＆ 旅行雑誌トンマナ変換モジュール
 *
 * 内部では暦・盤・凶殺・相生比和を厳密に計算しつつ、
 * ユーザー向け表示データには難解な専門用語（五黄殺・暗剣殺など）を出さず、
 * 旅のときめきや心地よい背中押しになる言葉を返す。
 */

import {
  getKyuseiSolarYearAndMonth,
  getNearestKinoeneJdnToSolstice,
  getSexagenaryIndexFromJdn,
  jstDateToJdn,
  parseIsoDateParts,
} from './solar-terms.js';

/** 8方位の定義（地図上の真北=0度から時計回り順） */
export const DIRECTIONS = [
  { key: 'N', label: '北', shortLabel: '北', centerDeg: 0, opposite: 'S', koutenOffset: 5 },
  { key: 'NE', label: '北東', shortLabel: '北東', centerDeg: 45, opposite: 'SW', koutenOffset: 3 },
  { key: 'E', label: '東', shortLabel: '東', centerDeg: 90, opposite: 'W', koutenOffset: 7 },
  { key: 'SE', label: '南東', shortLabel: '南東', centerDeg: 135, opposite: 'NW', koutenOffset: 8 },
  { key: 'S', label: '南', shortLabel: '南', centerDeg: 180, opposite: 'N', koutenOffset: 4 },
  { key: 'SW', label: '南西', shortLabel: '南西', centerDeg: 225, opposite: 'NE', koutenOffset: 6 },
  { key: 'W', label: '西', shortLabel: '西', centerDeg: 270, opposite: 'E', koutenOffset: 2 },
  { key: 'NW', label: '北西', shortLabel: '北西', centerDeg: 315, opposite: 'SE', koutenOffset: 1 },
];

const DIRECTION_MAP = Object.fromEntries(DIRECTIONS.map((d) => [d.key, d]));

/** 十二支 (0=子 〜 11=亥) が属する8方位 */
const BRANCH_TO_DIRECTION_KEY = [
  'N',  // 0: 子
  'NE', // 1: 丑
  'NE', // 2: 寅
  'E',  // 3: 卯
  'SE', // 4: 辰
  'SE', // 5: 巳
  'S',  // 6: 午
  'SW', // 7: 未
  'SW', // 8: 申
  'W',  // 9: 酉
  'NW', // 10: 戌
  'NW', // 11: 亥
];

/**
 * 九星のメタデータ（五行: 0=水, 1=木, 2=火, 3=土, 4=金）
 * 旅行雑誌風のやさしい「旅タイプ名」と「追い風テーマ」を併記
 */
export const STAR_PROFILES = {
  1: {
    id: 1,
    element: 0,
    elementName: '水',
    travelTypeTitle: '澄んだせせらぎの旅人',
    travelTypeSubtitle: '静かな水辺や温泉で、心と体をやさしく潤すのが得意なタイプ',
    energyTheme: '癒やし・心のデトックス・深いご縁',
    luckyMotifs: ['源泉かけ流し温泉', '湖畔・渓谷カフェ', '水辺の神社'],
  },
  2: {
    id: 2,
    element: 3,
    elementName: '土',
    travelTypeTitle: '陽だまりテラスの旅人',
    travelTypeSubtitle: '土地の丁寧な手仕事や、ほっとする郷土の味にときめくタイプ',
    energyTheme: '安らぎ・暮らしの充実・やさしい安定感',
    luckyMotifs: ['古民家カフェ', '地元の朝市・パン屋', '庭園さんぽ'],
  },
  3: {
    id: 3,
    element: 1,
    elementName: '木',
    travelTypeTitle: '朝風と若葉の旅人',
    travelTypeSubtitle: '新しい街並みや話題のスポットで、軽やかに感性が動くタイプ',
    energyTheme: '新しい発見・ワクワクする挑戦・軽やかな一歩',
    luckyMotifs: ['話題のロースタリー', '緑あふれる参道', '朝の絶景スポット'],
  },
  4: {
    id: 4,
    element: 1,
    elementName: '木',
    travelTypeTitle: 'そよ風と花束の旅人',
    travelTypeSubtitle: '心地よい風と美しい景色の中で、素敵なご縁を引き寄せるタイプ',
    energyTheme: '良縁・すてきな出会い・心地よい調和',
    luckyMotifs: ['海沿い・並木道さんぽ', '縁結びの社', '季節のフルーツパーラー'],
  },
  5: {
    id: 5,
    element: 3,
    elementName: '土',
    travelTypeTitle: '大地と琥珀の旅人',
    travelTypeSubtitle: '歴史ある場所や本物の空間に触れると、内側から力が満ちるタイプ',
    energyTheme: 'リスタート・芯の強さ・じっくり充電',
    luckyMotifs: ['歴史ある名建築宿', '由緒ある古社', '発酵・熟成グルメ'],
  },
  6: {
    id: 6,
    element: 4,
    elementName: '金',
    travelTypeTitle: '星空と結晶の旅人',
    travelTypeSubtitle: '凛とした空気や上質なホスピタリティで、背筋が心地よく伸びるタイプ',
    energyTheme: 'ステップアップ・凛とした美しさ・願望成就',
    luckyMotifs: ['格式ある神社仏閣', '美術館・ミュージアム', '眺めのいいホテルラウンジ'],
  },
  7: {
    id: 7,
    element: 4,
    elementName: '金',
    travelTypeTitle: '夕暮れシャンパンの旅人',
    travelTypeSubtitle: 'おいしい食事や会話、心躍るご褒美時間を何より楽しめるタイプ',
    energyTheme: 'ご褒美・ときめき・おいしい幸せと豊かさ',
    luckyMotifs: ['アフタヌーンティー', '地産地消ビストロ', '夕景のきれいな港町'],
  },
  8: {
    id: 8,
    element: 3,
    elementName: '土',
    travelTypeTitle: '山の稜線と雲海の旅人',
    travelTypeSubtitle: '少し日常を離れた景色の中で、気持ちのいい切り替えができるタイプ',
    energyTheme: '気分一新・いい変化のきっかけ・蓄える力',
    luckyMotifs: ['高原リゾート・展望台', '山の湯治宿', '老舗の和菓子処'],
  },
  9: {
    id: 9,
    element: 2,
    elementName: '火',
    travelTypeTitle: '太陽とアートの旅人',
    travelTypeSubtitle: '美しい色彩や光、感性を刺激するカルチャーに出会うと輝くタイプ',
    energyTheme: 'センス磨き・魅力アップ・直感のひらめき',
    luckyMotifs: ['海が見えるサンセット', 'アート・工芸の街', '写真映えする建築カフェ'],
  },
};

/**
 * 気学年（立春基準）から年星（1〜9）を算出
 * @param {number} solarYear
 * @returns {number}
 */
export function calculateYearStar(solarYear) {
  const mod = ((solarYear % 9) + 9) % 9;
  return (((11 - mod - 1) % 9) + 9) % 9 + 1;
}

/**
 * 年星（または本命星）と気学月インデックス（0=寅月/2月節 〜 11=丑月/1月節）から月星（1〜9）を算出
 * @param {number} yearStar 1〜9
 * @param {number} monthIndex 0〜11
 * @returns {number}
 */
export function calculateMonthStar(yearStar, monthIndex) {
  let startStar;
  if (yearStar % 3 === 1) {
    startStar = 8; // 1, 4, 7 -> 寅月は八白
  } else if (yearStar % 3 === 0) {
    startStar = 5; // 3, 6, 9 -> 寅月は五黄
  } else {
    startStar = 2; // 2, 5, 8 -> 寅月は二黒
  }
  return (((startStar - monthIndex - 1) % 9) + 9) % 9 + 1;
}

/**
 * 指定したJST日付の日盤中宮（1〜9）と日の十二支インデックス（0〜11）を算出
 * 冬至に最も近い甲子＝陽遁始め（1から順行）、夏至に最も近い甲子＝陰遁始め（9から逆行）
 *
 * 【240日区間（いわゆる「閏」）の扱い】
 * 太陽年（約365.24日）と六十干支×6（360日）の差により、約11年に1度（次回は 2031-05-24〜2032-01-19）、
 * 夏至・冬至の切替甲子日の間隔が通常の180日ではなく240日となる区間が生じる。
 * 閏（うるう）の挿入位置や再起算ルールは九星気学の流派ごとに異なるため、本実装では
 * 次の切替甲子日までそのまま順行／逆行を継続する方式を採用している。
 * @param {number} year
 * @param {number} month
 * @param {number} day
 */
export function calculateDayBoardMeta(year, month, day) {
  const jdn = jstDateToJdn(year, month, day);
  const sexagenary = getSexagenaryIndexFromJdn(jdn);
  const dayBranchIndex = sexagenary % 12;

  // 前年冬至・当年夏至・当年冬至・翌年夏至の切替甲子日を収集し、対象日以前の直近アンカーを採用
  const anchors = [
    { jdn: getNearestKinoeneJdnToSolstice(year - 1, 'winter'), mode: 'yoton' },
    { jdn: getNearestKinoeneJdnToSolstice(year, 'summer'), mode: 'inton' },
    { jdn: getNearestKinoeneJdnToSolstice(year, 'winter'), mode: 'yoton' },
    { jdn: getNearestKinoeneJdnToSolstice(year + 1, 'summer'), mode: 'inton' },
  ].sort((a, b) => a.jdn - b.jdn);

  let activeAnchor = anchors[0];
  for (const anchor of anchors) {
    if (jdn >= anchor.jdn) {
      activeAnchor = anchor;
    } else {
      break;
    }
  }

  const elapsedDays = jdn - activeAnchor.jdn;
  const centerStar =
    activeAnchor.mode === 'yoton'
      ? ((elapsedDays % 9) + 9) % 9 + 1
      : (((9 - (elapsedDays % 9) - 1) % 9) + 9) % 9 + 1;

  return {
    centerStar,
    dayBranchIndex,
    cycleMode: activeAnchor.mode,
  };
}

/**
 * 生年月日（"YYYY-MM-DD"）から本命星・月命星と旅タイププロフィールを算出
 * @param {string} birthDateStr
 */
export function getPersonProfile(birthDateStr) {
  const { year, month, day } = parseIsoDateParts(birthDateStr);
  const { solarYear, monthIndex } = getKyuseiSolarYearAndMonth(year, month, day);
  const honmeisei = calculateYearStar(solarYear);
  let getsumeisei = calculateMonthStar(honmeisei, monthIndex);

  // 本命星と月命星が重なる場合の伝統的補正を含めずとも、一般的な気学鑑定ではそのまま同星として扱う流派が主流だが、
  // 判定時に月命殺が本命殺と重複しても安全に動く設計としている。
  const profile = STAR_PROFILES[honmeisei];

  return {
    birthDate: birthDateStr,
    solarBirthYear: solarYear,
    honmeisei,
    getsumeisei,
    travelTypeTitle: profile.travelTypeTitle,
    travelTypeSubtitle: profile.travelTypeSubtitle,
    luckyMotifs: profile.luckyMotifs,
  };
}

/**
 * 中宮の星と十二支インデックスから、盤（8方位の配置と破の方位）を生成
 * @param {number} centerStar 1〜9
 * @param {number} branchIndex 0〜11 (子〜亥)
 */
export function buildDirectionalBoard(centerStar, branchIndex) {
  const oppositeBranchIndex = (branchIndex + 6) % 12;
  const haDirectionKey = BRANCH_TO_DIRECTION_KEY[oppositeBranchIndex];

  /** @type {Record<string, number>} */
  const starsByDirection = {};
  for (const dir of DIRECTIONS) {
    starsByDirection[dir.key] = ((centerStar - 1 + dir.koutenOffset) % 9) + 1;
  }

  return {
    centerStar,
    branchIndex,
    haDirectionKey,
    starsByDirection,
  };
}

/**
 * 2つの九星の五行関係が相生（生気・退気）または比和であるか判定
 * @param {number} personStar 1〜9
 * @param {number} targetStar 1〜9
 * @returns {'great_harmony' | 'harmony' | 'neutral'}
 */
export function getElementHarmony(personStar, targetStar) {
  const e1 = STAR_PROFILES[personStar].element;
  const e2 = STAR_PROFILES[targetStar].element;

  // 相手が自分を生じる（生気: 水→木→火→土→金→水）: 一番心地よい追い風
  if ((e2 + 1) % 5 === e1) {
    return 'great_harmony';
  }
  // 比和（同気）または自分が相手を生じる（退気）: 相生・調和
  if (e1 === e2 || (e1 + 1) % 5 === e2) {
    return 'harmony';
  }
  return 'neutral';
}

/**
 * 単一の盤における指定方位の吉凶を内部判定する
 */
function evaluateSingleBoardDirection(board, dirKey, honmeisei, getsumeisei) {
  const dirMeta = DIRECTION_MAP[dirKey];
  const star = board.starsByDirection[dirKey];
  const oppositeStar = board.starsByDirection[dirMeta.opposite];

  const isGoousatsu = star === 5;
  const isAnkensatsu = oppositeStar === 5;
  const isHa = board.haDirectionKey === dirKey;
  const isHonmeisatsu = star === honmeisei;
  const isHonmeitekisatsu = oppositeStar === honmeisei;
  const isGetsumeisatsu = star === getsumeisei;
  const isGetsumeitekisatsu = oppositeStar === getsumeisei;

  const hasMajorTaboo =
    isGoousatsu || isAnkensatsu || isHa || isHonmeisatsu || isHonmeitekisatsu;

  const hasMinorTaboo = isGetsumeisatsu || isGetsumeitekisatsu;

  const honmeiHarmony = getElementHarmony(honmeisei, star);
  const getsumeiHarmony = getElementHarmony(getsumeisei, star);

  if (hasMajorTaboo) {
    return { status: 'rest', star, honmeiHarmony, getsumeiHarmony, hasMinorTaboo };
  }
  if (hasMinorTaboo) {
    return { status: 'calm', star, honmeiHarmony, getsumeiHarmony, hasMinorTaboo };
  }
  if (honmeiHarmony !== 'neutral' && getsumeiHarmony !== 'neutral') {
    return { status: 'best', star, honmeiHarmony, getsumeiHarmony, hasMinorTaboo: false };
  }
  if (honmeiHarmony !== 'neutral') {
    return { status: 'good', star, honmeiHarmony, getsumeiHarmony, hasMinorTaboo: false };
  }
  return { status: 'calm', star, honmeiHarmony, getsumeiHarmony, hasMinorTaboo: false };
}

/**
 * 方位と回座星に応じた、旅行雑誌風のときめくコピーを生成
 */
function buildEditorialCopy(dirLabel, tier, activeStar) {
  const starInfo = STAR_PROFILES[activeStar];
  if (tier === 'best') {
    return {
      badge: '✨ いちおしの開運エリア',
      headline: `${dirLabel}は「${starInfo.energyTheme.split('・')[0]}」の強い追い風が吹く方角`,
      story: `${starInfo.energyTheme}に恵まれやすい特別な日。${starInfo.luckyMotifs.slice(0, 2).join('や')}を目的に出かけると、心まで軽やかに満たされます。`,
      recommendedSpotTypes: starInfo.luckyMotifs,
    };
  }
  if (tier === 'good') {
    return {
      badge: '🌿 心地いい追い風エリア',
      headline: `${dirLabel}は気持ちよくリフレッシュできる好相性エリア`,
      story: `${starInfo.energyTheme}の気配がある穏やかな吉方位。${starInfo.luckyMotifs[0]}や季節の景色を楽しむ旅と好相性です。`,
      recommendedSpotTypes: starInfo.luckyMotifs,
    };
  }
  if (tier === 'neutral') {
    return {
      badge: '☕ ふだん通り楽しめる方角',
      headline: `${dirLabel}は気負わずマイペースに過ごせるエリア`,
      story: '大きな波がなく落ち着いて過ごせる方角です。定番スポットでのんびり羽を伸ばす休日に向いています。',
      recommendedSpotTypes: ['定番カフェ', '街歩き', 'ショッピング'],
    };
  }
  return {
    badge: '🌙 今回はお休みの方角',
    headline: `${dirLabel}は少し運気が落ち着きにくいタイミング`,
    story: '今は無理に遠出するより、次の機会にとっておくと安心な方角です。今回は別のおすすめエリアを選んでみましょう。',
    recommendedSpotTypes: [],
  };
}

/**
 * 旅行日・生年月日・旅行スタイル（日帰り / 1泊以上）から全8方位のおでかけ判定を算出する
 *
 * @param {object} params
 * @param {string} params.birthDate "YYYY-MM-DD"
 * @param {string} params.travelDate "YYYY-MM-DD"
 * @param {'daytrip' | 'overnight'} [params.tripStyle='daytrip']
 */
export function evaluateTravelDirections({
  birthDate,
  travelDate,
  tripStyle = 'daytrip',
}) {
  const person = getPersonProfile(birthDate);
  const tParts = parseIsoDateParts(travelDate);
  const cal = getKyuseiSolarYearAndMonth(tParts.year, tParts.month, tParts.day);

  const yearStar = calculateYearStar(cal.solarYear);
  const monthStar = calculateMonthStar(yearStar, cal.monthIndex);
  const dayMeta = calculateDayBoardMeta(tParts.year, tParts.month, tParts.day);

  const yearBoard = buildDirectionalBoard(yearStar, cal.yearBranchIndex);
  const monthBoard = buildDirectionalBoard(monthStar, cal.monthBranchIndex);
  const dayBoard = buildDirectionalBoard(dayMeta.centerStar, dayMeta.dayBranchIndex);

  // 日帰り旅は「日盤（主）＋月盤（副）」、お泊まり旅は「月盤（主）＋日盤（副＝出発日）」で評価。
  // 年盤は引越し・長期移転向けの基準のため、短期の旅行判定には用いない（年盤自体は boardsInternal に参考値として残す）。
  const primaryBoard = tripStyle === 'overnight' ? monthBoard : dayBoard;
  const secondaryBoard = tripStyle === 'overnight' ? dayBoard : monthBoard;

  const directions = DIRECTIONS.map((dir) => {
    const primary = evaluateSingleBoardDirection(
      primaryBoard,
      dir.key,
      person.honmeisei,
      person.getsumeisei
    );
    const secondary = evaluateSingleBoardDirection(
      secondaryBoard,
      dir.key,
      person.honmeisei,
      person.getsumeisei
    );

    /** @type {'best' | 'good' | 'neutral' | 'rest'} */
    let tier;
    let score;

    // 主盤が凶殺の場合は必ずお休み方位。
    // 副盤が凶殺の場合も、宿泊旅（出発日の日盤凶殺）はお休み方位、日帰り旅（月盤凶殺）は吉方位から除外する安全設計。
    // 宿泊旅の副盤は日ごとに変わるため、全方位がお休みになっても出発日をずらせば解消できる。
    if (primary.status === 'rest') {
      tier = 'rest';
      score = 0;
    } else if (secondary.status === 'rest') {
      if (tripStyle === 'overnight') {
        tier = 'rest';
        score = 10;
      } else {
        tier = 'neutral';
        score = 45;
      }
    } else if (primary.status === 'best') {
      tier = 'best';
      score = secondary.status === 'best' || secondary.status === 'good' ? 100 : 92;
    } else if (primary.status === 'good') {
      if (secondary.status === 'best' || secondary.status === 'good') {
        tier = 'best';
        score = 94;
      } else {
        tier = 'good';
        score = 84;
      }
    } else {
      tier = 'neutral';
      score = 55;
    }

    const copy = buildEditorialCopy(dir.label, tier, primary.star);

    return {
      key: dir.key,
      label: dir.label,
      centerDeg: dir.centerDeg,
      tier,
      score,
      activeStar: primary.star,
      ...copy,
    };
  });

  const sortedRecommendations = [...directions]
    .filter((d) => d.tier === 'best' || d.tier === 'good')
    .sort((a, b) => b.score - a.score);

  return {
    person,
    travelDate,
    tripStyle,
    seasonNote: cal.termName,
    boardsInternal: {
      solarYear: cal.solarYear,
      monthIndex: cal.monthIndex,
      yearCenter: yearStar,
      monthCenter: monthStar,
      dayCenter: dayMeta.centerStar,
      dayCycleMode: dayMeta.cycleMode,
      yearBoard,
      monthBoard,
      dayBoard,
    },
    directions,
    topDirections: sortedRecommendations,
    allResting: directions.every((d) => d.tier === 'rest'),
  };
}

/**
 * 全方位がお休みになった日のために、前後の近い日付からおすすめ方位（best/good）が出る日を探す。
 * 宿泊旅は副盤＝出発日の日盤なので、数日ずらすだけで解消することが多い。
 *
 * @param {object} params
 * @param {string} params.birthDate "YYYY-MM-DD"
 * @param {string} params.travelDate "YYYY-MM-DD"
 * @param {'daytrip' | 'overnight'} [params.tripStyle='daytrip']
 * @param {number} [params.searchDays=14] 前後に探す日数
 * @param {number} [params.limit=3] 返す候補数
 * @returns {{ date: string, offsetDays: number, topDirectionKeys: string[] }[]}
 */
export function findNearbyOpenDates({
  birthDate,
  travelDate,
  tripStyle = 'daytrip',
  searchDays = 14,
  limit = 3,
}) {
  const { year, month, day } = parseIsoDateParts(travelDate);
  const baseMs = Date.UTC(year, month - 1, day);
  const results = [];

  // 後ろ（未来）を優先しつつ、近い順に +1, -1, +2, -2 … と探す
  for (let n = 1; n <= searchDays && results.length < limit; n++) {
    for (const offsetDays of [n, -n]) {
      if (results.length >= limit) break;
      const date = new Date(baseMs + offsetDays * 86400000).toISOString().slice(0, 10);
      const evaluation = evaluateTravelDirections({ birthDate, travelDate: date, tripStyle });
      if (evaluation.topDirections.length > 0) {
        results.push({
          date,
          offsetDays,
          topDirectionKeys: evaluation.topDirections.map((d) => d.key),
        });
      }
    }
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}
