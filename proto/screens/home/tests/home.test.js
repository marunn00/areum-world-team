import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, CATS, FREQUENT, SAMPLE_PHOTO, SOURCES, searchItems, guideUrl } from '../items.js';
import { step } from '../sprites.js';
import { DETAILS, CAT_STEPS } from '../details.js';
import { timesOf, restsOf, thisWeek, offReason, timeOn, readRegion, signalOf, findZone, searchZones, hoursOf, REGIONS } from '../schedule.js';
import { toFound } from '../detect.js';
import { coverCrop, fitSize, cameraProblem } from '../camera.js';
import { createRecords, newSession, correct, undoCorrect, needsCheck, confirmItem, recordTitle, recordDate } from '../records.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const ZONE = 'dongdaemun:장안1동';
const zone = findZone(ZONE).zone;
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m); // 2026.12.17은 목요일

test('데이터: 후보·자주 헷갈리는 품목·출처가 모두 실제로 있다', () => {
  for (const k of [...FREQUENT, ...SAMPLE_PHOTO.found.flatMap((f) => [f.key, ...f.candidates])]) assert.ok(ITEMS[k], k);
  for (const it of Object.values(ITEMS)) assert.ok(it.source === null || SOURCES[it.source], it.name);
});
test('말풍선 창: 자주 헷갈리는 품목마다 내용이 있고 마지막 버릴 곳이 품목과 같다', () => {
  const own = Object.keys(ITEMS).filter((k) => !ITEMS[k].ai);
  assert.deepEqual(Object.keys(DETAILS).sort(), own.sort()); // 모든 품목에 순서가 있다
  assert.deepEqual(Object.keys(CAT_STEPS).sort(), Object.keys(CATS).sort());
  for (const steps of [...Object.values(DETAILS).map((d) => d.steps), ...Object.values(CAT_STEPS)]) {
    assert.ok(steps.length >= 1 && steps.length <= 3);
    for (const [pic, text] of steps) { assert.ok(text); assert.match(step(pic), /<svg/); }
  }
  for (const k of FREQUENT) {
    const d = DETAILS[k];
    assert.ok(d.steps.length >= 2 && d.steps.length <= 3 && d.caution, k);
    if (d.parts) assert.equal(d.parts.at(-1)[2], ITEMS[k].cat, k);
  }
});
test('H2 신호등: 시작 전·배출 시간·종료·배출일 아님', () => {
  assert.equal(signalOf(zone, at(17, 10)).light, 'y');
  assert.equal(signalOf(zone, at(17, 18)).light, 'g');
  assert.equal(signalOf(zone, at(17, 20, 59)).light, 'g');
  assert.equal(signalOf(zone, at(17, 19, 25)).sub, '21:00까지 1시간 35분 남았어요');
  assert.equal(signalOf(zone, at(17, 20)).sub, '21:00까지 1시간 남았어요');
  assert.equal(signalOf(zone, at(17, 20, 59)).sub, '21:00까지 1분 남았어요');
  const over = signalOf(zone, at(17, 21));
  assert.equal(over.light, 'r');
  assert.match(over.sub, /일요일/);
  assert.match(signalOf(zone, at(18, 12)).title, /배출일이 아니에요/);
  assert.match(signalOf(zone, at(19, 12)).sub, /내일/);
});
test('H2 종류마다 다른 요일: 목요일은 페트병·비닐, 일요일은 재활용품', () => {
  assert.equal(signalOf(zone, at(17, 19)).kinds, '페트병·비닐·일반·음식물');
  assert.equal(signalOf(zone, at(20, 19)).kinds, '재활용·일반·음식물');
});
test('H2 시간 읽기: 새벽까지 이어지면 다음 날도 배출 시간이다', () => {
  assert.deepEqual(hoursOf('저녁 6시 ~ 9시'), { from: 18, to: 21, dusk: false });
  assert.deepEqual(hoursOf('밤 8시 ~ 다음 날 새벽 4시'), { from: 20, to: 28, dusk: false });
  assert.equal(signalOf(findZone('seocho:방배1동').zone, at(18, 0, 30)).sub, '01:00까지 30분 남았어요');
  for (const gu of REGIONS) for (const z of gu.zones) for (let h = 0; h < 168; h += 3) assert.ok(signalOf(z, at(14, h)), z.id);
});
test('H2 쉬는 날: 공휴일 전날·공휴일·명절·마지막 금요일', () => {
  const on = (id, y, m, d, h) => signalOf(findZone(id).zone, new Date(y, m - 1, d, h));
  const eve = on('seocho:방배1동', 2026, 12, 24, 19); // 목요일, 성탄절 전날
  assert.equal(eve.light, 'r'); assert.equal(eve.title, '공휴일 전날이라 쉬어요'); assert.equal(eve.sub, '다음 배출 내일 18:00'); // 음식물은 금요일에도 내놓는다
  assert.equal(on('nowon:all', 2026, 12, 24, 19).title, '페트병·비닐만 배출해요');
  assert.equal(on('yeongdeungpo:all', 2026, 12, 24, 21).title, '오늘 음식물은 쉬어요');
  assert.equal(on('nowon:all', 2026, 12, 24, 10).sub, '18:00부터 24:00까지');
  assert.equal(on('seocho:방배1동', 2026, 12, 17, 19).light, 'g');
  assert.equal(on('dongdaemun:장안1동', 2026, 12, 24, 19).light, 'g'); // 예외가 없는 구는 그대로
  assert.equal(on('yongsan:all', 2026, 12, 31, 19).light, 'r'); // 새해 전날
  const rule = (x) => ({ days: '금', time: '저녁 6시 ~ 자정', exceptions: [x] });
  assert.equal(offReason(rule('공휴일 전날·매월 마지막 금요일은 배출 금지'), new Date(2027, 0, 29)), '마지막 금요일');
  assert.equal(offReason(rule('공휴일 전날·매월 마지막 금요일은 배출 금지'), new Date(2027, 0, 22)), '');
  assert.equal(offReason(rule('토요일·공휴일은 배출 금지'), new Date(2027, 2, 1)), '공휴일');
  assert.equal(offReason(rule('토요일·명절 연휴는 배출 금지'), new Date(2027, 8, 15)), '명절 연휴');
  assert.equal(offReason(rule('토요일·명절 연휴는 배출 금지'), new Date(2027, 2, 1)), '');
});
test('H2 계절: 은평·마포·구로는 달에 따라 시작 시간이 바뀐다', () => {
  const from = (gu, kind, month) => timeOn(REGIONS.find((g) => g.name === gu).zones[0].rules[kind], new Date(2027, month - 1, 13)).from;
  assert.deepEqual([2, 3, 10, 11].map((m) => from('은평구', 'recycle', m)), [18, 19, 19, 18]);
  assert.deepEqual([3, 4, 10, 11].map((m) => from('마포구', 'general', m)), [18, 19, 19, 18]);
  assert.deepEqual([1, 7, 12].map((m) => from('구로구', 'food', m)), [19, 20, 19]);
  for (const gu of REGIONS) for (const z of gu.zones) for (let d = 0; d < 379; d++) assert.ok(signalOf(z, new Date(2026, 11, 18 + d, 12)), z.id);
});
test('H2 요일표: 시간 한 줄, 쉬는 날 한 줄', () => {
  const z = (id) => findZone(id).zone, at = new Date(2026, 11, 24);
  assert.deepEqual(timesOf(z('dongdaemun:장안1동'), at), [{ text: '저녁 6시 ~ 9시', kinds: '' }]);
  assert.deepEqual(restsOf(z('dongdaemun:장안1동')), []);
  assert.equal(timesOf(z('seocho:방배1동'), at)[0].text, '저녁 6시 ~ 새벽 1시');
  assert.deepEqual(restsOf(z('seocho:방배1동')), ['공휴일 전날은 쉬어요']);
  assert.deepEqual(restsOf(z('nowon:all')), ['일반·음식물은 공휴일 전날 쉬어요']);
  const ep = REGIONS.find((g) => g.name === '은평구').zones[0];
  assert.deepEqual([1, 7].map((m) => timesOf(ep, new Date(2027, m - 1, 5))[0].text), ['저녁 6시 ~ 자정', '저녁 7시 ~ 자정']);
  assert.deepEqual([1, 4, 0].map((d) => thisWeek(at, d).getDate()), [21, 24, 27]);
  assert.equal(thisWeek(new Date(2026, 11, 27), 1).getDate(), 21); // 일요일에도 같은 주
});
test('지역: 없는 지역이면 다른 지역 일정으로 채우지 않는다', () => {
  assert.equal(readRegion(null).state, 'unset');
  assert.deepEqual(readRegion('raon-1'), { state: 'missing' });
  assert.equal(readRegion(ZONE).label, '장안1동');
  assert.equal(REGIONS.length, 25);
  assert.deepEqual(searchZones('장안 1').map((x) => x.zone.id), [ZONE]);
});
test('H1 판별 서버 답 바꾸기: 위치·확신·목록에 없는 물건·잘못된 값', () => {
  const [a, b, ...rest] = toFound([
    { key: 'milk', name: '우유팩', cat: 'carton', confidence: 0.9, box: [100, 200, 500, 600], candidates: ['box', 'milk', '없는것'] },
    { key: 'other', name: '텀블러', material: '스테인리스', cat: 'can', confidence: 0.4, box: [0, 0], candidates: null },
    { key: 'other', name: '이상한 것', cat: 'toString', confidence: 1, box: null },
    { key: 'constructor', name: '', cat: 'can' }, null,
  ]);
  assert.deepEqual(a, { key: 'milk', box: [20, 10, 40, 40], sure: true, candidates: ['box'] });
  assert.equal(b.sure, false); assert.equal(b.box, null);
  assert.equal(ITEMS[b.key].name, '텀블러'); assert.equal(ITEMS[b.key].source, null);
  assert.deepEqual(rest, []);
  assert.deepEqual(searchItems('텀블러'), []); // 확인하지 않은 AI 품목은 검색에 나오지 않는다
  assert.deepEqual(toFound('엉뚱한 답'), []);
  // 품목이 같아도 본체와 뚜껑을 구별해서 부른다
  const pair = toFound(['배달 용기 본체', '배달용기 뚜껑', '배달용기'].map((name) => ({ key: 'delivery', name, cat: 'plastic', confidence: 0.9 })));
  assert.deepEqual(pair.map((f) => f.called), ['배달 용기 본체', '배달용기 뚜껑', undefined]);
});
test('H3 검색: 이름·다른 이름·띄어쓰기, 없는 품목', () => {
  assert.deepEqual(searchItems('옷걸이'), ['hanger-mixed', 'hanger-metal']);
  assert.equal(searchItems('커피봉지')[0], 'coffee');
  assert.equal(searchItems('생수')[0], 'pet');
  assert.deepEqual(searchItems('  '), []);
  assert.deepEqual(searchItems('우주선'), []);
});
test('H5 수정: 고른 품목만 바뀌고 되돌릴 수 있다', () => {
  const s = newSession('photo', SAMPLE_PHOTO.found, 'a');
  const c = correct(s, 1, 'hanger-mixed');
  assert.deepEqual(c.found.map((f) => f.key), ['newspaper', 'hanger-mixed', 'milk', 'toothbrush']);
  assert.deepEqual(undoCorrect(c, 1).found.map((f) => f.key), s.found.map((f) => f.key));
});
test('H6 기록: 같은 건은 한 번만, 새 건은 따로, 되돌리기', () => {
  const r = createRecords(memory());
  const s = correct(newSession('photo', SAMPLE_PHOTO.found, 'a'), 1, 'hanger-mixed');
  assert.equal(r.list().length, 0);
  assert.equal(r.complete(s, ITEMS, at(17, 19)), true);
  assert.equal(r.complete(s, ITEMS), false);
  assert.equal(r.list().length, 1);
  assert.equal(r.list()[0].items[1].name, '옷걸이');
  assert.equal(recordTitle(r.list()[0]), '신문지 외 3개');
  assert.equal(recordDate(r.list()[0]), '12.17 (목)');
  r.complete(newSession('search', [{ key: 'milk' }], 'b'), ITEMS);
  assert.equal(r.list().length, 2);
  r.undo('a');
  assert.deepEqual(r.list().map((x) => x.id), ['b']);
});
test('저장된 값이 깨져도 빈 기록으로 시작한다', () => {
  const m = memory(); m.setItem('aw.records', '{oops');
  assert.deepEqual(createRecords(m).list(), []);
});
test('가이드 주소: G3로 바로 가고, 가이드 도감 이름·수거통·버리는 법을 넘긴다', () => {
  const [path, query] = guideUrl('milk').split('?');
  const q = new URLSearchParams(query);
  assert.equal(path, '../guide/disposal.html');
  assert.equal(q.get('item'), '흰 우유팩');
  assert.equal(q.get('bin'), ITEMS.milk.bin);
  assert.equal(q.get('how'), ITEMS.milk.how);
  assert.equal(new URLSearchParams(guideUrl('pet').split('?')[1]).get('from'), 'home');
});

test('H1 카메라: 화면에 보이는 부분만 자르고 크기를 줄인다', () => {
  assert.deepEqual(coverCrop(1280, 960, 390, 390), { x: 160, y: 0, w: 960, h: 960 });
  assert.deepEqual(coverCrop(960, 1280, 300, 400), { x: 0, y: 0, w: 960, h: 1280 });
  assert.deepEqual(fitSize(4000, 3000), { w: 1280, h: 960 });
  assert.deepEqual(fitSize(600, 400), { w: 600, h: 400 });
});
test('H1 카메라를 못 켠 이유를 나눈다', () => {
  assert.equal(cameraProblem({ name: 'NotAllowedError' }), 'denied');
  assert.equal(cameraProblem({ name: 'NotFoundError' }), 'none');
  assert.equal(cameraProblem({ name: 'NotReadableError' }), 'busy');
  assert.equal(cameraProblem({ name: 'Unsupported' }), 'unsupported');
});

test('H4 확인 필요: 그 물건부터 열리고, 맞다고 하거나 고치면 끝난다', () => {
  const s = newSession('photo', SAMPLE_PHOTO.found, 'a');
  const left = (x) => x.found.map((f, i) => (needsCheck(f) ? i : -1)).filter((i) => i >= 0);
  assert.equal(s.index, 1);
  assert.deepEqual(left(s), [1]);
  assert.deepEqual(left(confirmItem(s, 1)), []);
  const c = correct(s, 1, 'hanger-mixed');
  assert.deepEqual(left(c), []);
  assert.deepEqual(left(undoCorrect(c, 1)), [1]);
  assert.equal(newSession('photo', [{ key: 'milk' }]).index, 0);
});
