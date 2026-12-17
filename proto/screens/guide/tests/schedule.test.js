import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, nextPutOut, binPlan } from '../schedule.js';
import { REGIONS, SAMPLE_REGIONS } from '../rules-data.js';

const zone = (id) => [...SAMPLE_REGIONS, ...REGIONS].flatMap((r) => r.zones).find((z) => z.id === id);
const garam1 = zone('garam-1'); // 재활용 월·수·금 수거, 전날 저녁 6시부터 / 일반 일·화·목 저녁 6시 ~ 자정
const dasom = zone('dasom-all'); // 재활용 거점 수거함 언제든
const MON = new Date(2026, 11, 14), TUE = new Date(2026, 11, 15), WED = new Date(2026, 11, 16), THU = new Date(2026, 11, 17);

test('분류를 지역 규칙의 배출 종류로 묶는다', () => {
  for (const c of ['플라스틱', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼']) assert.equal(kindOf(c), 'recycle', c);
  assert.equal(kindOf('비닐류'), 'vinyl');
  assert.equal(kindOf('일반쓰레기'), 'general');
  assert.equal(kindOf('음식물'), 'food');
  assert.equal(kindOf('모르는 분류'), null);
});

test('전날 저녁에 내놓는 규칙은 수거일 전날이 내놓는 날이다', () => {
  // 수요일 수거 → 화요일 저녁에 내놓음
  assert.deepEqual(nextPutOut(garam1.rules.recycle, TUE), { offset: 0, day: '화', from: '저녁 6시', anytime: false });
  // 수요일 당일에는 다음 수거일(금)의 전날인 목요일
  assert.deepEqual(nextPutOut(garam1.rules.recycle, WED), { offset: 1, day: '목', from: '저녁 6시', anytime: false });
});

test('당일 저녁에 내놓는 규칙은 수거일이 곧 내놓는 날이다', () => {
  assert.deepEqual(nextPutOut(garam1.rules.general, THU), { offset: 0, day: '목', from: '저녁 6시', anytime: false });
  assert.deepEqual(nextPutOut(garam1.rules.general, MON), { offset: 1, day: '화', from: '저녁 6시', anytime: false });
});

test('매일 수거는 항상 오늘, 언제든이면 시간 없이 바로', () => {
  assert.equal(nextPutOut(garam1.rules.food, WED).offset, 0);
  assert.deepEqual(nextPutOut(dasom.rules.recycle, WED), { offset: 0, day: '수', from: null, anytime: true });
});

test('품목의 수거통마다 언제 내놓을지 정리한다', () => {
  const plan = binPlan(garam1, ['플라스틱', '비닐류', '일반쓰레기'], WED);
  assert.deepEqual(plan.map((p) => [p.category, p.kind, p.offset]), [['플라스틱', 'recycle', 1], ['비닐류', 'vinyl', 1], ['일반쓰레기', 'general', 1]]);
  assert.equal(plan[0].kindName, '재활용품');
});

test('규칙이 없는 분류는 안내 없이 null로 둔다', () => {
  assert.deepEqual(binPlan(garam1, ['모르는 분류'], WED), [{ category: '모르는 분류', kind: null }]);
});

// ── 주간 달력 (로컬 시안) ──
import { weekGrid } from '../schedule.js';

test('주간 달력: 오늘부터 7일, 오늘·내일 이름을 붙인다', () => {
  const g = weekGrid(garam1, WED);
  assert.deepEqual(g.days.map((d) => d.label), ['오늘', '내일', '금', '토', '일', '월', '화']);
  assert.deepEqual(g.days.map((d) => d.day), ['수', '목', '금', '토', '일', '월', '화']);
  assert.equal(g.days[0].date, 16);
});

test('주간 달력: 종류마다 내놓는 날에 표시 (전날 저녁 규칙은 하루 앞당김)', () => {
  const row = (g, kind) => g.rows.find((r) => r.kind === kind);
  const g = weekGrid(garam1, WED);
  // 재활용 월·수·금 수거, 전날 저녁 → 내놓는 날 일·화·목
  assert.deepEqual(row(g, 'recycle').cells, [false, true, false, false, true, false, true]);
  // 일반 일·화·목 당일 저녁
  assert.deepEqual(row(g, 'general').cells, [false, true, false, false, true, false, true]);
  assert.equal(row(g, 'recycle').from, '저녁 6시');
  assert.ok(row(g, 'food').cells.every(Boolean));
  assert.equal(g.rows.length, 5);
});

test('주간 달력: 언제든 내놓는 종류는 따로 표시', () => {
  const r = weekGrid(dasom, WED).rows.find((x) => x.kind === 'recycle');
  assert.equal(r.anytime, true);
  assert.ok(r.cells.every(Boolean));
});

test('구청 안내에 없는 종류는 요일 정보 없음으로 둔다', () => {
  const nowon = { ...zone('nowon:all'), rules: { ...zone('nowon:all').rules, food: null } }; // 음식물 칸이 비어 있을 때
  const plan = binPlan(nowon, ['음식물', '일반쓰레기'], WED);
  assert.deepEqual(plan[0], { category: '음식물', kind: null });
  assert.equal(plan[1].kind, 'general');
  const row = weekGrid(nowon, WED).rows.find((x) => x.kind === 'food');
  assert.equal(row.missing, true);
  assert.ok(row.cells.every((c) => c === false));
});

test('실제 자료: 성북구 정릉2동은 일반 화·목·일, 재활용 월·수·금', () => {
  const z = zone('seongbuk:정릉2동');
  const g = weekGrid(z, WED); // 수요일부터 7일
  const on = (kind) => g.days.filter((_, i) => g.rows.find((r) => r.kind === kind).cells[i]).map((d) => d.day).sort().join('');
  assert.equal(on('general'), [...'화목일'].sort().join(''));
  assert.equal(on('recycle'), [...'월수금'].sort().join(''));
  assert.equal(g.rows.find((r) => r.kind === 'general').from, '저녁 6시');
});

test('양천구 목1동은 월·수·금, 해 진 뒤부터 내놓는다', () => {
  const rule = zone('yangcheon:목1동').rules.general;
  const next = nextPutOut(rule, THU);
  assert.deepEqual([next.offset, next.day, next.from], [1, '금', '해 진 뒤']);
});
