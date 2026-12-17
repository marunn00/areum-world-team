// [G4] 공식 규칙과 기준일: 기준 지역(설정의 기본 지역, 없으면 직접 고른 지역)의 규칙을 보고 다른 지역과 비교한다.
// 데이터는 rules-data.js (지금은 시연용 예시), 비교·저장 규칙은 regions.js.
// 기본 지역과 알림은 설정(S1·S2) 화면의 값이라 여기서는 읽기만 한다.
import { REGIONS } from './rules-data.js';
import { compareZones, findZone, createGuideRegion } from './regions.js';
import { paintSprites } from '../../js/sprites.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const g = createGuideRegion(localStorage, REGIONS);
const LABEL = { place: '배출 장소', days: '요일', time: '시간', exceptions: '예외' };
const dateKo = (d) => { const [y, m, day] = d.split('-').map(Number); return `${y}년 ${m}월 ${day}일`; };
const full = (f) => (f ? `${f.region.name} ${f.region.zones.length > 1 ? f.zone.name : ''}`.trim() : '');

// 화면에서 고른 지역(관리구역을 아직 안 골랐거나 자료가 없는 지역 포함)
const picked = { base: findZone(REGIONS, g.base())?.region.id ?? '', cmp: findZone(REGIONS, g.compare())?.region.id ?? '' };

function regionOptions(sel, current, { none, exclude } = {}) {
  sel.innerHTML = `<option value="">${none}</option>` + REGIONS.filter((r) => r.id !== exclude || r.zones.length > 1)
    .map((r) => `<option value="${r.id}" ${r.id === current ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
}
function zoneOptions(wrap, sel, regionId, zoneId, skip) {
  const r = REGIONS.find((x) => x.id === regionId);
  const zones = (r?.zones ?? []).filter((z) => z.id !== skip);
  wrap.hidden = !r || r.zones.length < 2;
  sel.innerHTML = `<option value="">관리구역을 골라 주세요</option>` + zones.map((z) => `<option value="${z.id}" ${z.id === zoneId ? 'selected' : ''}>${esc(z.name)}</option>`).join('');
}
function value(f, v) {
  if (v === undefined) return '';
  if (f === 'exceptions') return v.length ? `<ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<span class="muted">없음</span>';
  return esc(v);
}
const noData = (regionId) => { const r = REGIONS.find((x) => x.id === regionId); return r && !r.zones.length ? r : null; };

function render() {
  const home = findZone(REGIONS, g.home());
  const base = findZone(REGIONS, g.base());
  const cmp = findZone(REGIONS, g.compare());

  // 기준 지역: 설정의 기본 지역이 있으면 그것, 없으면 [우리 동네 선택] 안내와 직접 고르기 (PRD 5장)
  $('base-home').innerHTML = home
    ? `<p><b>${esc(full(home))}</b> <span class="caption">설정의 기본 지역</span></p><a class="linkbtn" href="../settings/">기본 지역 바꾸기 (설정)</a>`
    : `<p class="muted">기본 지역이 아직 없어요. 아래에서 지역을 골라 규칙을 먼저 볼 수 있어요.</p><a class="ok as-btn" href="../settings/">우리 동네 선택</a>`;
  $('base-pick').hidden = !!home;
  if (!home) {
    regionOptions($('base-region'), picked.base, { none: '지역을 골라 주세요' });
    zoneOptions($('base-zone-wrap'), $('base-zone'), picked.base, base?.zone.id);
  }

  regionOptions($('cmp-region'), picked.cmp, { none: '비교 안 함', exclude: base?.region.id });
  zoneOptions($('cmp-zone-wrap'), $('cmp-zone'), picked.cmp, cmp?.zone.id, base?.zone.id);

  // 자료 없는 지역: 이전 규칙을 지우고 다시 고르게 안내 (PRD 5장)
  const missing = (!home && noData(picked.base)) || noData(picked.cmp);
  $('nodata').hidden = !missing;
  if (missing) $('nodata').innerHTML = `<b>${esc(missing.name)}</b>의 분리수거 정보를 확인할 수 없어요. 다른 지역을 골라 주세요.`;
  const showBase = base && !(!home && noData(picked.base));
  const showCmp = showBase && cmp && !noData(picked.cmp) ? cmp : null;

  $('rules').innerHTML = !showBase ? '' : compareZones(base.zone, showCmp?.zone).map(({ kind, fields }) => `
    <section class="card pbox rule" aria-label="${esc(kind.name)}">
      <h3>${esc(kind.name)}${kind.note ? ` <span class="caption">${esc(kind.note)}</span>` : ''}</h3>
      ${showCmp ? `<div class="cmp-head" aria-hidden="true"><span></span><span>${esc(full(base))}</span><span>${esc(full(showCmp))}</span></div>` : ''}
      <dl class="${showCmp ? 'cmp' : 'one'}">
        ${Object.entries(fields).map(([f, v]) => `
          <dt>${LABEL[f]}${v.differs ? ' <span class="diff">다름</span>' : ''}</dt>
          <dd class="${v.differs ? 'is-diff' : ''}">${showCmp ? `<span class="sr-only">${esc(full(base))}: </span>` : ''}${value(f, v.a)}</dd>
          ${showCmp ? `<dd class="${v.differs ? 'is-diff' : ''}"><span class="sr-only">${esc(full(showCmp))}: </span>${value(f, v.b)}</dd>` : ''}`).join('')}
      </dl>
    </section>`).join('');

  const shown = [showBase && base, showCmp].filter(Boolean).map((x) => x.region).filter((r, i, a) => a.indexOf(r) === i);
  $('src-box').hidden = !shown.length;
  $('sources').innerHTML = shown.map((r) => `
    <dt>${esc(r.name)}</dt>
    <dd>${r.source.url ? `<a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>` : esc(r.source.name)}<br>
      <span class="muted">자료 기준일 ${r.asOf ? dateKo(r.asOf) : '없음'}</span></dd>`).join('');
}

function pickRegion(which, regionId) {
  picked[which] = regionId;
  const r = REGIONS.find((x) => x.id === regionId);
  const only = r && r.zones.length === 1 ? r.zones[0].id : null; // 관리구역이 하나면 바로 그 구역
  if (which === 'base') g.setView(only); else g.setCompare(only);
  render();
}
$('base-region').addEventListener('change', (e) => pickRegion('base', e.target.value));
$('cmp-region').addEventListener('change', (e) => pickRegion('cmp', e.target.value));
$('base-zone').addEventListener('change', (e) => { g.setView(e.target.value || null); render(); });
$('cmp-zone').addEventListener('change', (e) => { g.setCompare(e.target.value || null); render(); });
render();
