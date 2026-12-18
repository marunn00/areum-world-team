import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_KEY, DEFAULT_NAME, readProfile, cleanName, writeProfile, AVATAR } from '../profile.js';
import { ALARM_KEY, readAlarm, writeAlarm, dueKinds, isDue } from '../alarm.js';
import { findZone } from '../../home/schedule.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const ZONE = findZone('dongdaemun:장안1동').zone;
// 장안1동 배출일 하루 찾기 (요일표에서 고른다)
const onDay = (h, m, s = 0) => { const d = new Date(2026, 11, 14, h, m, s); while (!dueKinds(ZONE, d).length) d.setDate(d.getDate() + 1); return d; };

test('이름: 처음엔 하윤, 깨진 값도 하윤', () => {
  assert.equal(readProfile(memory()).name, DEFAULT_NAME);
  assert.equal(DEFAULT_NAME, '하윤');
  assert.equal(readProfile(memory({ [PROFILE_KEY]: '{깨짐' })).name, '하윤');
  assert.equal(readProfile(memory({ [PROFILE_KEY]: '{"name":""}' })).name, '하윤');
});

test('이름: 앞뒤 공백을 빼고 10자까지, 빈 이름은 저장하지 않는다', () => {
  assert.equal(cleanName('  지구지킴이  '), '지구지킴이');
  assert.equal(cleanName('가나다라마바사아자차카'), '가나다라마바사아자차');
  const s = memory();
  assert.equal(writeProfile(s, '   '), false);
  assert.equal(readProfile(s).name, '하윤');
  assert.equal(writeProfile(s, ' 연재 '), true);
  assert.deepEqual(JSON.parse(s.getItem(PROFILE_KEY)), { name: '연재' });
});

test('프로필 사진: 12×12 도트', () => {
  assert.equal(AVATAR.length, 12);
  assert.ok(AVATAR.every((r) => r.length === 12));
});

test('알림: 처음엔 꺼짐·저녁 7시, 이상한 값은 기본값', () => {
  assert.deepEqual(readAlarm(memory()), { on: false, time: '19:00' });
  assert.deepEqual(readAlarm(memory({ [ALARM_KEY]: '{깨짐' })), { on: false, time: '19:00' });
  assert.deepEqual(readAlarm(memory({ [ALARM_KEY]: '{"on":"yes","time":"25:99"}' })), { on: false, time: '19:00' });
  const s = memory();
  writeAlarm(s, { on: true, time: '07:30' });
  assert.deepEqual(readAlarm(s), { on: true, time: '07:30' });
});

test('알림: 배출일 정한 시각부터 1분 안에만 울린다', () => {
  const a = { on: true, time: '19:00' };
  assert.equal(isDue(a, ZONE, onDay(18, 59, 59)), null);
  assert.ok(isDue(a, ZONE, onDay(19, 0, 30)).length > 0);
  assert.equal(isDue(a, ZONE, onDay(19, 1, 0)), null);
});

test('알림: 꺼져 있거나 동네가 없거나 배출일이 아니면 울리지 않는다', () => {
  const now = onDay(19, 0, 10);
  assert.equal(isDue({ on: false, time: '19:00' }, ZONE, now), null);
  assert.equal(isDue({ on: true, time: '19:00' }, null, now), null);
  const d = new Date(2026, 11, 14, 19, 0, 10);
  while (dueKinds(ZONE, d).length) d.setDate(d.getDate() + 1);
  assert.equal(isDue({ on: true, time: '19:00' }, ZONE, d), null);
});

test('알림: 공휴일 등 쉬는 날은 그 종류를 뺀다', () => {
  // 크리스마스(12/25)는 공휴일. 공휴일에 쉬는 규칙이 있는 종류는 빠진다
  const xmas = new Date(2026, 11, 25, 19, 0, 0);
  const rested = Object.entries(ZONE.rules).filter(([, r]) => r.exceptions.some((x) => /·공휴일은 배출 금지/.test(x))).map(([k]) => k);
  assert.ok(dueKinds(ZONE, xmas).every((k) => !rested.includes(k.id)));
});
