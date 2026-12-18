// [G3] 수거통과 배출 방법: 품목이나 부품을 골라 버릴 곳(수거통)을 먼저 보고, 분리 순서와 주의점을 본다.
// 규칙은 bin-guide.js, 품목은 examples.js. ?i=품목번호&part=부품id 로 바로 열 수 있다.
import { EXAMPLES } from './examples.js';
import { binGuide } from './bin-guide.js';
import { openItem, itemUrl, openedNote, quickGuide, quickCardHTML } from './handoff.js';
import { paintSprites, sayHTML, tagHTML, binSvg, tagColors } from './sprites.js';
import { REGIONS } from './rules-data.js';
import { findZone, createGuideRegion } from './regions.js';
import { binPlan } from './schedule.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let index = 0, partId = null;
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };

// 기준 지역: 설정의 기본 지역, 없으면 G4에서 직접 고른 지역 (읽기만 한다)
const where = findZone(REGIONS, createGuideRegion(localStorage, REGIONS).base());
const regionName = (f) => `${f.region.name}${f.region.zones.length > 1 ? ` ${f.zone.name}` : ''}`; // 구 전체가 같으면 구 이름만
const whenText = (p) => p.anytime ? '지금 바로'
  : `${p.offset === 0 ? '오늘' : p.offset === 1 ? `내일(${p.day})` : `${p.day}요일`} ${p.from}부터`;

function todayLine(plan) {
  const known = plan.filter((p) => p.kind);
  if (!known.length) return '';
  const today = known.filter((p) => p.offset === 0);
  if (today.length === known.length) return '오늘 모두 내놓을 수 있어요.';
  if (!today.length) {
    const soon = known.reduce((a, b) => (b.offset < a.offset ? b : a));
    return `오늘은 내놓는 날이 아니에요. 가장 빠른 날은 ${whenText(soon)}예요.`;
  }
  const names = today.map((p) => p.category).join('·');
  return `오늘은 ${names}만 내놓을 수 있어요.`;
}

function render() {
  const item = EXAMPLES[index];
  const g = binGuide(item, partId);
  partId = g.part?.id ?? null;
  history.replaceState(null, '', itemUrl(index, { part: partId, fromHome: opened.fromHome }));

  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === index)));
  $('parts').innerHTML = [`<button class="chipbtn" type="button" data-part="" aria-pressed="${!partId}">품목 전체</button>`,
    ...item.parts.map((p) => `<button class="chipbtn" type="button" data-part="${esc(p.id)}" aria-pressed="${p.id === partId}">${esc(p.name)}</button>`)].join('');

  // 1) 결론 카드: 어디에 + 언제
  const subject = g.part ? g.part.name : item.item;
  $('answer-h').textContent = g.bins.length === 1
    ? `${subject}${josa(subject, '은', '는')} ${g.bins[0]}에 버려요`
    : `${subject}${josa(subject, '은', '는')} ${g.bins.length}곳에 나눠 버려요`;
  const plan = where ? binPlan(where.zone, g.bins, new Date()) : g.bins.map((category) => ({ category }));
  $('answer-today').textContent = where ? todayLine(plan) : '';
  $('answer-today').hidden = !where;
  $('answer-today').classList.toggle('wait', !!where && !plan.some((p) => p.kind && p.offset === 0));
  $('bins').innerHTML = plan.map((p) => {
    const { bg, fg } = tagColors(p.category);
    const names = g.steps.filter((s) => s.category === p.category).map((s) => s.name).join(' · ');
    const when = !where ? '' : p.kind
      ? `<span class="when ${p.offset === 0 ? 'now' : ''}">${esc(whenText(p))}</span>`
      : '<span class="when">요일 정보 없음</span>';
    return `<li class="answer-bin">
      <span class="spr" aria-hidden="true">${binSvg(p.category)}</span>
      <span class="answer-bin-txt">
        <span class="bin-name" style="background:${bg};color:${fg}">${esc(p.category)}</span>
        <span class="bin-what">${esc(names)}</span>
      </span>
      ${when}
    </li>`;
  }).join('');
  $('answer-region').innerHTML = where
    ? `<span>${esc(regionName(where))} 기준${where.region.sample ? ' <span class="demo-tag">시연용 예시</span>' : ''}</span><a class="linkbtn" href="rules.html">지역 규칙 보기</a>`
    : '<span>우리 동네를 고르면 언제 내놓을 수 있는지도 알려 줘요.</span><a class="linkbtn" href="rules.html">지역 고르기</a>';

  // 2) 분리 순서 (몸통은 마지막)
  $('steps').innerHTML = g.steps.map((s, i) => `
    <li>
      <span class="no" aria-hidden="true">${s.no}</span>
      <div>
        <p class="step-h">${esc(s.name)} ${tagHTML(s.category, esc)}</p>
        <p>${esc(s.howTo)}</p>
        ${!partId && i === g.steps.length - 1 && g.steps.length > 1 ? '<p class="note">몸통은 다른 부품을 다 뗀 뒤 마지막에 버려요.</p>' : ''}
      </div>
    </li>`).join('');

  // 3) 주의점: 분류마다, 그 통 친구가 한마디
  $('cautions').innerHTML = g.cautions.map((c) => `
    <div class="caution">
      ${tagHTML(c.category, esc)}
      <ul>${c.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    </div>`).join('')
    + (partId && g.part.quip ? sayHTML(g.part.category, g.part.quip, esc) : '');

  $('to-practice').href = `practice.html${itemUrl(index, { fromHome: opened.fromHome })}`;
  $('to-book').href = `catalog.html${itemUrl(index, { fromHome: opened.fromHome })}`;
}

$('chips').innerHTML = EXAMPLES.map((e, i) => `<button class="chipbtn" type="button" data-i="${i}">${esc(e.item)}</button>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { index = Number(b.dataset.i); partId = null; showItem(); render(); } });
$('parts').addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (b) { partId = b.dataset.part || null; render(); } });

// 홈에서 판별·검색한 품목이 있으면 그 품목부터 (G3, PRD 6장)
const opened = openItem(new URLSearchParams(location.search), EXAMPLES);
index = opened.index;
partId = opened.part;
// 가이드에 없는 품목: "없어요"로 끝내지 않고, 홈이 넘긴 수거통·버리는 법·주의점으로 간단 카드를 보여 준다.
// 품목 칩을 누르면 그 품목의 원래 화면으로 바뀐다.
const itemOnly = () => document.querySelectorAll('[data-item-only]');
function showItem() {
  itemOnly().forEach((el) => { el.hidden = false; });
  $('opened').innerHTML = opened.missing ? (opened.fromHome ? '<a class="linkbtn" href="../home/">홈으로 돌아가기</a>' : '') : openedNote(opened, EXAMPLES[index].item, esc);
  $('opened').classList.remove('quick-card');
  $('opened').hidden = !$('opened').innerHTML;
  $('chips-cap').firstChild.textContent = '품목 고르기 ';
}
if (opened.missing) {
  itemOnly().forEach((el) => { el.hidden = true; });
  $('opened').innerHTML = quickCardHTML(quickGuide(opened), opened, esc);
  $('opened').classList.add('quick-card');
  $('opened').hidden = false;
  $('chips-cap').firstChild.textContent = '가이드 품목 보기 ';
  paintSprites($('opened'));
} else {
  $('opened').innerHTML = openedNote(opened, EXAMPLES[index].item, esc);
  $('opened').hidden = !$('opened').innerHTML;
  render();
}
