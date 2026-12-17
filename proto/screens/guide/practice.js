// [G2] 3D 포장 분리 연습: 부품을 골라 맞는 수거함에 넣는다. 몸통은 맨 마지막.
// 규칙은 practice-logic.js, 3D는 scene-mesh.js, 품목은 examples.js.
import { createMeshViewer } from './scene-mesh.js';
import { EXAMPLES } from './examples.js';
import { createPractice, binChoices } from './practice-logic.js';
import { paintSprites, sayHTML, tagHTML } from '../../js/sprites.js';
import { openItem, itemUrl, openedNote } from './handoff.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 받침 있으면 a, 없으면 b (은/는, 을/를, 으로/로)
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
const ro = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 && c % 28 !== 8 ? '으로' : '로'; };

const viewers = {};
let style = ['real', 'toon'].includes(localStorage.getItem('style3d')) ? localStorage.getItem('style3d') : 'real';
let viewer = null, index = 0, current = null, game = null, picked = null, bins = [];

function getViewer(s) {
  if (!viewers[s]) {
    const canvas = document.createElement('canvas');
    canvas.className = 'viewer-canvas';
    canvas.setAttribute('aria-label', '3D 모델. 부품을 누르고 넣을 수거함을 누르세요.');
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    $('stage').append(canvas, overlay);
    const v = createMeshViewer(canvas, overlay, s);
    v.onSelect((id) => { picked = id; render(); });
    v.onBinTap((cat) => drop(cat));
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
  start(index);
}

function start(i) {
  index = i;
  current = EXAMPLES[i];
  game = createPractice(current.parts);
  bins = binChoices(current.parts);
  picked = null;
  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
  $('to-book').href = `catalog.html${itemUrl(i, { fromHome: opened.fromHome })}`;
  history.replaceState(null, '', itemUrl(i, { fromHome: opened.fromHome }));
  viewer.show({ recognized: true, tip: '', ...current }, { bins, bubbles: false });
  $('bins').innerHTML = bins.map((c) => `<button class="chipbtn bin" type="button" data-cat="${esc(c)}">${tagHTML(c, esc)}</button>`).join('');
  $('feedback').innerHTML = `<p>${esc(current.summary)}</p>`;
  render();
}

function render() {
  const { done, total } = game.progress();
  $('count').textContent = `${done}/${total}`;
  $('bar').style.width = `${(done / total) * 100}%`;
  $('miss').textContent = `다시 고른 횟수 ${game.mistakes()}`;
  const part = current.parts.find((p) => p.id === picked);
  const next = game.next();
  $('step').textContent = game.finished() ? '다 분리했어요!'
    : part ? `${part.name}${josa(part.name, '을', '를')} 어느 통에 넣을까요?`
    : next.role === 'body' ? `이제 ${next.name}${josa(next.name, '을', '를')} 버릴 차례예요. ${next.name}${josa(next.name, '을', '를')} 눌러 고르세요.`
    : `${next.name}부터 떼 볼까요? 부품을 눌러 고르세요.`;
  // 지금 할 동작 다음 단계 (G2: 지금 할 동작과 다음 단계를 함께 안내)
  const after = part && part.id !== next?.id ? next : game.upcoming();
  const isBody = (p) => p?.role === 'body';
  $('next-step').innerHTML = game.finished() ? ''
    : after ? `<span class="lv">다음</span> ${esc(after.name)} ${isBody(after) ? '버리기 (마지막 단계)' : '떼기'}`
    : '<span class="lv">다음</span> 없음. 이번이 마지막 단계예요.';
  $('parts').innerHTML = current.parts.map((p) => `
    <li><button class="check ${game.isDone(p.id) ? 'done' : ''}" type="button" data-id="${esc(p.id)}" aria-pressed="${p.id === picked}" ${game.isDone(p.id) ? 'disabled' : ''}>
      <span class="box" aria-hidden="true">${game.isDone(p.id) ? '✓' : ''}</span>
      <span class="name">${esc(p.name)}</span>
      ${game.isDone(p.id) ? tagHTML(p.category, esc) : '<span class="caption">?</span>'}
    </button></li>`).join('');
  document.querySelectorAll('#bins button').forEach((b) => { b.disabled = !part; });
  $('end').hidden = !game.finished();
}

function feedback(html) { $('feedback').innerHTML = html; }

async function drop(cat) {
  const part = current.parts.find((p) => p.id === picked);
  if (!part) { feedback('<p>먼저 뗄 부품을 눌러 고르세요.</p>'); return; }
  const r = game.drop(part.id, cat);
  if (r.reason === 'body-last') {
    const names = r.left.map((id) => current.parts.find((p) => p.id === id).name).join(', ');
    feedback(`<p><b>${esc(part.name)}${josa(part.name, '은', '는')} 마지막이에요.</b> 먼저 ${esc(names)}부터 떼요.</p>`);
    viewer.shake(part.id);
    return;
  }
  if (!r.ok) { // 틀린 통: 그 통 친구가 알려 주고, 화면 글자로도 정답을 보여 준다
    viewer.shake(part.id);
    feedback(`${sayHTML(cat, `${part.name}${josa(part.name, '은', '는')} 내 담당이 아니야. ${r.answer} 통으로 가 줘!`, esc)}
      <p><b>${esc(part.name)}${josa(part.name, '은', '는')} ${esc(r.answer)}${ro(r.answer)} 버리면 돼요.</b> ${esc(part.howTo)}</p>`);
    render();
    return;
  }
  picked = null;
  feedback(`${part.quip ? sayHTML(cat, part.quip, esc) : ''}<p><b>맞아요!</b> ${esc(part.name)} → ${esc(cat)}. ${esc(part.howTo)}</p>`);
  render();
  await viewer.separate(part.id);
  if (game.finished()) {
    const m = game.mistakes();
    feedback(`<p><b>${esc(current.item)} 분리 끝!</b> ${m ? `다시 고른 게 ${m}번 있었어요. 한 번 더 해 보면 금방 익숙해져요.` : '한 번도 안 틀렸어요.'}</p>
      <p class="muted">연습이라 실제 배출 횟수에는 들어가지 않아요.</p>`);
  }
}

$('chips').innerHTML = EXAMPLES.map((e, i) => `<button class="chipbtn" type="button" data-i="${i}">${esc(e.item)}</button>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) start(Number(b.dataset.i)); });
document.querySelector('.style-switch').addEventListener('click', (e) => { const b = e.target.closest('[data-style]'); if (b) useStyle(b.dataset.style); });
$('parts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b && !game.isDone(b.dataset.id)) viewer.select(b.dataset.id === picked ? null : b.dataset.id);
});
$('bins').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) drop(b.dataset.cat); });
$('again').addEventListener('click', () => start(index));
$('next').addEventListener('click', () => start((index + 1) % EXAMPLES.length));

const opened = openItem(new URLSearchParams(location.search), EXAMPLES);
index = opened.index;
$('opened').innerHTML = openedNote(opened, EXAMPLES[index].item, esc);
$('opened').hidden = !$('opened').innerHTML;
useStyle(style);
