import test from 'node:test';
import assert from 'node:assert/strict';
import { openItem } from '../handoff.js';
import { EXAMPLES } from '../examples.js';

const q = (s) => new URLSearchParams(s);

test('홈에서 품목 이름을 넘기면 그 품목부터 연다', () => {
  const r = openItem(q('item=소주병&from=home'), EXAMPLES);
  assert.equal(EXAMPLES[r.index].item, '소주병');
  assert.equal(r.fromHome, true);
  assert.equal(r.missing, null);
});

test('이름 앞뒤 공백·띄어쓰기가 달라도 같은 품목', () => {
  assert.equal(EXAMPLES[openItem(q('item= 투명페트병 '), EXAMPLES).index].item, '투명 페트병');
});

test('부품도 함께 넘길 수 있다', () => {
  const r = openItem(q('item=투명 페트병&part=label'), EXAMPLES);
  assert.equal(r.part, 'label');
});

test('도감에 없는 품목이면 첫 품목을 열고 없는 이름을 알려 준다', () => {
  const r = openItem(q('item=전자레인지&from=home'), EXAMPLES);
  assert.equal(r.index, 0);
  assert.equal(r.missing, '전자레인지');
});

test('직접 들어오면(아무것도 없으면) 첫 품목, 번호(i)로도 열 수 있다', () => {
  assert.deepEqual(openItem(q(''), EXAMPLES), { index: 0, part: null, fromHome: false, missing: null });
  assert.equal(openItem(q('i=3'), EXAMPLES).index, 3);
  assert.equal(openItem(q('i=99'), EXAMPLES).index, 0);
});

test('가이드 안 이동 주소는 홈에서 왔다는 표시를 유지한다', async () => {
  const { itemUrl } = await import('../handoff.js');
  assert.equal(itemUrl(2), '?i=2');
  assert.equal(itemUrl(2, { part: 'label', fromHome: true }), '?i=2&part=label&from=home');
  const back = openItem(new URLSearchParams(itemUrl(2, { fromHome: true }).slice(1)), EXAMPLES);
  assert.deepEqual([back.index, back.fromHome], [2, true]);
});
