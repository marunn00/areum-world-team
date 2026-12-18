// [H1] 사진을 도트로 바꾸기. 찾은 물건을 도감 칸에서 64 → 48 → 32칸 점으로 바꿔 32×32 도트 그림으로 모은다.
// 도트 변환 방식은 유진님의 recycleapp_project 시제품에서 가져왔다: https://kyj131.github.io/recycleapp_project/
// 모두 이 기기 안에서 계산하고 사진을 밖으로 보내지 않는다.
const OL = [43, 43, 58]; // 외곽선 --ol
const SIZE = 32;
const wdist = (a, b) => { const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return 2 * dr * dr + 4 * dg * dg + 3 * db * db; };
function sampleRect(img, sx, sy, sw, sh, w, h){
  let src = img, x = sx, y = sy, ww = sw, hh = sh;
  while(ww > w * 2.5 && hh > h * 2.5){   // 한 번에 크게 줄이면 뭉개져서 절반씩 줄임
    const c = document.createElement("canvas"); c.width = Math.round(ww / 2); c.height = Math.round(hh / 2);
    const cx = c.getContext("2d"); cx.imageSmoothingQuality = "high"; cx.drawImage(src, x, y, ww, hh, 0, 0, c.width, c.height);
    src = c; x = 0; y = 0; ww = c.width; hh = c.height;
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const cx = c.getContext("2d", {willReadFrequently:true}); cx.imageSmoothingQuality = "high";
  cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(src, x, y, ww, hh, 0, 0, w, h);
  return cx.getImageData(0, 0, w, h).data;
}
function bgMask(data, w, h){
  const border = []; for(let x = 0; x < w; x++) border.push(x, (h - 1) * w + x); for(let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const med = ch => { const v = border.map(i => data[i * 4 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)], col = i => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const T = 30 * 30, STEP = 9 * 9, CAP = 72 * 72;   // 배경과 가까운 색 · 이웃과 거의 같은 색(그라데이션) · 그래도 배경에서 너무 먼 색은 제외
  const nearBg = i => d2(col(i), bg) < T;
  const isBg = new Uint8Array(w * h), seeds = border.filter(nearBg);
  if(seeds.length / border.length < .5) return {isBg, ok:false};
  const q = [...seeds]; seeds.forEach(i => isBg[i] = 1);
  while(q.length){
    const i = q.pop(), x = i % w, y = (i / w) | 0;
    for(const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx = x + dx, ny = y + dy; if(nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx; if(isBg[j]) continue;
      if(nearBg(j) || (d2(col(j), col(i)) < STEP && d2(col(j), bg) < CAP)){ isBg[j] = 1; q.push(j); }
    }
  }
  let fg = 0; for(let i = 0; i < w * h; i++) if(!isBg[i]) fg++;
  return {isBg, ok:fg > w * h * .02 && fg < w * h * .97};
}
function boost([r, g, b]){
  const m = (r + g + b) / 3, f = v => Math.max(0, Math.min(255, (m + (v - m) * 1.25 - 128) * 1.06 + 128));
  return [f(r), f(g), f(b)];
}
function kmeans(px, k){
  if(!px.length) return [];
  const mean = px.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map(v => v / px.length);
  const cs = [mean];
  while(cs.length < k){   // 지금 중심들과 가장 먼 색을 새 중심으로 (항상 같은 결과)
    let best = null, bd = -1;
    for(const p of px){ let d = Infinity; for(const c of cs) d = Math.min(d, wdist(p, c)); if(d > bd){ bd = d; best = p; } }
    if(bd < 400) break; cs.push([...best]);
  }
  for(let it = 0; it < 10; it++){
    const sum = cs.map(() => [0, 0, 0, 0]);
    for(const p of px){ let bi = 0, bd = Infinity; cs.forEach((c, i) => { const d = wdist(p, c); if(d < bd){ bd = d; bi = i; } }); const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    sum.forEach((s, i) => { if(s[3]) cs[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return cs.map(c => c.map(Math.round));
}
const nearestOf = (pal, p) => { let bi = 0, bd = Infinity; pal.forEach((c, i) => { const d = wdist(p, c); if(d < bd){ bd = d; bi = i; } }); return bi; };

// 사진의 box 부분(%)을 n칸 점으로 그린다. n이 없으면 선명하게
export function drawCrop(canvas, img, box, n) {
  const W = img.naturalWidth, H = img.naturalHeight, bw = (box[2] / 100) * W, bh = (box[3] / 100) * H, s = Math.max(bw, bh) * 1.1;
  const sx = (box[0] / 100) * W + bw / 2 - s / 2, sy = (box[1] / 100) * H + bh / 2 - s / 2, ctx = canvas.getContext('2d');
  if (!n) { canvas.width = canvas.height = 96; ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, 96, 96); ctx.drawImage(img, sx, sy, s, s, 0, 0, 96, 96); return; }
  const d = sampleRect(img, sx, sy, s, s, n, n);
  for (let i = 0; i < d.length; i += 4) d.set(boost([d[i], d[i + 1], d[i + 2]]), i);
  canvas.width = canvas.height = n; ctx.putImageData(new ImageData(d, n, n), 0, 0);
}
// 사진 속 물건 하나를 배경 없는 도트 그림으로 만든다. box는 [왼쪽, 위, 너비, 높이] %
export function dotItem(img, box) {
  const W = img.naturalWidth, H = img.naturalHeight, N = SIZE - 2;
  const region = { x: (box[0] / 100) * W, y: (box[1] / 100) * H, w: (box[2] / 100) * W, h: (box[3] / 100) * H };
  const s = Math.max(region.w, region.h) * 1.1, sx = region.x + region.w / 2 - s / 2, sy = region.y + region.h / 2 - s / 2;
  const data = sampleRect(img, sx, sy, s, s, N, N);
  const outside = Array.from({ length: N * N }, (_, i) => { // 상자 밖은 옆 물건이니 지운다
    const ix = sx + (((i % N) + .5) / N) * s, iy = sy + ((Math.floor(i / N) + .5) / N) * s;
    return ix < region.x || ix > region.x + region.w || iy < region.y || iy > region.y + region.h;
  });
  const mask = bgMask(data, N, N);
  // 배경과 색이 비슷해 물건까지 거의 지워지면 배경을 그대로 둔다
  const left = outside.filter((out, i) => !out && !mask.isBg[i]).length, cut = mask.ok && left > outside.filter((out) => !out).length * .15;
  const isBg = Uint8Array.from(outside, (out, i) => (out || (cut && mask.isBg[i]) ? 1 : 0));
  // 외톨이 점 지우기
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){
    const i = y * N + x; if(isBg[i]) continue;
    let nb = 0; for(const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy; if(nx >= 0 && ny >= 0 && nx < N && ny < N && !isBg[ny * N + nx]) nb++; }
    if(nb === 0) isBg[i] = 1;
  }
  const sharp = new Float32Array(N * N * 3);
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++) for(let ch = 0; ch < 3; ch++){
    const at = (xx, yy) => data[(Math.max(0, Math.min(N - 1, yy)) * N + Math.max(0, Math.min(N - 1, xx))) * 4 + ch];
    const v = at(x, y), avg = (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 4;
    sharp[(y * N + x) * 3 + ch] = Math.max(0, Math.min(255, v + (v - avg) * .55));
  }
  const col = i => boost([sharp[i * 3], sharp[i * 3 + 1], sharp[i * 3 + 2]]);
  const fg = []; for(let i = 0; i < N * N; i++) if(!isBg[i]) fg.push(col(i));
  const palArr = kmeans(fg, 12);
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE, className: 'dot-item' });
  const ctx = canvas.getContext('2d'), out = ctx.createImageData(SIZE, SIZE);
  const filled = (x, y) => x > 0 && y > 0 && x <= N && y <= N && !isBg[(y - 1) * N + x - 1];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const c = filled(x, y) ? palArr[nearestOf(palArr, col((y - 1) * N + x - 1))] : filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1) ? OL : null;
    if (c) out.data.set([...c, 255], (y * SIZE + x) * 4);
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}
