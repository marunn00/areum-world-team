import test from 'node:test';
import assert from 'node:assert/strict';
import { binGuide, CAUTIONS } from '../bin-guide.js';
import { EXAMPLES } from '../examples.js';
const CATEGORIES = ['플라스틱', '비닐류', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼', '일반쓰레기', '음식물']; // 앱의 분류 목록

const ex = (item) => EXAMPLES.find((e) => e.item === item);

test('품목을 고르면 수거통을 먼저: 몸통이 가는 통이 맨 앞, 겹치는 통은 한 번만', () => {
  const g = binGuide(ex('테이크아웃 아이스 커피'));
  assert.equal(g.bins[0], '플라스틱');
  assert.equal(new Set(g.bins).size, g.bins.length);
  assert.deepEqual([...g.bins].sort(), ['일반쓰레기', '종이', '플라스틱'].sort());
});

test('분리 순서: 다른 부품을 먼저 떼고 몸통은 마지막', () => {
  const g = binGuide(ex('투명 페트병'));
  assert.equal(g.steps.at(-1).id, 'body');
  assert.equal(g.steps.length, 3);
  g.steps.forEach((s, i) => assert.equal(s.no, i + 1));
  assert.ok(g.steps.every((s) => s.howTo && s.category));
});

test('부품을 고르면 그 부품의 통과 방법만 보여 준다', () => {
  const g = binGuide(ex('투명 페트병'), 'label');
  assert.deepEqual(g.bins, ['비닐류']);
  assert.deepEqual(g.steps.map((s) => s.id), ['label']);
  assert.deepEqual(g.cautions.map((c) => c.category), ['비닐류']);
});

test('주의점은 등장한 분류마다, 수거통 순서대로', () => {
  const g = binGuide(ex('테이크아웃 아이스 커피'));
  assert.deepEqual(g.cautions.map((c) => c.category), g.bins);
  assert.ok(g.cautions.every((c) => c.items.length > 0));
});

test('모든 분류에 주의점이 있다', () => {
  for (const c of CATEGORIES) assert.ok(CAUTIONS[c]?.length, c);
});

test('없는 부품 id는 품목 전체 안내로 돌아간다', () => {
  const g = binGuide(ex('음료 캔'), 'nope');
  assert.equal(g.part, null);
  assert.equal(g.steps.length, 2);
});
