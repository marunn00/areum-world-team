import type { CategoryId, DomainEvent } from "./schemas";
import { WEATHER_LABELS, type WeatherData } from "./liveWorld";

export interface JiguKbItem {
  id: string;
  name: string;
  category: CategoryId;
  keywords: string[];
  steps: string[];
  caution: string;
}

export const JIGU_KB: JiguKbItem[] = [
  {
    id: "pet-clear",
    name: "투명 페트병",
    category: "pet",
    keywords: ["페트", "생수", "음료병", "pet", "투명", "물병", "탄산"],
    steps: ["내용물을 비우고 물로 헹군다", "겉 라벨 비닐을 떼어 비닐류로 분리한다", "찌그러뜨린 뒤 뚜껑을 닫아 투명 페트병 전용함에 넣는다"],
    caution: "유색 페트병은 일반 플라스틱류로 버려야 해요.",
  },
  {
    id: "can-drink",
    name: "음료 캔",
    category: "can",
    keywords: ["캔", "콜라", "맥주캔", "참치캔", "부탄가스", "알루미늄", "고철"],
    steps: ["내용물을 비우고 물로 깨끗이 헹군다", "플라스틱 뚜껑 등 다른 재질은 분리한다", "눌러 부피를 줄인 뒤 캔·고철류로 배출한다"],
    caution: "부탄가스·스프레이 캔은 야외에서 가스를 완전히 뺀 뒤 버려요.",
  },
  {
    id: "milk-carton",
    name: "우유팩·종이팩",
    category: "carton",
    keywords: ["우유", "우유팩", "두유", "주스팩", "멸균팩", "종이팩"],
    steps: ["내용물을 비우고 물로 헹군다", "가위로 펼쳐서 말린다", "일반 종이와 섞지 말고 종이팩 전용함이나 주민센터 교환함에 넣는다"],
    caution: "종이팩은 고급 펄프라 일반 종이류와 섞이면 재활용되지 않아요.",
  },
  {
    id: "box-paper",
    name: "택배 상자",
    category: "paper",
    keywords: ["택배", "상자", "박스", "종이", "신문", "책", "영수증"],
    steps: ["테이프와 운송장 스티커를 모두 떼어낸다", "상자를 납작하게 접는다", "비에 젖지 않게 묶어 종이류로 배출한다"],
    caution: "코팅 전단지·영수증(감열지)·기름 묻은 피자박스는 일반쓰레기예요.",
  },
  {
    id: "glass-jar",
    name: "유리병",
    category: "glass",
    keywords: ["유리", "유리병", "소주병", "맥주병", "잼병", "거울", "깨진"],
    steps: ["내용물을 비우고 헹군다", "금속·플라스틱 뚜껑을 분리한다", "깨지지 않게 주의해 유리병 수거함에 넣는다"],
    caution: "깨진 유리·거울·도자기·내열유리는 종량제나 불연성 마대에 버려요.",
  },
  {
    id: "delivery-pp",
    name: "배달 용기",
    category: "plastic",
    keywords: ["배달", "플라스틱", "용기", "컵", "빨대", "칫솔", "일회용", "기름"],
    steps: ["음식물과 기름기를 세제로 씻어낸다", "물기를 말린 뒤 플라스틱류로 배출한다", "고춧가루 얼룩이 안 지워지면 일반쓰레기로 버린다"],
    caution: "빨대·칫솔·병뚜껑처럼 아주 작은 플라스틱은 일반쓰레기예요.",
  },
  {
    id: "vinyl-pack",
    name: "비닐 포장재",
    category: "vinyl",
    keywords: ["비닐", "과자", "봉지", "라면", "에어캡", "뾱뾱이", "커피봉지", "아이스팩"],
    steps: ["내용물을 털어내고 이물질이 묻은 부분은 헹군다", "흩날리지 않게 모아 비닐류로 배출한다"],
    caution: "젤형 아이스팩은 통째로 일반쓰레기(또는 주민센터 수거함), 물 아이스팩은 물을 버리고 비닐류예요.",
  },
  {
    id: "styro-tray",
    name: "스티로폼",
    category: "styro",
    keywords: ["스티로폼", "발포", "보냉", "트레이", "컵라면"],
    steps: ["테이프·운송장·이물질을 완전히 제거한다", "깨끗한 흰색 스티로폼만 모아 배출한다"],
    caution: "색깔 있는 트레이·국물 묻은 컵라면 용기·과일망은 일반쓰레기예요.",
  },
  {
    id: "battery-lamp",
    name: "폐건전지·폐형광등",
    category: "special",
    keywords: ["건전지", "배터리", "보조배터리", "형광등", "전구", "led", "수거함"],
    steps: ["절대 종량제 봉투에 버리지 않는다", "일정·3D지도 탭에서 가까운 주민센터·전용 수거함을 찾는다", "형광등은 깨지지 않게 원형 그대로 넣는다"],
    caution: "LED 전구나 깨진 형광등은 불연성 일반쓰레기로 배출하는 곳이 많아요.",
  },
  {
    id: "food-bone",
    name: "음식물·뼈·껍질",
    category: "general",
    keywords: ["치킨", "뼈", "닭뼈", "계란", "달걀", "껍질", "양파", "대파", "커피찌꺼기", "티백", "음식물"],
    steps: ["부드러운 음식물만 물기를 짜서 음식물쓰레기로 버린다", "닭뼈·조개껍데기·계란껍데기·양파껍질·커피찌꺼기는 일반쓰레기로 버린다"],
    caution: "동물이 먹으면 탈이 나는 딱딱한 것과 뿌리·씨는 일반쓰레기예요!",
  },
  {
    id: "clothes",
    name: "헌옷·의류",
    category: "special",
    keywords: ["옷", "헌옷", "의류", "신발", "가방", "이불", "베개", "인형"],
    steps: ["입을 수 있는 깨끗한 옷·신발은 물기를 말려 의류수거함에 넣는다", "솜이불·베개·쿠션은 일반쓰레기·대형폐기물로 버린다"],
    caution: "오염되거나 찢어진 옷은 종량제 봉투로 배출해 주세요.",
  },
];

export const TOWN_8_STAGES = [
  { level: 1, min: 0, name: "회색 동네", line: "콜록… 길에 쓰레기가 굴러다니고 하늘이 뿌예. 하나씩 제대로 버려 볼래?" },
  { level: 2, min: 1, name: "첫 정리", line: "오! 길이 조금 깨끗해졌어. 동네 색이 돌아오고 있어." },
  { level: 3, min: 3, name: "새싹 동네", line: "첫 나무들이 자랐어! 공기가 달라졌어." },
  { level: 4, min: 5, name: "초록 골목", line: "나무가 늘었어. 골목이 초록빛이야." },
  { level: 5, min: 8, name: "깨끗한 거리", line: "길에 쓰레기가 거의 안 보여!" },
  { level: 6, min: 12, name: "쉼터 동네", line: "공원이 나무로 꽉 찼어. 잠깐 쉬었다 가자." },
  { level: 7, min: 18, name: "작은 숲", line: "동네 곳곳이 숲이 됐어." },
  { level: 8, min: 25, name: "지구가 웃는 동네", line: "지구가 웃는 동네 완성! 전부 네 덕분이야." },
] as const;

export function computeTown8Stage(completedCount: number) {
  let current: (typeof TOWN_8_STAGES)[number] = TOWN_8_STAGES[0];
  for (const s of TOWN_8_STAGES) if (completedCount >= s.min) current = s;
  const next = TOWN_8_STAGES.find((s) => s.min > completedCount) ?? null;
  return {
    ...current,
    count: completedCount,
    next,
    toNext: next ? next.min - completedCount : 0,
    progress: next ? (completedCount - current.min) / (next.min - current.min) : 1,
  };
}

export function evolutionFormFor(level: number): { form: 1 | 2 | 3 | 4; title: string; aura: "none" | "sprout" | "petals" | "crown" } {
  if (level >= 7) return { form: 4, title: "별빛 수호 지구이", aura: "crown" };
  if (level >= 5) return { form: 3, title: "꽃바람 지구이", aura: "petals" };
  if (level >= 3) return { form: 2, title: "새싹 지구이", aura: "sprout" };
  return { form: 1, title: "아기 지구이", aura: "none" };
}

export interface TownPiece {
  piece: string;
  x: number;
  y: number;
  z: number;
}

const LAYOUT: Array<[number, string, number, number]> = [
  [1, "house", 1, 1], [1, "apt", 5, 0], [1, "house", 3, 2],
  [1, "litterCan", 2, 5], [1, "litterCan", 5, 4], [1, "litterCan", 6, 6], [1, "litterCan", 1, 6], [1, "litterCan", 4, 6],
  [3, "tree", 0, 3], [3, "tree", 7, 3],
  [4, "tree", 3, 5], [4, "flowerP", 2, 4], [4, "flowerP", 5, 5],
  [5, "bench", 4, 4], [5, "flowerP", 0, 6], [5, "sparkle", 6, 2],
  [6, "bigTree", 7, 6], [6, "tree", 0, 0], [6, "flowerP", 3, 7],
  [7, "bigTree", 2, 7], [7, "tree", 7, 0], [7, "butterfly", 4, 3], [7, "flowerP", 6, 4],
  [8, "bird", 1, 3], [8, "butterfly", 5, 7], [8, "sparkle", 2, 0], [8, "flowerP", 7, 7],
];
const LITTER_LEFT: Record<number, number> = { 1: 5, 2: 4, 3: 3, 4: 1 };

export function townLayout8(level: number): TownPiece[] {
  const pieces = LAYOUT.filter(([min]) => level >= min);
  const litterKeep = LITTER_LEFT[level] ?? 0;
  let litter = 0;
  return pieces
    .filter(([, piece]) => piece !== "litterCan" || litter++ < litterKeep)
    .map(([, piece, x, y]) => ({ piece, x, y, z: y * 8 + x + 1 }))
    .sort((a, b) => a.z - b.z);
}

const GRID = 8;

export function buildWalkableMap(level: number): boolean[][] {
  const blocked = Array.from({ length: GRID }, () => Array<boolean>(GRID).fill(false));
  for (const p of townLayout8(level)) {
    if (p.piece === "house" || p.piece === "apt" || p.piece === "tree" || p.piece === "bigTree" || p.piece === "bench") {
      blocked[p.y][p.x] = true;
    }
  }
  return blocked;
}

export function findGridPath(blocked: boolean[][], sx: number, sy: number, gx: number, gy: number): Array<{ x: number; y: number }> {
  if (sx === gx && sy === gy) return [];
  const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID;
  if (!inBounds(gx, gy) || blocked[gy][gx]) return [];
  const prev = new Map<string, string | null>();
  const key = (x: number, y: number) => `${x},${y}`;
  const q: Array<[number, number]> = [[sx, sy]];
  prev.set(key(sx, sy), null);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const [x, y] = q.shift()!;
    if (x === gx && y === gy) {
      const path: Array<{ x: number; y: number }> = [];
      let cur: string | null = key(x, y);
      while (cur && cur !== key(sx, sy)) {
        const [cx, cy] = cur.split(",").map(Number);
        path.push({ x: cx, y: cy });
        cur = prev.get(cur) ?? null;
      }
      return path.reverse();
    }
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      const k = key(nx, ny);
      if (inBounds(nx, ny) && !blocked[ny][nx] && !prev.has(k)) {
        prev.set(k, key(x, y));
        q.push([nx, ny]);
      }
    }
  }
  return [];
}

export interface JiguBurst {
  kind: "heart" | "star" | "leaf";
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface JiguPetEngine {
  x: number;
  y: number;
  facing: 1 | -1;
  state: "idle" | "walk" | "happy" | "talk" | "sleep";
  path: Array<{ x: number; y: number }>;
  stateTimer: number;
  walkPhase: number;
  bounceTimer: number;
  turnTimer: number;
  t: number;
  emote: "heart" | "star" | "leaf" | "zzz" | "chat" | null;
  emoteTimer: number;
  bursts: JiguBurst[];
  visitor: { cat: CategoryId; x: number; y: number; timer: number } | null;
}

export function createJiguPetEngine(): JiguPetEngine {
  return {
    x: 3.5,
    y: 4.0,
    facing: 1,
    state: "idle",
    path: [],
    stateTimer: 1.8,
    walkPhase: 0,
    bounceTimer: -1,
    turnTimer: -1,
    t: 0,
    emote: null,
    emoteTimer: 0,
    bursts: [],
    visitor: null,
  };
}

export function spawnJiguBurst(pet: JiguPetEngine, kind: "heart" | "star" | "leaf", count = 6): void {
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / Math.max(1, count - 1) + (Math.random() - 0.5) * 0.25;
    const spd = 12 + Math.random() * 14;
    pet.bursts.push({
      kind,
      x: pet.x,
      y: pet.y,
      ox: (Math.random() - 0.5) * 6,
      oy: -10 - Math.random() * 6,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 8,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.35,
    });
  }
}

export function commandJiguWalk(pet: JiguPetEngine, level: number, tx: number, ty: number): boolean {
  const blocked = buildWalkableMap(level);
  const cx = Math.max(0, Math.min(GRID - 1, Math.round(pet.x)));
  const cy = Math.max(0, Math.min(GRID - 1, Math.round(pet.y)));
  let gx = Math.max(0, Math.min(GRID - 1, tx));
  let gy = Math.max(0, Math.min(GRID - 1, ty));
  if (blocked[gy]?.[gx]) {
    const near = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([dx, dy]) => {
      const nx = gx + dx;
      const ny = gy + dy;
      return nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && !blocked[ny][nx];
    });
    if (!near) return false;
    gx += near[0];
    gy += near[1];
  }
  const path = findGridPath(blocked, cx, cy, gx, gy);
  if (path.length === 0) return false;
  pet.path = path;
  pet.state = "walk";
  pet.stateTimer = 8;
  return true;
}

export function triggerJiguReaction(pet: JiguPetEngine, kind: "pet" | "dispose" | "clean" | "talk"): void {
  pet.bounceTimer = 0;
  pet.state = kind === "talk" ? "talk" : "happy";
  pet.stateTimer = kind === "talk" ? 3.2 : 1.9;
  pet.emote = kind === "pet" ? "heart" : kind === "dispose" ? "star" : kind === "clean" ? "leaf" : "chat";
  pet.emoteTimer = 2.2;
  spawnJiguBurst(pet, pet.emote === "chat" ? "star" : (pet.emote as "heart" | "star" | "leaf"), kind === "dispose" ? 9 : 6);
}

export function triggerJiguVisitor(pet: JiguPetEngine, cat: CategoryId): void {
  const vx = pet.x > 4 ? Math.max(1, Math.round(pet.x) - 1) : Math.min(6, Math.round(pet.x) + 1);
  const vy = Math.min(6, Math.max(2, Math.round(pet.y)));
  pet.visitor = { cat, x: vx, y: vy, timer: 4.8 };
}

export function stepJiguPet(pet: JiguPetEngine, dt: number, opts: { level: number; isNight: boolean; reducedMotion: boolean }): void {
  pet.t += dt;
  for (let i = pet.bursts.length - 1; i >= 0; i--) {
    const b = pet.bursts[i];
    b.life += dt;
    b.ox += b.vx * dt;
    b.oy += b.vy * dt;
    b.vy += 24 * dt;
    if (b.life >= b.maxLife) pet.bursts.splice(i, 1);
  }
  if (pet.emoteTimer > 0) {
    pet.emoteTimer = Math.max(0, pet.emoteTimer - dt);
    if (pet.emoteTimer === 0) pet.emote = null;
  }
  if (pet.bounceTimer >= 0) {
    pet.bounceTimer += dt;
    if (pet.bounceTimer > 0.35) pet.bounceTimer = -1;
  }
  if (pet.turnTimer >= 0) {
    pet.turnTimer += dt;
    if (pet.turnTimer > 0.16) pet.turnTimer = -1;
  }
  if (pet.visitor) {
    pet.visitor.timer -= dt;
    if (pet.visitor.timer <= 0) pet.visitor = null;
  }
  if (opts.reducedMotion) return;

  if (pet.state === "walk" && pet.path.length > 0) {
    const next = pet.path[0];
    const dx = next.x - pet.x;
    const dy = next.y - pet.y;
    const dist = Math.hypot(dx, dy);
    const speed = 1.65;
    if (Math.abs(dx) > 0.05) {
      const wantDir: 1 | -1 = dx > 0 ? 1 : -1;
      if (wantDir !== pet.facing) {
        pet.facing = wantDir;
        pet.turnTimer = 0;
      }
    }
    if (dist <= speed * dt) {
      pet.x = next.x;
      pet.y = next.y;
      pet.path.shift();
      if (pet.path.length === 0) {
        pet.state = "idle";
        pet.stateTimer = 2.0 + Math.random() * 1.8;
        pet.bounceTimer = 0;
      }
    } else {
      pet.x += (dx / dist) * speed * dt;
      pet.y += (dy / dist) * speed * dt;
      pet.walkPhase += dt * 10;
    }
    return;
  }

  pet.stateTimer -= dt;
  if (pet.stateTimer <= 0) {
    if (opts.isNight && Math.random() < 0.32) {
      pet.state = "sleep";
      pet.emote = "zzz";
      pet.emoteTimer = 2.4;
      pet.stateTimer = 3.2;
      return;
    }
    const blocked = buildWalkableMap(opts.level);
    const free: Array<[number, number]> = [];
    for (let y = 1; y < GRID - 1; y++) {
      for (let x = 0; x < GRID; x++) if (!blocked[y][x]) free.push([x, y]);
    }
    if (free.length && Math.random() < 0.72) {
      const [gx, gy] = free[Math.floor(Math.random() * free.length)];
      if (!commandJiguWalk(pet, opts.level, gx, gy)) {
        pet.state = "idle";
        pet.stateTimer = 2.0;
      }
    } else {
      pet.state = "idle";
      pet.stateTimer = 2.2;
    }
  }
}

export function jiguDeform(pet: JiguPetEngine, reducedMotion: boolean) {
  if (reducedMotion) return { liftPx: 0, sx: 1, sy: 1 };
  let liftPx = 0;
  let sx = 1;
  let sy = 1;
  const m = ((pet.t % 2.4) + 2.4) % 2.4;
  const breath = m >= 0.2 && m < 0.65 ? -1 : m >= 1.2 && m < 1.75 ? 1 : 0;
  if (breath < 0) {
    sx = 1.04;
    sy = 0.94;
  } else if (breath > 0) {
    sx = 0.96;
    sy = 1.05;
  }
  if (pet.bounceTimer >= 0 && pet.bounceTimer < 0.3) {
    if (pet.bounceTimer < 0.08) {
      sx = 1.1;
      sy = 0.88;
    } else if (pet.bounceTimer < 0.16) {
      liftPx = 3;
      sx = 0.92;
      sy = 1.1;
    } else if (pet.bounceTimer < 0.23) {
      liftPx = 1;
    }
  }
  if (pet.state === "walk") {
    liftPx += Math.abs(Math.sin(pet.walkPhase)) > 0.55 ? 1 : 0;
  }
  if (pet.turnTimer >= 0) {
    sx = 1.12;
    sy = 0.88;
  }
  return { liftPx, sx, sy };
}

export function searchJiguKb(query: string): JiguKbItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return JIGU_KB.slice(0, 8);
  return JIGU_KB.filter(
    (it) =>
      it.name.toLowerCase().includes(q) ||
      it.keywords.some((kw) => q.includes(kw) || kw.includes(q)),
  );
}

const CAT_KO: Record<CategoryId, string> = {
  pet: "투명 페트병",
  plastic: "플라스틱류",
  vinyl: "비닐류",
  paper: "종이류",
  carton: "종이팩",
  can: "캔·고철류",
  glass: "유리병류",
  styro: "스티로폼",
  general: "일반쓰레기(종량제)",
  food: "음식물쓰레기",
  special: "전용 수거함",
  bulky: "대형폐기물",
};

export function askJiguAgent(
  question: string,
  ctx: { locationName: string | null; weather: WeatherData },
): { reply: string; item: JiguKbItem | null; jumpToLocal: boolean } {
  const q = question.trim();
  if (!q) {
    return {
      reply: "궁금한 쓰레기 이름을 말해 줘! 예: 치킨 뼈, 아이스팩, 우유팩, 보조배터리",
      item: null,
      jumpToLocal: false,
    };
  }
  const low = q.toLowerCase();
  if (low.includes("수거함") || low.includes("어디") || low.includes("주민센터") || low.includes("동사무소")) {
    return {
      reply: `${ctx.locationName || "지금 계신 곳"} 주변 주민센터와 수거함을 바로 찾아 줄게! 아래 [가까운 수거함 찾기]를 눌러 봐.`,
      item: null,
      jumpToLocal: true,
    };
  }
  if (low.includes("날씨") || low.includes("비") || low.includes("미세먼지")) {
    const wLabel = WEATHER_LABELS[ctx.weather.condition] ?? "맑음";
    const rainTip = ctx.weather.condition.includes("rain")
      ? "비가 오니 종이·택배 상자는 젖지 않게 다음 날 내놓는 게 좋아요!"
      : "분리배출하러 나가기 괜찮은 날씨예요.";
    const temp = typeof ctx.weather.temperatureC === "number" ? ` ${ctx.weather.temperatureC}도` : "";
    return {
      reply: `${ctx.locationName || "현재 위치"} 날씨는 ${wLabel}${temp}야. ${rainTip}`,
      item: null,
      jumpToLocal: false,
    };
  }
  const hits = searchJiguKb(q);
  if (hits.length > 0) {
    const item = hits[0];
    return {
      reply: `${item.name}은(는) [${CAT_KO[item.category]}]로 버리면 돼! ${item.steps[0]}. 주의: ${item.caution}`,
      item,
      jumpToLocal: item.category === "special",
    };
  }
  return {
    reply: `‘${q}’은(는) 재질 표시(PET·PP·비닐·종이)를 먼저 확인해 줘! 여러 재질이 섞여 떼기 어렵거나 음식물이 묻었다면 종량제 일반쓰레기가 안전해.`,
    item: null,
    jumpToLocal: false,
  };
}

export function proactiveJiguLine(ctx: {
  level: number;
  locationName: string | null;
  weather: WeatherData;
  sunPeriod: string;
}): string {
  const form = evolutionFormFor(ctx.level);
  if (ctx.weather.condition === "rain" || ctx.weather.condition === "heavy_rain") {
    return `${ctx.locationName ? `${ctx.locationName}에 ` : ""}비가 오고 있어! 종이 상자는 젖기 전에 실내에 보관하자.`;
  }
  if (ctx.weather.condition === "snow") {
    return "눈이 내려! 수거함 가는 길 미끄럼 조심하고, 페트병은 물기 빼서 버리자.";
  }
  if (ctx.sunPeriod === "night") {
    return `${form.title} 지구이 순찰 중! 늦은 밤엔 공동주택 배출 시간을 꼭 확인해 줘.`;
  }
  if (!ctx.locationName) {
    return "상단 [내 위치 찾기]를 누르면 우리 동네 실제 날씨와 가까운 주민센터 수거함을 불러와 줄게!";
  }
  return `${ctx.locationName} 공기가 좋아! 궁금한 쓰레기가 있으면 언제든 물어봐.`;
}

export function countConfirmedCategories(events: readonly DomainEvent[]): Map<CategoryId, number> {
  const seenScan = new Map<string, CategoryId>();
  for (const ev of events) {
    if (ev.type === "LABEL_CONFIRMED") {
      seenScan.set(ev.payload.scanId, ev.payload.category);
    }
  }
  const byCat = new Map<CategoryId, number>();
  for (const cat of seenScan.values()) {
    byCat.set(cat, (byCat.get(cat) ?? 0) + 1);
  }
  return byCat;
}
