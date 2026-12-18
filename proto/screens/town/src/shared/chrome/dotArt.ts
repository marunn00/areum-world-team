// 도트 그림은 proto/screens/guide(icons.js, sprites.js)와 home(sprites.js)의 격자를 그대로 옮겼다.
// 이미지 파일 대신 SVG로 그려서 dist/ 상대 경로에 의존하지 않는다.
export const ICON_GRIDS = {
  cam: ["...oooo...", "oooo..oooo", "o........o", "o...oo...o", "o..o..o..o", "o...oo...o", "o........o", "oooooooooo"],
  book: ["ooo....ooo", "o..oooo..o", "o...oo...o", "o...oo...o", "o...oo...o", "o...oo...o", "o..oooo..o", "oooo..oooo"],
  house: ["....oo....", "...oooo...", "..oo..oo..", ".oo....oo.", "oo......oo", ".o......o.", ".o..oo..o.", ".o..oo..o.", ".oooooooo."],
  gear: ["....oo....", ".oo.oo.oo.", ".oooooooo.", "..oo..oo..", "ooo....ooo", "ooo....ooo", "..oo..oo..", ".oooooooo.", ".oo.oo.oo.", "....oo...."],
} as const;

export type IconName = keyof typeof ICON_GRIDS;

/** 가로로 이어진 칸을 사각형 하나로 묶는다 */
export function gridRuns(rows: readonly string[]): Array<{ x: number; y: number; w: number }> {
  const runs: Array<{ x: number; y: number; w: number }> = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (row[x] !== "o") {
        x += 1;
        continue;
      }
      let w = 1;
      while (row[x + w] === "o") w += 1;
      runs.push({ x, y, w });
      x += w;
    }
  });
  return runs;
}

/** 지구 마스코트 로고 (12x12): [x, y, 너비, 색] */
export const LOGO_RECTS: ReadonlyArray<readonly [number, number, number, string]> = [
  [4, 0, 4, "#2b2b3a"],
  [2, 1, 2, "#2b2b3a"],
  [4, 1, 1, "#5aa9ff"],
  [5, 1, 2, "#5ee58a"],
  [7, 1, 1, "#5aa9ff"],
  [8, 1, 2, "#2b2b3a"],
  [1, 2, 1, "#2b2b3a"],
  [2, 2, 1, "#5aa9ff"],
  [3, 2, 1, "#fff"],
  [4, 2, 2, "#5ee58a"],
  [6, 2, 4, "#5aa9ff"],
  [10, 2, 1, "#2b2b3a"],
  [1, 3, 1, "#2b2b3a"],
  [2, 3, 1, "#5aa9ff"],
  [3, 3, 2, "#5ee58a"],
  [5, 3, 3, "#5aa9ff"],
  [8, 3, 2, "#5ee58a"],
  [10, 3, 1, "#2b2b3a"],
  [0, 4, 1, "#2b2b3a"],
  [1, 4, 6, "#5aa9ff"],
  [7, 4, 4, "#5ee58a"],
  [11, 4, 1, "#2b2b3a"],
  [0, 5, 1, "#2b2b3a"],
  [1, 5, 2, "#5aa9ff"],
  [3, 5, 1, "#2b2b3a"],
  [4, 5, 4, "#5aa9ff"],
  [8, 5, 1, "#2b2b3a"],
  [9, 5, 1, "#5aa9ff"],
  [10, 5, 1, "#5ee58a"],
  [11, 5, 1, "#2b2b3a"],
  [0, 6, 1, "#2b2b3a"],
  [1, 6, 1, "#5ee58a"],
  [2, 6, 1, "#5aa9ff"],
  [3, 6, 1, "#2b2b3a"],
  [4, 6, 4, "#5aa9ff"],
  [8, 6, 1, "#2b2b3a"],
  [9, 6, 2, "#5aa9ff"],
  [11, 6, 1, "#2b2b3a"],
  [0, 7, 1, "#2b2b3a"],
  [1, 7, 2, "#5ee58a"],
  [3, 7, 1, "#ff9fb0"],
  [4, 7, 1, "#5aa9ff"],
  [5, 7, 2, "#2b2b3a"],
  [7, 7, 1, "#5aa9ff"],
  [8, 7, 1, "#ff9fb0"],
  [9, 7, 2, "#5aa9ff"],
  [11, 7, 1, "#2b2b3a"],
  [1, 8, 1, "#2b2b3a"],
  [2, 8, 2, "#5ee58a"],
  [4, 8, 6, "#5aa9ff"],
  [10, 8, 1, "#2b2b3a"],
  [1, 9, 1, "#2b2b3a"],
  [2, 9, 5, "#5aa9ff"],
  [7, 9, 2, "#5ee58a"],
  [9, 9, 1, "#5aa9ff"],
  [10, 9, 1, "#2b2b3a"],
  [2, 10, 2, "#2b2b3a"],
  [4, 10, 2, "#5aa9ff"],
  [6, 10, 2, "#5ee58a"],
  [8, 10, 2, "#2b2b3a"],
  [4, 11, 4, "#2b2b3a"]
];
