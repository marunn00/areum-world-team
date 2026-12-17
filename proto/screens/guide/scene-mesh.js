// 실사(real) / 툰(toon) 스타일 3D. 인터페이스:
// show, select, separate, reset, onSelect, setActive, isSeparated, isLanded, snapshot
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAT_KEY, BIN_BODY, tagColors } from '../../js/sprites.js';
import { shapeKind } from './shape-kind.js';

// 분류 색은 디자인 가이드의 쓰레기통 몸통색(B)을 쓴다. 수거함과 태그에만 쓴다
const CATEGORY_COLORS = Object.fromEntries(Object.entries(CAT_KEY).map(([cat, k]) => [cat, BIN_BODY[k]]));

// 과자 봉지(필로우 백): 위아래는 납작한 밀봉 띠, 가운데는 빵빵하고 옆선으로 갈수록 얇아진다
const POUCH = { hx: .6, h: 1.5, hz: .26, seal: .16 };
function pouchThickness(x, y, P = POUCH) {
  const ax = Math.abs(x) / P.hx;
  if (ax >= 1 || y <= P.seal || y >= P.h - P.seal) return 0;
  const yb = (y - P.seal) / (P.h - 2 * P.seal);
  return P.hz * Math.sqrt(1 - ax ** 4) * Math.sin(Math.PI * yb) ** .5;
}


// ---------- 형태 템플릿 ----------
// 음료 캔(355ml 비율): 바닥은 안쪽으로 오목, 위쪽은 목처럼 좁아진다. [y, 반지름]
const CAN = [[0, .3], [.03, .37], [.1, .4], [1.3, .4], [1.4, .35], [1.46, .33]];
const CAN_TOP = 1.46;
// 소주병(360ml): 곧은 몸통, 둥근 어깨, 긴 목
const GLASS = [[0, .3], [.04, .35], [1.05, .35], [1.28, .29], [1.42, .17], [1.48, .145], [2.02, .14], [2.08, .152]];
const BOTTLE = [[0, .36], [.05, .44], [.1, .45], [1.22, .45], [1.48, .36], [1.68, .2], [1.9, .18]];
function lerpProfile(pts, y) {
  for (let i = 1; i < pts.length; i++) {
    const [y1, r1] = pts[i], [y0, r0] = pts[i - 1];
    if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
  }
  return pts[pts.length - 1][1];
}
const SHAPES = {
  bottle: { round: true, h: 1.9, R: (y) => lerpProfile(BOTTLE, y), capR: .21 },
  can: { round: true, h: CAN_TOP, R: (y) => lerpProfile(CAN, y), capR: .33 },
  cup: { round: true, h: 1.4, R: (y) => .4 + .15 * (y / 1.4), capR: .3 },
  box: { round: false, h: 1.4, hx: .6, hz: .4 },
  container: { round: false, h: .7, hx: .7, hz: .5 },
  pouch: { round: false, h: POUCH.h, hx: POUCH.hx, hz: POUCH.hz, pouch: true },
  // 세부 모양 (shape-kind.js가 고른다)
  glass: { round: true, h: 2.08, R: (y) => lerpProfile(GLASS, y), capR: .165, labelBand: [.16, .44] },
  ramen: { round: true, h: .95, R: (y) => .38 + .14 * (y / .95), capR: .5, labelBand: [.25, .7] },
  carton: { round: false, h: 1.5, hx: .38, hz: .38, roof: .42 },
  parcel: { round: false, h: 1.1, hx: .7, hz: .5 },
};
for (const s of Object.values(SHAPES)) s.ext = s.round ? Math.max(...[0, .3, .6, 1].map((t) => s.R(t * s.h))) : Math.max(s.hx, s.hz);

// 기본 카메라가 오른쪽 앞(x .35, z 1)에서 보므로, 사진 정면을 그쪽으로 살짝 돌린다
const FACE_TURN = Math.atan2(.35, 1);
// 봉지 겉면: 앞(+1)·뒤(-1) 면을 격자로 만들고, 위아래 밀봉 띠에는 톱니 가장자리와 주름을 넣는다
function pouchSurface({ x0 = -POUCH.hx, x1 = POUCH.hx, y0 = 0, y1 = POUCH.h, sides = [1, -1], lift = 0, real = true } = {}) {
  const nx = 60, ny = 80, pos = [], uv = [], idx = [];
  for (const sg of sides) {
    const base = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx;
      let y = y0 + (y1 - y0) * j / ny;
      const inSeal = y <= POUCH.seal || y >= POUCH.h - POUCH.seal;
      if (j === ny && y1 >= POUCH.h) y += .035 * Math.abs(((x * 18) % 2 + 2) % 2 - 1); // 윗면 톱니
      if (j === 0 && y0 <= 0) y -= .035 * Math.abs(((x * 18) % 2 + 2) % 2 - 1); // 아랫면 톱니
      let z = pouchThickness(x, Math.min(Math.max(y, 0), POUCH.h)) + lift;
      if (inSeal && real) z += .006 * Math.abs(Math.sin(x * 70)); // 밀봉 주름
      pos.push(x, y, sg * z);
      uv.push(sg > 0 ? (i / nx) : 1 - i / nx, j / ny);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (sg > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 96);

function bodyGeometry(shape, S, real) {
  switch (shape) {
    case 'bottle': {
      const pts = [[0, 0]];
      for (let y = 0; y <= 1.9001; y += 0.01) {
        let r = S.R(Math.min(y, 1.9));
        if (real) for (const g of [.28, .36, 1.1, 1.18]) r -= .02 * Math.exp(-(((y - g) / .012) ** 2));
        pts.push([r, y]);
      }
      pts.push([.15, 1.9]);
      return lathe(pts);
    }
    case 'can': return lathe([[0, .06], [.26, .05], [.3, 0], [.37, .03], ...CAN.slice(2).map(([y, r]) => [r, y]), [.3, CAN_TOP], [0, CAN_TOP - .01]]);
    case 'cup': return lathe([[0, 0], [.4, 0], [.55, 1.4], [.535, 1.4], [.385, .02], [0, .02]]);
    case 'pouch': return pouchSurface({ real });
    case 'glass': return lathe([[0, .03], [.28, .02], [.3, 0], ...GLASS.slice(1).map(([y, r]) => [r, y]), [.13, 2.08], [0, 2.07]]);
    case 'ramen': return lathe([[0, 0], [.38, 0], [.52, .95], [.555, .955], [.555, .975], [.53, .98], [.505, .95], [.37, .03], [0, .03]]);
    case 'carton': return cartonGeometry(S);
    case 'parcel': return new RoundedBoxGeometry(S.hx * 2, S.h, S.hz * 2, 1, .012).translate(0, S.h / 2, 0);
    case 'container': { // 위가 넓고 아래가 좁은 배달 용기
      const g = new RoundedBoxGeometry(S.hx * 2, S.h, S.hz * 2, 4, .06).translate(0, S.h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = .84 + .16 * (p.getY(i) / S.h); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      g.computeVertexNormals();
      return g;
    }
    default: return new RoundedBoxGeometry(S.hx * 2, S.h, S.hz * 2, 4, Math.min(.08, S.h * .1)).translate(0, S.h / 2, 0);
  }
}

function capGeometry(r, h, real) {
  const g = new THREE.CylinderGeometry(r, r, h, 96, 2);
  if (real) { // 톱니
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rr = Math.hypot(x, z);
      if (rr < r * .99) continue;
      const k = (r + .007 * Math.cos(Math.atan2(z, x) * 40)) / rr;
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals();
  }
  return g;
}

// 역할별 부품 형상. n = 같은 역할의 몇 번째인지
function roleGeometry(role, shape, S, n, real) {
  const { h } = S;
  switch (role) {
    case 'cap':
      if (shape === 'carton') { // 지붕 앞 경사면에 붙은 주둥이
        const ang = Math.atan2(S.hz, S.roof);
        return capGeometry(.11, .14, real).translate(0, .07, 0).rotateX(ang).translate(0, h + S.roof * .45, S.hz * .55);
      }
      if (S.round) return capGeometry(S.capR * (shape === 'bottle' ? 1 : 1.02), .22, real).translate(0, h + .11, 0);
      // 리필 파우치 주둥이는 위쪽 밀봉 띠 모서리를 뚫고 나온다
      return capGeometry(.13, .24, real).translate(S.hx * (S.pouch ? .5 : .45), (S.pouch ? h - .08 : h) + .12, 0);
    case 'lid':
      if (shape === 'can') return canTop(real);
      if (shape === 'ramen') { // 은박 뚜껑 + 손잡이
        const foil = new THREE.CylinderGeometry(.555, .555, .012, 96).translate(0, h + .03, 0);
        const tab = new RoundedBoxGeometry(.16, .012, .16, 2, .005).translate(0, h + .03, .6);
        return mergeGeometries([foil.toNonIndexed(), tab.toNonIndexed()].map(stripAttrs));
      }
      if (shape === 'container') { // 테두리가 바깥으로 나온 뚜껑
        const flange = new RoundedBoxGeometry(S.hx * 2 + .14, .04, S.hz * 2 + .14, 3, .015).translate(0, h + .02, 0);
        const dome = new RoundedBoxGeometry(S.hx * 2 - .12, .08, S.hz * 2 - .12, 3, .03).translate(0, h + .07, 0);
        return mergeGeometries([flange.toNonIndexed(), dome.toNonIndexed()].map(stripAttrs));
      }
      if (shape === 'cup') return lathe([[0, .16], [.25, .14], [.4, .08], [.58, .03], [.58, 0], [0, 0]]).translate(0, h, 0);
      if (S.round) return new THREE.CylinderGeometry(S.R(h) * 1.04, S.R(h) * 1.04, .08, 96).translate(0, h + .04, 0);
      if (!S.pouch) return new RoundedBoxGeometry(S.hx * 2 + .05, .1, S.hz * 2 + .05, 3, .03).translate(0, h + .05, 0);
      return roleGeometry('cap', shape, S, n, real);
    case 'label':
    case 'sleeve': {
      const [lo, hi] = role === 'label' ? (S.labelBand ?? [.3, .62]) : [.22, .5];
      const y0 = lo * h + n * .22, y1 = hi * h + n * .22, yc = (y0 + y1) / 2;
      if (S.round) return new THREE.CylinderGeometry(S.R(y1) * 1.015, S.R(y0) * 1.015, y1 - y0, 96, 1, true, Math.PI + FACE_TURN).translate(0, yc, 0);
      if (S.pouch) return pouchSurface({ x0: -S.hx * .62, x1: S.hx * .62, y0, y1, sides: [1], lift: .008, real });
      if (role === 'sleeve') return new THREE.BoxGeometry(S.hx * 2 + .02, y1 - y0, S.hz * 2 + .02).translate(0, yc, 0);
      return new THREE.BoxGeometry(S.hx * 1.5, y1 - y0, .015).translate(0, yc, S.hz + .008);
    }
    case 'straw':
      return new THREE.CylinderGeometry(.04, .04, 1.25, 16).rotateZ(.2).translate(.16, h + .3, 0);
    case 'handle': {
      const cy = h * .55, edge = S.round ? S.R(cy) : S.hx;
      return new THREE.TorusGeometry(.24, .05, 16, 48, Math.PI).rotateZ(-Math.PI / 2).translate(edge - .02, cy, 0);
    }
    default: {
      const a = n * 1.4 + 2.2, r = S.ext + .35;
      return new RoundedBoxGeometry(.24, .24, .24, 3, .05).translate(Math.cos(a) * r, .12 + .12 * (n % 3), Math.sin(a) * r);
    }
  }
}

function stripAttrs(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

// 우유팩: 네모 몸통 위에 박공 지붕과 맨 위 접합 날개
function cartonGeometry(S) {
  const { hx, hz, h, roof } = S;
  const side = new THREE.Shape([[-hz, 0], [hz, 0], [hz, h], [0, h + roof], [-hz, h]].map(([u, v]) => new THREE.Vector2(u, v)));
  const body = new THREE.ExtrudeGeometry(side, { depth: hx * 2, bevelEnabled: false }).translate(0, 0, -hx).rotateY(-Math.PI / 2);
  const fin = new THREE.BoxGeometry(hx * 2, .12, .03).translate(0, h + roof + .05, 0);
  return mergeGeometries([body.toNonIndexed(), fin.toNonIndexed()].map(stripAttrs));
}

// 택배 상자 테이프: 윗면 가운데 이음새를 따라 붙이고 양옆으로 조금 내려온다
function tapeGeometry(S) {
  const w = .2, t = .006;
  const top = new THREE.BoxGeometry(S.hx * 2 + t * 2, t, w).translate(0, S.h + t / 2, 0);
  const l = new THREE.BoxGeometry(t, .3, w).translate(-S.hx - t / 2, S.h - .15, 0);
  const r = new THREE.BoxGeometry(t, .3, w).translate(S.hx + t / 2, S.h - .15, 0);
  return mergeGeometries([top, l, r].map((g) => stripAttrs(g.toNonIndexed())));
}

// 캔 윗면: 말린 테두리 + 오목한 뚜껑 + 따개
function canTop(real) {
  const y = CAN_TOP;
  const rim = lathe([[0, y - .03], [.27, y - .03], [.29, y - .01], [.31, y + .04], [.335, y + .05], [.345, y + .03], [.33, y]]);
  const tab = new RoundedBoxGeometry(.13, .014, .24, 2, .006).translate(0, y - .015, .07);
  const hole = new THREE.TorusGeometry(.035, .012, 8, 24).rotateX(Math.PI / 2).translate(0, y - .012, .13);
  const rivet = new THREE.CylinderGeometry(.025, .025, .02, 16).translate(0, y - .02, -.02);
  const parts = [rim, tab, hole, rivet].map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of parts) { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }
  return mergeGeometries(parts.map((g) => { const c = g.clone(); for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k); return c; }));
}

// 우유팩 앞면 인쇄(실사): 흰 바탕, 위쪽 색 띠, 품목 이름
function cartonPrint(accent, text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, 512, 1024);
  g.fillStyle = accent; g.fillRect(0, 60, 512, 220);
  g.beginPath(); g.moveTo(0, 280); g.quadraticCurveTo(256, 380, 512, 280); g.fill();
  const name = (text.replace(/\s*팩$/, '') || text).slice(0, 5); // '흰 우유팩' → '흰 우유'
  g.fillStyle = '#fff'; g.font = 'bold 96px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 180);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 캔 인쇄(실사): 몸통 둘레에 감기는 색 띠와 품목 이름. 위아래 알루미늄은 남긴다
function canPrint(color, text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const hex = (col) => `#${col.getHexString()}`;
  g.fillStyle = hex(color); g.fillRect(0, 0, 1024, 512);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath(); g.moveTo(0, 330); g.bezierCurveTo(300, 250, 700, 410, 1024, 330); g.lineTo(1024, 360); g.bezierCurveTo(700, 440, 300, 280, 0, 360); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 110px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(512, 200); g.fillText(text.slice(0, 6), 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const binGeometry = () => lathe([[0, 0], [.24, 0], [.3, .5], [.275, .5], [.22, .03], [0, .03]]);

// 봉지 인쇄(실사): 위아래 밀봉 띠는 진하게, 가운데 밝은 띠에 품목 이름
function pouchPrint(color, text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const hex = (col) => `#${col.getHexString()}`;
  g.fillStyle = hex(color); g.fillRect(0, 0, 512, 512);
  const seal = 512 * POUCH.seal / POUCH.h;
  g.fillStyle = hex(color.clone().offsetHSL(0, 0, -.12)); g.fillRect(0, 0, 512, seal); g.fillRect(0, 512 - seal, 512, seal);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, 200, 512, 120);
  g.fillStyle = hex(color.clone().offsetHSL(0, 0, -.38));
  g.font = 'bold 60px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text.slice(0, 7), 256, 262);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 라벨 그림(실사): 부품 색 바탕에 품목 이름
function labelTexture(color, text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const base = new THREE.Color(color);
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, 56, 1024, 144);
  g.fillStyle = `#${base.clone().offsetHSL(0, 0, -.35).getHexString()}`;
  g.font = 'bold 72px -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; // 텍스처 가운데가 병 정면(카메라 쪽)
  g.fillText(text.slice(0, 10), 512, 152);
  g.setLineDash([10, 8]); g.strokeStyle = '#444'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(1010, 0); g.lineTo(1010, 256); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- 사진 입히기 ----------
// 사진에서 box 영역을 잘라 캔버스로. 너무 작은 영역이면 null
function cropCanvas(photo, box, maxSide = 1024) {
  if (!photo || !box) return null;
  const [x, y, w, h] = box;
  const sx = x * photo.width, sy = y * photo.height, sw = w * photo.width, sh = h * photo.height;
  if (sw < 12 || sh < 12) return null;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  c.getContext('2d').drawImage(photo, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
function toTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 둘러싸는 라벨용: 사진에 보이는 앞쪽 절반을 가운데에 두고, 안 보이는 뒤쪽은 양 끝 색을 늘려 채운다
function wrapTexture(crop) {
  const c = document.createElement('canvas');
  c.width = crop.width * 2; c.height = crop.height;
  const g = c.getContext('2d'), q = crop.width / 2;
  g.drawImage(crop, 0, 0, 1, crop.height, 0, 0, q + 1, crop.height);
  g.drawImage(crop, crop.width - 1, 0, 1, crop.height, q + crop.width - 1, 0, q + 1, crop.height);
  g.drawImage(crop, q, 0);
  return toTexture(c);
}

// ---------- 재질 ----------
function realMaterial(part, role, item, crop, round, pouch = false, shape = '') {
  const color = new THREE.Color(part.color ?? CATEGORY_COLORS[part.category] ?? '#9aa5b1');
  const m = `${part.material} ${part.name}`.toLowerCase();
  if (role === 'label' || role === 'sleeve') {
    const map = crop ? (round ? wrapTexture(crop) : toTexture(crop)) : role === 'label' ? labelTexture(color, item) : null;
    if (map) return new THREE.MeshStandardMaterial({ map, roughness: .4, side: THREE.DoubleSide });
  }
  if (role === 'body' && pouch && !crop) {
    // 봉지: 살짝 반짝이는 필름에 인쇄 띠와 품목 이름
    return new THREE.MeshPhysicalMaterial({ map: pouchPrint(color, item), metalness: .35, roughness: .32, clearcoat: .6, side: THREE.DoubleSide });
  }
  if (role === 'body' && /pet|투명|유리|glass/.test(m)) {
    // 색 있는 유리(소주병 등)는 색을 살리고, 투명 페트는 맑게
    const tinted = color.getHSL({}).s > .3;
    return new THREE.MeshPhysicalMaterial({
      color: color.clone().lerp(new THREE.Color('#ffffff'), tinted ? .1 : .5), transmission: tinted ? .75 : 1, roughness: .05,
      thickness: .3, ior: 1.5, clearcoat: 1, side: THREE.DoubleSide,
      attenuationColor: color, attenuationDistance: tinted ? .4 : Infinity,
    });
  }
  if (shape === 'can') { // 캔은 몸통도 윗면도 알루미늄 색. 몸통 인쇄는 따로 감는다
    return new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .25, side: THREE.DoubleSide });
  }
  if (/알루미늄|금속|철|스틸|aluminum|steel|metal/.test(m) || part.category === '캔류' || part.category === '고철') {
    return new THREE.MeshStandardMaterial({ color, metalness: .9, roughness: .28 });
  }
  if (/종이|골판지|paper|카드보드/.test(m) || part.category === '종이' || part.category === '종이팩') {
    return new THREE.MeshStandardMaterial({ color, roughness: .9, side: THREE.DoubleSide });
  }
  return new THREE.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .4, side: THREE.DoubleSide });
}

const toonSteps = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
})();
const OUTLINE = 0x2b2b3a; // 디자인 가이드 잉크색
const PICK = 0x3cbc6c;    // 선택: 가이드 초록
// 반전 껍질 외곽선. 모서리에서 갈라지지 않도록 위치가 같은 점을 합쳐 부드러운 법선 방향으로 부풀린다
function withOutline(mesh, w = .03) {
  let g = mesh.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  const p = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nrm.getX(i) * w, p.getY(i) + nrm.getY(i) * w, p.getZ(i) + nrm.getZ(i) * w);
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide, transparent: true }));
  o.userData.outline = true;
  mesh.add(o);
  return o;
}
function toonMaterial(part) {
  const color = new THREE.Color(part.color ?? CATEGORY_COLORS[part.category] ?? '#9aa5b1');
  // 아주 밝거나 투명한 색은 툰에서 밋밋하므로 살짝 채도를 올린다
  const hsl = color.getHSL({}); if (hsl.l > .85) color.setHSL(hsl.h, Math.max(hsl.s, .5), .8);
  return new THREE.MeshToonMaterial({ color, gradientMap: toonSteps, side: THREE.DoubleSide, transparent: true });
}

// ---------- 보기 ----------
export function createMeshViewer(canvas, overlay, style) {
  const real = style === 'real';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

  if (real) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2, 5, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    scene.add(sun);
  } else {
    scene.add(new THREE.AmbientLight(0xffffff, .9));
    const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(3, 4, 4); scene.add(d);
  }

  const css = new CSS2DRenderer({ element: overlay });
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2;
  controls.maxDistance = 12;

  let world = null; // { group, parts: Map<id,{pivot, mesh, home, top, category, quip}>, bins: Map<cat,{group,center}>, frame }
  let selectedId = null;
  let bubble = null;
  const flights = [];
  const separated = new Set(), landed = new Set();
  let selectCb = () => {};
  let bubbles = true; // 분리 연습에서는 정답이 보이지 않게 끈다
  let binCb = null; // 분리 연습: 수거함을 누르면 그 분류를 알린다
  const shakes = [];

  function disposeWorld() {
    if (!world) return;
    scene.remove(world.group);
    world.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) { o.material.map?.dispose(); o.material.dispose(); }
      if (o.isCSS2DObject) o.element.remove();
    });
    world = null;
  }

  function makeBin(category, x, z) {
    const g = new THREE.Group();
    const color = new THREE.Color(CATEGORY_COLORS[category]);
    const mesh = new THREE.Mesh(binGeometry(), real
      ? new THREE.MeshStandardMaterial({ color, roughness: .55, side: THREE.DoubleSide })
      : new THREE.MeshToonMaterial({ color, gradientMap: toonSteps, side: THREE.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = real;
    if (!real) withOutline(mesh, .026);
    mesh.userData.binCat = category;
    g.add(mesh);
    const tag = document.createElement('div');
    tag.className = 'bin-tag'; const tc = tagColors(category); tag.style.background = tc.bg; tag.style.color = tc.fg; tag.textContent = category;
    const label = new CSS2DObject(tag); label.position.set(0, .72, 0); g.add(label);
    g.position.set(x, 0, z);
    return { group: g, mesh, center: new THREE.Vector3(x, .3, z) };
  }

  function fit() {
    if (!world) return;
    const b = world.frame, size = b.getSize(new THREE.Vector3()), center = b.getCenter(new THREE.Vector3());
    const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = Math.max(size.y / 2 / Math.tan(vfov / 2), Math.max(size.x, size.z) / 2 / Math.tan(hfov / 2)) * 1.12 + size.z * .3;
    camera.position.copy(center).addScaledVector(new THREE.Vector3(.35, .45, 1).normalize(), dist);
    controls.target.copy(center);
    controls.update();
  }

  function setDim(obj, opacity) {
    obj.traverse((o) => {
      if (!o.material || o.isCSS2DObject) return;
      o.material.transparent = true;
      o.material.opacity = o.userData.outline ? Math.min(1, opacity * 1.2) : opacity;
      o.material.depthWrite = opacity === 1;
    });
  }
  function applySelection() {
    if (!world) return;
    for (const [id, p] of world.parts) {
      const on = selectedId === null || id === selectedId;
      setDim(p.pivot, on ? 1 : .22);
      const picked = id === selectedId;
      p.outline.material.color.set(picked ? PICK : OUTLINE);
      p.outline.visible = !real || picked;
    }
    // 툰: 선택한 부품을 받는 수거함(쓰레기통 친구) 위에 그 친구의 말풍선
    if (bubble) { bubble.removeFromParent(); bubble.element.remove(); bubble = null; }
    const sel = world.parts.get(selectedId);
    const bin = sel && world.bins.get(sel.category);
    if (!real && bubbles && sel?.quip && bin) {
      const el = document.createElement('div');
      el.className = 'bubble-anchor';
      const say = document.createElement('div');
      say.className = 'bubble-3d'; say.textContent = sel.quip;
      el.append(say);
      bubble = new CSS2DObject(el);
      bubble.position.set(0, 1.0, 0);
      bin.group.add(bubble);
    }
  }

  // opts.bins: 보여 줄 수거함 분류 (분리 연습에서 정답 말고 다른 통도 함께 둔다)
  function show(analysis, opts = {}) {
    bubbles = opts.bubbles ?? true;
    disposeWorld();
    flights.length = 0; separated.clear(); landed.clear(); selectedId = null; bubble = null;
    const kind = shapeKind(analysis);
    const S = SHAPES[kind];
    const group = new THREE.Group();
    const parts = new Map();
    const seen = {}; let hasBody = false;

    for (const part of analysis.parts) {
      let role = part.role;
      if (role === 'body' && hasBody) role = 'other';
      if (role === 'body') hasBody = true;
      const n = seen[role] = (seen[role] ?? -1) + 1;
      const geo = role === 'body' ? bodyGeometry(kind, S, real)
        : kind === 'parcel' && /테이프/.test(part.name) ? tapeGeometry(S)
        : roleGeometry(role, kind, S, n, real);
      geo.computeBoundingBox();
      const home = geo.boundingBox.getCenter(new THREE.Vector3());
      const top = geo.boundingBox.max.y;
      const crop = real ? cropCanvas(analysis.photo, part.box) : null;
      const mesh = new THREE.Mesh(geo, real ? realMaterial(part, role, analysis.item, crop, S.round, !!S.pouch, kind) : toonMaterial(part));
      mesh.castShadow = real;
      mesh.position.copy(home).negate(); // 피벗(부품 중심) 기준으로 놓아 날아갈 때 제자리에서 줄어들게
      mesh.userData.partId = part.id;
      // 툰은 늘 잉크 외곽선, 실사는 선택했을 때만 초록 외곽선
      const outline = withOutline(mesh, role === 'body' ? .034 : .026);
      outline.visible = !real;
      if (real && role === 'body' && kind === 'can') { // 알루미늄 몸통 위에 인쇄 띠를 감는다
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(.4 * 1.004, .4 * 1.004, 1.14, 96, 1, true, Math.PI + FACE_TURN),
          new THREE.MeshPhysicalMaterial({ map: crop ? wrapTexture(crop) : canPrint(new THREE.Color(part.color ?? '#d62828'), analysis.item), metalness: .5, roughness: .3, clearcoat: .8 }));
        sleeve.position.set(0, .72, 0);
        sleeve.userData.partId = part.id;
        mesh.add(sleeve);
      }
      if (role === 'body' && kind === 'parcel') { // 윗면 날개가 만나는 이음새
        const seam = new THREE.Mesh(new THREE.PlaneGeometry(S.hx * 2, .012), new THREE.MeshBasicMaterial({ color: 0x6b4a2b }));
        seam.rotation.x = -Math.PI / 2; seam.position.set(0, S.h + .002, 0);
        mesh.add(seam);
      }
      if (real && !crop && role === 'body' && kind === 'carton') { // 앞면 인쇄
        const accent = analysis.parts.find((p) => p.role === 'cap')?.color ?? '#1565c0';
        const front = new THREE.Mesh(new THREE.PlaneGeometry(S.hx * 2 * .98, S.h * .96), new THREE.MeshStandardMaterial({ map: cartonPrint(accent, analysis.item), roughness: .8 }));
        front.position.set(0, S.h / 2, S.hz + .003);
        front.userData.partId = part.id;
        mesh.add(front);
      }
      if (crop && role === 'body' && !S.round && !S.pouch) {
        const fw = S.hx * 2 * .96, fh = S.h * .94;
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: toTexture(crop), roughness: .5 }));
        decal.position.set(0, S.h / 2, S.hz + .004);
        decal.userData.partId = part.id;
        mesh.add(decal);
      }
      const pivot = new THREE.Group();
      pivot.position.copy(home);
      pivot.add(mesh);
      group.add(pivot);
      parts.set(part.id, { pivot, mesh, outline, home, top, category: part.category, quip: part.quip });
    }
    if (!hasBody) { // 몸통 정보가 없으면 회색 기준 몸통(선택 불가)
      const ghost = new THREE.Mesh(bodyGeometry(kind, S, false), new THREE.MeshStandardMaterial({ color: 0xcfd6dc, transparent: true, opacity: .35 }));
      group.add(ghost);
    }

    // 바닥
    if (real) {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: .18 }));
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; group.add(ground);
    } else {
      const floor = new THREE.Mesh(new THREE.CircleGeometry(S.ext + .6, 48), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -.002; group.add(floor);
    }

    // 분류별 수거함: 2개까지는 오른쪽에 나란히, 3개부터는 품목 앞에 한 줄로 (뒤 통이 가려지지 않게)
    const bins = new Map();
    const cats = opts.bins ?? [...new Set(analysis.parts.map((p) => p.category))];
    const line = cats.length > 2;
    cats.forEach((cat, i) => {
      const bin = line
        ? makeBin(cat, (i - (cats.length - 1) / 2) * .95, S.ext + .8)
        : makeBin(cat, S.ext + .85 + i * .85, 0);
      bins.set(cat, bin); group.add(bin.group);
    });

    scene.add(group);
    const frame = new THREE.Box3();
    for (const o of group.children) if (!(real && o.geometry?.type === 'PlaneGeometry')) frame.expandByObject(o);
    world = { group, parts, bins, frame: frame.expandByScalar(.1) };
    fit();
    applySelection();
  }

  function select(id) {
    if (id && separated.has(id)) id = null;
    selectedId = id;
    applySelection();
    selectCb(id);
  }

  function separate(id) {
    const p = world?.parts.get(id);
    if (!p || separated.has(id)) return Promise.resolve();
    separated.add(id);
    if (selectedId === id) { selectedId = null; applySelection(); }
    return new Promise((resolve) => flights.push({ id, p, bin: world.bins.get(p.category), start: performance.now(), resolve }));
  }

  const tmp = new THREE.Vector3();
  function stepFlights(now) {
    for (let k = flights.length - 1; k >= 0; k--) {
      const f = flights[k];
      const T = (now - f.start) / 1000, t = Math.min(1, T / .9), e = t * t * (3 - 2 * t);
      tmp.copy(f.p.home).lerp(f.bin.center, e);
      tmp.y += Math.sin(Math.PI * e) * .9;
      f.p.pivot.position.copy(tmp);
      f.p.pivot.scale.setScalar(Math.max(.001, 1 - .8 * e));
      f.p.pivot.rotation.y = e * Math.PI * 2;
      if (t >= 1) f.p.pivot.visible = false;
      const bounce = T > .9 ? Math.max(0, Math.sin((T - .9) * 10) * Math.exp(-(T - .9) * 4)) * .25 : 0;
      f.bin.group.scale.setScalar(1 + bounce);
      if (T > 1.6) { f.bin.group.scale.setScalar(1); flights.splice(k, 1); landed.add(f.id); f.resolve(); }
    }
  }

  // 틀렸을 때 부품을 좌우로 흔든다
  function shake(id) {
    const p = world?.parts.get(id);
    if (p) shakes.push({ p, start: performance.now() });
  }
  function stepShakes(now) {
    for (let k = shakes.length - 1; k >= 0; k--) {
      const { p, start } = shakes[k], T = (now - start) / 1000;
      p.pivot.position.x = p.home.x + (T < .45 ? Math.sin(T * 40) * .06 * (1 - T / .45) : 0);
      if (T >= .45) shakes.splice(k, 1);
    }
  }

  function reset() {
    if (!world) return;
    flights.length = 0; separated.clear(); landed.clear();
    for (const p of world.parts.values()) {
      p.pivot.position.copy(p.home); p.pivot.scale.setScalar(1); p.pivot.rotation.set(0, 0, 0); p.pivot.visible = true;
    }
    for (const b of world.bins.values()) b.group.scale.setScalar(1);
    select(null);
  }

  // 탭 선택(두 손가락 제스처 중에는 무시)
  const ray = new THREE.Raycaster();
  const pointers = new Set();
  let tapStart = null;
  canvas.addEventListener('pointerdown', (e) => { pointers.add(e.pointerId); tapStart = pointers.size === 1 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('pointerup', (e) => {
    const wasTap = tapStart && pointers.size === 1 && Math.hypot(e.clientX - tapStart[0], e.clientY - tapStart[1]) <= 6;
    pointers.delete(e.pointerId); tapStart = null;
    if (!wasTap || !world) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const meshes = [...world.parts.entries()].filter(([id]) => !separated.has(id)).map(([, p]) => p.mesh);
    const binMeshes = binCb ? [...world.bins.values()].map((b) => b.mesh) : [];
    const hit = ray.intersectObjects([...meshes, ...binMeshes], false)[0]?.object;
    if (hit?.userData.binCat) { binCb(hit.userData.binCat); return; }
    const id = hit?.userData.partId ?? null;
    if (binCb && !id) return; // 연습 중에는 빈 곳을 눌러도 선택을 유지한다
    select(id && id !== selectedId ? id : null);
  });

  let running = true;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false); css.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix(); fit();
    }
    return true;
  }
  renderer.setAnimationLoop((now) => {
    if (!running || !resize()) return;
    stepFlights(now);
    stepShakes(now);
    controls.update();
    renderer.render(scene, camera);
    css.render(scene, camera);
  });

  return {
    show, select, separate, reset,
    onSelect(cb) { selectCb = cb; },
    onBinTap(cb) { binCb = cb; },
    shake,
    setActive(on) { running = on; },
    isSeparated: (id) => separated.has(id),
    isLanded: (id) => landed.has(id),
    snapshot() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
  };
}
