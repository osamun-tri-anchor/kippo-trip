import test from 'node:test';
import assert from 'node:assert/strict';

import { executeMcpTool, buildMcpPromptResult } from '../mcp/tools.js';
import {
  landmassOfPref,
  isReachableOverland,
  isSpotReachable,
} from '../src/core/landmass.js';

// Claude Code 上での通し検証（今治発・車の日帰り）で見つかった点の再発防止テスト
const IMABARI_CAR_DAYTRIP = {
  birthDate: '1997-05-15',
  travelDate: '2026-12-12',
  originQuery: '愛媛県今治市',
  tripStyle: 'daytrip',
  transportMode: 'car',
};

const KYUSHU_PREFS = ['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県'];

test('陸塊の判定：本州⇔四国・本州⇔九州は陸路でつながり、四国⇔九州と離島はつながらないこと', () => {
  assert.equal(landmassOfPref('愛媛県'), 'shikoku');
  assert.equal(landmassOfPref('大分県'), 'kyushu');
  assert.equal(landmassOfPref('広島県'), 'honshu');
  assert.equal(landmassOfPref('北海道'), 'hokkaido');

  assert.equal(isReachableOverland('shikoku', ['honshu'], 'car'), true);
  assert.equal(isReachableOverland('honshu', ['kyushu'], 'car'), true);
  assert.equal(isReachableOverland('shikoku', ['kyushu'], 'car'), false);
  assert.equal(isReachableOverland('honshu', ['hokkaido'], 'car'), false);
  assert.equal(isReachableOverland('honshu', ['hokkaido'], 'transit'), true);
  assert.equal(isReachableOverland('shikoku', ['kyushu'], 'ferry'), true);
  assert.equal(isReachableOverland('honshu', ['okinawa'], 'flight'), true);

  // しまなみ海道（愛媛県・広島県）は四国からも本州からも陸路で行ける
  assert.equal(isSpotReachable({ pref: '愛媛県・広島県' }, 'shikoku', 'car'), true);
  // フェリー必須の離島は車・電車では候補外、フェリー・飛行機なら候補
  assert.equal(isSpotReachable({ pref: '鹿児島県', remoteIsland: true }, 'kyushu', 'car'), false);
  assert.equal(isSpotReachable({ pref: '鹿児島県', remoteIsland: true }, 'kyushu', 'ferry'), true);
});

test('今治発・車の旅では、フェリーが必要な九州のスポットや街が候補に入らないこと', () => {
  for (const distanceBand of ['medium', 'long']) {
    const plan = executeMcpTool('get_auspicious_travel_plan', {
      ...IMABARI_CAR_DAYTRIP,
      distanceBand,
    });
    for (const dir of plan.auspiciousDirections) {
      for (const spot of dir.curatedSpots) {
        assert.ok(
          !KYUSHU_PREFS.includes(spot.pref),
          `${distanceBand}: 車なのに九州のスポット ${spot.name} が候補に入っている`
        );
      }
      for (const anchor of dir.landAnchors) {
        assert.ok(
          !KYUSHU_PREFS.includes(anchor.pref),
          `${distanceBand}: 車なのに九州の街 ${anchor.name} が候補に入っている`
        );
      }
    }
  }
});

test('フェリーを選べば、今治から海を渡る九州のスポットも候補に残ること', () => {
  const plan = executeMcpTool('get_auspicious_travel_plan', {
    ...IMABARI_CAR_DAYTRIP,
    transportMode: 'ferry',
  });
  const sw = plan.auspiciousDirections.find((d) => d.key === 'SW');
  assert.ok(sw, '南西がおすすめに含まれること');
  assert.ok(sw.curatedSpots.some((s) => s.name.includes('由布院')));
});

test('おすすめスポットは距離帯（の0.65〜1.35倍）から外れたものを返さないこと', () => {
  const plan = executeMcpTool('get_auspicious_travel_plan', {
    ...IMABARI_CAR_DAYTRIP,
    distanceBand: 'medium',
  });
  for (const dir of plan.auspiciousDirections) {
    for (const spot of dir.curatedSpots) {
      assert.ok(spot.distanceKm >= 60 * 0.65 && spot.distanceKm <= 180 * 1.35, spot.name);
    }
  }
  // list_curated_spots_in_direction も同じ基準で絞り込む
  const listed = executeMcpTool('list_curated_spots_in_direction', {
    originQuery: '愛媛県今治市',
    directionKey: 'SW',
    transportMode: 'car',
    distanceBand: 'medium',
  });
  for (const spot of listed.curatedSpots) {
    assert.ok(!KYUSHU_PREFS.includes(spot.pref), spot.name);
    assert.ok(spot.distanceKm >= 60 * 0.65, spot.name);
  }
});

test('気分タグを選ぶと、おすすめ方角の紹介文がその気分に合わせた内容になること', () => {
  const plan = executeMcpTool('get_auspicious_travel_plan', {
    ...IMABARI_CAR_DAYTRIP,
    moods: ['shrine', 'cafe'],
  });
  const sw = plan.auspiciousDirections.find((d) => d.key === 'SW');
  assert.match(sw.story, /神社やパワースポット/);
  assert.match(sw.story, /カフェやスイーツ/);
  assert.doesNotMatch(sw.story, /源泉かけ流し温泉/);

  // 気分を選ばなければ従来どおりの紹介文
  const plain = executeMcpTool('get_auspicious_travel_plan', IMABARI_CAR_DAYTRIP);
  assert.match(plain.auspiciousDirections.find((d) => d.key === 'SW').story, /源泉かけ流し温泉/);
});

test('8方位すべてが「おすすめ・ふつう・お休み」のどれか1つに分類されて返ること', () => {
  const plan = executeMcpTool('get_auspicious_travel_plan', IMABARI_CAR_DAYTRIP);
  const keys = [
    ...plan.auspiciousDirections.map((d) => d.key),
    ...plan.neutralDirections.map((d) => d.key),
    ...plan.restDirections.map((d) => d.key),
  ];
  assert.deepEqual([...keys].sort(), ['E', 'N', 'NE', 'NW', 'S', 'SE', 'SW', 'W']);
  assert.ok(plan.directionCoverageNote.includes('neutralDirections'));
  // 今回の検証ケースでは北・東・南・西が「ふつう」
  assert.deepEqual(plan.neutralDirections.map((d) => d.key).sort(), ['E', 'N', 'S', 'W']);
});

test('AIへの案内に、存在しないツール名 pollen や利用者を決めつける表現が含まれないこと', () => {
  const plan = executeMcpTool('get_auspicious_travel_plan', IMABARI_CAR_DAYTRIP);
  const steps = plan.nextGoogleMapsMcpSteps.recommendedToolSequence.join('\n');
  assert.doesNotMatch(steps, /lookup_weather \/ pollen/);
  assert.match(steps, /POLLEN/);

  const prompt = buildMcpPromptResult('plan_lucky_weekend_trip', {
    birthDate: '1997-05-15',
    travelDate: '2026-12-12',
    origin: '愛媛県今治市',
  });
  for (const text of [plan.editorialToneGuidance, prompt.messages[0].content.text]) {
    assert.ok(!text.includes('女性'), text);
  }
});
