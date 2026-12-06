/**
 * 二十四節気（節入り日時）・太陽視黄経・日の干支（ユリウス通日）計算モジュール
 *
 * 外部APIやブラックボックスなテーブルに依存せず、1900年〜2100年の範囲で
 * 国立天文台「暦要項」の節入り日時（JST: UTC+9）を数分以内の精度で算出する決定的ロジック。
 */

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 86400 * 1000;

/** 十二支 */
export const EARTHLY_BRANCHES = [
  '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
];

/** 十干 */
export const HEAVENLY_STEMS = [
  '甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸',
];

/**
 * 九星気学の月切り替わりに用いる12節気（寅月＝立春から丑月＝小寒まで）
 * monthIndex: 0(2月節/寅) 〜 11(1月節/丑)
 */
export const SOLAR_MONTH_TERMS = [
  { monthIndex: 0, name: '立春', longitude: 315, approxMonth: 2, branchIndex: 2 },
  { monthIndex: 1, name: '啓蟄', longitude: 345, approxMonth: 3, branchIndex: 3 },
  { monthIndex: 2, name: '清明', longitude: 15, approxMonth: 4, branchIndex: 4 },
  { monthIndex: 3, name: '立夏', longitude: 45, approxMonth: 5, branchIndex: 5 },
  { monthIndex: 4, name: '芒種', longitude: 75, approxMonth: 6, branchIndex: 6 },
  { monthIndex: 5, name: '小暑', longitude: 105, approxMonth: 7, branchIndex: 7 },
  { monthIndex: 6, name: '立秋', longitude: 135, approxMonth: 8, branchIndex: 8 },
  { monthIndex: 7, name: '白露', longitude: 165, approxMonth: 9, branchIndex: 9 },
  { monthIndex: 8, name: '寒露', longitude: 195, approxMonth: 10, branchIndex: 10 },
  { monthIndex: 9, name: '立冬', longitude: 225, approxMonth: 11, branchIndex: 11 },
  { monthIndex: 10, name: '大雪', longitude: 255, approxMonth: 12, branchIndex: 0 },
  { monthIndex: 11, name: '小寒', longitude: 285, approxMonth: 1, branchIndex: 1 },
];

function normalizeDegrees(deg) {
  return ((deg % 360) + 360) % 360;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * UTCミリ秒からユリウス日 (JD) を算出
 * @param {number} utcMs
 * @returns {number}
 */
export function utcMsToJulianDay(utcMs) {
  return utcMs / DAY_MS + 2440587.5;
}

/**
 * 指定したUTCミリ秒における太陽視黄経（度: 0〜360）を算出（Jean Meeus 略算式）
 * @param {number} utcMs
 * @returns {number}
 */
export function getApparentSolarLongitude(utcMs) {
  const jd = utcMsToJulianDay(utcMs);
  // TT - UTC 補正（約69秒）を加味したユリウス世紀数 T
  const jde = jd + 69 / 86400;
  const T = (jde - 2451545.0) / 36525.0;

  // 太陽の平均黄経 L0
  const L0 = normalizeDegrees(
    280.46646 + 36000.76983 * T + 0.0003032 * T * T
  );
  // 太陽の平均近点角 M
  const M = normalizeDegrees(
    357.52911 + 35999.05029 * T - 0.0001537 * T * T
  );
  const Mrad = degToRad(M);

  // 中心差 C
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mrad) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mrad) +
    0.000289 * Math.sin(3 * Mrad);

  // 真黄経（月・惑星の摂動項: J2000.0 元期に変換した Meeus 摂動項）
  const pA = degToRad(351.98 + 22518.7541 * T);
  const pB = degToRad(254.08 + 45037.5082 * T);
  const pC = degToRad(157.05 + 32964.3577 * T);
  const pD = degToRad(297.85 + 445267.1142 * T - 0.00144 * T * T);
  const pE = degToRad(251.39 + 20.2 * T);
  const pH = degToRad(42.12 + 65928.7155 * T);
  const perturbation =
    0.00134 * Math.cos(pA) +
    0.00154 * Math.cos(pB) +
    0.002 * Math.cos(pC) +
    0.00179 * Math.sin(pD) +
    0.00178 * Math.sin(pE) +
    0.00055 * Math.cos(pH);

  const trueLong = L0 + C + perturbation;

  // 章動・光行差補正
  const omega = degToRad(125.04 - 1934.136 * T);
  const apparentLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega);

  return normalizeDegrees(apparentLong);
}

/**
 * 指定した西暦年・月付近で太陽視黄経が targetLongitude 度に達するUTCミリ秒をニュートン法で求める
 * @param {number} year 西暦年
 * @param {number} approxMonth おおよその月 (1〜12)
 * @param {number} targetLongitude 目標太陽黄経 (0〜360)
 * @returns {number} UTCミリ秒
 */
export function findSolarTermUtcMs(year, approxMonth, targetLongitude) {
  let utcMs = Date.UTC(year, approxMonth - 1, 6, 0, 0, 0);

  for (let i = 0; i < 12; i++) {
    const current = getApparentSolarLongitude(utcMs);
    let diff = targetLongitude - current;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (Math.abs(diff) < 1e-6) break;
    // 太陽は1日あたり約0.9856度進む
    utcMs += (diff / 0.98564736) * DAY_MS;
  }

  return Math.round(utcMs);
}

/**
 * UTCミリ秒をJSTの年月日・時分オブジェクトへ変換
 * @param {number} utcMs
 */
export function utcMsToJstParts(utcMs) {
  const jst = new Date(utcMs + JST_OFFSET_MS);
  return {
    year: jst.getUTCFullYear(),
    month: jst.getUTCMonth() + 1,
    day: jst.getUTCDate(),
    hour: jst.getUTCHours(),
    minute: jst.getUTCMinutes(),
  };
}

/**
 * JSTの年月日 (YYYY, M, D) からユリウス通日（整数 JDN）を算出
 * @param {number} year
 * @param {number} month 1〜12
 * @param {number} day 1〜31
 * @returns {number}
 */
export function jstDateToJdn(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/**
 * JDNから日の六十干支インデックス (0=甲子 〜 59=癸亥) を返す
 * 検証: 2026-06-19 は 甲子 (0)
 * @param {number} jdn
 * @returns {number}
 */
export function getSexagenaryIndexFromJdn(jdn) {
  return (((jdn + 49) % 60) + 60) % 60;
}

/**
 * JSTの日付文字列 ("YYYY-MM-DD") を { year, month, day } にパースする
 * @param {string} dateStr
 */
export function parseIsoDateParts(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr).trim());
  if (!match) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return { year, month, day };
}

/**
 * 指定したJST日付（日単位判定：一般的な気学暦と同様に節入り日当日を新節気とする）の
 * 気学年（立春基準）および気学月インデックス（0=寅月/2月節 〜 11=丑月/1月節）を返す
 *
 * @param {number} year
 * @param {number} month 1〜12
 * @param {number} day 1〜31
 */
export function getKyuseiSolarYearAndMonth(year, month, day) {
  const targetJdn = jstDateToJdn(year, month, day);

  // 当年の立春（節入り日）
  const risshunUtc = findSolarTermUtcMs(year, 2, 315);
  const risshunJst = utcMsToJstParts(risshunUtc);
  const risshunJdn = jstDateToJdn(risshunJst.year, risshunJst.month, risshunJst.day);

  const solarYear = targetJdn < risshunJdn ? year - 1 : year;

  // solarYear の12節気（立春〜翌年小寒）の開始JDNを並べる
  const boundaries = SOLAR_MONTH_TERMS.map((term) => {
    const termGregorianYear = term.approxMonth === 1 ? solarYear + 1 : solarYear;
    const utcMs = findSolarTermUtcMs(termGregorianYear, term.approxMonth, term.longitude);
    const parts = utcMsToJstParts(utcMs);
    return {
      ...term,
      jstParts: parts,
      jdn: jstDateToJdn(parts.year, parts.month, parts.day),
    };
  });

  let activeTerm = boundaries[0];
  for (const b of boundaries) {
    if (targetJdn >= b.jdn) {
      activeTerm = b;
    } else {
      break;
    }
  }

  return {
    solarYear,
    monthIndex: activeTerm.monthIndex,
    termName: activeTerm.name,
    monthBranchIndex: activeTerm.branchIndex,
    yearBranchIndex: (((solarYear - 4) % 12) + 12) % 12,
  };
}

/**
 * 指定した西暦年の夏至または冬至に最も近い「甲子（きのえね）」のJDNを返す
 * @param {number} gregorianYear
 * @param {'summer' | 'winter'} solsticeType
 * @returns {number} 甲子の日のJDN
 */
export function getNearestKinoeneJdnToSolstice(gregorianYear, solsticeType) {
  const approxMonth = solsticeType === 'summer' ? 6 : 12;
  const longitude = solsticeType === 'summer' ? 90 : 270;
  const solsticeUtc = findSolarTermUtcMs(gregorianYear, approxMonth, longitude);
  const parts = utcMsToJstParts(solsticeUtc);
  const solsticeJdn = jstDateToJdn(parts.year, parts.month, parts.day);

  const sexagenary = getSexagenaryIndexFromJdn(solsticeJdn);
  const prevKinoeneJdn = solsticeJdn - sexagenary;
  const nextKinoeneJdn = prevKinoeneJdn + 60;

  // 甲子日のJST正午（UTC+3h = JD .0 相当のJST日中中央）との時刻差で厳密比較（甲午＝30日差のタイブレーク対応）
  const jstMidnightUtcOfSolsticeDay = Date.UTC(parts.year, parts.month - 1, parts.day) - JST_OFFSET_MS;
  const prevNoonUtc = jstMidnightUtcOfSolsticeDay - sexagenary * DAY_MS + 12 * 3600 * 1000;
  const nextNoonUtc = prevNoonUtc + 60 * DAY_MS;

  const diffPrevMs = Math.abs(solsticeUtc - prevNoonUtc);
  const diffNextMs = Math.abs(nextNoonUtc - solsticeUtc);

  return diffPrevMs <= diffNextMs ? prevKinoeneJdn : nextKinoeneJdn;
}
