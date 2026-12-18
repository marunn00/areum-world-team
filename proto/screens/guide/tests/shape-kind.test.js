import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeKind } from '../shape-kind.js';
import { EXAMPLES } from '../examples.js';

const ex = (item) => EXAMPLES.find((e) => e.item === item);

test('예시 품목마다 알맞은 세부 모양을 고른다', () => {
  assert.equal(shapeKind(ex('흰 우유팩')), 'carton');
  assert.equal(shapeKind(ex('택배 상자')), 'parcel');
  assert.equal(shapeKind(ex('소주병')), 'glass');
  assert.equal(shapeKind(ex('컵라면 용기')), 'ramen');
  assert.equal(shapeKind(ex('투명 페트병')), 'bottle');
  assert.equal(shapeKind(ex('테이크아웃 아이스 커피')), 'cup');
  assert.equal(shapeKind(ex('배달 음식 용기')), 'container');
  assert.equal(shapeKind(ex('음료 캔')), 'can');
  assert.equal(shapeKind(ex('과자 봉지')), 'pouch');
});

test('몸통 정보가 없거나 모르는 모양이면 기본 모양을 그대로 쓴다', () => {
  assert.equal(shapeKind({ item: '병', shape: 'bottle', parts: [] }), 'bottle');
  assert.equal(shapeKind({ item: '?', shape: 'weird', parts: [] }), 'container');
});

test('종이 상자라도 종이팩이면 우유팩 모양', () => {
  const a = { item: '주스팩', shape: 'box', parts: [{ role: 'body', material: '종이', category: '종이팩' }] };
  assert.equal(shapeKind(a), 'carton');
});
