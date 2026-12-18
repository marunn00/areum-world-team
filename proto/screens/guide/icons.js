// 도트 아이콘 (디자인 가이드 7장: 문자 격자 + currentColor).
// cam·book·house는 앱 index.html의 ICONS와 같은 격자이고, person·gear·back·check·next는 같은 방식으로 새로 그렸다.
export const ICONS = {
  cam:    ['...oooo...', 'oooo..oooo', 'o........o', 'o...oo...o', 'o..o..o..o', 'o...oo...o', 'o........o', 'oooooooooo'],
  book:   ['ooo....ooo', 'o..oooo..o', 'o...oo...o', 'o...oo...o', 'o...oo...o', 'o...oo...o', 'o..oooo..o', 'oooo..oooo'],
  house:  ['....oo....', '...oooo...', '..oo..oo..', '.oo....oo.', 'oo......oo', '.o......o.', '.o..oo..o.', '.o..oo..o.', '.oooooooo.'],
  person: ['...oooo...', '..o....o..', '..o....o..', '..o....o..', '...oooo...', '..........', '..oooooo..', '.o......o.', 'oooooooooo'],
  gear:   ['....oo....', '.oo.oo.oo.', '.oooooooo.', '..oo..oo..', 'ooo....ooo', 'ooo....ooo', '..oo..oo..', '.oooooooo.', '.oo.oo.oo.', '....oo....'],
  back:   ['...oo', '..oo.', '.oo..', 'oo...', '.oo..', '..oo.', '...oo'],
  check:  ['......o', '.....oo', 'o...oo.', 'oo.oo..', '.ooo...', '..o....'],
  next:   ['.o...', '.oo..', '.ooo.', '.oooo', '.ooo.', '.oo..', '.o...'],
};

// 한 칸을 정수 배율(scale)로 그린다. 줄마다 이어진 칸은 사각형 하나로 묶는다.
export function iconSVG(name, scale = 2) {
  const rows = ICONS[name];
  if (!rows) return '';
  const w = rows[0].length, h = rows.length;
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < w;) {
      if (row[x] !== 'o') { x += 1; continue; }
      let run = 1;
      while (row[x + run] === 'o') run += 1;
      rects += `<rect x="${x}" y="${y}" width="${run}" height="1.02" fill="currentColor"/>`;
      x += run;
    }
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

export const icoHTML = (name, scale = 2) => `<span class="ico ico-${name}" aria-hidden="true">${iconSVG(name, scale)}</span>`;

// data-ico="이름" (배율은 data-scale) 자리에 아이콘을 넣는다
export function paintIcons(root = document) {
  root.querySelectorAll('[data-ico]').forEach((el) => { el.innerHTML = iconSVG(el.dataset.ico, Number(el.dataset.scale) || 2); });
}
