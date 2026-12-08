import test from 'node:test';
import assert from 'node:assert/strict';

import {
  findSolarTermUtcMs,
  utcMsToJstParts,
  getKyuseiSolarYearAndMonth,
  getNearestKinoeneJdnToSolstice,
  jstDateToJdn,
} from '../src/core/solar-terms.js';
import {
  calculateYearStar,
  calculateMonthStar,
  calculateDayBoardMeta,
  buildDirectionalBoard,
  getPersonProfile,
  evaluateTravelDirections,
  findNearbyOpenDates,
} from '../src/core/kyusei.js';

test('国立天文台 令和8年(2026) 暦要項の節入り日時と数分以内で一致すること', () => {
  // 小寒: 2026-01-05 17:23 JST
  const shokan = utcMsToJstParts(findSolarTermUtcMs(2026, 1, 285));
  assert.equal(shokan.year, 2026);
  assert.equal(shokan.month, 1);
  assert.equal(shokan.day, 5);
  assert.equal(shokan.hour, 17);
  assert.ok(Math.abs(shokan.minute - 23) <= 3, `Expected ~23m, got ${shokan.minute}m`);

  // 立春: 2026-02-04 05:02 JST
  const risshun = utcMsToJstParts(findSolarTermUtcMs(2026, 2, 315));
  assert.equal(risshun.year, 2026);
  assert.equal(risshun.month, 2);
  assert.equal(risshun.day, 4);
  assert.equal(risshun.hour, 5);
  assert.ok(Math.abs(risshun.minute - 2) <= 3, `Expected ~2m, got ${risshun.minute}m`);

  // 大雪: 2026-12-07 11:53 JST
  const taisetsu = utcMsToJstParts(findSolarTermUtcMs(2026, 12, 255));
  assert.equal(taisetsu.year, 2026);
  assert.equal(taisetsu.month, 12);
  assert.equal(taisetsu.day, 7);
  assert.equal(taisetsu.hour, 11);
  assert.ok(Math.abs(taisetsu.minute - 53) <= 3, `Expected ~53m, got ${taisetsu.minute}m`);
});

test('立春前後の生年月日で本命星が正しく切り替わること', () => {
  // 1990年2月3日（立春前）→ 1989年扱い＝二黒土星 (2)
  const beforeRisshun = getPersonProfile('1990-02-03');
  assert.equal(beforeRisshun.solarBirthYear, 1989);
  assert.equal(beforeRisshun.honmeisei, 2);

  // 1990年2月4日（立春当日）→ 1990年扱い＝一白水星 (1)
  const onRisshun = getPersonProfile('1990-02-04');
  assert.equal(onRisshun.solarBirthYear, 1990);
  assert.equal(onRisshun.honmeisei, 1);
});

test('2026年の年盤および12月節（大雪以降）の月盤が暦データと完全一致すること', () => {
  // 2026年12月6日は大雪（12月7日）の前日なので11月節（立冬・亥月）
  const dec6 = getKyuseiSolarYearAndMonth(2026, 12, 6);
  assert.equal(dec6.solarYear, 2026);
  assert.equal(dec6.monthIndex, 9); // 立冬 (11月節)

  // 2026年12月7日は大雪当日なので12月節（子月）
  const dec7 = getKyuseiSolarYearAndMonth(2026, 12, 7);
  assert.equal(dec7.solarYear, 2026);
  assert.equal(dec7.monthIndex, 10); // 大雪 (12月節)

  // 2026年 年盤（中宮＝一白水星、丙午年＝歳破は北）
  const yearStar = calculateYearStar(2026);
  assert.equal(yearStar, 1);
  const yearBoard = buildDirectionalBoard(yearStar, dec7.yearBranchIndex);
  assert.equal(yearBoard.haDirectionKey, 'N'); // 午の反対＝子（北）が歳破
  assert.deepEqual(yearBoard.starsByDirection, {
    N: 6,
    NE: 4,
    E: 8,
    SE: 9,
    S: 5, // 南＝五黄殺
    SW: 7,
    W: 3,
    NW: 2,
  });

  // 2026年12月節 月盤（中宮＝七赤金星、子月＝月破は南）
  const decMonthStar = calculateMonthStar(yearStar, dec7.monthIndex);
  assert.equal(decMonthStar, 7);
  const monthBoard = buildDirectionalBoard(decMonthStar, dec7.monthBranchIndex);
  assert.equal(monthBoard.haDirectionKey, 'S');
  assert.equal(monthBoard.starsByDirection.E, 5); // 東＝五黄殺
  assert.equal(monthBoard.starsByDirection.SE, 6); // 南東＝六白金星
  assert.equal(monthBoard.starsByDirection.N, 3); // 北＝三碧木星
});

test('2026年の日盤における陰遁・陽遁切替日（6/19, 12/16）が正確であること', () => {
  const summerKinoene = getNearestKinoeneJdnToSolstice(2026, 'summer');
  assert.equal(summerKinoene, jstDateToJdn(2026, 6, 19));

  const winterKinoene = getNearestKinoeneJdnToSolstice(2026, 'winter');
  assert.equal(winterKinoene, jstDateToJdn(2026, 12, 16));

  // 2026-06-19: 陰遁始め（九紫火星＝9）
  const d0619 = calculateDayBoardMeta(2026, 6, 19);
  assert.equal(d0619.cycleMode, 'inton');
  assert.equal(d0619.centerStar, 9);

  // 2026-06-20: 陰遁2日目（八白土星＝8）
  const d0620 = calculateDayBoardMeta(2026, 6, 20);
  assert.equal(d0620.centerStar, 8);

  // 2026-12-15: 陰遁最終日（一白水星＝1）
  const d1215 = calculateDayBoardMeta(2026, 12, 15);
  assert.equal(d1215.cycleMode, 'inton');
  assert.equal(d1215.centerStar, 1);

  // 2026-12-16: 陽遁始め（一白水星＝1）
  const d1216 = calculateDayBoardMeta(2026, 12, 16);
  assert.equal(d1216.cycleMode, 'yoton');
  assert.equal(d1216.centerStar, 1);

  // 2026-12-17: 陽遁2日目（二黒土星＝2）
  const d1217 = calculateDayBoardMeta(2026, 12, 17);
  assert.equal(d1217.centerStar, 2);
});

test('副盤（宿泊時の日盤・日帰り時の月盤）が凶殺の方位は決して開運エリア（best/good）に推薦されないこと', () => {
  // 2027-01-06 の日盤は中宮四緑：北西＝五黄殺、南東＝暗剣殺。宿泊旅でも出発日の凶殺方位は必ず rest になること
  const overnight = evaluateTravelDirections({
    birthDate: '1951-03-10',
    travelDate: '2027-01-06',
    tripStyle: 'overnight',
  });
  assert.equal(overnight.boardsInternal.dayCenter, 4);
  for (const tabooKey of ['NW', 'SE']) {
    const dir = overnight.directions.find((d) => d.key === tabooKey);
    assert.equal(dir.tier, 'rest', `Expected ${tabooKey} to rest, got ${dir.tier}`);
  }
  assert.ok(!overnight.topDirections.some((d) => d.key === 'NW' || d.key === 'SE'));

  // 2026年12月12日（12月節：南＝月破、東＝月盤五黄殺、西＝月盤暗剣殺）の日帰り旅でも、それらが best/good に入らないこと
  const daytrip = evaluateTravelDirections({
    birthDate: '1994-06-15',
    travelDate: '2026-12-12',
    tripStyle: 'daytrip',
  });
  for (const tabooKey of ['S', 'E', 'W']) {
    const dir = daytrip.directions.find((d) => d.key === tabooKey);
    assert.ok(
      dir.tier !== 'best' && dir.tier !== 'good',
      `Expected ${tabooKey} not to be recommended, got ${dir.tier}`
    );
  }
});

test('UXトンマナ検証ゲート：全本命星のユーザー向け文言に専門用語・怖い凶殺用語が一切含まれないこと', () => {
  const forbiddenTerms = [
    '五黄殺',
    '暗剣殺',
    '歳破',
    '月破',
    '日破',
    '本命殺',
    '的殺',
    '祐気取り',
    '定位対冲',
    '凶方位',
  ];

  const sampleBirthYears = [
    '1990-05-15',
    '1991-05-15',
    '1992-05-15',
    '1993-05-15',
    '1994-05-15',
    '1995-05-15',
    '1996-05-15',
    '1997-05-15',
    '1998-05-15',
  ];

  for (const birthDate of sampleBirthYears) {
    for (const tripStyle of ['daytrip', 'overnight']) {
      const result = evaluateTravelDirections({
        birthDate,
        travelDate: '2026-12-12',
        tripStyle,
      });

      const userFacingStrings = [
        result.person.travelTypeTitle,
        result.person.travelTypeSubtitle,
        ...result.directions.flatMap((d) => [d.badge, d.headline, d.story]),
      ];

      for (const text of userFacingStrings) {
        for (const term of forbiddenTerms) {
          assert.ok(
            !text.includes(term),
            `Forbidden term "${term}" leaked into user-facing text: "${text}"`
          );
        }
      }
    }
  }
});

test('宿泊旅は年盤を使わず「月盤（主）＋日盤（副）」で判定すること', () => {
  // 1951-03-10生（本命四緑）× 2027-01-06：年盤（中宮一白・午年）では南＝五黄殺、北＝暗剣殺＆歳破、北東＝本命殺、南西＝本命的殺。
  // 旧実装は年盤の凶殺と月盤の凶殺を合算して8方位すべてがお休みになっていた。
  const result = evaluateTravelDirections({
    birthDate: '1951-03-10',
    travelDate: '2027-01-06',
    tripStyle: 'overnight',
  });
  assert.equal(result.boardsInternal.yearCenter, 1);
  assert.equal(result.boardsInternal.monthCenter, 6);
  assert.equal(result.allResting, false);
  // 年盤の五黄殺（南）は宿泊旅の判定に影響しない
  assert.notEqual(result.directions.find((d) => d.key === 'S').tier, 'rest');
  assert.ok(result.topDirections.length > 0);
});

test('1枚の盤だけで判定する日帰り旅では、8方位すべてがお休みになることはないこと', () => {
  const births = ['1951-03-10', '1968-11-25', '1985-06-15', '1994-06-15', '2003-01-15'];
  for (const birthDate of births) {
    for (let i = 0; i < 120; i += 3) {
      const travelDate = new Date(Date.UTC(2027, 0, 1) + i * 86400000).toISOString().slice(0, 10);
      const result = evaluateTravelDirections({ birthDate, travelDate, tripStyle: 'daytrip' });
      assert.equal(result.allResting, false, `${birthDate} × ${travelDate}`);
    }
  }
});

test('全方位お休みの日には、前後の近い日付からおすすめ方位が出る日を提案できること', () => {
  // 1951-03-10生 × 2027-01-10（宿泊）は月盤と日盤の凶殺が重なり全方位お休み
  const params = { birthDate: '1951-03-10', travelDate: '2027-01-10', tripStyle: 'overnight' };
  const result = evaluateTravelDirections(params);
  assert.equal(result.allResting, true);
  assert.equal(result.topDirections.length, 0);

  const candidates = findNearbyOpenDates(params);
  assert.ok(candidates.length > 0 && candidates.length <= 3);
  for (const c of candidates) {
    const check = evaluateTravelDirections({ ...params, travelDate: c.date });
    assert.ok(check.topDirections.length > 0, `${c.date} should have recommendations`);
    assert.deepEqual(c.topDirectionKeys, check.topDirections.map((d) => d.key));
  }
  // 日付順に並ぶこと
  const sorted = [...candidates].sort((a, b) => a.date.localeCompare(b.date));
  assert.deepEqual(candidates, sorted);
});
