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
  assert.deepEqual(openItem(q(''), EXAMPLES), { index: 0, part: null, fromHome: false, missing: null, bin: null, how: null });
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

// ── 홈에서 G3(disposal.html)로 바로: item·bin·how ──
import { cautionKey, quickGuide, quickCardHTML } from '../handoff.js';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

test('홈이 넘긴 수거통(bin)과 버리는 법(how)을 함께 읽는다', () => {
  const r = openItem(q('item=옷걸이&bin=종량제봉투&how=종량제봉투에 버려요&from=home'), EXAMPLES);
  assert.equal(r.missing, '옷걸이');
  assert.equal(r.bin, '종량제봉투');
  assert.equal(r.how, '종량제봉투에 버려요');
  assert.equal(r.fromHome, true);
});

test('bin·how가 없으면 null', () => {
  const r = openItem(q('item=소주병'), EXAMPLES);
  assert.equal(r.bin, null);
  assert.equal(r.how, null);
});

test('가이드 품목이면 bin이 있어도 지금처럼 그 품목을 연다', () => {
  const r = openItem(q('item=소주병&bin=유리병&how=헹궈서&from=home'), EXAMPLES);
  assert.equal(EXAMPLES[r.index].item, '소주병');
  assert.equal(r.missing, null);
});

test('수거통 이름을 주의점 분류로 바꾼다', () => {
  const want = { 종이류: '종이', 종량제봉투: '일반쓰레기', 캔류: '캔류', 비닐류: '비닐류', '투명 페트병': '플라스틱',
    플라스틱류: '플라스틱', 스티로폼: '스티로폼', '종이팩 수거함': '종이팩', 유리병: '유리병' };
  for (const [bin, key] of Object.entries(want)) assert.equal(cautionKey(bin), key, bin);
  assert.equal(cautionKey('투명페트병'), '플라스틱'); // 띄어쓰기 달라도
  assert.equal(cautionKey('대형폐기물'), null);
  assert.equal(cautionKey(null), null);
});

test('가이드에 없는 품목은 간단 카드 자료를 만든다', () => {
  const g = quickGuide({ missing: '옷걸이', bin: '종량제봉투', how: '종량제봉투에 버려요' });
  assert.equal(g.item, '옷걸이');
  assert.equal(g.bin, '종량제봉투');
  assert.equal(g.how, '종량제봉투에 버려요');
  assert.equal(g.category, '일반쓰레기');
  assert.ok(g.cautions.length > 0);
  const none = quickGuide({ missing: '소파', bin: '대형폐기물', how: '구청에 신고해요' });
  assert.equal(none.category, null);
  assert.deepEqual(none.cautions, []);
});

test('간단 카드: 품목·수거통·버리는 법·주의점, 홈에서 왔으면 돌아가기', () => {
  const html = quickCardHTML(quickGuide({ missing: '옷걸이', bin: '종량제봉투', how: '종량제봉투에 버려요' }), { fromHome: true }, esc);
  for (const t of ['옷걸이', '종량제봉투', '종량제봉투에 버려요', '주의할 점', '홈으로 돌아가기']) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('아직 가이드에 없어요'));
  const plain = quickCardHTML(quickGuide({ missing: '소파', bin: '대형폐기물', how: '' }), { fromHome: false }, esc);
  assert.ok(!plain.includes('주의할 점'));
  assert.ok(!plain.includes('홈으로 돌아가기'));
});

test('간단 카드는 넘어온 글자를 이스케이프한다', () => {
  const html = quickCardHTML(quickGuide({ missing: '<b>x</b>', bin: '캔류', how: '"a"' }), { fromHome: false }, esc);
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
});
