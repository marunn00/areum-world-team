// 홈 → 가이드 품목 전달 (PRD 6장: 홈에서 고른 품목을 가이드에서 바로 보여 준다)
// 주소 형식: catalog.html?item=<품목 이름>&part=<부품 id>&from=home
//          disposal.html?item=<품목 이름>&bin=<수거통 이름>&how=<버리는 법>&from=home  (홈 → G3 바로)
//   item  홈의 판별·검색 결과 품목 이름 (사용자가 수정했다면 수정한 이름)
//   part  (선택) 처음부터 고를 부품
//   bin   (선택) 홈이 정한 수거통 이름. 가이드에 없는 품목은 이걸로 간단 카드를 보여 준다
//   how   (선택) 홈이 정한 버리는 법 한 줄
//   from  home이면 [홈으로 돌아가기]를 보여 준다
// i=<번호>는 가이드 안에서 품목을 바꿀 때 쓴다.
// 받침 있으면 a, 없으면 b
import { CAUTIONS } from './bin-guide.js';
import { tagHTML } from './sprites.js';

const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
const norm = (s) => String(s ?? '').replace(/\s+/g, '');
const text = (v) => (v !== null && String(v).trim() ? String(v).trim() : null);

export function openItem(params, items) {
  const name = params.get('item');
  const part = params.get('part') || null;
  const fromHome = params.get('from') === 'home';
  const bin = text(params.get('bin'));
  const how = text(params.get('how'));
  if (name !== null && name.trim()) {
    const index = items.findIndex((e) => norm(e.item) === norm(name));
    return { index: Math.max(0, index), part: index < 0 ? null : part, fromHome, missing: index < 0 ? name.trim() : null, bin, how };
  }
  const i = Number(params.get('i'));
  const index = Number.isInteger(i) && i >= 0 && i < items.length ? i : 0;
  return { index, part, fromHome, missing: null, bin, how };
}

// 가이드 안에서 품목을 바꿀 때 주소: 홈에서 왔다는 표시(from=home)는 유지한다
export function itemUrl(index, { part = null, fromHome = false } = {}) {
  const q = new URLSearchParams({ i: String(index) });
  if (part) q.set('part', part);
  if (fromHome) q.set('from', 'home');
  return `?${q}`;
}

// 화면 위 안내: 홈에서 온 품목, 도감에 없는 품목, 시연용 예시 표시 (텍스트만 만들어 돌려준다)
export function openedNote({ fromHome, missing }, itemName, esc) {
  const lines = [];
  if (missing) lines.push(`<p><b>‘${esc(missing)}’</b>${josa(missing, '은', '는')} 아직 가이드에 없어요. 비슷한 품목을 골라 보세요.</p>`);
  else if (fromHome) lines.push(`<p>홈에서 판별한 <b>${esc(itemName)}</b>${josa(itemName, '을', '를')} 열었어요.</p>`);
  if (fromHome) lines.push('<a class="linkbtn" href="../home/">홈으로 돌아가기</a>');
  return lines.join('');
}

// 홈의 수거통 이름 → 주의점(CAUTIONS) 분류. 없는 수거통은 null (주의점 없이)
const BIN_TO_CAUTION = {
  종이류: '종이', 종량제봉투: '일반쓰레기', 캔류: '캔류', 비닐류: '비닐류', 투명페트병: '플라스틱',
  플라스틱류: '플라스틱', 스티로폼: '스티로폼', 종이팩수거함: '종이팩', 유리병: '유리병',
};
export const cautionKey = (bin) => BIN_TO_CAUTION[norm(bin)] ?? null;

// 가이드에 없는 품목: 홈이 넘긴 이름·수거통·버리는 법으로 간단 카드를 만든다
export function quickGuide({ missing, bin = null, how = null }) {
  const category = cautionKey(bin);
  return { item: missing, bin, how, category, cautions: category ? CAUTIONS[category] ?? [] : [] };
}

export function quickCardHTML(g, { fromHome }, esc) {
  const rows = [
    g.bin ? `<dt>수거통</dt><dd>${g.category ? tagHTML(g.category, esc) + ' ' : ''}${esc(g.bin)}</dd>` : '',
    g.how ? `<dt>버리는 법</dt><dd>${esc(g.how)}</dd>` : '',
  ].join('');
  return `<h2 class="answer-h">${esc(g.item)}</h2>
    ${rows ? `<dl class="quick">${rows}</dl>` : ''}
    ${g.cautions.length ? `<h3 class="sec">주의할 점</h3><ul class="quick-cautions">${g.cautions.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <p class="caption">입체 모형과 분리 순서는 아래 가이드 품목에서 볼 수 있어요.</p>
    ${fromHome ? '<a class="linkbtn" href="../home/">홈으로 돌아가기</a>' : ''}`;
}
