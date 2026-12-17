// [G3] 수거통과 배출 방법: 품목이나 부품을 골라 버릴 곳(수거통)을 먼저 보고, 분리 순서와 주의점을 본다.
// 규칙은 bin-guide.js, 품목은 examples.js. ?i=품목번호&part=부품id 로 바로 열 수 있다.
import { EXAMPLES } from './examples.js';
import { binGuide } from './bin-guide.js';
import { openItem, itemUrl, openedNote } from './handoff.js';
import { paintSprites, sayHTML, tagHTML, binSvg, tagColors } from '../../js/sprites.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let index = 0, partId = null;

function render() {
  const item = EXAMPLES[index];
  const g = binGuide(item, partId);
  partId = g.part?.id ?? null;
  history.replaceState(null, '', itemUrl(index, { part: partId, fromHome: opened.fromHome }));

  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === index)));
  $('parts').innerHTML = [`<button class="chipbtn" type="button" data-part="" aria-pressed="${!partId}">품목 전체</button>`,
    ...item.parts.map((p) => `<button class="chipbtn" type="button" data-part="${esc(p.id)}" aria-pressed="${p.id === partId}">${esc(p.name)}</button>`)].join('');

  // 1) 수거통 먼저: 그 통에 들어가는 부품 이름과 함께
  $('bins').innerHTML = g.bins.map((cat, i) => {
    const { bg, fg } = tagColors(cat);
    const names = g.steps.filter((s) => s.category === cat).map((s) => s.name).join(' · ');
    return `<div class="bin-card pbox ${i === 0 ? 'main' : ''}">
      <span class="spr" aria-hidden="true">${binSvg(cat)}</span>
      <span class="bin-name" style="background:${bg};color:${fg}">${esc(cat)}</span>
      <span class="bin-what">${esc(names)}</span>
    </div>`;
  }).join('');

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
$('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { index = Number(b.dataset.i); partId = null; render(); } });
$('parts').addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (b) { partId = b.dataset.part || null; render(); } });

// 홈에서 판별·검색한 품목이 있으면 그 품목부터 (G3, PRD 6장)
const opened = openItem(new URLSearchParams(location.search), EXAMPLES);
index = opened.index;
partId = opened.part;
$('opened').innerHTML = openedNote(opened, EXAMPLES[index].item, esc);
$('opened').hidden = !$('opened').innerHTML;
render();
