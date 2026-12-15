import {
  commandJiguWalk,
  createJiguPetEngine,
  evolutionFormFor,
  jiguDeform,
  stepJiguPet,
  townLayout8,
  triggerJiguReaction,
  triggerJiguVisitor,
  type JiguPetEngine,
} from "@/domain/jiguPetAgent";
import {
  estimateSunTimes,
  seasonFor,
  sunStateAt,
  timeForPeriod,
  weatherTargets,
  type SunState,
  type TimeMode,
  type WeatherCondition,
  type WeatherData,
} from "@/domain/liveWorld";
import type { CategoryId } from "@/domain/schemas";

export interface PixelSprite {
  w: number;
  h: number;
  palette: Record<string, string>;
  layers: Record<string, string[]>;
}

export interface TownSpritesBundle {
  bins: Record<string, PixelSprite>;
  town: Record<string, PixelSprite>;
  earth: { earth: PixelSprite; earthGray: PixelSprite };
  items?: Record<string, PixelSprite>;
}

const INK = "#2b2b3a";
const STEP = { DEEP: 0, SHADOW: 1, BASE: 2, LIGHT: 3 } as const;
const COOL = 250;
const WARM = 48;

const C = {
  sky1: "#9edcff",
  sky2: "#dff4ff",
  grass: "#7ad487",
  grassD: "#46ad5e",
  dirt: "#d39a5c",
  yellow: "#ffd25e",
  red: "#f26b6b",
  amber: "#fff0c7",
  paper: "#fffdf7",
  green: "#3cbc6c",
  greenL: "#dcf5e3",
  blue: "#2f86cc",
  white: "#ffffff",
} as const;

const MUTED: Record<number, number> = { 1: 0.82, 2: 0.4 };
const SKY_BANDS = 6;
const CLOUD = ["..ooo....", ".ooooooo.", "ooooooooo", ".sssssss."];
const ICON_HEART = [".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."];
const ICON_STAR = ["...y...", "..yyy..", "yyyyyyy", "..yyy..", ".y...y."];
const ICON_LEAF = ["..ggg..", ".ggggg.", "ggg.gg.", ".gg....", "g......"];
const ICON_CROWN = ["y..y..y", "yy.y.yy", "yyyyyyy", "ooooooo"];
const ICON_SPROUT = [".g...g.", "gg.g.gg", "..ggg..", "...g..."];
const ICON_CAP = ["..oooo..", ".oCCCCo.", "oCCCCCCo"];
const ICON_RIBBON = ["oRRo.oRRo", "oRRRooRRR"];

const SKIN_TO_BIN_CAT: Record<string, string> = {
  green: "carton",
  sky: "pet",
  sun: "plastic",
  rose: "general",
};

export type PixelLandmarkId = "cottage" | "kiosk" | "fountain" | "windmill";

const PIXEL_LANDMARK_POS: Record<PixelLandmarkId, { nx: number; ny: number; color: string }> = {
  cottage: { nx: 0.24, ny: 0.44, color: "#ffd25e" },
  kiosk: { nx: 0.36, ny: 0.72, color: "#4cbf72" },
  fountain: { nx: 0.74, ny: 0.68, color: "#5cc5db" },
  windmill: { nx: 0.8, ny: 0.34, color: "#9edcff" },
};

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const toHex = (rgb: number[]) =>
  `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const luma = ([r, g, b]: [number, number, number]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const chroma = (c: [number, number, number]) => (Math.max(...c) - Math.min(...c)) / 255;

function rgbToHsl([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? ((g - b) / d + (g < b ? 6 : 0)) * 60
      : max === g
        ? ((b - r) / d + 2) * 60
        : ((r - g) / d + 4) * 60;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.min(1, Math.max(0, s));
  const ll = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  const [r, g, b] =
    hh < 60
      ? [c, x, 0]
      : hh < 120
        ? [x, c, 0]
        : hh < 180
          ? [0, c, x]
          : hh < 240
            ? [0, x, c]
            : hh < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function hueToward(h: number, target: number, amount: number): number {
  const d = ((target - h + 540) % 360) - 180;
  return Math.abs(d) < amount ? target : h + Math.sign(d) * amount;
}

const rampCache = new Map<string, [string, string, string, string]>();
function ramp(color: string): [string, string, string, string] {
  const cached = rampCache.get(color);
  if (cached) return cached;
  const c = hex(color);
  const [h, s, l] = rgbToHsl(c);
  const ch = chroma(c);
  const neutral = s < 0.08 || ch < 0.1;
  const k = Math.min(s, ch * 1.6);
  const shadowHue = neutral ? COOL : hueToward(h, COOL, Math.min(12, 6 + 8 * k));
  const deepHue = neutral ? COOL : hueToward(h, COOL, Math.min(l > 0.7 ? 14 : 20, 12 + 10 * k));
  const lightHue = neutral ? WARM : hueToward(h, WARM, 8 + 8 * k);
  const shadowL = l - Math.min(0.16, l * 0.2 + 0.015);
  const deepL = l - Math.min(0.3, l * 0.4 + 0.03);
  const capped = (hh: number, want: number, ll: number): [number, number, number] => {
    const limit = ch + (l > 0.7 ? 0 : 0.1);
    const lim = neutral ? Math.max(0.14, limit) : limit;
    let ss = Math.min(want, neutral ? want : s + 0.1);
    let out = hslToRgb(hh, ss, ll);
    for (let i = 0; i < 24 && chroma(out) > lim && ss > 0; i++) {
      ss = Math.max(0, ss - 0.04);
      out = hslToRgb(hh, ss, ll);
    }
    return out;
  };
  let shadow = capped(shadowHue, neutral ? 0.12 : s * 0.72, shadowL);
  let deep = capped(deepHue, neutral ? 0.14 : s * 0.55, deepL);
  let light =
    l >= 0.93
      ? c
      : hslToRgb(lightHue, neutral ? 0.1 : s * 0.9, Math.min(0.93, l + Math.min(0.12, (1 - l) * 0.3) + 0.015));
  for (let i = 0; i < 6 && luma(shadow) >= luma(c) && luma(c) > 0.01; i++) {
    const [, ss, sl] = rgbToHsl(shadow);
    shadow = capped(shadowHue, ss, sl - 0.03);
  }
  for (let i = 0; i < 6 && luma(deep) >= luma(shadow) && luma(shadow) > 0.005; i++) {
    const [, ds, dl] = rgbToHsl(deep);
    deep = capped(deepHue, ds, dl - 0.03);
  }
  if (luma(light) < luma(c)) light = c;
  const res: [string, string, string, string] = [toHex(deep), toHex(shadow), color, toHex(light)];
  rampCache.set(color, res);
  return res;
}

function mute(color: string, amount: number): string {
  if (amount <= 0) return color;
  const [h, s, l] = rgbToHsl(hex(color));
  return toHex(hslToRgb(h, s * (1 - amount), l));
}

function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

function shade(
  sprite: PixelSprite,
  layers: string[],
  opts: { light?: [number, number]; shift?: number; muted?: number } = {},
): Array<Array<string | null>> {
  const { w, h, palette } = sprite;
  const light = opts.light ?? [0, -1];
  const shift = opts.shift ?? 0;
  const mutedAmt = opts.muted ?? 0;
  const keys = Array.from({ length: h }, () => Array<string>(w).fill("."));
  for (const name of layers) {
    const grid = sprite.layers[name];
    if (!grid) continue;
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== ".") keys[y][x] = row[x];
      }
    });
  }
  const color = (k: string) => palette[k];
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && keys[y][x] !== "." && color(keys[y][x]) !== INK && color(keys[y][x]) !== "currentColor";
  const [lx, ly] = light;
  const out: Array<Array<string | null>> = [];
  for (let y = 0; y < h; y++) {
    const row: Array<string | null> = [];
    for (let x = 0; x < w; x++) {
      const k = keys[y][x];
      if (k === ".") {
        row.push(null);
        continue;
      }
      const base = color(k);
      if (!base || base === INK || base === "currentColor") {
        row.push(base === INK ? INK : null);
        continue;
      }
      let step: number = STEP.BASE;
      const isLit = !solid(x + lx, y + ly);
      const isAway = !solid(x - lx, y - ly);
      if (isLit && !isAway) step = STEP.LIGHT;
      else if (isAway && !isLit) step = !solid(x, y + 1) ? STEP.DEEP : STEP.SHADOW;
      step = Math.max(0, Math.min(3, step + shift));
      row.push(mute(ramp(base)[step], mutedAmt));
    }
    out.push(row);
  }
  return out;
}

function paint(ctx: CanvasRenderingContext2D, shaded: Array<Array<string | null>>, ox: number, oy: number, k = 1) {
  for (let y = 0; y < shaded.length; y++) {
    const row = shaded[y];
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x * k, oy + y * k, k, k);
    }
  }
}

function paintMask(g: CanvasRenderingContext2D, mask: string[], ox: number, oy: number, cmap: Record<string, string>, k = 1) {
  mask.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || !cmap[ch]) continue;
      g.fillStyle = cmap[ch];
      g.fillRect(ox + x * k, oy + y * k, k, k);
    }
  });
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function skyColors(anchors: string[]): string[] {
  return Array.from({ length: SKY_BANDS }, (_, i) => {
    const t = (i / (SKY_BANDS - 1)) * (anchors.length - 1);
    const k = Math.min(anchors.length - 2, Math.floor(t));
    return mix(anchors[k], anchors[k + 1], t - k);
  });
}

let spritesCache: TownSpritesBundle | null = null;
export async function loadTownSprites(): Promise<TownSpritesBundle> {
  if (spritesCache) return spritesCache;
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  const res = await fetch(`${base.replace(/\/?$/, "/")}data/town/sprites.json`);
  if (!res.ok) throw new Error(`스프라이트 로드 실패 (${res.status})`);
  spritesCache = (await res.json()) as TownSpritesBundle;
  return spritesCache;
}

export interface TownPixelSceneController {
  resize: (widthPx: number, heightPx: number) => void;
  setLevel: (level: number) => void;
  setBinAppearance: (skin: string, hat: string) => void;
  setTimeMode: (mode: TimeMode) => void;
  setWeather: (w: WeatherData) => void;
  setLocation: (lat: number, lon: number) => void;
  handleTapAt: (clientX: number, clientY: number) => "pet" | "bin" | "landmark" | "walk" | "miss";
  triggerCelebrate: (kind: "pet" | "dispose" | "talk", cat?: CategoryId) => void;
  triggerBinHappy: () => void;
  triggerLandmark: (id: PixelLandmarkId) => void;
  getPetState: () => JiguPetEngine;
  dispose: () => void;
}

export function createTownPixelScene(
  canvas: HTMLCanvasElement,
  sprites: TownSpritesBundle,
  opts: {
    reducedMotion?: boolean;
    transparentBackdrop?: boolean;
    /** 2.5D 파노라마 원화의 실제 길·초원 위에 직접 접지해 그린다 (공중 타일 판 제거) */
    panoramaGrounded?: boolean;
    onPetTap?: () => void;
    onBinTap?: () => void;
    onLandmarkTap?: (id: PixelLandmarkId) => void;
    onParallax?: (nx: number, ny: number) => void;
  } = {},
): TownPixelSceneController {
  const ctx = canvas.getContext("2d")!;
  const reducedMotion = opts.reducedMotion ?? false;
  const transparentBackdrop = opts.transparentBackdrop ?? false;
  const panoramaGrounded = opts.panoramaGrounded ?? false;
  const pet = createJiguPetEngine();

  // 꾸미기 연동 통 친구 캐릭터 상태 (지구이 옆 길·초원을 함께 산책)
  const binBuddy = {
    x: 5.1,
    y: 4.8,
    tx: 5.1,
    ty: 4.8,
    skin: "green",
    hat: "none",
    happyTimer: 0,
    idleTimer: 2.2,
  };
  const landmarkBursts: Array<{ x: number; y: number; color: string; age: number; maxAge: number }> = [];

  const mixState = { cloud: 0.15, rain: 0, snow: 0, fog: 0, thunder: 0, wind: 7, wet: 0, snowCover: 0 };
  let targetW = weatherTargets("clear", 0.3, 7);
  let flash = 0;

  const drops = Array.from({ length: 72 }, (_, i) => ({
    x: (i * 37.3) % 1,
    y: (i * 19.7) % 1,
    speed: 0.9 + (i % 5) * 0.22,
    len: 4 + (i % 3) * 2,
    phase: (i * 0.43) % 1,
  }));
  const splashes = Array.from({ length: 18 }, (_, i) => ({
    tx: (i * 13 + 3) % 8,
    ty: (i * 5 + 1) % 8,
    phase: (i * 0.17) % 1,
  }));

  const ambient = {
    clouds: [
      { x: 18, y: 0.22, speed: 3.2 },
      { x: 96, y: 0.44, speed: 2.4 },
      { x: 158, y: 0.16, speed: 4.0 },
      { x: 64, y: 0.62, speed: 1.9 },
    ],
    birds: [
      { x: 10, y: 0.45, speed: 16, flap: 0 },
      { x: 120, y: 0.3, speed: 13, flap: 1.4 },
    ],
    butterflies: [
      { cx: 3.2, cy: 3.5, rx: 1.2, ry: 0.8, phase: 0.2, speed: 1.1 },
      { cx: 5.5, cy: 6.2, rx: 1.0, ry: 0.7, phase: 2.4, speed: 1.35 },
    ],
    fireflies: Array.from({ length: 10 }, (_, i) => ({
      tx: ((i * 2.3) % 7) + 0.5,
      ty: ((i * 1.7) % 6) + 1.0,
      phase: i * 0.9,
      speed: 0.7 + (i % 3) * 0.3,
    })),
    drifts: Array.from({ length: 12 }, (_, i) => ({
      x: (i * 17.3) % 1,
      y: (i * 23.1) % 1,
      speed: 0.08 + (i % 4) * 0.03,
      phase: i * 0.7,
    })),
    smoke: Array.from({ length: 6 }, (_, i) => ({
      age: i / 6,
      drift: (i % 2 === 0 ? 1 : -1) * 0.4,
    })),
  };

  const TILE_H = 18;
  const PROP = 2;
  const s: {
    level: number;
    timeMode: TimeMode;
    lat: number;
    lon: number;
    W: number;
    H: number;
    x0: number;
    y0: number;
    gridW: number;
    gridH: number;
    horizon: number;
    tileW: number;
    elapsed: number;
    sun: SunState;
    season: ReturnType<typeof seasonFor>;
  } = {
    level: 1,
    timeMode: "auto",
    lat: 37.5665,
    lon: 126.978,
    W: 196,
    H: 220,
    x0: 6,
    y0: 56,
    gridW: 184,
    gridH: 144,
    horizon: 60,
    tileW: 23,
    elapsed: 0,
    sun: sunStateAt(new Date(), ...(() => {
      const t = estimateSunTimes(new Date(), 37.5665, 126.978);
      return [t.sunrise, t.sunset] as const;
    })()),
    season: seasonFor(new Date()),
  };

  const shadeCache = new Map<string, Array<Array<string | null>>>();

  const refreshSun = () => {
    const now = s.timeMode === "auto" ? new Date() : timeForPeriod(s.timeMode);
    const { sunrise, sunset } = estimateSunTimes(now, s.lat, s.lon);
    s.sun = sunStateAt(now, sunrise, sunset);
    s.season = seasonFor(now);
  };

  const muted = () => MUTED[s.level] ?? 0;
  const tone = (color: string, step = 2) => {
    const wetDim = mixState.wet > 0.35 ? -1 : 0;
    const base = ramp(color)[Math.max(0, Math.min(3, step + s.sun.shift + (color === C.dirt ? wetDim : 0)))];
    return mute(base, Math.min(0.92, muted() + mixState.cloud * 0.14));
  };

  const lightWindows = (shaded: Array<Array<string | null>>) =>
    shaded.map((row) =>
      row.map((c) => {
        if (!c || c === INK) return c;
        const [r, , b] = hex(c);
        return b > r + 20 && b > 150 ? C.yellow : c;
      }),
    );

  const lit = (name: string) => {
    const key = `${name}/${s.sun.period}/${s.level}`;
    const existing = shadeCache.get(key);
    if (existing) return existing;
    const spr = sprites.town[name];
    let out = shade(spr, ["base"], { light: s.sun.light, shift: s.sun.shift, muted: muted() });
    if (s.sun.glow > 0.45 && (name === "house" || name === "apt")) out = lightWindows(out);
    shadeCache.set(key, out);
    return out;
  };

  const geometry = () => {
    if (panoramaGrounded) {
      s.tileW = Math.max(18, Math.floor((s.W * 0.8) / 8));
      s.gridW = s.tileW * 8;
      s.gridH = Math.round(s.H * 0.3);
      s.x0 = Math.floor((s.W - s.gridW) / 2);
      s.y0 = Math.floor(s.H * 0.56);
      s.horizon = Math.floor(s.H * 0.44);
      return;
    }
    s.tileW = Math.max(18, Math.min(25, Math.floor((s.W - 14) / 8)));
    s.gridW = s.tileW * 8;
    s.gridH = TILE_H * 8;
    s.x0 = Math.floor((s.W - s.gridW) / 2);
    s.y0 = Math.max(42, Math.floor((s.H - s.gridH - 36) * 0.56));
    s.horizon = s.y0 + 4;
  };

  /** 2.5D 원근 투영: 안쪽(ty=0)은 좁고 작게, 앞쪽(ty=7)은 넓고 크게 파노라마 길 위에 밀착 */
  const depthScaleAt = (ty: number): number => {
    if (!panoramaGrounded) return 1;
    const t = Math.max(0, Math.min(1, ty / 7));
    return 0.82 + t * 0.42;
  };

  const cellAnchor = (x: number, y: number): [number, number] => {
    if (panoramaGrounded) {
      const t = Math.max(0, Math.min(1, y / 7));
      const span = s.W * (0.64 + t * 0.24);
      const left = (s.W - span) / 2;
      const ax = left + ((x + 0.5) / 8) * span;
      const ay = s.H * (0.58 + t * 0.29);
      return [Math.round(ax), Math.round(ay)];
    }
    return [
      Math.round(s.x0 + x * s.tileW + s.tileW / 2),
      Math.round(s.y0 + y * TILE_H + TILE_H - 4),
    ];
  };

  const isPath = (tx: number, ty: number) => ty === 4 || (tx === 6 && ty > 4);
  const isPond = (tx: number, ty: number) => s.level >= 5 && ((tx === 1 && ty === 2) || (tx === 2 && ty === 2));

  function drawSky(g: CanvasRenderingContext2D) {
    const p = s.sun.period;
    const anchors =
      p === "morning"
        ? [C.sky1, C.sky2, C.amber]
        : p === "sunset"
          ? [ramp(C.sky1)[0], ramp(C.red)[3], C.amber]
          : p === "night"
            ? [INK, ramp(ramp(C.sky1)[0])[0]]
            : [ramp(C.sky1)[1], C.sky1, C.sky2];
    const bands = skyColors(anchors).map((c) => mute(c, Math.min(0.9, muted() + mixState.cloud * 0.35)));
    const band = Math.ceil(s.horizon / SKY_BANDS);

    if (transparentBackdrop || panoramaGrounded) {
      g.clearRect(0, 0, s.W, s.H);
    } else {
      g.fillStyle = bands[SKY_BANDS - 1];
      g.fillRect(0, 0, s.W, s.H);
      bands.forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect(0, i * band, s.W, band);
        if (i === 0) return;
        for (let dy = 0; dy < 2; dy++) {
          for (let x = (dy + i) % 2; x < s.W; x += 2) {
            g.fillStyle = dy === 0 ? bands[i - 1] : c;
            g.fillRect(x, i * band + dy - 1, 1, 1);
          }
        }
      });
    }

    if (panoramaGrounded) {
      // 2.5D 원화가 이미 풍부한 하늘과 구름을 가지므로 밤 별빛과 부드러운 대기 요소만 자연스럽게 얹는다.
      if (s.sun.night > 0.55) {
        for (let i = 0; i < 28; i++) {
          const sx = Math.floor(hash(i, 7) * s.W);
          const sy = Math.floor(6 + hash(i, 11) * Math.max(18, s.horizon - 16));
          const blink = Math.floor(s.elapsed * 2 + i) % 5 === 0;
          g.fillStyle = blink ? C.yellow : C.paper;
          g.fillRect(sx, sy, 1, 1);
        }
      }
      return;
    }

    const arcX = Math.round(16 + s.sun.progress * (s.W - 32));
    const arcY = Math.round(s.horizon - 16 - Math.sin(Math.PI * s.sun.progress) * Math.max(20, s.horizon - 36));
    if (s.sun.night > 0.55) {
      for (let i = 0; i < 32; i++) {
        const sx = Math.floor(hash(i, 7) * s.W);
        const sy = Math.floor(6 + hash(i, 11) * Math.max(18, s.horizon - 22));
        const blink = Math.floor(s.elapsed * 2 + i) % 5 === 0;
        g.fillStyle = blink ? C.yellow : C.paper;
        g.fillRect(sx, sy, 1, 1);
      }
      g.fillStyle = C.yellow;
      g.fillRect(arcX - 4, arcY - 4, 8, 8);
      if (!transparentBackdrop) {
        g.fillStyle = bands[0];
        g.fillRect(arcX - 1, arcY - 4, 5, 5);
      }
    } else if (mixState.cloud < 0.85) {
      g.fillStyle = C.amber;
      g.fillRect(arcX - 6, arcY - 6, 12, 12);
      g.fillStyle = C.yellow;
      g.fillRect(arcX - 4, arcY - 4, 8, 8);
    }

    if (s.sun.night < 0.85) {
      const visibleClouds = mixState.cloud > 0.45 ? ambient.clouds.length : 3;
      for (let i = 0; i < visibleClouds; i++) {
        const cl = ambient.clouds[i];
        const cx = Math.floor(cl.x) - 18;
        const cy = Math.floor(12 + cl.y * Math.max(16, s.horizon - 36));
        const topC = mute(mixState.cloud > 0.65 ? C.sky2 : C.paper, muted());
        const botC = mute(ramp(C.sky2)[1], muted());
        CLOUD.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) {
            const k = row[rx];
            if (k === ".") continue;
            g.fillStyle = k === "o" ? topC : botC;
            g.fillRect(cx + rx * PROP, cy + ry * PROP, PROP, PROP);
          }
        });
      }
    }
  }

  function drawHills(g: CanvasRenderingContext2D) {
    if (transparentBackdrop || panoramaGrounded) return;
    const layers: Array<[string, number, number, number]> = [
      [C.grassD, 0, 14, 0.08],
      [C.grassD, 1, 8, 0.14],
    ];
    for (const [color, step, height, freq] of layers) {
      g.fillStyle = tone(color, step);
      for (let x = 0; x < s.W; x++) {
        const top = s.horizon - Math.round(height * (0.55 + 0.45 * Math.sin(x * freq + step * 2)));
        g.fillRect(x, top, 1, s.horizon - top + 2);
      }
    }
  }

  function drawIsland(g: CanvasRenderingContext2D) {
    if (panoramaGrounded) return;
    const { x0, y0, gridW, gridH } = s;
    const wave = Math.floor(s.elapsed * 3) % 4;
    const snowOn = mixState.snowCover > 0.25;

    for (let ty = 0; ty < 8; ty++) {
      for (let tx = 0; tx < 8; tx++) {
        const left = x0 + tx * s.tileW;
        const top = y0 + ty * TILE_H;
        const path = isPath(tx, ty);
        const pond = isPond(tx, ty);

        if (pond) {
          g.fillStyle = tone(C.blue, 2);
          g.fillRect(left, top, s.tileW, TILE_H);
          g.fillStyle = tone(C.sky1, 3);
          g.fillRect(left + 3 + wave, top + 5, 6, 1);
          g.fillRect(left + 10 - wave, top + 11, 5, 1);
          g.fillStyle = tone(C.grassD, 1);
          g.fillRect(left, top, s.tileW, 1);
          continue;
        }

        const baseCol = snowOn && !path ? C.paper : path ? C.dirt : C.grass;
        g.fillStyle = tone(baseCol, 2);
        g.fillRect(left, top, s.tileW, TILE_H);

        for (let i = 0; i < (path ? 4 : 6); i++) {
          const px = left + 1 + Math.floor(hash(tx * 8 + ty, i) * (s.tileW - 3));
          const py = top + 1 + Math.floor(hash(ty * 8 + tx, i + 9) * (TILE_H - 3));
          if (path) {
            g.fillStyle = tone(C.dirt, i % 2 ? 1 : 3);
            g.fillRect(px, py, 1, 1);
          } else {
            const sway = !reducedMotion && Math.sin(s.elapsed * 2.5 + tx + ty) > 0.5 ? 1 : 0;
            g.fillStyle = tone(snowOn ? C.sky2 : C.grass, 3);
            g.fillRect(px + sway, py, 1, 1);
            g.fillStyle = tone(snowOn ? C.sky1 : C.grassD, 1);
            g.fillRect(px + 1, py + 1, 1, 1);
          }
        }
        g.fillStyle = tone(baseCol, 1);
        for (let i = 0; i < s.tileW; i += 4) g.fillRect(left + i, top + TILE_H - 1, 1, 1);
      }
    }

    g.fillStyle = tone(snowOn ? C.white : C.grass, 3);
    g.fillRect(x0, y0, gridW, 1);
    if (transparentBackdrop) {
      g.fillStyle = INK;
      g.fillRect(x0 - 1, y0 - 1, gridW + 2, 1);
      g.fillRect(x0 - 1, y0, 1, gridH + 14);
      g.fillRect(x0 + gridW, y0, 1, gridH + 14);
    }
    const front = y0 + gridH;
    g.fillStyle = tone(C.grassD, 1);
    g.fillRect(x0, front, gridW, 2);
    let y = front + 2;
    for (const [step, h] of [[2, 4], [1, 5], [0, 3]] as const) {
      g.fillStyle = tone(C.dirt, step);
      g.fillRect(x0, y, gridW, h);
      y += h;
    }
    g.fillStyle = tone(C.dirt, 0);
    for (let i = 1; i <= 4; i++) g.fillRect(x0 + i * 12, y + (i - 1) * 2, Math.max(8, gridW - i * 24), 2);
    if (transparentBackdrop) {
      g.fillStyle = "rgba(25, 32, 48, 0.24)";
      g.fillRect(x0 + 18, y + 10, Math.max(12, gridW - 36), 3);
    }
  }

  function drawPiece(g: CanvasRenderingContext2D, piece: string, x: number, y: number) {
    const spr = sprites.town[piece];
    if (!spr || piece === "bird" || piece === "butterfly") return;
    // 2.5D 파노라마 원화가 집·나무·꽃을 이미 고퀄리티로 표현하므로, 접지 모드에서는 길 위 쓰레기와 반짝임만 배치한다.
    if (panoramaGrounded && piece !== "litterCan" && piece !== "sparkle") return;
    if (piece === "sparkle" && Math.floor(s.elapsed * 3) % 2 === 1) return;
    const [ax, ay] = cellAnchor(x, y);
    const k = panoramaGrounded ? Math.max(1, Math.round(PROP * depthScaleAt(y))) : PROP;
    const w = spr.w * k;
    const h = spr.h * k;
    const sway =
      (piece === "tree" || piece === "bigTree" || piece === "flowerP") && !reducedMotion
        ? Math.round(Math.sin(s.elapsed * (1.8 + mixState.wind * 0.08) + x * 1.7) * 0.8)
        : 0;
    const floatY = piece === "sparkle" ? 10 : 0;
    if (!floatY) {
      g.fillStyle = panoramaGrounded ? "rgba(24, 34, 28, 0.34)" : tone(C.grassD, 0);
      g.fillRect(ax - Math.floor(w / 2) + 2, ay, w - 4, 2);
    }
    paint(g, lit(piece), ax - Math.floor(w / 2) + sway, ay - h + 1 - floatY, k);

    if (!panoramaGrounded && piece === "house" && s.level >= 3 && !reducedMotion) {
      for (const sm of ambient.smoke) {
        const sx = Math.round(ax + 4 + sm.drift * sm.age * 8);
        const sy = Math.round(ay - h - 2 - sm.age * 12);
        g.fillStyle = sm.age > 0.6 ? C.sky2 : C.paper;
        g.fillRect(sx, sy, sm.age > 0.5 ? 2 : 3, 2);
      }
    }
  }

  function drawPetActor(g: CanvasRenderingContext2D) {
    const [ax, ay] = cellAnchor(pet.x, pet.y);
    const form = evolutionFormFor(s.level);
    const def = jiguDeform(pet, reducedMotion);
    const spr = sprites.earth[s.level === 1 ? "earthGray" : "earth"];
    const shaded = shade(spr, ["base"], { light: s.sun.light, shift: s.sun.shift, muted: s.level === 1 ? 0.5 : 0 });
    const k = panoramaGrounded ? Math.max(2, Math.round(2.2 * depthScaleAt(pet.y))) : 2;
    const w = spr.w * k;
    const h = spr.h * k;

    const shW = Math.max(10, w - 4 - def.liftPx * 2);
    g.fillStyle = panoramaGrounded ? "rgba(22, 30, 26, 0.36)" : tone(C.grassD, 0);
    g.fillRect(ax - Math.floor(shW / 2), ay, shW, 3);
    if (panoramaGrounded) {
      g.fillStyle = "rgba(22, 30, 26, 0.2)";
      g.fillRect(ax - Math.floor(shW / 2) - 2, ay + 1, shW + 4, 2);
    }

    if (form.form >= 3 && !reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const ang = s.elapsed * 2.2 + (i * Math.PI) / 2;
        const ox = Math.round(ax + Math.cos(ang) * 14);
        const oy = Math.round(ay - 12 + Math.sin(ang) * 5 - def.liftPx);
        g.fillStyle = i % 2 === 0 ? C.yellow : C.greenL;
        g.fillRect(ox, oy, 2, 2);
      }
    }

    const ox = Math.round(ax - w / 2);
    const oy = Math.round(ay - h + 2 - def.liftPx);
    for (let ry = 0; ry < shaded.length; ry++) {
      const row = shaded[ry];
      for (let rx = 0; rx < row.length; rx++) {
        const col = row[rx];
        if (!col) continue;
        const drawX = pet.facing < 0 ? spr.w - 1 - rx : rx;
        g.fillStyle = col;
        g.fillRect(ox + drawX * k, oy + ry * k, k, k);
      }
    }

    if (form.aura === "sprout") {
      paintMask(g, ICON_SPROUT, ax - 3, oy - 5, { g: C.green }, 1);
    } else if (form.aura === "petals") {
      paintMask(g, ICON_LEAF, ax - 3, oy - 6, { g: C.green }, 1);
      g.fillStyle = C.yellow;
      g.fillRect(ax + 3, oy - 5, 2, 2);
    } else if (form.aura === "crown") {
      paintMask(g, ICON_CROWN, ax - 4, oy - 6, { y: C.yellow, o: INK }, 1);
    }

    if (pet.emote) {
      const bx = ax - 7;
      const by = oy - 18;
      g.fillStyle = INK;
      g.fillRect(bx - 1, by - 1, 15, 13);
      g.fillStyle = C.white;
      g.fillRect(bx, by, 13, 11);
      g.fillStyle = INK;
      g.fillRect(ax - 1, by + 12, 3, 2);
      if (pet.emote === "heart") paintMask(g, ICON_HEART, bx + 3, by + 2, { r: C.red }, 1);
      else if (pet.emote === "star") paintMask(g, ICON_STAR, bx + 3, by + 3, { y: C.yellow }, 1);
      else if (pet.emote === "leaf") paintMask(g, ICON_LEAF, bx + 3, by + 3, { g: C.green }, 1);
      else if (pet.emote === "zzz") {
        g.fillStyle = C.blue;
        g.fillRect(bx + 3, by + 4, 3, 1);
        g.fillRect(bx + 4, by + 5, 1, 1);
        g.fillRect(bx + 3, by + 6, 3, 1);
        g.fillRect(bx + 7, by + 2, 3, 1);
        g.fillRect(bx + 8, by + 3, 1, 1);
        g.fillRect(bx + 7, by + 4, 3, 1);
      } else {
        g.fillStyle = C.green;
        g.fillRect(bx + 3, by + 5, 2, 2);
        g.fillRect(bx + 6, by + 5, 2, 2);
        g.fillRect(bx + 9, by + 5, 2, 2);
      }
    }

    if (pet.visitor && sprites.bins[pet.visitor.cat]) {
      const [vx, vy] = cellAnchor(pet.visitor.x, pet.visitor.y);
      const vk = panoramaGrounded ? Math.max(1, Math.round(1.35 * depthScaleAt(pet.visitor.y))) : 1;
      const vSpr = sprites.bins[pet.visitor.cat];
      const vShaded = shade(vSpr, ["base", "face-h"], { light: s.sun.light, shift: s.sun.shift });
      const vLid = shade(vSpr, ["lid"], { light: s.sun.light, shift: s.sun.shift });
      const lidJump = Math.floor(s.elapsed * 6) % 2 === 0 ? -3 * vk : 0;
      const vw = vSpr.w * vk;
      const vh = vSpr.h * vk;
      g.fillStyle = panoramaGrounded ? "rgba(22, 30, 26, 0.34)" : tone(C.grassD, 0);
      g.fillRect(vx - Math.floor(vw / 2) + 2, vy, Math.max(10, vw - 4), 2);
      paint(g, vShaded, vx - Math.floor(vw / 2), vy - vh + 1, vk);
      paint(g, vLid, vx - Math.floor(vw / 2), vy - vh + 1 + lidJump, vk);
    }

    for (const b of pet.bursts) {
      const [bx, by] = cellAnchor(b.x, b.y);
      const px = Math.round(bx + b.ox);
      const py = Math.round(by + b.oy);
      const col = b.kind === "heart" ? C.red : b.kind === "leaf" ? C.green : C.yellow;
      g.fillStyle = col;
      g.fillRect(px, py, 3, 3);
      g.fillStyle = C.white;
      g.fillRect(px, py, 1, 1);
    }
  }

  function drawBinBuddyActor(g: CanvasRenderingContext2D) {
    const cat = SKIN_TO_BIN_CAT[binBuddy.skin] ?? "carton";
    const bSpr = sprites.bins[cat] ?? sprites.bins.carton ?? Object.values(sprites.bins)[0];
    if (!bSpr) return;
    const [bx, by] = cellAnchor(binBuddy.x, binBuddy.y);
    const bk = panoramaGrounded ? Math.max(1, Math.round(1.15 * depthScaleAt(binBuddy.y))) : 1;
    const happy = binBuddy.happyTimer > 0;
    const walking = Math.hypot(binBuddy.tx - binBuddy.x, binBuddy.ty - binBuddy.y) > 0.08;
    const bouncePx = happy
      ? Math.round(Math.abs(Math.sin(binBuddy.happyTimer * Math.PI * 3.5)) * 6)
      : walking && !reducedMotion
        ? Math.round(Math.abs(Math.sin(s.elapsed * 9)) * 2)
        : 0;
    const lidLift = happy
      ? -Math.round(Math.abs(Math.sin(binBuddy.happyTimer * Math.PI * 5)) * 3 * bk)
      : walking && !reducedMotion
        ? -(Math.floor(s.elapsed * 7) % 2) * bk
        : 0;

    const bShaded = shade(bSpr, ["base", happy ? "face-h" : "face-n"], { light: s.sun.light, shift: s.sun.shift });
    const bLid = shade(bSpr, ["lid"], { light: s.sun.light, shift: s.sun.shift });
    const bw = bSpr.w * bk;
    const bh = bSpr.h * bk;

    g.fillStyle = panoramaGrounded ? "rgba(22, 30, 26, 0.34)" : tone(C.grassD, 0);
    g.fillRect(bx - Math.floor(bw / 2) + 2, by, Math.max(10, bw - 4), 2);
    const ox = Math.round(bx - bw / 2);
    const oy = Math.round(by - bh + 1 - bouncePx);
    paint(g, bShaded, ox, oy, bk);
    paint(g, bLid, ox, oy + lidLift, bk);

    // 장착한 모자(sprout / cap / ribbon / crown)
    const hatY = oy + lidLift - 4;
    if (binBuddy.hat === "sprout") {
      paintMask(g, ICON_SPROUT, bx - 3, hatY, { g: C.green }, 1);
    } else if (binBuddy.hat === "cap") {
      paintMask(g, ICON_CAP, bx - 4, hatY + 1, { o: INK, C: "#3e98e0" }, 1);
    } else if (binBuddy.hat === "ribbon") {
      paintMask(g, ICON_RIBBON, bx - 4, hatY + 2, { o: INK, R: "#ff7a93" }, 1);
    } else if (binBuddy.hat === "crown") {
      paintMask(g, ICON_CROWN, bx - 4, hatY, { y: C.yellow, o: INK }, 1);
    }

    if (happy) {
      paintMask(g, ICON_STAR, bx - 3, hatY - 8, { y: C.yellow }, 1);
    }
  }

  function drawLandmarkBursts(g: CanvasRenderingContext2D) {
    for (const lb of landmarkBursts) {
      const progress = lb.age / lb.maxAge;
      const rad = 4 + progress * 16;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + progress * 2.4;
        const px = Math.round(lb.x + Math.cos(a) * rad);
        const py = Math.round(lb.y + Math.sin(a) * rad * 0.7 - progress * 8);
        g.fillStyle = i % 2 === 0 ? lb.color : C.white;
        g.fillRect(px, py, 2, 2);
      }
    }
  }

  function drawAmbientAndWeather(g: CanvasRenderingContext2D) {
    if (s.level >= 4 && s.sun.night < 0.7 && mixState.rain < 0.3) {
      const count = s.level >= 7 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const bf = ambient.butterflies[i];
        const [bx, by] = cellAnchor(bf.cx + Math.cos(bf.phase) * bf.rx, bf.cy + Math.sin(bf.phase * 1.4) * bf.ry);
        const wing = Math.floor(s.elapsed * 8 + i) % 2;
        g.fillStyle = i === 0 ? C.yellow : C.sky1;
        g.fillRect(bx - 2, by - 12 - wing, 2, 2);
        g.fillRect(bx + 1, by - 12 - wing, 2, 2);
        g.fillStyle = INK;
        g.fillRect(bx, by - 11, 1, 2);
      }
    }

    if (s.level >= 6 && s.sun.night < 0.75) {
      for (const b of ambient.birds) {
        const bx = Math.round(b.x);
        const by = Math.round(16 + b.y * Math.max(16, s.horizon - 32));
        const flap = Math.floor(b.flap) % 2;
        g.fillStyle = C.paper;
        g.fillRect(bx, by, 3, 1);
        g.fillRect(bx - 2, by - (flap ? 1 : -1), 2, 1);
        g.fillRect(bx + 3, by - (flap ? 1 : -1), 2, 1);
      }
    }

    if (s.level >= 3 && s.sun.night > 0.55) {
      const n = Math.min(ambient.fireflies.length, s.level + 2);
      for (let i = 0; i < n; i++) {
        const ff = ambient.fireflies[i];
        if (Math.sin(ff.phase * 2.2) <= 0) continue;
        const [fx, fy] = cellAnchor(ff.tx + Math.sin(ff.phase) * 0.4, ff.ty + Math.cos(ff.phase * 0.8) * 0.3);
        g.fillStyle = C.yellow;
        g.fillRect(fx, fy - 8, 2, 2);
      }
    }

    if (s.level >= 5 && mixState.rain < 0.2 && mixState.snow < 0.2) {
      const driftCol = s.season === "spring" ? C.amber : s.season === "autumn" ? C.dirt : C.greenL;
      for (let i = 0; i < 6; i++) {
        const d = ambient.drifts[i];
        g.fillStyle = driftCol;
        g.fillRect(Math.round(d.x * s.W), Math.round(28 + d.y * (s.H - 40)), 2, 1);
      }
    }

    if (mixState.rain > 0.05) {
      const n = Math.floor(drops.length * Math.min(1, mixState.rain));
      g.fillStyle = C.sky2;
      for (let i = 0; i < n; i++) {
        const d = drops[i];
        g.fillRect(Math.round(d.x * s.W), Math.round(d.y * s.H), 1, d.len);
      }
      g.fillStyle = C.paper;
      for (const sp of splashes) {
        if (sp.phase > 0.6) continue;
        const [sx, sy] = cellAnchor(sp.tx, sp.ty);
        const r = Math.round(sp.phase * 5);
        g.fillRect(sx - r, sy, 1, 1);
        g.fillRect(sx + r, sy, 1, 1);
      }
    } else if (mixState.snow > 0.05) {
      const n = Math.floor(drops.length * Math.min(1, mixState.snow));
      g.fillStyle = C.white;
      for (let i = 0; i < n; i++) {
        const d = drops[i];
        g.fillRect(Math.round(d.x * s.W), Math.round(d.y * s.H), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
    }

    if (flash > 0.1) {
      g.fillStyle = C.white;
      g.globalAlpha = flash * 0.35;
      g.fillRect(0, 0, s.W, s.H);
      g.globalAlpha = 1;
    }
  }

  function renderFrame() {
    ctx.imageSmoothingEnabled = false;
    drawSky(ctx);
    drawHills(ctx);
    drawIsland(ctx);
    const pieces = townLayout8(s.level);
    if (!panoramaGrounded && s.sun.glow >= 0.35) {
      ctx.fillStyle = mute(C.amber, muted());
      for (const p of pieces) {
        if (p.piece !== "house" && p.piece !== "apt") continue;
        const [ax, ay] = cellAnchor(p.x, p.y);
        for (let dy = -2; dy <= 8; dy++) {
          for (let dx = -16; dx <= 16; dx++) {
            if ((dx + dy) % 2 === 0 && (dx * dx) / 256 + (dy * dy) / 64 <= 1) {
              ctx.fillRect(ax + dx, ay + dy, 1, 1);
            }
          }
        }
      }
    }
    let petDrawn = false;
    let binDrawn = false;
    const petZ = Math.round(pet.y) * 8 + Math.round(pet.x) + 1.5;
    const binZ = Math.round(binBuddy.y) * 8 + Math.round(binBuddy.x) + 1.6;
    const drawActorsUpTo = (zLimit: number) => {
      const order: Array<{ z: number; draw: () => void }> = [];
      if (!petDrawn && petZ < zLimit) order.push({ z: petZ, draw: () => { drawPetActor(ctx); petDrawn = true; } });
      if (!binDrawn && binZ < zLimit) order.push({ z: binZ, draw: () => { drawBinBuddyActor(ctx); binDrawn = true; } });
      order.sort((a, b) => a.z - b.z);
      for (const item of order) item.draw();
    };
    for (const p of pieces) {
      drawActorsUpTo(p.z);
      drawPiece(ctx, p.piece, p.x, p.y);
    }
    drawActorsUpTo(Infinity);
    drawLandmarkBursts(ctx);
    drawAmbientAndWeather(ctx);
  }

  let rafId = 0;
  let lastTs = performance.now();
  let disposed = false;
  let inView = true;

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 },
    );
    io.observe(canvas);
  }

  const stepWeather = (dt: number) => {
    const k = 1 - Math.exp(-dt / 1.1);
    mixState.cloud += (targetW.cloud - mixState.cloud) * k;
    mixState.rain += (targetW.rain - mixState.rain) * k;
    mixState.snow += (targetW.snow - mixState.snow) * k;
    mixState.fog += (targetW.fog - mixState.fog) * k;
    mixState.thunder += (targetW.thunder - mixState.thunder) * k;
    mixState.wind += (targetW.wind - mixState.wind) * k;
    mixState.wet =
      mixState.rain > 0.05 ? Math.min(1, mixState.wet + dt * (mixState.rain / 28)) : Math.max(0, mixState.wet - dt / 120);
    mixState.snowCover =
      mixState.snow > 0.05 ? Math.min(1, mixState.snowCover + dt * (mixState.snow / 90)) : Math.max(0, mixState.snowCover - dt / 240);
    flash = mixState.thunder > 0.4 && Math.random() < dt * 0.18 ? 1 : Math.max(0, flash - dt * 3.8);

    const wind = (mixState.wind || 8) * 0.008;
    for (const d of drops) {
      if (mixState.rain > 0.03) {
        d.y = (d.y + dt * d.speed * 1.45) % 1;
        d.x = (d.x + dt * wind * 0.45 + 1) % 1;
      } else if (mixState.snow > 0.03) {
        d.y = (d.y + dt * d.speed * 0.22) % 1;
        d.x = (d.x + dt * (Math.sin(d.y * 12 + d.phase * 6.28) * 0.06 + wind * 0.15) + 1) % 1;
      }
    }
    if (mixState.rain > 0.05) {
      for (const sp of splashes) sp.phase = (sp.phase + dt * 1.8) % 1;
    }
  };

  const stepAmbient = (dt: number) => {
    if (reducedMotion) return;
    const wind = Math.max(0.5, mixState.wind / 10);
    for (const c of ambient.clouds) {
      c.x += c.speed * wind * dt;
      if (c.x > s.W + 30) c.x = -36;
    }
    for (const b of ambient.birds) {
      b.x += b.speed * dt;
      b.flap += dt * 7;
      if (b.x > s.W + 25) b.x = -18;
    }
    for (const bf of ambient.butterflies) bf.phase += dt * bf.speed;
    for (const ff of ambient.fireflies) ff.phase += dt * ff.speed;
    for (const d of ambient.drifts) {
      d.y = (d.y + dt * d.speed) % 1;
      d.x = (d.x + dt * (0.04 * wind + Math.sin(d.y * 9 + d.phase) * 0.03) + 1) % 1;
    }
    for (const sm of ambient.smoke) sm.age = (sm.age + dt * 0.45) % 1;
  };

  const loop = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!document.hidden && inView) {
      s.elapsed += dt;
      stepWeather(dt);
      stepAmbient(dt);
      stepJiguPet(pet, dt, { level: s.level, isNight: s.sun.night > 0.55, reducedMotion });
      // 통 친구 자율 산책 & 반가움 점프
      if (binBuddy.happyTimer > 0) binBuddy.happyTimer = Math.max(0, binBuddy.happyTimer - dt);
      const bdx = binBuddy.tx - binBuddy.x;
      const bdy = binBuddy.ty - binBuddy.y;
      const bDist = Math.hypot(bdx, bdy);
      if (bDist > 0.08) {
        const bStep = Math.min(bDist, dt * 1.15);
        binBuddy.x += (bdx / bDist) * bStep;
        binBuddy.y += (bdy / bDist) * bStep;
      } else {
        binBuddy.idleTimer -= dt;
        if (binBuddy.idleTimer <= 0) {
          binBuddy.idleTimer = 2.8 + Math.random() * 2.4;
          const side = Math.random() > 0.5 ? 1.4 : -1.4;
          binBuddy.tx = Math.max(1.0, Math.min(6.7, pet.x + side));
          binBuddy.ty = Math.max(3.4, Math.min(6.3, pet.y + (Math.random() - 0.5) * 1.4));
        }
      }
      for (let i = landmarkBursts.length - 1; i >= 0; i--) {
        landmarkBursts[i].age += dt;
        if (landmarkBursts[i].age >= landmarkBursts[i].maxAge) landmarkBursts.splice(i, 1);
      }
      if (opts.onParallax) {
        opts.onParallax((pet.x - 3.5) / 3.5, (pet.y - 3.5) / 3.5);
      }
      renderFrame();
    }
    rafId = window.requestAnimationFrame(loop);
  };
  rafId = window.requestAnimationFrame(loop);

  return {
    resize(widthPx, heightPx) {
      const k = Math.max(2, Math.floor(Math.max(300, widthPx) / 200));
      s.W = Math.max(176, Math.round(widthPx / k));
      s.H = Math.max(180, Math.round(heightPx / k));
      canvas.width = s.W;
      canvas.height = s.H;
      geometry();
      renderFrame();
    },
    setLevel(level) {
      const clamped = Math.max(1, Math.min(8, Math.round(level)));
      if (clamped !== s.level) {
        s.level = clamped;
        shadeCache.clear();
      }
    },
    setBinAppearance(skin, hat) {
      binBuddy.skin = skin || "green";
      binBuddy.hat = hat || "none";
    },
    setTimeMode(mode) {
      s.timeMode = mode;
      refreshSun();
      shadeCache.clear();
    },
    setWeather(w: WeatherData) {
      targetW = weatherTargets(w.condition as WeatherCondition, w.intensity, w.windKmh);
    },
    setLocation(lat, lon) {
      s.lat = lat;
      s.lon = lon;
      refreshSun();
      shadeCache.clear();
    },
    handleTapAt(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return "miss";
      const lx = ((clientX - rect.left) / rect.width) * s.W;
      const ly = ((clientY - rect.top) / rect.height) * s.H;
      const [px, py] = cellAnchor(pet.x, pet.y);
      if (Math.hypot(lx - px, ly - (py - 14)) < 24) {
        triggerJiguReaction(pet, "pet");
        opts.onPetTap?.();
        return "pet";
      }
      const [bx, by] = cellAnchor(binBuddy.x, binBuddy.y);
      if (Math.hypot(lx - bx, ly - (by - 14)) < 24) {
        binBuddy.happyTimer = 1.6;
        opts.onBinTap?.();
        return "bin";
      }
      if (panoramaGrounded) {
        // 2.5D 파노라마 배경 위 시설(오두막·수거함·분수·풍차) 터치 반응
        const nx = lx / s.W;
        const ny = ly / s.H;
        const landmarkIds: PixelLandmarkId[] = ["windmill", "cottage", "fountain", "kiosk"];
        for (const id of landmarkIds) {
          const pos = PIXEL_LANDMARK_POS[id];
          if (Math.hypot(nx - pos.nx, ny - pos.ny) < 0.11) {
            landmarkBursts.push({ x: pos.nx * s.W, y: pos.ny * s.H, color: pos.color, age: 0, maxAge: 0.95 });
            opts.onLandmarkTap?.(id);
            return "landmark";
          }
        }
        const t = Math.max(0, Math.min(1, (ly - s.H * 0.56) / (s.H * 0.32)));
        const span = s.W * (0.64 + t * 0.24);
        const left = (s.W - span) / 2;
        const tx = Math.max(0, Math.min(7, Math.floor(((lx - left) / span) * 8)));
        const ty = Math.max(0, Math.min(7, Math.round(t * 7)));
        if (commandJiguWalk(pet, 1, tx, ty)) return "walk";
        return "miss";
      }
      const tx = Math.floor((lx - s.x0) / s.tileW);
      const ty = Math.floor((ly - s.y0) / TILE_H);
      if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
        if (commandJiguWalk(pet, s.level, tx, ty)) return "walk";
      }
      return "miss";
    },
    triggerCelebrate(kind, cat) {
      triggerJiguReaction(pet, kind);
      binBuddy.happyTimer = 2.0;
      if (cat) triggerJiguVisitor(pet, cat);
    },
    triggerBinHappy() {
      binBuddy.happyTimer = 1.6;
    },
    triggerLandmark(id) {
      const pos = PIXEL_LANDMARK_POS[id];
      landmarkBursts.push({ x: pos.nx * s.W, y: pos.ny * s.H, color: pos.color, age: 0, maxAge: 0.95 });
    },
    getPetState: () => pet,
    dispose() {
      disposed = true;
      io?.disconnect();
      window.cancelAnimationFrame(rafId);
      shadeCache.clear();
    },
  };
}
