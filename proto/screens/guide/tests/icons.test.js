import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, iconSVG } from '../icons.js';

test('도트 아이콘은 모두 네모 격자이고 o와 .만 쓴다', () => {
  for (const [name, rows] of Object.entries(ICONS)) {
    assert.ok(rows.every((r) => r.length === rows[0].length), `${name} 줄 길이`);
    assert.ok(rows.every((r) => /^[o.]+$/.test(r)), `${name} 문자`);
  }
});

test('하단 탭 아이콘 4개(홈 cam·가이드 book·우리 동네 house·설정 gear)가 있다', () => {
  for (const n of ['cam', 'book', 'house', 'gear']) assert.ok(ICONS[n], n);
});

test('아이콘은 currentColor로, 칸 수의 정수배 크기로 그린다', () => {
  const svg = iconSVG('back', 3);
  assert.match(svg, /fill="currentColor"/);
  assert.match(svg, /shape-rendering="crispEdges"/);
  assert.match(svg, /width="15" height="21"/);
  assert.doesNotMatch(svg, /#[0-9a-f]{3,6}/i);
});
