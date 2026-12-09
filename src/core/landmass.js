/**
 * 陸路でつながっているかどうかの簡易判定（外部API不要）
 *
 * 直線距離だけで候補を選ぶと、車・電車の旅でも「海の向こうの九州」や「フェリーでしか渡れない島」が
 * 候補に入ってしまう（例：今治発・車の日帰りで由布院や高千穂が並ぶ）。
 * 都道府県から本州・四国・九州・北海道・沖縄の「島（陸塊）」を割り出し、
 * 橋・トンネルで直接つながる組み合わせだけを陸路で行ける範囲として扱う。
 */

import { findNearestMunicipality } from '../data/japan-municipalities.js';

const SHIKOKU = new Set(['徳島県', '香川県', '愛媛県', '高知県']);
const KYUSHU = new Set(['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県']);

/** 都道府県名から陸塊を返す（'honshu' | 'shikoku' | 'kyushu' | 'hokkaido' | 'okinawa'） */
export function landmassOfPref(pref) {
  if (pref === '北海道') return 'hokkaido';
  if (pref === '沖縄県') return 'okinawa';
  if (SHIKOKU.has(pref)) return 'shikoku';
  if (KYUSHU.has(pref)) return 'kyushu';
  return 'honshu';
}

/** 緯度経度から、最寄り市区町村の都道府県をもとに陸塊を返す */
export function landmassAt(lat, lng) {
  const { municipality } = findNearestMunicipality(lat, lng);
  return landmassOfPref(municipality?.pref);
}

/**
 * 橋・トンネルで直接つながる陸塊の組み合わせ。
 * - 本州⇔四国：瀬戸大橋・明石海峡大橋・しまなみ海道（車・電車とも可）
 * - 本州⇔九州：関門橋・関門トンネル（車・電車とも可）
 * - 本州⇔北海道：青函トンネル（電車のみ。車はフェリーが必要）
 * 四国⇔九州は直結する橋がなく、本州経由だと直線距離の何倍もの大回りになるため対象外。
 */
const FIXED_LINKS = {
  car: [
    ['honshu', 'shikoku'],
    ['honshu', 'kyushu'],
  ],
  transit: [
    ['honshu', 'shikoku'],
    ['honshu', 'kyushu'],
    ['honshu', 'hokkaido'],
  ],
};

/**
 * 出発地の陸塊から目的地の陸塊へ、指定の移動手段で（フェリーなしに）行けるか
 * @param {string} fromLandmass
 * @param {string[]} toLandmasses 目的地がまたがる陸塊（例：しまなみ海道は本州・四国の両方）
 * @param {'car' | 'transit' | 'flight' | 'ferry'} transportMode
 */
export function isReachableOverland(fromLandmass, toLandmasses, transportMode) {
  const links = FIXED_LINKS[transportMode];
  if (!links) return true; // 飛行機・フェリーは海を越えてよい
  return toLandmasses.some(
    (to) =>
      to === fromLandmass ||
      links.some(([a, b]) => (a === fromLandmass && b === to) || (b === fromLandmass && a === to))
  );
}

/**
 * おすすめスポットが、その移動手段で無理なく行ける場所か
 * - 車・電車：陸路でつながる陸塊にあり、フェリー必須の離島（remoteIsland）でないこと
 * - 飛行機・フェリー：制限なし
 */
export function isSpotReachable(spot, originLandmass, transportMode) {
  if (!FIXED_LINKS[transportMode]) return true;
  if (spot.remoteIsland) return false;
  const spotLandmasses = String(spot.pref)
    .split('・')
    .map((p) => landmassOfPref(p.trim()));
  return isReachableOverland(originLandmass, spotLandmasses, transportMode);
}
