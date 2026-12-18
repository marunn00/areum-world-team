// [설정] 내 정보: 이름 하나만 고친다 (2026-12-18 결정). 프로필 사진은 발표자료 페르소나 도트 그림으로 고정
export const PROFILE_KEY = 'aw.profile'; // {"name":"하윤"} — PRD 6.2에 없는 새 키 (README 참고)
export const DEFAULT_NAME = '하윤';
export const NAME_MAX = 10;

export const cleanName = (text) => [...String(text ?? '').trim()].slice(0, NAME_MAX).join('');
export function readProfile(storage = localStorage) {
  try { const name = cleanName(JSON.parse(storage.getItem(PROFILE_KEY))?.name); if (name) return { name }; } catch { /* 깨진 값은 처음 값으로 */ }
  return { name: DEFAULT_NAME };
}
// 빈 이름은 저장하지 않는다
export function writeProfile(storage, text) {
  const name = cleanName(text);
  if (!name) return false;
  storage.setItem(PROFILE_KEY, JSON.stringify({ name }));
  return true;
}

// 발표자료 '김하윤' 페르소나 (12×12). h 머리 · s 피부 · o 눈 · m 입 · g 옷
export const AVATAR = [
  '...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhsssssshh.', '.hssssssssh.', '.hsossssosh.',
  '.hssssssssh.', '.hsssmmsssh.', '.hhsssssshh.', '.hh.gggg.hh.', '.hhgggggghh.', '..gggggggg..',
];
const AVATAR_PAL = { h: '#3a2a22', s: '#ffd9b3', o: '#2b2b3a', m: '#f26b6b', g: '#3cbc6c' };
export const dots = (rows, pal) => `<svg viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rows.map((r, y) => [...r].map((c, x) => (pal[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"/>` : '')).join('')).join('')}</svg>`;
export const avatarSvg = () => dots(AVATAR, AVATAR_PAL);
