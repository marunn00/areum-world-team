// [G3+G4] 품목의 수거통마다 "언제 내놓을 수 있는지"를 지역 규칙(rules-data.js)으로 계산한다.
// 요일 기준 안내다. 시각(예: 새벽 4시 이후)까지는 따지지 않는다.
import { KINDS } from './rules-data.js';

const WEEK = '일월화수목금토';
const RECYCLE = ['플라스틱', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼'];

export function kindOf(category) {
  if (RECYCLE.includes(category)) return 'recycle';
  return { 비닐류: 'vinyl', 일반쓰레기: 'general', 음식물: 'food' }[category] ?? null;
}

const collectDays = (days) => (days.includes('매일') ? [...WEEK] : [...days].filter((c) => WEEK.includes(c)));

// 내놓는 요일과 시작 시각. 수거일 '전날' 저녁에 내놓는 규칙은 하루 앞당긴다
function putOut(rule) {
  if (rule.time.includes('언제든')) return { days: [...WEEK], from: null, anytime: true };
  const dayBefore = rule.time.startsWith('전날');
  return {
    days: collectDays(rule.days).map((d) => WEEK[(WEEK.indexOf(d) + (dayBefore ? 6 : 0)) % 7]),
    from: rule.time.replace(/^전날\s*/, '').split('~')[0].trim(),
    anytime: false,
  };
}

// 다음에 내놓을 수 있는 날: { offset(오늘부터 며칠 뒤), day, from(시작 시각), anytime }
export function nextPutOut(rule, now) {
  if (rule.time.includes('언제든')) return { offset: 0, day: WEEK[now.getDay()], from: null, anytime: true };
  const { days: putDays, from } = putOut(rule);
  for (let offset = 0; offset < 7; offset++) {
    const day = WEEK[(now.getDay() + offset) % 7];
    if (putDays.includes(day)) return { offset, day, from, anytime: false };
  }
  return null;
}

export function binPlan(zone, categories, now) {
  return categories.map((category) => {
    const kind = kindOf(category);
    const rule = kind && zone.rules[kind];
    if (!rule) return { category, kind: null };
    return { category, kind, kindName: KINDS.find((k) => k.id === kind).name, place: rule.place, ...nextPutOut(rule, now) };
  });
}

// 주간 달력: 오늘부터 7일 × 배출 종류. cells[i]는 그날 내놓을 수 있는지
export function weekGrid(zone, now) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = WEEK[d.getDay()];
    return { label: i === 0 ? '오늘' : i === 1 ? '내일' : day, day, date: d.getDate() };
  });
  const rows = KINDS.map((k) => {
    const rule = zone.rules[k.id];
    // 구청 안내에 없는 종류: 칸은 모두 비우고 missing으로 표시
    if (!rule) return { kind: k.id, name: k.name, missing: true, from: null, anytime: false, place: null, cells: days.map(() => false) };
    const p = putOut(rule);
    return { kind: k.id, name: k.name, from: p.from, anytime: p.anytime, place: rule.place, cells: days.map((d) => p.days.includes(d.day)) };
  });
  return { days, rows };
}
