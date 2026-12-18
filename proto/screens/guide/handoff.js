// 홈 → 가이드 품목 전달 (PRD 6장: 홈에서 고른 품목을 가이드에서 바로 보여 준다)
// 주소 형식: catalog.html?item=<품목 이름>&part=<부품 id>&from=home
//   item  홈의 판별·검색 결과 품목 이름 (사용자가 수정했다면 수정한 이름)
//   part  (선택) 처음부터 고를 부품
//   from  home이면 [홈으로 돌아가기]를 보여 준다
// i=<번호>는 가이드 안에서 품목을 바꿀 때 쓴다.
// 받침 있으면 a, 없으면 b
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
const norm = (s) => String(s ?? '').replace(/\s+/g, '');

export function openItem(params, items) {
  const name = params.get('item');
  const part = params.get('part') || null;
  const fromHome = params.get('from') === 'home';
  if (name !== null && name.trim()) {
    const index = items.findIndex((e) => norm(e.item) === norm(name));
    return { index: Math.max(0, index), part: index < 0 ? null : part, fromHome, missing: index < 0 ? name.trim() : null };
  }
  const i = Number(params.get('i'));
  const index = Number.isInteger(i) && i >= 0 && i < items.length ? i : 0;
  return { index, part, fromHome, missing: null };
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
