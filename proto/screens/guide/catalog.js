// [G1] 품목별 입체 도감: 품목을 골라 3D를 돌려 보고 부품의 이름·재질·분류를 본다. 분리 연습은 G2(practice.html).
// 직접 들어오면 촬영 없이 EXAMPLES를 둘러본다. 홈에서 판별 품목을 받아 여는 경로는 미구현(이 폴더의 README.md). 버리는 순서·주의점은 G3(disposal.html).
import { createMeshViewer } from './scene-mesh.js';
import { EXAMPLES } from './examples.js';
import { paintSprites, sayHTML, tagHTML } from '../../js/sprites.js';
import { openItem, itemUrl, openedNote } from './handoff.js';

paintSprites();

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const badge = (cat) => tagHTML(cat, esc);

const viewers = {};
let style = localStorage.getItem('style3d') || 'real';
let viewer = null;
let current = null;
let selectedId = null;

function getViewer(s) {
  if (!viewers[s]) {
    const canvas = document.createElement('canvas');
    canvas.className = 'viewer-canvas';
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    $('stage').append(canvas, overlay);
    const v = createMeshViewer(canvas, overlay, s);
    v.onSelect((id) => { selectedId = id; render(); });
    viewers[s] = { v, canvas, overlay };
  }
  return viewers[s];
}

function useStyle(s) {
  style = s;
  localStorage.setItem('style3d', s);
  document.querySelectorAll('[data-style]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === s)));
  for (const [k, x] of Object.entries(viewers)) { x.canvas.hidden = x.overlay.hidden = k !== s; x.v.setActive(k === s); }
  const x = getViewer(s);
  x.canvas.hidden = x.overlay.hidden = false;
  x.v.setActive(true);
  viewer = x.v;
  show(current);
}

function show(ex) {
  current = ex;
  const i = EXAMPLES.indexOf(ex);
  $('to-practice').href = `practice.html${itemUrl(i, { fromHome: opened.fromHome })}`;
  history.replaceState(null, '', itemUrl(i, { fromHome: opened.fromHome }));
  selectedId = null;
  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === ex.item)));
  $('summary').textContent = ex.summary;
  viewer.show({ recognized: true, tip: '', ...ex });
  render();
}

function render() {
  $('parts').innerHTML = current.parts.map((p) => `
    <li><button type="button" data-id="${esc(p.id)}" aria-pressed="${p.id === selectedId}" class="check ${viewer.isSeparated(p.id) ? 'gone' : ''}">
      <span class="name">${esc(p.name)}</span>${badge(p.category)}
    </button></li>`).join('');
  const p = current.parts.find((x) => x.id === selectedId);
  $('info').innerHTML = p
    ? `<h3>${esc(p.name)} ${badge(p.category)}</h3>
       ${p.quip ? sayHTML(p.category, p.quip, esc) : ''}
       <dl><dt>재질</dt><dd>${esc(p.material)}</dd><dt>분류</dt><dd>${esc(p.category)}</dd><dt>버리는 법</dt><dd>${esc(p.howTo)}</dd></dl>
       <a class="linkbtn" href="disposal.html${itemUrl(EXAMPLES.indexOf(current), { part: p.id, fromHome: opened.fromHome })}">버리는 순서·주의점 보기</a>`
    : '<p>3D나 목록에서 부품을 눌러 보세요. 드래그하면 돌아가요.</p>';
}

$('chips').innerHTML = EXAMPLES.map((e, i) => `<button class="chipbtn" type="button" data-i="${i}">${esc(e.item)}</button>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) show(EXAMPLES[b.dataset.i]); });
document.querySelector('.style-switch').addEventListener('click', (e) => { const b = e.target.closest('[data-style]'); if (b) useStyle(b.dataset.style); });
$('parts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b && !viewer.isSeparated(b.dataset.id)) viewer.select(b.dataset.id === selectedId ? null : b.dataset.id);
});

// 홈에서 들어오면 판별한 품목(과 부품)부터, 직접 들어오면 첫 품목부터 (G1)
const opened = openItem(new URLSearchParams(location.search), EXAMPLES);
current = EXAMPLES[opened.index];
$('opened').innerHTML = openedNote(opened, current.item, esc);
$('opened').hidden = !$('opened').innerHTML;
useStyle(['real', 'toon'].includes(style) ? style : 'real'); // 예전에 고른 '도트'는 실사로
if (opened.part && current.parts.some((p) => p.id === opened.part)) viewer.select(opened.part);
