// [G4] 공식 규칙과 기준일: 기준 지역(설정의 기본 지역, 없으면 직접 고른 지역)의 규칙을 보여 준다.
// 데이터는 rules-data.js → seoul-data.js (서울 구청 안내), 보기·저장 규칙은 regions.js.
// 기본 지역과 알림은 설정(S1·S2) 화면의 값이라 여기서는 읽기만 한다.
import { REGIONS } from './rules-data.js';
import { zoneRules, findZone, createGuideRegion } from './regions.js';
import { paintSprites, binSvgKey } from './sprites.js';
import { weekGrid } from './schedule.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const g = createGuideRegion(localStorage, REGIONS);
const LABEL = { place: '배출 장소', days: '요일', time: '시간', exceptions: '예외' };
const dateKo = (d) => { const [y, m, day] = d.split('-').map(Number); return `${y}년 ${m}월 ${day}일`; };
const full = (f) => (f ? `${f.region.name} ${f.region.zones.length > 1 ? f.zone.name : ''}`.trim() : '');

// 화면에서 고른 지역(관리구역을 아직 안 골랐거나 자료가 없는 지역 포함)
let picked = findZone(REGIONS, g.base())?.region.id ?? '';

function regionOptions(sel, current) {
  sel.innerHTML = '<option value="">지역을 골라 주세요</option>' + REGIONS
    .map((r) => `<option value="${r.id}" ${r.id === current ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
}
function zoneOptions(wrap, sel, regionId, zoneId) {
  const r = REGIONS.find((x) => x.id === regionId);
  const zones = r?.zones ?? [];
  wrap.hidden = !r || r.zones.length < 2;
  sel.innerHTML = `<option value="">관리구역을 골라 주세요</option>` + zones.map((z) => `<option value="${z.id}" ${z.id === zoneId ? 'selected' : ''}>${esc(z.name)}</option>`).join('');
}
const UNKNOWN = '<span class="muted">구청 안내에서 확인하지 못했어요</span>';
function value(f, v) {
  if (v === null) return UNKNOWN;
  if (f === 'exceptions') return v.length ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<span class="muted">없음</span>';
  return esc(v);
}
const noData = (regionId) => { const r = REGIONS.find((x) => x.id === regionId); return r && !r.zones.length ? r : null; };

function render() {
  const home = findZone(REGIONS, g.home());
  const base = findZone(REGIONS, g.base());

  // 기준 지역: 설정의 기본 지역이 있으면 그것, 없으면 [우리 동네 선택] 안내와 직접 고르기 (PRD 5장)
  $('base-home').innerHTML = home
    ? `<p><b>${esc(full(home))}</b> <span class="caption">설정의 기본 지역</span></p><a class="linkbtn" href="../settings/">기본 지역 바꾸기 (설정)</a>`
    : `<p class="muted">기본 지역이 아직 없어요. 아래에서 지역을 골라 규칙을 먼저 볼 수 있어요.</p><a class="ok as-btn" href="../settings/">우리 동네 선택</a>`;
  $('base-pick').hidden = !!home;
  if (!home) {
    regionOptions($('base-region'), picked);
    zoneOptions($('base-zone-wrap'), $('base-zone'), picked, base?.zone.id);
  }

  // 자료 없는 지역: 이전 규칙을 지우고 다시 고르게 안내 (PRD 5장)
  const missing = !home && noData(picked);
  $('nodata').hidden = !missing;
  if (missing) $('nodata').innerHTML = `<b>${esc(missing.name)}</b>의 배출 요일은 아직 확인하지 못했어요.`
    + (missing.source?.url ? ` <a class="textlink" href="${esc(missing.source.url)}" target="_blank" rel="noopener">${esc(missing.name)}청 누리집에서 보기</a>` : ' 다른 지역을 골라 주세요.');
  const showBase = base && !missing;

  $('rules').innerHTML = !showBase ? '' : zoneRules(base.zone).map(({ kind, fields }) => `
    <section class="card pbox rule" aria-label="${esc(kind.name)}">
      <h3>${esc(kind.name)}${kind.note ? ` <span class="caption">${esc(kind.note)}</span>` : ''}</h3>
      <dl class="one">
        ${Object.entries(fields).map(([f, v]) => `<dt>${LABEL[f]}</dt><dd>${value(f, v)}</dd>`).join('')}
      </dl>
    </section>`).join('');

  // 주간 달력 (기준 지역)
  $('week-box').hidden = !showBase;
  if (showBase) $('week').innerHTML = weekHTML(weekGrid(base.zone, new Date()));

  const shown = showBase ? [base.region] : [];
  $('src-box').hidden = !shown.length;
  $('sources').innerHTML = shown.map((r) => `
    <dt>${esc(r.name)}</dt>
    <dd>${r.source.url ? `<a class="textlink" href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>` : esc(r.source.name)}<br>
      <span class="muted">${r.sample ? '시연용 예시 · ' : ''}확인일 ${r.asOf ? dateKo(r.asOf) : '없음'}</span></dd>`).join('');
}

// 종류 표시: 분류 색은 쓰레기통 그림에만 쓰고(디자인 가이드 2장), 달력 칸은 초록 점 하나로 같게 그린다
const KIND_BIN = { recycle: 'plastic', pet: 'pet', vinyl: 'vinyl', general: 'general', food: 'food' };
function weekHTML({ days, rows }) {
  return `<table class="week">
    <thead><tr><th scope="col"><span class="sr-only">배출 종류</span></th>
      ${days.map((d, i) => `<th scope="col" class="${i === 0 ? 'today' : ''}"><span class="wd">${d.label}</span><span class="dt">${d.date}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <th scope="row"><span class="kname"><span class="spr kbin" aria-hidden="true">${binSvgKey(KIND_BIN[r.kind])}</span>${esc(r.name)}</span>
        <span class="kfrom">${r.missing ? '안내 없음' : r.anytime ? '언제든' : `${esc(r.from)}~`}</span></th>
      ${r.cells.map((on, i) => `<td class="${i === 0 ? 'today' : ''}">${on ? `<span class="dot" aria-hidden="true"></span><span class="sr-only">${days[i].label} 내놓는 날</span>` : ''}</td>`).join('')}
    </tr>`).join('')}</tbody></table>`;
}

function pickRegion(regionId) {
  picked = regionId;
  const r = REGIONS.find((x) => x.id === regionId);
  g.setView(r && r.zones.length === 1 ? r.zones[0].id : null); // 관리구역이 하나면 바로 그 구역
  render();
}
$('base-region').addEventListener('change', (e) => pickRegion(e.target.value));
$('base-zone').addEventListener('change', (e) => { g.setView(e.target.value || null); render(); });
render();
