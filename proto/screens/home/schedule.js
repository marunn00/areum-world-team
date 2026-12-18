// [H2] 배출 요일과 시간, 우리 동네 고르기.
// 자료: seoul-data.js (서울 25개 구청 공식 안내). 기본 지역은 aw.region에 관리구역 id로 저장한다 (가이드·설정과 같은 값).
import { SEOUL } from './seoul-data.js';

export const REGION_KEY = 'aw.region';
export const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
export const REGIONS = SEOUL;
export const KINDS = [
  { id: 'recycle', name: '재활용품', short: '재활용' },
  { id: 'pet', name: '투명 페트병', short: '페트병' },
  { id: 'vinyl', name: '비닐류', short: '비닐' },
  { id: 'general', name: '일반쓰레기', short: '일반' },
  { id: 'food', name: '음식물', short: '음식물' },
];

/* ---------- 지역 ---------- */
const bare = (name) => name.replace(/\s*\(.*\)$/, '');
// 화면에 보일 이름: 동 이름이면 그대로, 구역 이름이면 구를 앞에 붙인다
export const zoneLabel = (gu, zone) => (zone.id.endsWith(':all') ? gu.name : /[동가]$/.test(bare(zone.name)) ? bare(zone.name) : `${gu.name} ${bare(zone.name)}`);
export function findZone(id) {
  for (const gu of REGIONS) { const zone = gu.zones.find((z) => z.id === id); if (zone) return { gu, zone, label: zoneLabel(gu, zone) }; }
  return null;
}
// 돌려주는 값: { state: 'ok', gu, zone, label } | { state: 'unset' } | { state: 'missing' }
export function readRegion(stored) {
  if (!stored) return { state: 'unset' };
  const hit = findZone(stored);
  return hit ? { state: 'ok', ...hit } : { state: 'missing' };
}
export function searchZones(query) {
  const q = query.replace(/\s+/g, '');
  if (!q) return [];
  return REGIONS.flatMap((gu) => gu.zones.filter((z) => (gu.name + z.name).replace(/\s+/g, '').includes(q)).map((zone) => ({ gu, zone, label: zoneLabel(gu, zone) })));
}

/* ---------- 시간 ---------- */
// '해 진 뒤'는 서울의 해 지는 시각을 어림한다 (겨울 17:15쯤 ~ 여름 19:57쯤)
function sunset(now) {
  const day = (now - new Date(now.getFullYear(), 0, 0)) / 86400000;
  return 18.6 - 1.35 * Math.cos((2 * Math.PI * (day + 10)) / 365);
}
function hourOf(text, start, now) {
  if (text.includes('해 진 뒤')) return sunset(now);
  if (text.includes('자정')) return 24;
  const [, part, n] = text.match(/(새벽|아침|오전|오후|저녁|밤)?\s*(\d+)시/);
  const h = Number(n) % 12;
  return ['오후', '저녁', '밤'].includes(part) || (!part && start >= 12) ? h + 12 : h;
}
// '저녁 6시 ~ 다음 날 새벽 1시' → { from: 18, to: 25 }
export function hoursOf(time, now = new Date()) {
  const [a, b] = time.split('~');
  const from = hourOf(a, 0, now);
  let to = hourOf(b, from, now);
  if (to <= from) to += 24;
  return { from, to, dusk: a.includes('해 진 뒤') };
}
/* ---------- 쉬는 날과 계절 ---------- */
// 공휴일과 대체공휴일. 해마다 여름에 나오는 다음 해 월력요항을 보고 이어서 적는다.
// 2027년: 한국천문연구원 달력자료 https://astro.kasi.re.kr/kor/life/post/calendarData?search_year=2027
const HOLIDAYS = new Set(['2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-06-06',
  '2027-07-17', '2027-07-19', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27', '2028-01-01']);
const isFeast = (key) => /^2027-(02-0[6-9]|09-1[4-6])$/.test(key); // 설·추석 연휴
const dateAfter = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 구청 안내의 예외 문구를 읽어 그날 쉬는 이유를 돌려준다. 쉬지 않으면 ''. '배출 자제'도 쉬는 날로 본다
export function offReason(rule, date) {
  const says = (re) => rule.exceptions.some((x) => re.test(x));
  if (says(/공휴일 전날/) && HOLIDAYS.has(keyOf(dateAfter(date, 1)))) return '공휴일 전날';
  if (says(/·공휴일은 배출 금지/) && HOLIDAYS.has(keyOf(date))) return '공휴일';
  if (says(/명절 연휴는 배출 금지/) && isFeast(keyOf(date))) return '명절 연휴';
  if (says(/매월 마지막 금요일/) && date.getDay() === 5 && dateAfter(date, 7).getMonth() !== date.getMonth()) return '마지막 금요일';
  return '';
}
// 계절에 따라 시작 시간이 바뀌는 구: '3~10월은 저녁 7시부터', '여름에는 저녁 8시부터'(6~8월로 본다)
export function timeOn(rule, date) {
  const h = hoursOf(rule.time, date), month = date.getMonth() + 1;
  for (const x of rule.exceptions) {
    const [, a, b, n] = x.match(/(\d+)~(\d+)월은 저녁 (\d+)시부터/) ?? x.match(/(여)(름)에는 저녁 (\d+)시부터/) ?? [];
    if (n && month >= (Number(a) || 6) && month <= (Number(b) || 8)) return { ...h, from: Number(n) + 12 };
  }
  return h;
}
// 요일표에 적을 시간. 시간이 같은 종류끼리 묶고 '다음 날'은 뺀다: [{ text: '저녁 6시 ~ 9시', kinds: '재활용·일반' }]
export function timesOf(zone, date) {
  const groups = new Map();
  for (const k of KINDS.filter((x) => zone.rules[x.id])) {
    const rule = zone.rules[k.id], { from } = timeOn(rule, date);
    const text = (from === hoursOf(rule.time, date).from ? rule.time : rule.time.replace(/^.*?시/, `저녁 ${from - 12}시`)).replace('다음 날 ', '');
    groups.set(text, [...(groups.get(text) ?? []), k]);
  }
  return [...groups].map(([text, kinds]) => ({ text, kinds: groups.size > 1 ? kinds.map((k) => k.short).join('·') : '' }));
}
// 요일표 아래에 적을 쉬는 날. 모든 종류가 같으면 종류 이름을 뺀다
export function restsOf(zone) {
  const kinds = KINDS.filter((k) => zone.rules[k.id]), groups = new Map();
  for (const k of kinds) {
    const all = zone.rules[k.id].exceptions.join(' ');
    const why = [[/공휴일 전날/, '공휴일 전날'], [/·공휴일은 배출 금지/, '공휴일'], [/명절 연휴는 배출 금지/, '명절 연휴'], [/매월 마지막 금요일/, '매월 마지막 금요일']].filter(([re]) => re.test(all)).map(([, t]) => t).join('·');
    if (why) groups.set(why, [...(groups.get(why) ?? []), k]);
  }
  return [...groups].map(([why, list]) => (list.length === kinds.length ? `${why}은 쉬어요`.replace('연휴은', '연휴는') : `${list.map((k) => k.short).join('·')}은 ${why}${why.endsWith('전날') ? '' : '에'} 쉬어요`));
}
// 이번 주(월~일)의 그 요일 날짜
export const thisWeek = (now, day) => dateAfter(now, ((day + 6) % 7) - ((now.getDay() + 6) % 7));
export const daysOf = (rule) => (rule.days.includes('매일') ? [0, 1, 2, 3, 4, 5, 6] : rule.days.split('·').map((d) => DAY_NAMES.indexOf(d)));
const clock = (h) => `${h > 24 ? '다음 날 ' : ''}${String(h > 24 ? h - 24 : h).padStart(2, '0')}:00`;
const startText = (w) => (w.dusk ? '해 진 뒤' : clock(w.from));
const leftText = (min) => [min >= 60 && `${Math.floor(min / 60)}시간`, min % 60 && `${min % 60}분`].filter(Boolean).join(' ');
const names = (list) => (list.length === KINDS.length ? '모든 종류' : list.map((k) => k.short).join('·'));

// 신호등: 빨강 = 배출일이 아니거나 끝남, 노랑 = 시작 전, 초록 = 배출 시간. kinds는 그때 내놓을 수 있는 종류
export function signalOf(zone, now) {
  const t = now.getHours() + now.getMinutes() / 60;
  let rest = ''; // 배출 요일인데 오늘만 쉬는 이유
  const resting = []; // 오늘만 쉬는 종류
  // 어제 저녁에 시작해 새벽까지 이어지는 시간도 본다
  const windows = KINDS.filter((k) => zone.rules[k.id]).flatMap((kind) => {
    const rule = zone.rules[kind.id], days = daysOf(rule);
    return Array.from({ length: 16 }, (_, i) => i - 1).flatMap((o) => {
      const date = dateAfter(now, o);
      if (!days.includes(date.getDay())) return [];
      const off = offReason(rule, date), h = timeOn(rule, date);
      if (off) { if (o === 0) { rest = off; resting.push(kind); } return []; }
      return [{ kind, o, date, ...h, start: o * 24 + h.from, end: o * 24 + h.to }];
    });
  });
  // 일부 종류만 쉬는 날에는 내놓을 수 있는 종류를 제목에 적는다. 셋이 넘으면 쉬는 쪽이 짧다
  const only = (list) => (!rest || list[0].o !== 0 ? '' : list.length > 2 ? `오늘 ${names(resting)}은 쉬어요` : `${names(list.map((w) => w.kind))}만 배출해요`);
  const open = windows.filter((w) => w.start <= t && t < w.end);
  if (open.length) {
    const end = Math.min(...open.map((w) => w.end));
    const w = open.find((x) => x.end === end);
    const left = Math.round(end * 60) - now.getHours() * 60 - now.getMinutes();
    return { light: 'g', title: only(open) || '지금 배출 시간이에요', sub: `${w.o < 0 ? clock(w.to - 24) : clock(w.to)}까지 ${leftText(left)} 남았어요`, kinds: names(open.map((x) => x.kind)) };
  }
  const later = windows.filter((w) => w.start > t);
  if (!later.length) return null;
  const start = Math.min(...later.map((w) => w.start));
  const next = later.filter((w) => w.start === start), w = next[0], kinds = names(next.map((x) => x.kind));
  if (w.o === 0) return { light: 'y', title: only(next) || (w.dusk ? '오늘 해 진 뒤부터 배출해요' : `오늘 ${clock(w.from)}부터 배출해요`), sub: only(next) ? `${startText(w)}부터 ${clock(w.to)}까지` : `${clock(w.to)}까지`, kinds };
  const day = w.o === 1 ? '내일' : w.o < 7 ? `${DAY_NAMES[w.date.getDay()]}요일` : `${w.date.getMonth() + 1}월 ${w.date.getDate()}일`;
  return { light: 'r', title: windows.some((x) => x.o === 0) ? '오늘 배출 시간이 끝났어요' : rest ? `${rest}${/[가-힣]/.test(rest) && (rest.charCodeAt(rest.length - 1) - 0xac00) % 28 ? '이라' : '라'} 쉬어요` : '오늘은 배출일이 아니에요', sub: `다음 배출 ${day} ${startText(w)}`, kinds };
}
