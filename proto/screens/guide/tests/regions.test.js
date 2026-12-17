import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, KINDS } from '../rules-data.js';
import { compareZones, findZone, createGuideRegion, HOME_KEY, ALARM_KEY } from '../regions.js';

// localStorage 대신 쓰는 저장소. 쓴 키를 기록한다
const memory = (init = {}) => {
  const m = new Map(Object.entries(init)), writes = [];
  return { writes, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { writes.push(k); m.set(k, String(v)); }, removeItem: (k) => { writes.push(k); m.delete(k); } };
};
const zones = REGIONS.flatMap((r) => r.zones);

test('자료가 있는 지역은 관리구역마다 장소·요일·시간·예외, 지역마다 출처와 기준일', () => {
  for (const r of REGIONS.filter((x) => x.zones.length)) {
    assert.ok(r.source?.name, r.id);
    assert.match(r.asOf, /^\d{4}-\d{2}-\d{2}$/, r.id);
    for (const z of r.zones) for (const k of KINDS) {
      const rule = z.rules[k.id];
      for (const f of ['place', 'days', 'time']) assert.ok(rule?.[f], `${z.id} ${k.id} ${f}`);
      assert.ok(Array.isArray(rule.exceptions));
    }
  }
});

test('구 안에 관리구역이 여러 개인 지역과 자료가 없는 지역이 있다', () => {
  assert.ok(REGIONS.some((r) => r.zones.length > 1));
  assert.ok(REGIONS.some((r) => r.zones.length === 0));
});

test('지금 데이터는 모두 시연용 예시로 표시돼 있다', () => {
  for (const r of REGIONS) assert.equal(r.sample, true, r.id);
});

test('관리구역 id로 지역과 구역을 찾는다', () => {
  const z = zones[0];
  const f = findZone(REGIONS, z.id);
  assert.equal(f.zone, z);
  assert.ok(f.region.zones.includes(z));
  assert.equal(findZone(REGIONS, 'nowhere'), null);
});

test('두 관리구역을 비교하면 종류·항목별로 다른 곳을 표시한다', () => {
  const rows = compareZones(zones[0], zones[1]);
  assert.equal(rows.length, KINDS.length);
  assert.ok(rows.some((r) => Object.values(r.fields).some((f) => f.differs)));
  for (const r of rows) for (const f of Object.values(r.fields)) assert.equal(f.differs, JSON.stringify(f.a) !== JSON.stringify(f.b));
  assert.ok(compareZones(zones[0], null).every((r) => Object.values(r.fields).every((f) => f.b === undefined && !f.differs)));
});

test('기본 지역은 설정(S1)에 저장된 값을 읽기만 한다', () => {
  const store = memory({ [HOME_KEY]: zones[1].id });
  const g = createGuideRegion(store, REGIONS);
  assert.equal(g.home(), zones[1].id);
  assert.equal(g.base(), zones[1].id); // 기본 지역이 있으면 그 지역 규칙이 기준
});

test('비교 지역·볼 지역을 바꿔도 기본 지역과 알림 값은 건드리지 않는다', () => {
  const store = memory({ [HOME_KEY]: zones[0].id, [ALARM_KEY]: '{"on":true,"time":"21:00"}' });
  const g = createGuideRegion(store, REGIONS);
  g.setCompare(zones[1].id); g.setCompare(zones[2].id); g.setCompare(null);
  g.setView(zones[2].id);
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

test('비교 지역은 기준 지역과 같을 수 없다', () => {
  const g = createGuideRegion(memory({ [HOME_KEY]: zones[0].id }), REGIONS);
  g.setCompare(zones[0].id);
  assert.equal(g.compare(), null);
});
