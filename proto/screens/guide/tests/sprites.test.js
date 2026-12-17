import test from 'node:test';
import assert from 'node:assert/strict';
const CATEGORIES = ['플라스틱', '비닐류', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼', '일반쓰레기', '음식물']; // 앱의 분류 목록
import { CAT_KEY, TAG_COLORS, BIN_SVG, BIN_BODY, tagColors } from '../../../js/sprites.js';

test('모든 분류가 디자인 가이드의 분류 키에 연결된다', () => {
  for (const c of CATEGORIES) {
    const k = CAT_KEY[c];
    assert.ok(k, `${c}의 가이드 키가 없음`);
    assert.ok(TAG_COLORS[k] && BIN_SVG[k] && BIN_BODY[k], `${c}(${k})의 색이나 그림이 없음`);
  }
});

test('태그 색은 가이드 표의 값을 쓴다', () => {
  assert.deepEqual(tagColors('플라스틱'), { bg: '#d9961a', fg: '#2b2b3a' });
  assert.deepEqual(tagColors('종이팩'), { bg: '#288648', fg: '#ffffff' });
  assert.deepEqual(tagColors('모르는 분류'), tagColors('일반쓰레기'));
});
