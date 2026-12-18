// [설정 S2] 배출 알림. 앱(홈·설정 화면)이 열려 있을 때만 알린다 (2026-12-18 결정, A안).
// 앱을 닫아도 오는 알림은 배포 서버가 필요해 이번 범위가 아니다.
import { KINDS, REGION_KEY, daysOf, offReason, readRegion } from '../home/schedule.js';

export const ALARM_KEY = 'aw.alarm'; // {"on":true,"time":"19:00"} — PRD 6.2
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SW_URL = new URL('./sw.js', import.meta.url);

export function readAlarm(storage = localStorage) {
  try { const v = JSON.parse(storage.getItem(ALARM_KEY)); if (typeof v?.on === 'boolean' && TIME.test(v.time)) return { on: v.on, time: v.time }; } catch { /* 깨진 값은 처음 값으로 */ }
  return { on: false, time: '19:00' };
}
export const writeAlarm = (storage, { on, time }) => storage.setItem(ALARM_KEY, JSON.stringify({ on, time }));

// 그날 내놓을 수 있는 종류. 요일표와 공휴일·명절 예외를 홈 신호등과 같은 규칙으로 본다
export const dueKinds = (zone, date) => KINDS.filter((k) => { const rule = zone.rules[k.id]; return rule && daysOf(rule).includes(date.getDay()) && !offReason(rule, date); });

// 정한 시각부터 1분 안이면 울릴 종류, 아니면 null
export function isDue(alarm, zone, now) {
  if (!alarm.on || !zone) return null;
  const [h, m] = alarm.time.split(':').map(Number);
  const gap = now - new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  if (gap < 0 || gap >= 60000) return null;
  const kinds = dueKinds(zone, now);
  return kinds.length ? kinds : null;
}

/* ---------- 브라우저 ---------- */
export const canNotify = () => typeof Notification !== 'undefined';
// 안드로이드 크롬은 페이지에서 new Notification을 막아 서비스워커로 띄운다. 홈은 sw 범위 밖이라 ready 대신 활성화를 직접 기다린다
async function swReady() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register(SW_URL, { scope: new URL('./', SW_URL).pathname });
    const w = reg.installing || reg.waiting;
    if (!reg.active && w) await new Promise((ok) => w.addEventListener('statechange', () => w.state === 'activated' && ok()));
    return reg;
  } catch { return null; }
}
// 'granted' | 'denied' | 'unsupported'
export async function askPermission() {
  if (!canNotify()) return 'unsupported';
  const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (p === 'granted') swReady();
  return p === 'granted' ? 'granted' : 'denied';
}
export async function showAlarm(kinds, label, day) {
  if (!canNotify() || Notification.permission !== 'granted') return false;
  const title = '오늘 배출일이에요', opts = { body: `${label} · ${kinds.map((k) => k.short).join('·')}`, tag: `aw-alarm-${day}` }; // 같은 날 여러 창이어도 하나로 합친다
  const reg = await swReady();
  if (reg) { await reg.showNotification(title, opts); return true; }
  try { new Notification(title, opts); return true; } catch { return false; }
}

// 홈·설정 화면에서 한 번 부른다. 30초마다 확인하고 같은 날은 한 번만 알린다
export function startAlarm({ storage = localStorage, show = showAlarm, every = 30000 } = {}) {
  let last = '';
  const tick = () => {
    const now = new Date(), r = readRegion(storage.getItem(REGION_KEY));
    const kinds = isDue(readAlarm(storage), r.state === 'ok' ? r.zone : null, now), day = now.toDateString();
    if (kinds && last !== day) { last = day; show(kinds, r.label, day); }
  };
  tick();
  return setInterval(tick, every);
}
