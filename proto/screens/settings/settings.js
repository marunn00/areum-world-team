// [AW-04 설정] 내 정보(이름) · S1 우리 동네 선택 · S2 배출 알림. 디자인과 자료는 홈 것을 그대로 쓴다 (README 참고)
import { icon, logo } from '../home/sprites.js';
import { REGIONS, REGION_KEY, readRegion, searchZones } from '../home/schedule.js';
import { readProfile, writeProfile, avatarSvg, dots, NAME_MAX } from './profile.js';
import { readAlarm, writeAlarm, askPermission, startAlarm } from './alarm.js';

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app'), sheetEl = $('#sheet'), toastEl = $('#toast'), liveEl = $('#live');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const region = () => readRegion(localStorage.getItem(REGION_KEY));
// 연필 (홈 아이콘과 같은 도트 격자, 글자색을 따라간다)
const PEN = ['......oo..', '.....o..o.', '....oooo..', '...o..o...', '..o..o....', '.o..o.....', 'o..o......', 'ooo.......'];
const pen = () => `<span class="ico ico-pen">${dots(PEN, { o: 'currentColor' })}</span>`;

let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  toastEl.textContent = text; toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}
const say = (text) => { liveEl.textContent = text; };

function draw(focus) {
  const { name } = readProfile(), r = region(), a = readAlarm();
  app.innerHTML = `<header class="top home"><span class="logo spr" aria-hidden="true">${logo()}</span><h1 tabindex="-1">설정</h1></header>
<main>
  <section class="pbox me" aria-label="내 정보"><span class="av">${avatarSvg()}</span><p class="name"><b>${esc(name)}</b><button class="iconbtn" data-act="name" aria-label="이름 수정">${pen()}</button></p></section>
  <section class="pbox rows" aria-label="동네와 알림">
    <button class="row" data-act="region">${icon('pin')}우리 동네<span class="val">${r.state === 'ok' ? esc(r.label) : '동네 선택'}</span>${icon('next')}</button>
    <div class="row">${icon('clock')}<span id="al">배출 알림</span><button class="sw" role="switch" aria-checked="${a.on}" aria-labelledby="al" data-act="alarm"></button></div>
    ${a.on ? `<label class="row"><span class="pad"></span>알림 시각<input type="time" id="at" value="${a.time}" required></label>` : ''}
  </section>
</main>
<nav aria-label="메뉴"><a href="../home/">${icon('cam')}홈</a><a href="../guide/">${icon('book')}가이드</a><a href="../town/dist/">${icon('house')}우리 동네</a><span aria-current="page">${icon('gear')}설정</span></nav>`;
  if (focus) $(focus)?.focus();
}

/* ---------- 창 (홈과 같은 시트) ---------- */
let opener = null;
function openSheet(title, body) {
  if (sheetEl.hidden) opener = document.activeElement?.dataset.act;
  sheetEl.innerHTML = `<div class="scrim" data-act="sheet-close"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="st"><div class="h"><h2 id="st" tabindex="-1">${title}</h2><button class="iconbtn" data-act="sheet-close" aria-label="닫기">${icon('close')}</button></div>${body}</section></div>`;
  sheetEl.hidden = false; app.inert = true; document.body.style.overflow = 'hidden';
  $('#st').focus();
}
function closeSheet(refocus = true) {
  if (sheetEl.hidden) return;
  sheetEl.hidden = true; sheetEl.innerHTML = ''; app.inert = false; document.body.style.overflow = '';
  if (refocus && opener) $(`[data-act="${opener}"]`)?.focus();
}

/* ---------- 이름 ---------- */
function nameSheet() {
  openSheet('이름 수정', `<form id="nf"><label class="field"><span class="sr-only">이름</span><input id="nm" name="name" maxlength="${NAME_MAX}" autocomplete="nickname" enterkeyhint="done" value="${esc(readProfile().name)}" required></label><button class="btn-big" type="submit">저장</button></form>`);
  const input = $('#nm'); input.focus(); input.select();
}
function saveName(e) {
  e.preventDefault();
  if (!writeProfile(localStorage, $('#nm').value)) { toast('이름을 적어 주세요'); $('#nm').focus(); return; }
  closeSheet(false); draw('[data-act="name"]'); say(`이름을 ${readProfile().name}(으)로 바꿨어요`);
}

/* ---------- 우리 동네 (S1) ---------- */
let alarmAfterRegion = false; // 동네 없이 알림을 켜려 했으면 동네를 고른 뒤 이어서 켠다
const guHTML = () => `<div class="gus">${REGIONS.map((g) => `<button class="btn" data-gu="${g.id}">${g.name}</button>`).join('')}</div>`;
const zoneRows = (list) => `<ul class="list">${list.map(({ gu, zone, full }) => `<li><button data-zone="${esc(zone.id)}"><b>${full ? `${gu.name} ` : ''}${zone.name}</b>${icon('next')}</button></li>`).join('')}</ul>`;
function regionSheet() {
  openSheet('우리 동네 선택', `<label class="field">${icon('search')}<span class="sr-only">동 이름</span><input id="rq" name="region" type="search" autocomplete="off" enterkeyhint="search" placeholder="동 이름으로 찾기 (예: 장안1동)"></label><div id="rlist">${guHTML()}</div>`);
}
function pickGu(id) {
  const gu = REGIONS.find((g) => g.id === id);
  if (gu.zones.length === 1) { pickZone(gu.zones[0].id); return; }
  $('#rlist').innerHTML = `<button class="link back-gu" data-act="gus">${icon('back')}${gu.name}</button>${zoneRows(gu.zones.map((zone) => ({ gu, zone })))}`;
  $('.sheet').scrollTo(0, 0);
  $('#rlist [data-zone]').focus({ preventScroll: true });
}
function findRegion(q) {
  const list = searchZones(q);
  $('#rlist').innerHTML = !q.trim() ? guHTML() : list.length ? zoneRows(list.slice(0, 30).map((x) => ({ ...x, full: true }))) : '<p class="empty">찾는 동네가 없어요. 구를 골라 주세요.</p>' + guHTML();
  say(!q.trim() ? '' : list.length ? `동네 ${list.length}곳` : '찾는 동네가 없어요.');
}
function pickZone(id) {
  localStorage.setItem(REGION_KEY, id);
  closeSheet(false); draw('[data-act="region"]');
  toast(`우리 동네: ${region().label}`);
  if (alarmAfterRegion) { alarmAfterRegion = false; toggleAlarm(); }
}

/* ---------- 배출 알림 (S2) ---------- */
async function toggleAlarm() {
  const a = readAlarm();
  if (a.on) { writeAlarm(localStorage, { ...a, on: false }); draw('[data-act="alarm"]'); return; }
  if (region().state !== 'ok') { alarmAfterRegion = true; toast('동네를 먼저 골라 주세요'); regionSheet(); return; }
  const p = await askPermission();
  if (p !== 'granted') { toast(p === 'unsupported' ? '이 브라우저는 알림을 못 보내요' : '브라우저에서 알림이 막혀 있어요'); return; }
  writeAlarm(localStorage, { ...a, on: true }); draw('[data-act="alarm"]');
}
function saveTime(input) {
  if (!input.value) return; // 지운 채로 두면 이전 시각을 그대로 둔다
  writeAlarm(localStorage, { on: true, time: input.value });
}

/* ---------- 이벤트 ---------- */
const ACTS = { name: nameSheet, region: regionSheet, alarm: toggleAlarm, gus: () => findRegion(''), 'sheet-close': () => closeSheet() };
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act], [data-gu], [data-zone]');
  if (!el) return;
  if (el.dataset.gu) return pickGu(el.dataset.gu);
  if (el.dataset.zone) return pickZone(el.dataset.zone);
  if (el.classList.contains('scrim') && e.target !== el) return; // 창 안을 눌렀을 때는 닫지 않는다
  if (el.dataset.act === 'sheet-close') alarmAfterRegion = false;
  ACTS[el.dataset.act]?.();
});
document.addEventListener('submit', (e) => { if (e.target.id === 'nf') saveName(e); });
document.addEventListener('input', (e) => { if (e.target.id === 'rq') findRegion(e.target.value); });
document.addEventListener('change', (e) => { if (e.target.id === 'at') saveTime(e.target); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { alarmAfterRegion = false; closeSheet(); } });
// 다른 창(홈)에서 동네를 바꾸면 따라 바꾼다
addEventListener('storage', (e) => { if ([REGION_KEY, 'aw.profile', 'aw.alarm'].includes(e.key) && sheetEl.hidden) draw(); });

draw();
startAlarm();
