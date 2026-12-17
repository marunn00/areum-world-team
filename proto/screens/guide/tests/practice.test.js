import test from 'node:test';
import assert from 'node:assert/strict';
import { createPractice } from '../practice-logic.js';
import { EXAMPLES } from '../examples.js';

const pet = EXAMPLES.find((e) => e.item === '투명 페트병'); // 몸통·뚜껑(플라스틱), 라벨(비닐류)

test('맞는 수거함을 고르면 분리되고 진행이 오른다', () => {
  const p = createPractice(pet.parts);
  const r = p.drop('label', '비닐류');
  assert.equal(r.ok, true);
  assert.deepEqual(p.progress(), { done: 1, total: 3 });
  assert.equal(p.isDone('label'), true);
});

test('틀린 수거함이면 분리되지 않고 맞는 분류를 알려 준다', () => {
  const p = createPractice(pet.parts);
  const r = p.drop('label', '플라스틱');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'wrong-bin');
  assert.equal(r.answer, '비닐류');
  assert.equal(p.progress().done, 0);
  assert.equal(p.mistakes(), 1);
});

test('몸통은 다른 부품을 다 뗀 뒤에만 버릴 수 있다', () => {
  const p = createPractice(pet.parts);
  const r = p.drop('body', '플라스틱');
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'body-last');
  assert.deepEqual(r.left.sort(), ['cap', 'label']);
  assert.equal(p.mistakes(), 0); // 순서 안내는 실수로 세지 않는다
  p.drop('label', '비닐류'); p.drop('cap', '플라스틱');
  assert.equal(p.drop('body', '플라스틱').ok, true);
  assert.equal(p.finished(), true);
});

test('이미 뗀 부품은 다시 처리하지 않는다', () => {
  const p = createPractice(pet.parts);
  p.drop('label', '비닐류');
  assert.equal(p.drop('label', '비닐류').reason, 'already');
  assert.equal(p.progress().done, 1);
});

test('다음에 할 부품 안내: 몸통이 아닌 남은 부품부터', () => {
  const p = createPractice(pet.parts);
  assert.equal(p.next().id, 'cap');
  p.drop('cap', '플라스틱'); p.drop('label', '비닐류');
  assert.equal(p.next().id, 'body');
  p.drop('body', '플라스틱');
  assert.equal(p.next(), null);
});

test('부품이 몸통 하나뿐이면 바로 버릴 수 있다', () => {
  const chips = EXAMPLES.find((e) => e.item === '과자 봉지');
  const p = createPractice(chips.parts);
  assert.equal(p.drop('body', '비닐류').ok, true);
  assert.equal(p.finished(), true);
});

test('수거함 보기는 정답 분류를 모두 담고, 헷갈릴 만한 통을 더해 4개를 만든다', async () => {
  const { binChoices } = await import('../practice-logic.js');
  const CATEGORIES = ['플라스틱', '비닐류', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼', '일반쓰레기', '음식물'];
  const b = binChoices(pet.parts);
  assert.equal(b.length, 4);
  for (const c of ['플라스틱', '비닐류']) assert.ok(b.includes(c), c);
  assert.equal(new Set(b).size, 4);
  // 분류 목록 순서로 놓아 정답 위치가 드러나지 않게
  assert.deepEqual(b, [...b].sort((x, y) => CATEGORIES.indexOf(x) - CATEGORIES.indexOf(y)));
});

test('정답 분류가 4개를 넘으면 정답만 보여 준다', async () => {
  const { binChoices } = await import('../practice-logic.js');
  const many = ['플라스틱', '비닐류', '종이', '캔류', '유리병'].map((category, i) => ({ id: `p${i}`, category }));
  assert.equal(binChoices(many).length, 5);
});

test('지금 할 동작과 다음 단계를 함께 알려 준다', () => {
  const p = createPractice(pet.parts);
  assert.deepEqual([p.next().id, p.upcoming().id], ['cap', 'label']);
  p.drop('cap', '플라스틱');
  assert.deepEqual([p.next().id, p.upcoming().id], ['label', 'body']);
  p.drop('label', '비닐류');
  assert.equal(p.next().id, 'body');
  assert.equal(p.upcoming(), null); // 마지막 단계
});

test('연습 규칙은 저장소(배출 기록)를 건드리지 않는다', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../practice-logic.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|fetch\(/);
});
