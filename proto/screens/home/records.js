// 판별 건(session)과 배출 기록.
// 기록은 [배출 완료]를 눌렀을 때만 만든다. 마을(T2)과 배출도감(T3)이 같은 기록을 읽는다.
//   aw.records = [{ id, at: ISO 시각, items: [{ name, material, cat, spr }] }]  최근 기록이 앞
export const RECORDS_KEY = 'aw.records';

export function createRecords(store) {
  const read = () => {
    try { const v = JSON.parse(store.getItem(RECORDS_KEY)); return Array.isArray(v) ? v : []; } catch { return []; }
  };
  const write = (list) => store.setItem(RECORDS_KEY, JSON.stringify(list));
  return {
    list: read,
    has: (id) => read().some((r) => r.id === id),
    // 같은 건을 여러 번 눌러도 한 번만 남는다. 새로 남겼으면 true
    complete(session, items, now = new Date()) {
      const list = read();
      if (list.some((r) => r.id === session.id)) return false;
      const picked = session.found.map(({ key }) => { const { name, material, cat, bin, spr } = items[key]; return { name, material, cat, bin, spr: spr ?? null }; });
      write([{ id: session.id, at: now.toISOString(), items: picked }, ...list]);
      return true;
    },
    undo(id) { write(read().filter((r) => r.id !== id)); },
  };
}

export const newSession = (kind, found, id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`) => ({ id, kind, index: Math.max(0, found.findIndex((f) => f.sure === false)), found: found.map((f) => ({ ...f, before: null })) });

// [H4] 확실하지 않은 물건은 굿을 누르거나 다른 품목으로 고치면 확인이 끝난다
export const needsCheck = (f) => f.sure === false && !f.checked && !f.before;
export const confirmItem = (session, index) => ({ ...session, found: session.found.map((f, i) => (i === index ? { ...f, checked: true, good: true } : f)) });

// 굿을 누른 물건. 다시 누르면 취소된다
export const rateGood = (session, index) => ({ ...session, found: session.found.map((f, i) => (i === index ? { ...f, good: !f.good } : f)) });

// [H5] 고른 번호 하나만 바꾼다. 나머지 품목은 그대로 둔다
export function correct(session, index, key) {
  return { ...session, found: session.found.map((f, i) => (i === index && f.key !== key ? { ...f, key, before: f.key, good: false } : f)) };
}
export function undoCorrect(session, index) {
  return { ...session, found: session.found.map((f, i) => (i === index && f.before ? { ...f, key: f.before, before: null } : f)) };
}

export const recordTitle = (r) => (r.items.length > 1 ? `${r.items[0].name} 외 ${r.items.length - 1}개` : r.items[0].name);
export function recordDate(r) {
  const d = new Date(r.at);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} (${'일월화수목금토'[d.getDay()]})`;
}
