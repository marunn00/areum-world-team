// [G2] 3D 포장 분리 연습 규칙 (연습 결과는 어디에도 저장하지 않는다: 실제 배출 횟수와 무관): 부품을 골라 맞는 수거함에 넣는다. 몸통은 맨 마지막.
// 화면과 분리된 순수 로직이라 node 테스트로 확인한다.
export function createPractice(parts) {
  const done = new Set();
  let mistakes = 0;
  const body = parts.find((p) => p.role === 'body');
  const left = () => parts.filter((p) => !done.has(p.id));
  const othersLeft = () => left().filter((p) => p !== body);
  const order = () => [...othersLeft(), ...left().filter((p) => p === body)];

  return {
    drop(id, category) {
      const part = parts.find((p) => p.id === id);
      if (!part) return { ok: false, reason: 'unknown' };
      if (done.has(id)) return { ok: false, reason: 'already' };
      if (part === body && othersLeft().length) return { ok: false, reason: 'body-last', left: othersLeft().map((p) => p.id) };
      if (part.category !== category) { mistakes++; return { ok: false, reason: 'wrong-bin', answer: part.category }; }
      done.add(id);
      return { ok: true };
    },
    // 지금 할 동작(next)과 그다음 단계(upcoming). 몸통은 맨 마지막
    next: () => order()[0] ?? null,
    upcoming: () => order()[1] ?? null,
    isDone: (id) => done.has(id),
    progress: () => ({ done: done.size, total: parts.length }),
    finished: () => done.size === parts.length,
    mistakes: () => mistakes,
  };
}

// 분류 순서 (lib/analysis.js의 CATEGORIES와 같다. 브라우저에서는 lib를 못 불러와 여기 둔다)
const ORDER = ['플라스틱', '비닐류', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼', '일반쓰레기', '음식물'];
// 자취방에서 자주 헷갈리는 통부터 보기로 더한다
const DISTRACTORS = ['일반쓰레기', '플라스틱', '비닐류', '종이', '캔류', '유리병', '종이팩'];

export function binChoices(parts, n = 4) {
  const set = new Set(parts.map((p) => p.category));
  for (const c of DISTRACTORS) { if (set.size >= n) break; set.add(c); }
  return [...set].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
}

// ── 단계 칩: [1단계 뚜껑] [2단계 라벨] [3단계 몸통] ──
// 처음 순서(몸통 맨 끝)는 고정하고, 상태만 바꾼다. picked가 있으면 그 부품이 '지금'.
export function stepList(parts, game, picked = null) {
  const body = parts.find((p) => p.role === 'body');
  const order = [...parts.filter((p) => p !== body), ...(body ? [body] : [])];
  const nowId = picked && !game.isDone(picked) ? picked : game.next()?.id;
  const nextId = order.find((p) => !game.isDone(p.id) && p.id !== nowId)?.id;
  return order.map((p) => ({
    id: p.id, name: p.name, isBody: p === body,
    state: game.isDone(p.id) ? 'done' : p.id === nowId ? 'now' : p.id === nextId ? 'next' : 'todo',
  }));
}

// ── 틀렸을 때 이유 한 줄 ──
const jong = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
const ida = (w) => (jong(w) ? '이에요' : '예요');
// 재질만 보면 헷갈리는 부품: "정답 분류|재질" → 이유
const WHY = {
  '일반쓰레기|PP': '너무 작아서 선별 기계에서 걸러지지 않아요.',
  '일반쓰레기|감열지': '영수증·송장 같은 감열지는 재활용이 안 돼요.',
  '일반쓰레기|OPP': '비닐 테이프는 종이 재활용을 방해해서 따로 버려요.',
  '일반쓰레기|종이·알루미늄': '종이와 알루미늄이 붙어 있어서 나눌 수 없어요.',
  '유리병|종이': '병에 붙은 종이 라벨은 병과 함께 버려도 돼요.',
  '고철|알루미늄·철': '쇠로 된 병뚜껑은 고철로 모아요.',
  '종이팩|종이팩 (PE 코팅)': '우유팩은 일반 종이와 따로 모아야 화장지로 다시 태어나요.',
  '비닐류|OTHER (복합재질)': '여러 재질이 섞인 포장재도 비닐류로 모아요.',
};

// 받침이 있고 ㄹ이 아니면 '으로'
const ro = (w) => { const c = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return jong(w) && c !== 8 ? '으로' : '로'; };
// 문장에 넣을 때 읽기 쉬운 재질 이름
const SAY = { 'PET 투명': '투명 PET', '종이 (PE 코팅)': '코팅된 종이', 'PE·PET 복합': '여러 겹 필름' };

export function wrongReason(part, chosen) {
  const head = `${chosen}${jong(chosen) ? '이' : '가'} 아니라 ${part.category}${ida(part.category)}.`;
  const why = WHY[`${part.category}|${part.material}`]
    ?? `${part.name}${jong(part.name) ? '은' : '는'} ${SAY[part.material] ?? part.material}${jong(SAY[part.material] ?? part.material) ? '이라서' : '라서'} ${part.category}${ro(part.category)} 모아요.`;
  return `${head} ${why}`;
}
