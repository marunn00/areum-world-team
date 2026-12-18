// [H1·H4] 사진 판별 연결. 서버(server.py)가 Gemini에 물어보고 아래 형식으로 돌려준다. API 키는 서버에만 있다.
//   { items: [{ key, name, material, cat, confidence, box: [위, 왼쪽, 아래, 오른쪽] 0~1000, candidates: [key] }] }
import { ITEMS, CATS, addAiItem } from './items.js';

const API = '/api/home/detect';
export const SURE = 0.7; // 이보다 낮으면 '확인 필요'
export class NoServer extends Error {} // 판별 서버 없이 열었다 → 시연용 결과를 쓴다

const clamp = (n) => Math.min(100, Math.max(0, n));
function toBox(b) {
  if (!Array.isArray(b) || b.length !== 4 || !b.every(Number.isFinite)) return null;
  const [top, left, bottom, right] = b.map((n) => clamp(n / 10));
  return right - left > 1 && bottom - top > 1 ? [left, top, right - left, bottom - top] : null;
}
// 서버 답을 화면 형식으로 바꾼다. 모르는 분류나 이름 없는 물건은 버린다
export function toFound(list) {
  return (Array.isArray(list) ? list : []).slice(0, 8).flatMap((x) => {
    const known = Object.hasOwn(ITEMS, x?.key ?? '') && !ITEMS[x.key].ai;
    const name = String(x?.name ?? '').trim().slice(0, 20);
    if (!known && (!name || !Object.hasOwn(CATS, x?.cat ?? ''))) return [];
    const custom = known ? null : { name, material: String(x.material ?? '').trim().slice(0, 12) || '재질 확인 전', cat: x.cat };
    const key = known ? x.key : addAiItem(custom);
    // 같은 품목이 여럿일 때 구별되게 AI가 부른 이름을 남긴다 (배달 용기 → 배달 용기 뚜껑)
    const bare = (s) => s.replace(/\s/g, ''), own = known && bare(name) !== bare(ITEMS[key].name) && bare(name).includes(bare(ITEMS[key].name));
    const candidates = [...new Set(x.candidates ?? [])].filter((k) => k !== key && Object.hasOwn(ITEMS, k)).slice(0, 3);
    return [{ key, box: toBox(x.box), sure: Number(x.confidence) >= SURE, candidates, ...(custom && { custom }), ...(own && { called: name }) }];
  });
}

export async function askServer(photo, signal) {
  const items = Object.entries(ITEMS).filter(([, it]) => !it.ai).map(([key, it]) => `${key}=${it.name}(${it.material})`);
  const res = await fetch(API, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: photo.src.split(',')[1], items }) });
  if ([404, 405, 501].includes(res.status)) throw new NoServer();
  if (!res.ok) throw new Error(`판별 서버 ${res.status}`);
  return toFound((await res.json()).items);
}
