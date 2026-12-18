import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, KINDS, SAMPLE_REGIONS } from '../rules-data.js';
import { zoneRules, findZone, createGuideRegion, HOME_KEY, ALARM_KEY } from '../regions.js';

// localStorage 대신 쓰는 저장소. 쓴 키를 기록한다
const memory = (init = {}) => {
  const m = new Map(Object.entries(init)), writes = [];
  return { writes, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { writes.push(k); m.set(k, String(v)); }, removeItem: (k) => { writes.push(k); m.delete(k); } };
};
const zones = REGIONS.flatMap((r) => r.zones);

const VALID_DAYS = /^(매일|[일월화수목금토](·[일월화수목금토])*)$/;

test('자료가 있는 지역은 관리구역마다 종류별 규칙(또는 null), 지역마다 출처 주소와 기준일', () => {
  for (const r of REGIONS.filter((x) => x.zones.length)) {
    assert.ok(r.source?.name && r.source.url, r.id);
    assert.match(r.asOf, /^\d{4}-\d{2}-\d{2}$/, r.id);
    for (const z of r.zones) {
      assert.ok(z.rules.general, `${z.id}: 일반쓰레기 규칙은 꼭 있다`);
      for (const k of KINDS) {
        const rule = z.rules[k.id];
        assert.ok(k.id in z.rules, `${z.id} ${k.id} 빠짐 (모르면 null)`);
        if (rule === null) continue;
        for (const f of ['place', 'days', 'time']) assert.ok(rule[f], `${z.id} ${k.id} ${f}`);
        assert.match(rule.days, VALID_DAYS, `${z.id} ${k.id} days`);
        assert.match(rule.time, /^[^~]+~[^~]+$/, `${z.id} ${k.id} time`);
        assert.ok(Array.isArray(rule.exceptions));
      }
    }
  }
});

test('구 안에 관리구역이 여러 개인 지역이 있고, 자료 없는 경우는 시연용 지역으로 남겨 둔다', () => {
  assert.ok(REGIONS.some((r) => r.zones.length > 1));
  assert.ok(SAMPLE_REGIONS.some((r) => r.zones.length === 0)); // "아직 확인하지 못했어요" 화면 확인용
});

test('서울 25개 구가 모두 있고, 실제 자료라 시연용 표시가 없다', () => {
  assert.equal(REGIONS.length, 25);
  assert.equal(new Set(REGIONS.map((r) => r.id)).size, 25);
  for (const r of REGIONS) {
    assert.ok(!r.sample, r.id);
    assert.ok(r.source?.url, `${r.id}: 확인 중인 구도 구청 링크는 있다`);
  }
  assert.equal(new Set(zones.map((z) => z.id)).size, zones.length, '관리구역 id는 겹치지 않는다');
});

test('서울 25개 구 모두 고를 수 있는 구역이 있다', () => {
  assert.deepEqual(REGIONS.filter((r) => !r.zones.length).map((r) => r.id), []);
});

test('종로·구로는 동 대신 요일 구역으로 고른다', () => {
  const names = (id) => REGIONS.find((r) => r.id === id).zones.map((z) => z.name);
  assert.equal(names('jongno').length, 3);
  assert.ok(names('jongno').every((n) => n.includes('구역')));
  assert.equal(names('guro').length, 2);
});

test('구는 가나다순으로 나온다', () => {
  const names = REGIONS.map((r) => r.name);
  assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y, 'ko')));
  assert.equal(names[0], '강남구');
  assert.equal(names.at(-1), '중랑구');
});

test('관리구역 id로 지역과 구역을 찾는다', () => {
  const z = zones[0];
  const f = findZone(REGIONS, z.id);
  assert.equal(f.zone, z);
  assert.ok(f.region.zones.includes(z));
  assert.equal(findZone(REGIONS, 'nowhere'), null);
});

const zoneOf = (id) => zones.find((z) => z.id === id);

test('관리구역 규칙을 종류마다 장소·요일·시간·예외로 펼친다', () => {
  const rows = zoneRules(zoneOf('gangnam:all'));
  assert.deepEqual(rows.map((r) => r.kind.id), KINDS.map((k) => k.id));
  const pet = rows.find((r) => r.kind.id === 'pet').fields;
  assert.equal(pet.days, '목');
  assert.equal(pet.time, '저녁 8시 ~ 다음 날 새벽 5시');
  assert.deepEqual(Object.keys(pet), ['place', 'days', 'time', 'exceptions']);
});

test('서울 25개 구 모두 구청 안내에서 확인하지 못한 칸이 없다', () => {
  const missing = REGIONS.flatMap((r) => r.zones.flatMap((z) => KINDS.filter((k) => !z.rules[k.id]).map((k) => `${r.id}:${k.id}`)));
  assert.deepEqual(missing, []);
});

test('구청 안내에 없는 종류는 항목이 모두 null이다', () => {
  const z = { ...zoneOf('nowon:all'), rules: { ...zoneOf('nowon:all').rules, food: null } }; // 빈 칸이 생겼을 때
  assert.ok(Object.values(zoneRules(z).find((r) => r.kind.id === 'food').fields).every((v) => v === null));
});

test('노원구 음식물은 종량제와 같은 일~금, 저녁 6시부터', () => {
  const food = zoneOf('nowon:all').rules.food;
  assert.equal(food.days, '일·월·화·수·목·금');
  assert.equal(food.time, '저녁 6시 ~ 자정');
});

test('다시 찾은 구의 재활용·음식물 요일', () => {
  const rule = (zoneId, kind) => zoneOf(zoneId).rules[kind];
  assert.equal(rule('gwanak:all', 'recycle').days, '일·월·화·수·목·금');
  assert.equal(rule('gwanak:all', 'pet').days, '목');
  assert.equal(rule('gwanak:all', 'food').days, '일·월·화·수·목·금');
  assert.equal(rule('seongdong:사근동', 'recycle').days, '일·월·화·수·금');
  assert.equal(rule('seongdong:사근동', 'vinyl').days, '목');
  assert.equal(rule('geumcheon:all', 'recycle').days, '일·월·화·수·금');
  assert.equal(rule('geumcheon:all', 'pet').days, '목');
  assert.equal(rule('yeongdeungpo:all', 'food').time, '저녁 8시 ~ 자정');
  assert.equal(rule('seodaemun:연희동', 'recycle').days, '화·목·일');
  assert.equal(rule('seodaemun:연희동', 'food').days, '화·목·일');
  assert.equal(rule('seodaemun:연희동', 'pet').days, '목');
  assert.equal(rule('seodaemun:홍제1동', 'pet').days, '수'); // 월·수·금 지역은 수요일
  assert.equal(rule('seodaemun:홍제1동', 'vinyl').days, '수');
  assert.ok(!rule('seodaemun:홍제1동', 'food').exceptions.some((e) => e.includes('생활쓰레기 안내 기준')));
});

test('기본 지역은 설정(S1)에 저장된 값을 읽기만 한다', () => {
  const store = memory({ [HOME_KEY]: zones[1].id });
  const g = createGuideRegion(store, REGIONS);
  assert.equal(g.home(), zones[1].id);
  assert.equal(g.base(), zones[1].id); // 기본 지역이 있으면 그 지역 규칙이 기준
});

test('볼 지역을 바꿔도 기본 지역과 알림 값은 건드리지 않는다', () => {
  const store = memory({ [HOME_KEY]: zones[0].id, [ALARM_KEY]: '{"on":true,"time":"21:00"}' });
  const g = createGuideRegion(store, REGIONS);
  g.setView(zones[1].id); g.setView(zones[2].id); g.setView(null);
  assert.ok(!store.writes.includes(HOME_KEY) && !store.writes.includes(ALARM_KEY));
  assert.equal(store.getItem(HOME_KEY), zones[0].id);
  assert.equal(store.getItem(ALARM_KEY), '{"on":true,"time":"21:00"}');
});

test('기본 지역이 없으면 직접 고른 지역을 기준으로 보여 준다', () => {
  const g = createGuideRegion(memory(), REGIONS);
  assert.equal(g.home(), null);
  assert.equal(g.base(), null);
  g.setView(zones[2].id);
  assert.equal(g.base(), zones[2].id);
});

test('저장된 기본 지역이 없는 id면 기본 지역 없음으로 본다', () => {
  assert.equal(createGuideRegion(memory({ [HOME_KEY]: 'nowhere' }), REGIONS).home(), null);
});

test('다른 지역과 비교하는 기능은 없다', () => {
  const g = createGuideRegion(memory(), REGIONS);
  assert.equal(g.compare, undefined);
  assert.equal(g.setCompare, undefined);
});

test('"해 진 뒤" 규칙에는 서울 기준 참고 시각이 예외에 붙는다', () => {
  const sunset = REGIONS.flatMap((r) => r.zones).flatMap((z) => Object.values(z.rules)).filter((r) => r && r.time.startsWith('해 진 뒤'));
  assert.ok(sunset.length > 0);
  for (const r of sunset) assert.ok(r.exceptions.some((e) => e.includes('겨울 오후 5시쯤') && e.includes('여름 저녁 8시쯤')), r.time);
});

test('서초구 재활용·투명 페트병·비닐은 동별 요일 (region-compare 수정본)', () => {
  const rule = (id, kind) => zoneOf(id).rules[kind];
  assert.equal(rule('seocho:방배본동', 'recycle').days, '일·화'); // 화·목·일 지역
  assert.equal(rule('seocho:방배본동', 'pet').days, '목');
  assert.equal(rule('seocho:방배본동', 'vinyl').days, '목');
  assert.equal(rule('seocho:잠원동', 'recycle').days, '월·수'); // 월·수·금 지역
  assert.equal(rule('seocho:잠원동', 'pet').days, '금');
  assert.ok(rule('seocho:잠원동', 'recycle').exceptions.includes('공휴일 전날과 토요일은 배출 금지'));
});
