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
