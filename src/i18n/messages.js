/**
 * Kippo Trip — Zero-Dependency Japanese / English Editorial Localization Layer
 *
 * 47都道府県・全1,916市区町村（ひらがな→ヘボン式ローマ字自動変換）・全9旅タイプ・
 * 全58おすすめ旅先・8方位・地図UI・AI旅のしおりを洗練された編集誌トーンで日英対応。
 */

export const PREFECTURES_EN_BY_PID = {
  1: 'Hokkaido',
  2: 'Aomori',
  3: 'Iwate',
  4: 'Miyagi',
  5: 'Akita',
  6: 'Yamagata',
  7: 'Fukushima',
  8: 'Ibaraki',
  9: 'Tochigi',
  10: 'Gunma',
  11: 'Saitama',
  12: 'Chiba',
  13: 'Tokyo',
  14: 'Kanagawa',
  15: 'Niigata',
  16: 'Toyama',
  17: 'Ishikawa',
  18: 'Fukui',
  19: 'Yamanashi',
  20: 'Nagano',
  21: 'Gifu',
  22: 'Shizuoka',
  23: 'Aichi',
  24: 'Mie',
  25: 'Shiga',
  26: 'Kyoto',
  27: 'Osaka',
  28: 'Hyogo',
  29: 'Nara',
  30: 'Wakayama',
  31: 'Tottori',
  32: 'Shimane',
  33: 'Okayama',
  34: 'Hiroshima',
  35: 'Yamaguchi',
  36: 'Tokushima',
  37: 'Kagawa',
  38: 'Ehime',
  39: 'Kochi',
  40: 'Fukuoka',
  41: 'Saga',
  42: 'Nagasaki',
  43: 'Kumamoto',
  44: 'Oita',
  45: 'Miyazaki',
  46: 'Kagoshima',
  47: 'Okinawa',
};

const PREF_JA_TO_EN = {
  北海道: 'Hokkaido',
  青森県: 'Aomori',
  岩手県: 'Iwate',
  宮城県: 'Miyagi',
  秋田県: 'Akita',
  山形県: 'Yamagata',
  福島県: 'Fukushima',
  茨城県: 'Ibaraki',
  栃木県: 'Tochigi',
  群馬県: 'Gunma',
  埼玉県: 'Saitama',
  千葉県: 'Chiba',
  東京都: 'Tokyo',
  神奈川県: 'Kanagawa',
  新潟県: 'Niigata',
  富山県: 'Toyama',
  石川県: 'Ishikawa',
  福井県: 'Fukui',
  山梨県: 'Yamanashi',
  長野県: 'Nagano',
  岐阜県: 'Gifu',
  静岡県: 'Shizuoka',
  愛知県: 'Aichi',
  三重県: 'Mie',
  滋賀県: 'Shiga',
  京都府: 'Kyoto',
  大阪府: 'Osaka',
  兵庫県: 'Hyogo',
  奈良県: 'Nara',
  和歌山県: 'Wakayama',
  鳥取県: 'Tottori',
  島根県: 'Shimane',
  岡山県: 'Okayama',
  広島県: 'Hiroshima',
  山口県: 'Yamaguchi',
  徳島県: 'Tokushima',
  香川県: 'Kagawa',
  愛媛県: 'Ehime',
  高知県: 'Kochi',
  福岡県: 'Fukuoka',
  佐賀県: 'Saga',
  長崎県: 'Nagasaki',
  熊本県: 'Kumamoto',
  大分県: 'Oita',
  宮崎県: 'Miyazaki',
  鹿児島県: 'Kagoshima',
  沖縄県: 'Okinawa',
};

export function translatePrefStringEn(prefJa) {
  return String(prefJa || '')
    .split('・')
    .map((p) => PREF_JA_TO_EN[p.trim()] || p.trim())
    .join(' & ');
}

const DIGRAPHS = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', うぃ: 'wi', うぇ: 'we',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
};

const MONOGRAPHS = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゔ: 'vu', ー: '',
};

function katakanaToHiragana(str) {
  return String(str || '').replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/**
 * ひらがな／カタカナをヘボン式ローマ字（単語先頭大文字）へ変換
 */
export function kanaToRomaji(kana) {
  const hira = katakanaToHiragana(kana);
  let out = '';
  for (let i = 0; i < hira.length; i++) {
    const ch = hira[i];
    if (ch === 'っ') {
      const nextPair = hira.slice(i + 1, i + 3);
      const nextRomaji = DIGRAPHS[nextPair] || MONOGRAPHS[hira[i + 1]] || '';
      if (nextRomaji) {
        out += nextRomaji.startsWith('ch') ? 't' : nextRomaji[0];
      }
      continue;
    }
    const pair = hira.slice(i, i + 2);
    if (DIGRAPHS[pair]) {
      out += DIGRAPHS[pair];
      i += 1;
      continue;
    }
    if (MONOGRAPHS[ch] !== undefined) {
      out += MONOGRAPHS[ch];
      continue;
    }
    out += ch;
  }
  return out
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .trim();
}

function capitalizeWord(word) {
  if (!word) return '';
  return word[0].toUpperCase() + word.slice(1);
}

const DESIGNATED_CITY_PREFIXES = [
  ['札幌市', 'さっぽろし'],
  ['仙台市', 'せんだいし'],
  ['さいたま市', 'さいたまし'],
  ['千葉市', 'ちばし'],
  ['横浜市', 'よこはまし'],
  ['川崎市', 'かわさきし'],
  ['相模原市', 'さがみはらし'],
  ['新潟市', 'にいがたし'],
  ['静岡市', 'しずおかし'],
  ['浜松市', 'はままつし'],
  ['名古屋市', 'なごやし'],
  ['京都市', 'きょうとし'],
  ['大阪市', 'おおさかし'],
  ['堺市', 'さかいし'],
  ['神戸市', 'こうべし'],
  ['岡山市', 'おかやまし'],
  ['広島市', 'ひろしまし'],
  ['北九州市', 'きたきゅうしゅうし'],
  ['福岡市', 'ふくおかし'],
  ['熊本市', 'くまもとし'],
];

/**
 * 1,916自治体のかな・日本語名から英語表記を生成
 * （例: "千代田区" -> "Chiyoda Ward", "今治市" -> "Imabari City", "広島市 中区" -> "Hiroshima (Naka Ward)"）
 */
export function formatMunicipalityNameEn(muni) {
  if (!muni) return '';
  const compactJa = String(muni.city || '').replace(/\s+/g, '');
  const compactKana = String(muni.kana || '').replace(/\s+/g, '');

  // 政令指定都市20市の区を親市名プレフィックスで正確に分割（広島市・北九州市・静岡市清水区等も破損しない）
  if (compactJa.includes('市') && compactJa.endsWith('区')) {
    for (const [cityJa, cityKana] of DESIGNATED_CITY_PREFIXES) {
      if (compactJa.startsWith(cityJa) && compactKana.startsWith(cityKana) && compactKana.endsWith('く')) {
        const cityStem = cityKana.slice(0, -1); // strip trailing 'し'
        const wardStem = compactKana.slice(cityKana.length, -1); // strip city prefix & trailing 'く'
        return `${capitalizeWord(kanaToRomaji(cityStem))} (${capitalizeWord(
          kanaToRomaji(wardStem)
        )} Ward)`;
      }
    }
  }

  if (compactJa.endsWith('市') && compactKana.endsWith('し') && compactKana.length > 1) {
    return `${capitalizeWord(kanaToRomaji(compactKana.slice(0, -1)))} City`;
  }
  if (compactJa.endsWith('区') && compactKana.endsWith('く') && compactKana.length > 1) {
    return `${capitalizeWord(kanaToRomaji(compactKana.slice(0, -1)))} Ward`;
  }
  if (
    compactJa.endsWith('町') &&
    (compactKana.endsWith('ちょう') || compactKana.endsWith('まち')) &&
    compactKana.length > 2
  ) {
    const stem = compactKana.endsWith('ちょう')
      ? compactKana.slice(0, -3)
      : compactKana.slice(0, -2);
    return `${capitalizeWord(kanaToRomaji(stem))} Town`;
  }
  if (
    compactJa.endsWith('村') &&
    (compactKana.endsWith('むら') || compactKana.endsWith('そん')) &&
    compactKana.length > 2
  ) {
    return `${capitalizeWord(kanaToRomaji(compactKana.slice(0, -2)))} Village`;
  }
  return capitalizeWord(kanaToRomaji(compactKana || compactJa));
}

export function formatMunicipalityFullEn(muni) {
  const pref = PREFECTURES_EN_BY_PID[muni.pid] || '';
  const city = formatMunicipalityNameEn(muni);
  return pref ? `${city}, ${pref}` : city;
}

export const STATION_EN_BY_ID = {
  tokyo: { name: 'Tokyo Station', region: 'Kanto' },
  shinjuku: { name: 'Shinjuku Station', region: 'Kanto' },
  shibuya: { name: 'Shibuya Station', region: 'Kanto' },
  yokohama: { name: 'Yokohama Station', region: 'Kanto' },
  nagoya: { name: 'Nagoya Station', region: 'Tokai' },
  kyoto: { name: 'Kyoto Station', region: 'Kansai' },
  osaka: { name: 'Osaka / Umeda Station', region: 'Kansai' },
  kobe: { name: 'Kobe Sannomiya Station', region: 'Kansai' },
  hiroshima: { name: 'Hiroshima Station', region: 'Chugoku' },
  hakata: { name: 'Hakata Station', region: 'Kyushu' },
  sendai: { name: 'Sendai Station', region: 'Tohoku' },
  sapporo: { name: 'Sapporo Station', region: 'Hokkaido' },
};

export const DIRECTION_EN = {
  N: { label: 'North', short: 'N' },
  NE: { label: 'Northeast', short: 'NE' },
  E: { label: 'East', short: 'E' },
  SE: { label: 'Southeast', short: 'SE' },
  S: { label: 'South', short: 'S' },
  SW: { label: 'Southwest', short: 'SW' },
  W: { label: 'West', short: 'W' },
  NW: { label: 'Northwest', short: 'NW' },
};

export const TRANSPORT_EN = {
  car: {
    label: 'Car & Scenic Drive',
    desc: 'Prioritizes shrines, hot springs, and coastal/mountain drives with easy parking',
    routePromptInstruction:
      'Assume travel by car/rental car: estimate realistic driving times around mountains and bays (not straight-line distance) and favor venues with convenient parking or roadside stops.',
  },
  transit: {
    label: 'Train, Shinkansen & Bus',
    desc: 'Walkable historic towns, cafés, and hot-spring villages near stations',
    routePromptInstruction:
      'Assume rail, Shinkansen, local bus, and walking: select walkable station-side towns and hot-spring districts with realistic transfer times.',
  },
  flight: {
    label: 'Flight & Distant Retreats',
    desc: 'Airport-accessible resorts across Hokkaido, Kyushu, Okinawa & islands',
    routePromptInstruction:
      'Assume air travel: suggest convenient departure/arrival airports, approximate flight duration, and smooth airport bus or rental-car access on arrival.',
  },
  ferry: {
    label: 'Ferry & Island Hopping',
    desc: 'Includes port towns, scenic crossings, and island sanctuaries by sea',
    routePromptInstruction:
      'Welcome ferry and passenger-boat routes to islands and across-bay port towns, noting departure ports and crossing times.',
  },
};

export const MOOD_EN = {
  shrine: { label: 'Shrines & Heritage' },
  onsen: { label: 'Hot Springs & Spa' },
  cafe: { label: 'Cafés & Patisseries' },
  nature: { label: 'Sea & Scenic Nature' },
};

export const COMPASS_PRESET_EN = {
  traditional: {
    title: 'Traditional Compass Style (Recommended)',
    description:
      'Japan’s classic auspicious-travel setup using magnetic north, traditional 30°/60° sectors, and great-circle paths.',
  },
  map_intuitive: {
    title: 'Map-Intuitive Style',
    description:
      'Simple true-north alignment with eight equal 45° sectors matching standard smartphone maps.',
  },
};

export const STAR_PROFILES_EN = {
  1: {
    travelTypeTitle: 'Traveler of Quiet Streams',
    travelTypeSubtitle: 'Restores clarity and calm beside serene waters, hot springs, and coastal retreats',
    energyTheme: 'Restoration, calm reflection & meaningful connection',
    luckyMotifs: ['Natural hot springs', 'Lakeside & valley cafés', 'Waterside shrines'],
  },
  2: {
    travelTypeTitle: 'Traveler of the Sunlit Terrace',
    travelTypeSubtitle: 'Drawn to local craft, heritage kitchens, and grounded warmth',
    energyTheme: 'Ease, grounding & everyday abundance',
    luckyMotifs: ['Heritage kominka cafés', 'Morning markets & bakeries', 'Garden strolls'],
  },
  3: {
    travelTypeTitle: 'Traveler of Morning Breeze & New Leaves',
    travelTypeSubtitle: 'Sparks quickly in fresh neighborhoods, specialty roasters, and crisp dawn views',
    energyTheme: 'Fresh discovery, joyful momentum & light new steps',
    luckyMotifs: ['Specialty coffee roasters', 'Cedar-lined shrine paths', 'Morning vistas'],
  },
  4: {
    travelTypeTitle: 'Traveler of Breeze & Blossoms',
    travelTypeSubtitle: 'Draws harmonious encounters along scenic avenues and gentle coastal winds',
    energyTheme: 'Serendipity, warm connections & effortless harmony',
    luckyMotifs: ['Seaside & tree-lined walks', 'Matchmaking shrines', 'Seasonal fruit parlors'],
  },
  5: {
    travelTypeTitle: 'Traveler of Earth & Amber',
    travelTypeSubtitle: 'Recharges deeply inside timeless architecture, ancient shrines, and authentic craft',
    energyTheme: 'Renewal, inner poise & deep restoration',
    luckyMotifs: ['Historic architectural inns', 'Ancient shrines', 'Artisanal fermented cuisine'],
  },
  6: {
    travelTypeTitle: 'Traveler of Starlight & Crystal',
    travelTypeSubtitle: 'Thrives in crisp air, refined hospitality, and elevating cultural spaces',
    energyTheme: 'Elevation, quiet dignity & fulfilled ambition',
    luckyMotifs: ['Grand historic shrines', 'Art museums', 'Panoramic hotel lounges'],
  },
  7: {
    travelTypeTitle: 'Traveler of Dusk & Champagne',
    travelTypeSubtitle: 'Delights in lively conversation, fine dining, and celebratory moments',
    energyTheme: 'Celebration, delight & generous abundance',
    luckyMotifs: ['Afternoon tea', 'Farm-to-table bistros', 'Sunset harbor towns'],
  },
  8: {
    travelTypeTitle: 'Traveler of Ridges & Sea of Clouds',
    travelTypeSubtitle: 'Finds refreshing perspective by stepping out toward highlands and quiet mountain air',
    energyTheme: 'Fresh turning points, clarity & steady accumulation',
    luckyMotifs: ['Highland overlooks', 'Mountain hot-spring inns', 'Historic wagashi tea houses'],
  },
  9: {
    travelTypeTitle: 'Traveler of Sunlight & Art',
    travelTypeSubtitle: 'Illuminated by vibrant light, contemporary architecture, and inspiring craft',
    energyTheme: 'Refined taste, radiance & creative intuition',
    luckyMotifs: ['Ocean sunsets', 'Art & craft towns', 'Architectural cafés'],
  },
};

export const CURATED_DESTINATIONS_EN = {
  kamakura: {
    name: 'Kamakura & Zushi Marina',
    catchphrase: 'Coastal breezes, ancient shrines, and effortless seaside café strolls',
    highlights: 'Tsurugaoka Hachimangu · Oceanfront terrace cafés · Backstreet bakeries',
  },
  hakone: {
    name: 'Hakone, Gora & Lake Ashi',
    catchphrase: 'Lakeside torii gates, storied hot springs, and museum cafés',
    highlights: 'Hakone Shrine · Gora natural onsen ryokans · Art museum cafés',
  },
  atami: {
    name: 'Atami & Izusan',
    catchphrase: 'Glittering Sagami Bay views, auspicious hill shrines, and retro kissaten',
    highlights: 'Kinomiya Shrine · Izusan Shrine · Ocean-view spas',
  },
  shimoda: {
    name: 'Izu Kogen & Shimoda',
    catchphrase: 'Emerald white-sand coves and open-air coastal hot springs',
    highlights: 'Shirahama Shrine · Perry Road heritage cafés · Seaside onsen',
  },
  kawaguchiko: {
    name: 'Lake Kawaguchi & Fujiyoshida',
    catchphrase: 'Crisp mornings facing Mt. Fuji with lakeside artisan bakeries',
    highlights: 'Kitaguchi Hongu Fuji Sengen Shrine · Lakeside cafés · Fuji-view baths',
  },
  kofu_yamanashi: {
    name: 'Katsunuma & Fuefuki Wine Country',
    catchphrase: 'Vineyard terraces and skin-softening hilltop hot springs',
    highlights: 'Winery lunches · Hottarakashi Onsen · Seasonal fruit parfaits',
  },
  chichibu: {
    name: 'Chichibu & Nagatoro',
    catchphrase: 'Clear river gorges and the historic Three Shrines of Chichibu',
    highlights: 'Mitsumine Shrine · Chichibu Shrine · Nagatoro riverside cafés',
  },
  kawagoe: {
    name: 'Kawagoe & Hikawa Shrine Walk',
    catchphrase: 'Wind-chime corridors and Edo warehouse-lined café streets',
    highlights: 'Kawagoe Hikawa Shrine · Sweet-potato confections · Retro cafés',
  },
  nikko: {
    name: 'Nikko & Lake Chuzenji',
    catchphrase: 'Stately cedar avenues, UNESCO sanctuaries, and serene lakeside lounges',
    highlights: 'Nikko Toshogu · Futarasan Shrine · Lake Chuzenji & Yumoto Onsen',
  },
  nasu: {
    name: 'Nasu Highlands & Kuroiso',
    catchphrase: 'Forest coffee roasters and milky-white highland hot springs',
    highlights: 'Kuroiso specialty cafés · Nasu Yumoto Onsen · Highland bakeries',
  },
  kusatsu: {
    name: 'Kusatsu & Ikaho Onsen',
    catchphrase: 'Steaming mineral springs and stone-step hot-spring town charm',
    highlights: 'Kusatsu Yubatake · Ikaho Stone Steps · Mountain tea houses',
  },
  karuizawa: {
    name: 'Karuizawa & Hoshino Area',
    catchphrase: 'Birch forests, architectural chapels, and refined resort dining',
    highlights: 'Harunire Terrace · Kumoba Pond · Forest cafés & onsen',
  },
  matsumoto: {
    name: 'Matsumoto & Azumino',
    catchphrase: 'Alps views, folk-craft streets, and crystal spring-water cafés',
    highlights: 'Matsumoto Castle · Nakamachi craft shops · Azumino galleries',
  },
  kashima_katori: {
    name: 'Kashima, Katori & Sawara',
    catchphrase: 'Two revered eastern grand shrines and Edo canal reflections',
    highlights: 'Kashima Jingu · Katori Jingu · Sawara canal cafés',
  },
  oarai_hitachi: {
    name: 'Oarai & Hitachi Seaside',
    catchphrase: 'Pacific sunrise torii rocks and sweeping seasonal flower hills',
    highlights: 'Oarai Isosaki Shrine · Hitachi Seaside Park · Coastal cafés',
  },
  tateyama: {
    name: 'Tateyama & Minamiboso',
    catchphrase: 'Warm southern ocean horizons, flower fields, and tranquil bays',
    highlights: 'Awa Shrine · Oceanfront cafés · Sunset bayside drives',
  },
  katsuura: {
    name: 'Katsuura, Otaki & Ichinomiya',
    catchphrase: 'Morning harbor markets, surf-town cafés, and forested shrines',
    highlights: 'Tamaki Shrine · Katsuura Morning Market · Coastal bakeries',
  },
  kanazawa: {
    name: 'Kanazawa & Higashi Chaya',
    catchphrase: 'Tea-house latticework, contemporary art, and refined Kaiseki',
    highlights: 'Kenroku-en Garden · 21st Century Museum · Higashi Chaya tea salons',
  },
  ise: {
    name: 'Ise-Shima & Toba',
    catchphrase: 'Sacred cedar forests of Ise Jingu and serene ria-coast resorts',
    highlights: 'Ise Grand Shrine · Okage Yokocho · Shima bay views',
  },
  inuyama: {
    name: 'Inuyama Castle Town',
    catchphrase: 'Hilltop national-treasure castle and charming merchant-lane sweets',
    highlights: 'Inuyama Castle · Sanko Inari Shrine · Castle-town cafés',
  },
  takayama: {
    name: 'Hida Takayama & Gero Onsen',
    catchphrase: 'Preserved alpine timber streets and silky hot-spring waters',
    highlights: 'Sanmachi Old Town · Morning markets · Gero Onsen',
  },
  biwako: {
    name: 'Omihachiman & Lake Biwa Terrace',
    catchphrase: 'Willow-lined canals, sculptural bakeries, and panoramic lake views',
    highlights: 'La Collina Omihachiman · Biwako Terrace · Himure Hachimangu',
  },
  nara: {
    name: 'Nara & Naramachi',
    catchphrase: 'Ancient woodland shrines and quiet townhouse galleries',
    highlights: 'Kasuga Taisha · Naramachi cafés · Historic temple walks',
  },
  arima_awaji: {
    name: 'Arima Onsen & Awaji Island',
    catchphrase: 'Golden mineral waters and sunlit Mediterranean-like island cafés',
    highlights: 'Arima Kinsento · Awaji West Coast cafés · Izanagi Jingu',
  },
  kinosaki: {
    name: 'Kinosaki Onsen & Amanohashidate',
    catchphrase: 'Yukata strolls between seven bathhouses and Japan’s scenic sandbar',
    highlights: 'Seven Public Onsen · Willow canals · Amanohashidate View Land',
  },
  shirahama: {
    name: 'Nanki Shirahama & Kumano Nachi',
    catchphrase: 'White coastal cliffs, ancient pilgrimage waterfalls, and sea-view baths',
    highlights: 'Kumano Nachi Taisha · Saki-no-Yu coastal bath · White sands',
  },
  kurashiki_onomichi: {
    name: 'Kurashiki Bikan & Onomichi',
    catchphrase: 'White-walled canal town and hillside cat-lined café alleys',
    highlights: 'Ohara Museum · Kurashiki denim & craft · Onomichi harbor views',
  },
  izumo_tamatsukuri: {
    name: 'Izumo Taisha & Tamatsukuri Onsen',
    catchphrase: 'Japan’s grand shrine of serendipity and beauty-blessed waters',
    highlights: 'Izumo Taisha · Tamatsukuri Onsen · Lake Shinji sunset',
  },
  miyajima: {
    name: 'Miyajima & Itsukushima',
    catchphrase: 'Tidal vermilion torii gate and peaceful island sanctuary walks',
    highlights: 'Itsukushima Shrine · Momijidani · Island coffee roasters',
  },
  dogo: {
    name: 'Matsuyama & Dogo Onsen',
    catchphrase: 'Three-thousand-year hot-spring heritage and citrus-scented streets',
    highlights: 'Dogo Onsen Honkan · Isaniwa Shrine · Local citrus sweets',
  },
  itoshima_dazaifu: {
    name: 'Itoshima & Dazaifu',
    catchphrase: 'Seaside craft studios, coastal cafés, and plum-blossom shrine lanes',
    highlights: 'Dazaifu Tenmangu · Sakurai Futamigaura · Itoshima beach cafés',
  },
  yufuin_beppu: {
    name: 'Yufuin & Beppu Onsen',
    catchphrase: 'Misty morning lakes, boutique ryokans, and steaming thermal valleys',
    highlights: 'Lake Kinrin · Yufuin galleries · Beppu hot-spring retreats',
  },
  aso_kurokawa: {
    name: 'Kurokawa Onsen & Mt. Aso',
    catchphrase: 'Woodland open-air baths and sweeping emerald caldera pastures',
    highlights: 'Kurokawa Onsen bath-hopping · Kusasenri · Aso Shrine',
  },
  matsushima: {
    name: 'Matsushima & Shiogama',
    catchphrase: 'Pine-clad islands across calm waters and storied hilltop shrines',
    highlights: 'Shiogama Shrine · Zuiganji · Harborfront tea houses',
  },
  yamagata_ginzan: {
    name: 'Ginzan Onsen & Yamadera',
    catchphrase: 'Gaslit Taisho-era ryokan lanes and dramatic cliffside temple views',
    highlights: 'Ginzan Onsen riverside · Yamadera overlook · Artisanal soba',
  },
  otaru_yoichi: {
    name: 'Otaru & Yoichi',
    catchphrase: 'Stone-warehouse canals, glass ateliers, and cool-climate vineyards',
    highlights: 'Otaru Canal · Yoichi wineries · Patisserie salons',
  },
  noboribetsu_toya: {
    name: 'Lake Toya & Noboribetsu Onsen',
    catchphrase: 'Volcanic mineral baths and luminous caldera lake horizons',
    highlights: 'Lake Toya · Jigokudani · Lakeside resort spas',
  },
  furano_biei: {
    name: 'Biei & Furano',
    catchphrase: 'Patchwork rolling hills, cobalt ponds, and quiet farm cafés',
    highlights: 'Shirogane Blue Pond · Patchwork hills · Farm-to-table bakeries',
  },
  hakodate_yunokawa: {
    name: 'Hakodate & Yunokawa Onsen',
    catchphrase: 'Harbor slopes, historic brick cafés, and oceanfront thermal baths',
    highlights: 'Motomachi historic district · Mt. Hakodate view · Yunokawa Onsen',
  },
  oirase_towada: {
    name: 'Oirase Gorge & Lake Towada',
    catchphrase: 'Mossy woodland streams and tranquil volcanic lake stillness',
    highlights: 'Oirase Stream Trail · Towada Shrine · Forest lounges',
  },
  tazawako_kakunodate: {
    name: 'Kakunodate, Lake Tazawa & Nyuto Onsen',
    catchphrase: 'Samurai weeping-cherry streets and secluded beech-forest hot springs',
    highlights: 'Nyuto Onsenkyo · Kakunodate Bukeyashiki · Deep-blue Lake Tazawa',
  },
  aizu_ouchijuku: {
    name: 'Aizu-Wakamatsu, Higashiyama & Ouchijuku',
    catchphrase: 'Thatched-roof post town, lacquer craft, and riverside springs',
    highlights: 'Ouchijuku · Tsuruga Castle · Higashiyama Onsen',
  },
  sado_island: {
    name: 'Sado Island & Shukunegi',
    catchphrase: 'Timber shipwright alleys and Sea of Japan island serenity',
    highlights: 'Shukunegi historic village · Island coastal drives · Sake breweries',
  },
  shimanami_omishima: {
    name: 'Shimanami Kaido & Omishima',
    catchphrase: 'Sunlit Seto Inland Sea bridges, citrus groves, and Japan’s warrior shrine',
    highlights: 'Oyamazumi Shrine · Island cafés · Architectural museums',
  },
  shodoshima: {
    name: 'Shodoshima & Olive Park',
    catchphrase: 'Silver olive hills, soy-sauce craft, and gentle inland-sea ferries',
    highlights: 'Olive Park · Angel Road · Soy-sauce heritage cafés',
  },
  kotohira_chichibugahama: {
    name: 'Kotohira & Chichibugahama',
    catchphrase: 'Historic mountain shrine steps and mirror-like sunset lagoons',
    highlights: 'Konpira-san Shrine · Chichibugahama reflection · Sanuki cafés',
  },
  naruto_tokushima: {
    name: 'Naruto Strait & Art Resorts',
    catchphrase: 'Dramatic coastal straits, world-class art spaces, and sea-view stays',
    highlights: 'Otsuka Museum of Art · Naruto Strait · Coastal resort dining',
  },
  shimanto_ashizuri: {
    name: 'Shimanto River & Cape Ashizuri',
    catchphrase: 'Clear-flowing valleys and sweeping Pacific cliff horizons',
    highlights: 'Shimanto low-water bridges · Cape Ashizuri · Oceanfront spas',
  },
  tottori_misasa: {
    name: 'Misasa Onsen & Hakuto Coast',
    catchphrase: 'Radium-rich riverside baths and mythic coastal shrines',
    highlights: 'Misasa Onsen · Hakuto Shrine · Tottori craft cafés',
  },
  tsunoshima_nagato: {
    name: 'Nagato Yumoto Onsen & Tsunoshima',
    catchphrase: 'Reimagined riverside bathhouse town and cobalt island bridge',
    highlights: 'Nagato Yumoto riverside · Tsunoshima Bridge · Motonosumi Shrine',
  },
  goto_hirado: {
    name: 'Goto Islands & Fukue',
    catchphrase: 'Luminous emerald bays, historic stone churches, and island serenity',
    highlights: 'Takahama Beach · Heritage churches · Island boutique stays',
  },
  amakusa: {
    name: 'Amakusa, Sakitsu & Matsushima Onsen',
    catchphrase: 'Five island bridges, sea-facing chapels, and sunset thermal baths',
    highlights: 'Sakitsu Village · Amakusa pearls & cafés · Sunset onsen',
  },
  takachiho: {
    name: 'Takachiho Gorge & Amanoiwato',
    catchphrase: 'Emerald basalt canyons and Japan’s mythical sunlit valleys',
    highlights: 'Takachiho Gorge · Amanoiwato Shrine · Mountain tea stops',
  },
  kirishima_ibusuki: {
    name: 'Kirishima Jingu & Ibusuki',
    catchphrase: 'Volcanic cedar sanctuaries and warm black-sand seaside spas',
    highlights: 'Kirishima Jingu · Ibusuki sand baths · Volcanic hot springs',
  },
  yakushima: {
    name: 'Yakushima Island',
    catchphrase: 'Ancient moss forests, cedar giants, and soul-resetting rainfall',
    highlights: 'Shiratani Unsuikyo · Island coastal cafés · Forest sanctuaries',
  },
  okinawa_nanjo: {
    name: 'Nanjo & Hyakuna Coast (Okinawa)',
    catchphrase: 'Sacred limestone groves and turquoise southern reef cafés',
    highlights: 'Sefa-utaki · Cliffside ocean cafés · Hyakuna Beach',
  },
  miyakojima: {
    name: 'Miyakojima & Irabu Island',
    catchphrase: 'Unmistakable Miyako-blue coral lagoons and tranquil island villas',
    highlights: 'Irabu Bridge · Yonaha Maehama · Island sunset cafés',
  },
  ishigaki_miyakojima: {
    name: 'Ishigaki & Taketomi Island',
    catchphrase: 'Red-tile coral lanes, starry skies, and translucent tropical bays',
    highlights: 'Kabira Bay · Taketomi Island · Yaeyama cafés',
  },
};

export const UI_COPY = {
  ja: {
    pageTitle: 'Kippo Trip（きっぽうトリップ）｜次の休日がときめく吉方位ご褒美旅ガイド',
    metaDescription:
      '自宅エリア・郵便番号・現在地から、次の休日に追い風が吹く開運エリアとおすすめ旅先がわかるオープンソースのおでかけガイド。飛行機・車・船・電車すべて対応。',
    brandRuby: 'きっぽうトリップ — 吉方位ご褒美旅の編集暦',
    brandStatement:
      '「次の休み、どこ行こう？」に心地よい追い風を。お住まいの街から、あなたにぴったりのご褒美旅エリアを見つけます。',
    plannerHeading: '旅の条件をえらぶ',
    privacyNote:
      '生年月日や出発エリアはお使いのブラウザ内だけで計算・保存されます（番地までの入力は不要です。7桁の郵便番号検索を使ったときのみ、無料の公開静的データから該当市区町村名を取得します）。',
    originLegend: '出発する場所（お住まいの市区町村・郵便番号・現在地）',
    saveHomeBtn: 'いつもの出発地に保存',
    savedHomeBtn: 'いつもの出発地に保存済み',
    clearHomeBtn: '保存を解除',
    prefLabel: '都道府県から選ぶ',
    muniLabel: '市区町村・島を選ぶ（全国1,916自治体）',
    searchLabel: '郵便番号（7桁）または地名・かな検索',
    searchPlaceholder: '例: 794-0015 / 今治 / いしがき / 小豆島',
    searchBtn: '検索',
    geoBtn: 'いまいる現在地を使う',
    mapPickBtn: '地図をタップして微調整',
    mapPickActiveBtn: '地図タップ待機中（キャンセル）',
    stationSummary: '主要ターミナル駅から選ぶ',
    birthDateLabel: '生年月日',
    travelDateLabel: 'お出かけ予定日',
    distanceBandLabel: '距離感の目安',
    distShort: '気軽におでかけ（20〜60km）',
    distMedium: 'しっかり開運旅（60〜180km）',
    distLong: '遠くへご褒美旅（150〜380km）',
    distFlight: '空の旅・全国リゾート（300〜2,200km）',
    transportLegend: '主な移動手段',
    tripStyleLegend: '旅のスタイル',
    daytripTitle: '日帰りおでかけ',
    daytripDesc: 'その日の気分とリズムに合う軽やかな方角をチェック',
    overnightTitle: 'お泊まりご褒美旅（1泊〜）',
    overnightDesc: '月全体の流れに寄り添う、じっくり充電できる方角をチェック',
    moodLegend: '今回の旅の気分（いくつでも）',
    styleSummary: '方角の見かた（スタイル）を変える',
    styleIntro: 'むずかしい設定は不要です。しっくりくる見かたをどちらか選べます。',
    advancedSummary: '細かく調整する（こだわり派の方向け）',
    northRefLabel: '北の基準',
    northMagnetic: 'コンパス基準（磁北・西偏補正あり）',
    northTrue: '地図の真上基準（真北）',
    sectorSplitLabel: '角度の区切り方',
    split3060: '東西南北30°・ななめ60°（伝統バランス）',
    split45: '8つの方角を45°ずつ均等に分ける',
    lineTypeLabel: '地図上の線の引き方',
    lineGeodesic: '地球の丸みに沿うルート（球面）',
    lineRhumb: '平面地図でまっすぐなルート',
    submitBtn: '開運エリアと旅先を見つける',
    overviewHeading: 'あなたの旅タイプと、この日の追い風',
    legendBest: 'いちおし（太実線）',
    legendGood: '追い風（実線）',
    legendNeutral: 'ふだん通り（破線）',
    legendRest: 'お休み（斜線模様）',
    highVisionLabel: 'くっきり表示（色覚サポート）',
    mapPickBanner:
      '地図上の「自宅のあたり・最寄りIC・港」などをタップすると、そこが出発地点になります（中央の ◎ ピンはドラッグでも動かせます）',
    directionsSubHeading: '8つの方角ガイド',
    spotsHeading: '開運エリアで行ける、ときめくおでかけ先',
    colophonSisterPrefix: '姉妹 OSS：',
    colophonSisterLink: 'Kippo Days（スーパーラッキーデー編集暦）↗',
    dialogTitle: 'AI 旅のしおりオーダーシート',
    dialogCloseAria: '閉じる',
    dialogDescPrefix:
      '海上を避けた実在の街・島データと移動手段の条件を詰め込みました。下のボタンでコピーして、',
    dialogDescStrong: 'Google Maps 連携対応の AI（Gemini / Claude / Antigravity 等）',
    dialogDescSuffix:
      'に貼り付けるだけで、ルート所要時間・天気・最新口コミつきの「旅のしおり」が完成します。',
    dialogPromptLabel: 'AI に貼り付けるオーダー文',
    dialogCopyBtn: 'オーダー文をコピーする',
    dialogJsonSummary: '開発者・MCP 連携用の構造化データ（JSON）を見る',
    dialogJsonCaption: 'Google Maps MCP ブリッジ入力ペイロード',
    copySuccess: 'コピーしました！Google Maps 対応 AI にそのまま貼り付けてください。',
    copyFallback: 'テキストを選択しました。コピーしてご利用ください。',
  },
  en: {
    pageTitle: 'Kippo Trip | Auspicious Direction Weekend Retreat Compass for Japan',
    metaDescription:
      'Discover Japan’s auspicious weekend travel directions from any of its 1,916 municipalities — with CUD colorblind-safe maps, car/rail/flight/ferry modes, and Google Maps MCP integration.',
    brandRuby: 'JAPANESE LUCKY DIRECTION TRAVEL ALMANAC',
    brandStatement:
      'A gentle tailwind for your next weekend getaway — discover uplifting regions and timeless retreats across Japan from your starting town.',
    plannerHeading: 'Set Your Journey',
    privacyNote:
      'Your birth date and starting area are calculated and stored strictly inside your browser (no street address needed; public static JSON is queried only if you use 7-digit postal code search).',
    originLegend: 'Starting Point (Municipality, Postal Code, or Location)',
    saveHomeBtn: 'Save as Home Origin',
    savedHomeBtn: 'Saved as Home Origin',
    clearHomeBtn: 'Clear Saved',
    prefLabel: 'Prefecture',
    muniLabel: 'City / Ward / Town / Island (All 1,916)',
    searchLabel: '7-Digit Postal Code or Place Name',
    searchPlaceholder: 'e.g. Tokyo, Kyoto, Imabari, Ishigaki, 150-0001',
    searchBtn: 'Search',
    geoBtn: 'Use Current Location',
    mapPickBtn: 'Pick Point on Map',
    mapPickActiveBtn: 'Tap Map to Set Origin (Cancel)',
    stationSummary: 'Choose from Major Rail Hubs',
    birthDateLabel: 'Birth Date',
    travelDateLabel: 'Travel Date',
    distanceBandLabel: 'Distance Range',
    distShort: 'Easy Half-Day (20–60 km)',
    distMedium: 'Classic Retreat (60–180 km)',
    distLong: 'Farther Escape (150–380 km)',
    distFlight: 'By Air · Nationwide Resorts (300–2,200 km)',
    transportLegend: 'Primary Mode of Travel',
    tripStyleLegend: 'Trip Style',
    daytripTitle: 'Day Trip',
    daytripDesc: 'Matches the breezy daily rhythm for an effortless outing',
    overnightTitle: 'Overnight Retreat (1+ Night)',
    overnightDesc: 'Aligns with the broader monthly flow for deeper recharge',
    moodLegend: 'Travel Moods (Select Any)',
    styleSummary: 'Change Compass Style',
    styleIntro: 'No expertise needed — choose whichever direction style feels natural to you.',
    advancedSummary: 'Fine-Tune Geometry (Advanced)',
    northRefLabel: 'North Reference',
    northMagnetic: 'Magnetic North (Japanese Declination Adjusted)',
    northTrue: 'True North (Top of Map)',
    sectorSplitLabel: 'Sector Proportions',
    split3060: 'Traditional 30° Cardinal / 60° Intercardinal',
    split45: 'Equal 45° Eight-Way Split',
    lineTypeLabel: 'Map Projection Path',
    lineGeodesic: 'Great-Circle Geodesic (Curved Earth)',
    lineRhumb: 'Straight Rhumb Line (Mercator Map)',
    submitBtn: 'Find Auspicious Areas & Retreats',
    overviewHeading: 'Your Travel Persona & Today’s Tailwinds',
    legendBest: 'Top Pick (Bold)',
    legendGood: 'Tailwind (Solid)',
    legendNeutral: 'Everyday (Dashed)',
    legendRest: 'Rest (Diagonal Hatch)',
    highVisionLabel: 'High-Contrast Patterns (Color Vision Support)',
    mapPickBanner:
      'Tap anywhere on the map (near your neighborhood, highway exit, or port) to set your origin — or drag the ◎ target pin.',
    directionsSubHeading: 'Eight-Direction Guide',
    spotsHeading: 'Curated Retreats Along Your Auspicious Directions',
    colophonSisterPrefix: 'Sister OSS: ',
    colophonSisterLink: 'Kippo Days (Super Lucky Day Almanac) ↗',
    dialogTitle: 'AI Travel Itinerary Brief',
    dialogCloseAria: 'Close dialog',
    dialogDescPrefix:
      'Pre-loaded with sea-avoiding real Japanese town anchors and your mode of travel. Copy and paste into a ',
    dialogDescStrong: 'Google Maps MCP-enabled AI (Antigravity, Claude, Gemini, etc.)',
    dialogDescSuffix:
      ' to generate a complete itinerary with live transit times, weather, and top-rated venues.',
    dialogPromptLabel: 'AI Concierge Brief',
    dialogCopyBtn: 'Copy AI Brief',
    dialogJsonSummary: 'Inspect structured MCP payload (JSON)',
    dialogJsonCaption: 'Google Maps MCP Bridge Payload',
    copySuccess: 'Copied. Paste this brief into your Google Maps-enabled AI.',
    copyFallback: 'Brief selected — press Copy to use it.',
  },
};

export function localizeDirectionEn(dir) {
  const dEn = DIRECTION_EN[dir.key] || { label: dir.key, short: dir.key };
  const starEn = STAR_PROFILES_EN[dir.targetStar] || STAR_PROFILES_EN[1];
  if (dir.tier === 'best') {
    return {
      label: dEn.label,
      shortLabel: dEn.short,
      statusShort: 'Top Pick',
      badge: 'Top Auspicious Area',
      headline: `A standout tailwind for ${starEn.energyTheme.toLowerCase()}`,
      story: `An especially luminous direction today for ${starEn.energyTheme.toLowerCase()}. Unwind with ${starEn.luckyMotifs.slice(0, 2).join(' and ')} to feel deeply refreshed.`,
    };
  }
  if (dir.tier === 'good') {
    return {
      label: dEn.label,
      shortLabel: dEn.short,
      statusShort: 'Tailwind',
      badge: 'Gentle Tailwind Area',
      headline: `A welcoming breeze for ${starEn.energyTheme.toLowerCase()}`,
      story: `A smooth, uplifting direction supporting ${starEn.energyTheme.toLowerCase()}. Ideal for exploring ${starEn.luckyMotifs[0].toLowerCase()} at your own pace.`,
    };
  }
  if (dir.tier === 'neutral') {
    return {
      label: dEn.label,
      shortLabel: dEn.short,
      statusShort: 'Everyday',
      badge: 'Relaxed Everyday Direction',
      headline: 'Calm and unhurried — enjoy classic favorites',
      story:
        'A steady, easygoing direction with no strong waves. Great for visiting familiar spots or taking an unhurried weekend stroll.',
    };
  }
  return {
    label: dEn.label,
    shortLabel: dEn.short,
    statusShort: 'Rest',
    badge: 'Quiet Rest Direction',
    headline: 'Save this direction for another weekend',
    story:
      'Rather than heading this way today, lean into the Top Pick or Tailwind directions for a lighter, more uplifting journey.',
  };
}

export function getEnglishMotifsForDirection(dir) {
  const starEn = STAR_PROFILES_EN[dir?.targetStar];
  if (dir?.tier === 'best' || dir?.tier === 'good') {
    return starEn ? [...starEn.luckyMotifs] : ['Historic shrines', 'Specialty cafés', 'Hot springs'];
  }
  return ['Local cafés', 'Neighborhood walks', 'Boutique shopping'];
}

export function localizeSpotEn(spot) {
  const prefEn = translatePrefStringEn(spot.pref);
  const custom = CURATED_DESTINATIONS_EN[spot.id];
  if (custom) {
    return {
      name: custom.name,
      pref: prefEn,
      catchphrase: custom.catchphrase,
      highlights: custom.highlights,
    };
  }
  // Regional fallback municipality spot (strip trailing エリア / 周辺)
  const cleanJa = String(spot.name || '').replace(/(?:エリア|周辺)$/, '');
  const fallbackName = spot.kana
    ? formatMunicipalityNameEn({ city: cleanJa, kana: spot.kana })
    : cleanJa;
  return {
    name: `${fallbackName} Area`,
    pref: prefEn,
    catchphrase: 'A real town located squarely inside your auspicious compass sector',
    highlights: 'Local shrines, neighborhood cafés, regional cuisine, and quiet hot springs',
  };
}
