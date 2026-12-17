/** Pure village life: grid, pathfinding, character FSM, social rules, camera clamps. */

export const CELL = 0.7;
export const COLS = 16;
export const ROWS = 14;
export const ORIGIN_X = -5.6;
export const ORIGIN_Z = -4.2;

/** Fixed 60 Hz so walk speed does not depend on the display refresh. */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

/** Two cells is about one body apart, close enough to notice each other. */
export const GREET_CELLS = 2;
/** Speech stays up for two seconds, as specified. */
export const BUBBLE_SEC = 2;
/** A blocked step waits this long, then drops the plan so two actors cannot lock. */
export const STALL_REPLAN_SEC = 1.2;
/** About one and a half body-lengths per second, readable on a phone diorama. */
export const WALK_CELLS_PER_SEC = 1.4;
/** A half-turn finishes in about half a second. */
export const TURN_RAD_PER_SEC = 6;
/** Bob stays under a tenth of a cell so feet keep touching the snow. */
export const BOB_AMP = 0.045;
export const BOB_HZ = 2.2;
/** Squash on the footfall, small enough that the silhouette stays recognizable. */
export const STEP_SQUASH = 0.07;
export const IDLE_SEC = 0.9;
export const ACT_SEC = 2.2;
export const GREET_COOLDOWN_SEC = 6;
export const FOLLOW_EVERY_SEC = 7;
export const FOLLOW_HOLD_SEC = 5;
export const CELEBRATE_SEC = 0.7;
export const HOP_SEC = 0.45;
/** Idle breath is ±2%. Reduced motion keeps a breath you can still see, at half a percent. */
export const BREATH_AMP = 0.02;
export const REDUCED_BREATH_AMP = 0.005;
export const BREATH_HZ = 0.42;
export const SWAY_RAD = 0.04;
export const WADDLE_RAD = 0.06;
export const LID_RAD = 0.08;
export const ARM_RAD = 0.05;
export const LOOK_RAD = 0.42;
export const LOOK_HOLD_SEC = 1.1;
export const LOOK_EVERY_SEC = 5;
export const BLINK_MIN_SEC = 2;
export const BLINK_MAX_SEC = 5;
export const BLINK_HOLD_SEC = 0.14;
export const REDUCED_BLINK_SEC = 6;
export const EMOTE_MIN_SEC = 6;
export const EMOTE_MAX_SEC = 15;
export const EMOTE_HOLD_SEC = 0.8;
/** Spread so six villagers never share a phase. */
export const PHASE_OFFSETS = [0.05, 0.22, 0.41, 0.58, 0.77, 0.93];
export const TREE_SWAY_RAD = 1.5 * Math.PI / 180;
export const GUST_HZ = 0.07;
export const GUST_AMP = 0.55;
export const FLAKE_FALL = 0.42;
export const FLAKE_FALL_VAR = 0.16;
export const FLICKER_AMP = 0.14;
export const GLOW_PULSE = 0.18;
export const SMOKE_SEC = 3.4;
export const SPARKLE_HZ = 0.85;
export const CLUMP_SEC = 7.5;
export const LIGHT_DRIFT_SEC = 90;
export const FOOT_LIFE_SEC = 2.4;
export const FOOT_SPACING = 0.42;
export const FOOT_SLOTS = 6;

const EMOTE_KINDS = ["hop", "spin", "wave"];

/** Home eye matches the old diorama frame: 20 units forward, 5.3 up. */
export const CAM_DIST_MIN = 12;
export const CAM_DIST_MAX = 36;
export const CAM_POLAR_MIN = 0.45;
export const CAM_POLAR_MAX = 1.35;
export const CAM_PAN_LIMIT = 3.2;
/** One button press is an obvious zoom but cannot leave the clamp in a single step from home. */
export const CAM_ZOOM_STEP = 2.4;
export const CAM_YAW_STEP = Math.PI / 8;
/** One arrow press tilts the view without crossing the polar clamp from the middle. */
export const CAM_POLAR_STEP = 0.08;
/** Trackpad pixels that count as one zoom step. */
export const WHEEL_PX_PER_STEP = 100;
/** Past this, a one-finger move is a drag. Vertical wins so the page can scroll. */
export const DRAG_INTENT_PX = 12;
/** Decays to nothing inside a second so a flick does not spin forever. */
export const INERTIA_DECAY_PER_SEC = 3.2;
export const INERTIA_STOP = 0.015;
export const DOUBLE_TAP_MS = 320;
/** A thumb-width swipe turns about as far as one rotate button. */
export const ORBIT_YAW_PER_PX = 0.006;
/** Vertical orbit after a horizontal drag has claimed the gesture. */
export const ORBIT_POLAR_PER_PX = 0.004;
export const LOOK_Y = 1.59;

const LINES = {
  penguin: "같이 눈밭을 걸어요.",
  pet: "투명 페트병은 저한테 주세요.",
  plastic: "플라스틱은 헹궈서 넣어 주세요.",
  carton: "종이팩은 저한테만 주세요.",
  paper: "종이는 펴서 주세요.",
  can: "캔이랑 병은 헹궈 주세요.",
};

const GREET_LINES = ["안녕해요!", "눈이 포근해요.", "같이 걸어요."];

const ACT_LINE = {
  sit: "벤치에 잠깐 앉아요.",
  hug: "가로등이 따뜻해요.",
  kick: "눈을 살짝 차 봐요.",
  admire: "눈사람이 멋져요.",
  wave: "창문으로 손을 흔들어요.",
  warm: "불빛 옆이 따뜻해요.",
};

const PROP_LINE = {
  lamp: "등이 켜져 있어요.",
  snowman: "눈사람한테 인사해요.",
  cottage: "집에서 불이 보여요.",
  bench: "여기 앉아 봐요.",
  tree: "나무에 눈이 쌓였어요.",
};

/** World positions match the diorama props in town-stage. */
export const PROPS = [
  { id: "cottage", kind: "cottage", x: 2.46, z: -1.85, r: 1.5, act: "wave" },
  { id: "bench", kind: "bench", x: -3.24, z: 0.18, r: 0.62, act: "sit" },
  { id: "snowman", kind: "snowman", x: -1.39, z: 2.23, r: 0.55, act: "admire" },
  { id: "lamp-a", kind: "lamp", x: -3.32, z: 1.93, r: 0.42, act: "hug" },
  { id: "lamp-b", kind: "lamp", x: 3.84, z: 1.93, r: 0.42, act: "hug" },
  { id: "lamp-c", kind: "lamp", x: -2.76, z: -0.75, r: 0.42, act: "hug" },
  { id: "lamp-d", kind: "lamp", x: 2.79, z: -0.75, r: 0.42, act: "hug" },
  { id: "tree-a", kind: "tree", x: -4.1, z: -1.45, r: 0.48 },
  { id: "tree-b", kind: "tree", x: -2.35, z: -3, r: 0.48 },
  { id: "tree-c", kind: "tree", x: 0.05, z: -2.4, r: 0.48 },
  { id: "tree-d", kind: "tree", x: 4.18, z: -1.04, r: 0.48 },
  { id: "tree-e", kind: "tree", x: -5.05, z: 4, r: 0.48 },
  { id: "tree-f", kind: "tree", x: 5.1, z: 4, r: 0.48 },
];

const ROSTER = [
  { id: "penguin", role: "mascot", cat: "penguin", at: 0, home: { c: 8, r: 10 } },
  { id: "pet", role: "bin", cat: "pet", at: 0, home: { c: 12, r: 10 } },
  { id: "plastic", role: "bin", cat: "plastic", at: 1, home: { c: 5, r: 10 } },
  { id: "carton", role: "bin", cat: "carton", at: 2, home: { c: 8, r: 7 } },
  { id: "paper", role: "bin", cat: "paper", at: 3, home: { c: 11, r: 7 } },
  { id: "can", role: "bin", cat: "can", at: 4, home: { c: 4, r: 8 } },
];

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function wrapAngle(rad) {
  const turn = Math.PI * 2;
  let x = (rad + Math.PI) % turn;
  if (x < 0) x += turn;
  return x - Math.PI;
}

export function worldOf(c, r) {
  return { x: ORIGIN_X + (c + 0.5) * CELL, z: ORIGIN_Z + (r + 0.5) * CELL };
}

export function cellOf(x, z) {
  return {
    c: Math.floor((x - ORIGIN_X) / CELL),
    r: Math.floor((z - ORIGIN_Z) / CELL),
  };
}

function inside(c, r) {
  return c >= 0 && r >= 0 && c < COLS && r < ROWS;
}

export function buildBlocked() {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  for (const prop of PROPS) {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const at = worldOf(c, r);
        if (Math.hypot(at.x - prop.x, at.z - prop.z) <= prop.r) grid[r][c] = true;
      }
    }
  }
  return grid;
}

function key(c, r) {
  return `${c},${r}`;
}

/** 4-direction BFS. Shortest path in steps, excluding the start cell. Empty when there is no route. */
export function findPath(blocked, sx, sy, gx, gy, cols = COLS, rows = ROWS, extra = null) {
  if (sx === gx && sy === gy) return [];
  const w = cols;
  const h = rows;
  const bounds = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const wall = (x, y) => blocked[y][x] || (extra ? extra.has(key(x, y)) : false);
  if (!bounds(sx, sy) || !bounds(gx, gy) || wall(gx, gy)) return [];
  const prev = new Map();
  const q = [[sx, sy]];
  prev.set(key(sx, sy), null);
  while (q.length) {
    const [x, y] = q.shift();
    if (x === gx && y === gy) {
      const path = [];
      let cur = key(x, y);
      while (cur && cur !== key(sx, sy)) {
        const [cx, cy] = cur.split(",").map(Number);
        path.push({ c: cx, r: cy });
        cur = prev.get(cur);
      }
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = key(nx, ny);
      if (bounds(nx, ny) && !wall(nx, ny) && !prev.has(k)) {
        prev.set(k, key(x, y));
        q.push([nx, ny]);
      }
    }
  }
  return [];
}

function ring(blocked, c, r, limit = 2) {
  const found = [];
  for (let rad = 1; rad < 8 && found.length < limit; rad += 1) {
    for (let dc = -rad; dc <= rad; dc += 1) {
      for (let dr = -rad; dr <= rad; dr += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (inside(nc, nr) && !blocked[nr][nc]) found.push({ c: nc, r: nr });
      }
    }
  }
  return found;
}

function buildSites(blocked) {
  const sites = [];
  for (const prop of PROPS) {
    if (!prop.act) continue;
    const cell = cellOf(prop.x, prop.z);
    const spots = ring(blocked, clamp(cell.c, 0, COLS - 1), clamp(cell.r, 0, ROWS - 1), prop.kind === "cottage" ? 2 : 1);
    if (spots[0]) sites.push({ ...spots[0], act: prop.act, prop: prop.id });
    if (prop.kind === "cottage" && spots[1]) sites.push({ ...spots[1], act: "warm", prop: prop.id });
  }
  return sites;
}

export function clampCamera(cam) {
  return {
    azimuth: wrapAngle(cam.azimuth),
    polar: clamp(cam.polar, CAM_POLAR_MIN, CAM_POLAR_MAX),
    distance: clamp(cam.distance, CAM_DIST_MIN, CAM_DIST_MAX),
    panX: clamp(cam.panX, -CAM_PAN_LIMIT, CAM_PAN_LIMIT),
    panZ: clamp(cam.panZ, -CAM_PAN_LIMIT, CAM_PAN_LIMIT),
  };
}

export function homeCamera() {
  return clampCamera({
    azimuth: 0,
    polar: Math.atan2(20, 5.3),
    distance: Math.hypot(20, 5.3),
    panX: 0,
    panZ: 0,
  });
}

export function cameraEye(cam) {
  const c = clampCamera(cam);
  const home = Math.hypot(20, 5.3);
  const h = c.distance * Math.sin(c.polar);
  return {
    x: c.panX + h * Math.sin(c.azimuth),
    y: LOOK_Y + c.distance * Math.cos(c.polar),
    z: c.panZ + h * Math.cos(c.azimuth),
    lookX: c.panX,
    lookY: LOOK_Y,
    lookZ: c.panZ,
    span: 5 * (c.distance / home),
  };
}

/** direction +1 moves closer. */
export function zoomCamera(cam, direction) {
  return clampCamera({ ...cam, distance: cam.distance - direction * CAM_ZOOM_STEP });
}

export function yawCamera(cam, direction) {
  return clampCamera({ ...cam, azimuth: cam.azimuth + direction * CAM_YAW_STEP });
}

export function stepInertia(velocity, dt, reduced) {
  if (reduced || !velocity) return 0;
  const next = velocity * Math.exp(-INERTIA_DECAY_PER_SEC * dt);
  return Math.abs(next) < INERTIA_STOP ? 0 : next;
}

export function phaseOffset(index) {
  return PHASE_OFFSETS[index % PHASE_OFFSETS.length];
}

/** unit is 0..1. The wait is 6 s at 0 and 15 s at 1. */
export function emoteDelay(unit) {
  const u = Math.min(1, Math.max(0, unit));
  return EMOTE_MIN_SEC + u * (EMOTE_MAX_SEC - EMOTE_MIN_SEC);
}

export function blinkDelay(unit) {
  const u = Math.min(1, Math.max(0, unit));
  return BLINK_MIN_SEC + u * (BLINK_MAX_SEC - BLINK_MIN_SEC);
}

export function dragIntent(dx, dy) {
  if (Math.hypot(dx, dy) < DRAG_INTENT_PX) return "none";
  return Math.abs(dy) > Math.abs(dx) ? "scroll" : "orbit";
}

export function advanceClock(clock, nowMs, step) {
  if (!clock.last) {
    clock.last = nowMs;
    return 0;
  }
  let dt = (nowMs - clock.last) / 1000;
  clock.last = nowMs;
  if (dt < 0) dt = 0;
  if (dt > 0.25) dt = 0.25;
  clock.acc += dt;
  let n = 0;
  while (clock.acc >= SIM_DT && n < 5) {
    step(SIM_DT);
    clock.acc -= SIM_DT;
    n += 1;
  }
  if (n === 5) clock.acc = 0;
  return n;
}

function occupant(world, c, r, selfId) {
  for (const other of world.actors) {
    if (!other.active || other.id === selfId) continue;
    if (other.col === c && other.row === r) return other.id;
    if (other.hold && other.hold.c === c && other.hold.r === r) return other.id;
  }
  return null;
}

export function reservedKeys(world) {
  const keys = [];
  for (const actor of world.actors) {
    if (!actor.active) continue;
    keys.push(key(actor.col, actor.row));
    if (actor.hold && (actor.hold.c !== actor.col || actor.hold.r !== actor.row)) {
      keys.push(key(actor.hold.c, actor.hold.r));
    }
  }
  return keys;
}

export function tryHold(world, actor, c, r) {
  if (!inside(c, r) || world.blocked[r][c]) return false;
  if (occupant(world, c, r, actor.id)) return false;
  actor.hold = { c, r };
  return true;
}

function nearestOpen(world, c, r, selfId) {
  if (inside(c, r) && !world.blocked[r][c] && !occupant(world, c, r, selfId)) return { c, r };
  for (let rad = 1; rad < COLS; rad += 1) {
    for (let dc = -rad; dc <= rad; dc += 1) {
      for (let dr = -rad; dr <= rad; dr += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (inside(nc, nr) && !world.blocked[nr][nc] && !occupant(world, nc, nr, selfId)) return { c: nc, r: nr };
      }
    }
  }
  return { c: 0, r: 0 };
}

function placeActor(world, actor) {
  const spot = nearestOpen(world, actor.home.c, actor.home.r, actor.id);
  actor.col = spot.c;
  actor.row = spot.r;
  const at = worldOf(spot.c, spot.r);
  actor.x = at.x;
  actor.z = at.z;
  actor.path = [];
  actor.hold = null;
  actor.state = "idle";
  actor.timer = IDLE_SEC * (0.35 + world.rng() * 0.5);
  actor.stall = 0;
  actor.activity = null;
  actor.commanded = false;
  actor.following = false;
}

function makeActor(spec) {
  return {
    ...spec,
    line: LINES[spec.id],
    active: false,
    col: spec.home.c,
    row: spec.home.r,
    x: 0,
    z: 0,
    yaw: spec.role === "mascot" ? -0.23 : 0,
    state: "idle",
    timer: IDLE_SEC,
    path: [],
    hold: null,
    stall: 0,
    activity: null,
    bubble: "",
    bubbleT: 0,
    greetCd: 0,
    partner: null,
    hopT: 0,
    phase: 0,
    commanded: false,
    following: false,
    followLeft: 0,
    goal: null,
  };
}

export function createWorld(stage = 0, rng = Math.random) {
  const blocked = buildBlocked();
  const world = {
    stage,
    rng,
    blocked,
    sites: buildSites(blocked),
    actors: ROSTER.map(makeActor),
    t: 0,
    paused: false,
    reduced: false,
    selected: "penguin",
    followCam: false,
    followT: FOLLOW_EVERY_SEC,
    hitstop: 0,
    greetN: 0,
    gust: 0,
    sky: 0,
    footI: 0,
    footX: 0,
    footZ: 0,
    feet: Array.from({ length: FOOT_SLOTS }, () => ({ x: 0, z: 0, life: 0 })),
  };
  world.actors.forEach((actor, index) => {
    actor.phase0 = phaseOffset(index);
    actor.blinkIn = blinkDelay(actor.phase0);
    actor.blinkT = 0;
    actor.emoteIn = emoteDelay(actor.phase0);
    actor.emoteT = 0;
    actor.emoteKind = "hop";
    actor.lookIn = LOOK_EVERY_SEC * 0.5 + index * 0.35;
    actor.lookT = 0;
    actor.lookDir = index % 2 ? 1 : -1;
    actor.active = stage >= actor.at;
    if (actor.active) placeActor(world, actor);
  });
  return world;
}

function reservedSet(world, selfId) {
  const extra = new Set();
  for (const other of world.actors) {
    if (!other.active || other.id === selfId) continue;
    extra.add(key(other.col, other.row));
    if (other.hold) extra.add(key(other.hold.c, other.hold.r));
  }
  return extra;
}

function route(world, actor, c, r) {
  return findPath(world.blocked, actor.col, actor.row, c, r, COLS, ROWS, reservedSet(world, actor.id));
}

function enterIdle(actor) {
  actor.state = "idle";
  actor.timer = IDLE_SEC;
  actor.path = [];
  actor.hold = null;
  actor.stall = 0;
  actor.activity = null;
  actor.goal = null;
}

function sitesFor(world) {
  const list = [];
  for (const site of world.sites) {
    if (site.act === "warm" && world.stage < 3) continue;
    list.push(site);
  }
  for (let i = 0; i < 12; i += 1) {
    const c = Math.floor(world.rng() * COLS);
    const r = Math.floor(world.rng() * ROWS);
    if (!world.blocked[r][c]) {
      list.push({ c, r, act: "kick" });
      break;
    }
  }
  if (!list.length) return list;
  const start = Math.floor(world.rng() * list.length);
  return list.slice(start).concat(list.slice(0, start));
}

function beginTrip(world, actor) {
  if (world.reduced && !actor.commanded) {
    enterIdle(actor);
    return;
  }
  actor.commanded = false;
  actor.following = false;
  for (const site of sitesFor(world)) {
    if (occupant(world, site.c, site.r, actor.id)) continue;
    const path = route(world, actor, site.c, site.r);
    if (!path.length) continue;
    actor.path = path;
    actor.state = "walk";
    actor.stall = 0;
    actor.hold = null;
    actor.activity = site.act;
    actor.goal = { c: site.c, r: site.r };
    return;
  }
  enterIdle(actor);
}

function arrive(actor) {
  actor.hold = null;
  actor.path = [];
  const commanded = actor.commanded;
  const following = actor.following;
  const activity = actor.activity;
  actor.commanded = false;
  actor.following = false;
  actor.goal = null;
  if (commanded || following || !activity) {
    enterIdle(actor);
    return;
  }
  actor.state = "act";
  actor.timer = ACT_SEC;
  actor.activity = activity;
  actor.bubble = ACT_LINE[activity] || "";
  actor.bubbleT = actor.bubble ? BUBBLE_SEC : 0;
}

function turnToward(yaw, desired, max) {
  let diff = desired - yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return yaw + clamp(diff, -max, max);
}

function walkStep(world, actor, dt) {
  if (!actor.path.length) {
    arrive(actor);
    return;
  }
  const next = actor.path[0];
  if (!actor.hold || actor.hold.c !== next.c || actor.hold.r !== next.r) {
    if (occupant(world, next.c, next.r, actor.id)) {
      actor.stall += dt;
      if (actor.stall >= STALL_REPLAN_SEC) beginTrip(world, actor);
      return;
    }
    actor.hold = { c: next.c, r: next.r };
    actor.stall = 0;
  }
  const goal = worldOf(next.c, next.r);
  const dx = goal.x - actor.x;
  const dz = goal.z - actor.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  const speed = CELL * WALK_CELLS_PER_SEC * (world.reduced ? 0.35 : 1);
  actor.yaw = turnToward(actor.yaw, Math.atan2(dx, dz), TURN_RAD_PER_SEC * dt);
  if (dist <= speed * dt) {
    actor.x = goal.x;
    actor.z = goal.z;
    actor.col = next.c;
    actor.row = next.r;
    actor.path.shift();
    actor.hold = null;
    if (!actor.path.length) arrive(actor);
    else if (!occupant(world, actor.path[0].c, actor.path[0].r, actor.id)) {
      actor.hold = { c: actor.path[0].c, r: actor.path[0].r };
    }
    return;
  }
  const step = Math.min(speed * dt, dist);
  actor.x += (dx / dist) * step;
  actor.z += (dz / dist) * step;
}

function startGreet(world, a, b) {
  a.state = "greet";
  a.timer = BUBBLE_SEC;
  a.path = [];
  a.hold = null;
  a.stall = 0;
  a.partner = b.id;
  a.commanded = false;
  a.following = false;
  a.bubble = GREET_LINES[world.greetN % GREET_LINES.length];
  a.bubbleT = BUBBLE_SEC;
  a.hopT = HOP_SEC;
  world.greetN += 1;
}

function maybeGreet(world) {
  if (world.reduced) return;
  const active = world.actors.filter((a) => a.active);
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      if (a.greetCd > 0 || b.greetCd > 0) continue;
      if (a.state === "greet" || b.state === "greet") continue;
      if (a.state === "celebrate" || b.state === "celebrate") continue;
      if (a.commanded || b.commanded) continue;
      const dist = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
      if (dist === 0 || dist > GREET_CELLS) continue;
      startGreet(world, a, b);
      startGreet(world, b, a);
    }
  }
}

function queueSlot(world, bin) {
  const lead = world.actors.find((a) => a.role === "mascot" && a.active);
  if (!lead) return null;
  const bins = world.actors.filter((a) => a.active && a.role === "bin");
  const slot = 1 + Math.max(0, bins.findIndex((a) => a.id === bin.id));
  const dx = Math.round(Math.sin(lead.yaw));
  const dz = Math.round(Math.cos(lead.yaw));
  for (let extra = 0; extra < 4; extra += 1) {
    const c = lead.col - dx * (slot + extra);
    const r = lead.row - dz * (slot + extra);
    if (inside(c, r) && !world.blocked[r][c] && !occupant(world, c, r, bin.id)) return { c, r };
  }
  return null;
}

function maybeFollow(world, dt) {
  if (world.reduced) return;
  world.followT -= dt;
  if (world.followT > 0) return;
  world.followT = FOLLOW_EVERY_SEC;
  for (const bin of world.actors) {
    if (!bin.active || bin.role !== "bin") continue;
    if (bin.state === "greet" || bin.state === "celebrate" || bin.commanded) continue;
    bin.followLeft = FOLLOW_HOLD_SEC;
  }
}

function stepActor(world, actor, dt) {
  if (actor.followLeft > 0) actor.followLeft = Math.max(0, actor.followLeft - dt);
  if (actor.state === "celebrate") {
    actor.timer -= dt;
    if (actor.timer <= 0) enterIdle(actor);
    return;
  }
  if (actor.state === "greet") {
    actor.timer -= dt;
    const other = world.actors.find((o) => o.id === actor.partner);
    if (other) actor.yaw = turnToward(actor.yaw, Math.atan2(other.x - actor.x, other.z - actor.z), TURN_RAD_PER_SEC * dt);
    if (actor.timer <= 0) {
      actor.greetCd = GREET_COOLDOWN_SEC;
      actor.partner = null;
      enterIdle(actor);
    }
    return;
  }
  if (actor.state === "act") {
    actor.timer -= dt;
    if (actor.timer <= 0) enterIdle(actor);
    return;
  }
  if (world.reduced && !actor.commanded) {
    if (actor.state === "walk") enterIdle(actor);
    return;
  }
  if (actor.followLeft > 0 && actor.role === "bin" && actor.state === "idle") {
    const dest = queueSlot(world, actor);
    if (dest) {
      const path = route(world, actor, dest.c, dest.r);
      if (path.length) {
        actor.path = path;
        actor.state = "walk";
        actor.following = true;
        actor.activity = null;
        actor.stall = 0;
        actor.hold = null;
        actor.goal = dest;
        return;
      }
    }
  }
  if (actor.state === "idle") {
    actor.timer -= dt;
    if (actor.timer <= 0) beginTrip(world, actor);
    return;
  }
  if (actor.state === "walk") walkStep(world, actor, dt);
}

function stepAmbient(world, dt) {
  for (const actor of world.actors) {
    if (!actor.active) continue;
    if (actor.blinkT > 0) actor.blinkT = Math.max(0, actor.blinkT - dt);
    else {
      actor.blinkIn -= dt;
      if (actor.blinkIn <= 0) {
        actor.blinkT = BLINK_HOLD_SEC;
        actor.blinkIn = world.reduced ? REDUCED_BLINK_SEC : blinkDelay(world.rng());
      }
    }
    if (world.reduced) {
      actor.emoteT = 0;
      actor.lookT = 0;
      continue;
    }
    if (actor.emoteT > 0) actor.emoteT = Math.max(0, actor.emoteT - dt);
    else if (actor.state === "idle" || actor.state === "act") {
      actor.emoteIn -= dt;
      if (actor.emoteIn <= 0) {
        actor.emoteKind = EMOTE_KINDS[Math.floor(world.rng() * EMOTE_KINDS.length) % EMOTE_KINDS.length];
        actor.emoteT = EMOTE_HOLD_SEC;
        actor.emoteIn = emoteDelay(world.rng());
      }
    }
    if (actor.lookT > 0) actor.lookT = Math.max(0, actor.lookT - dt);
    else if (actor.state === "idle") {
      actor.lookIn -= dt;
      if (actor.lookIn <= 0) {
        actor.lookDir = world.rng() < 0.5 ? -1 : 1;
        actor.lookT = LOOK_HOLD_SEC;
        actor.lookIn = LOOK_EVERY_SEC + world.rng() * 2;
      }
    }
  }
}

function stepScenery(world, dt) {
  world.sky = (world.t / LIGHT_DRIFT_SEC) % 1;
  world.gust = world.reduced ? 0 : Math.sin(world.t * Math.PI * 2 * GUST_HZ);
  if (world.reduced) {
    for (const foot of world.feet) foot.life = 0;
    return;
  }
  for (const foot of world.feet) {
    if (foot.life > 0) foot.life = Math.max(0, foot.life - dt);
  }
  const penguin = world.actors.find((actor) => actor.id === "penguin" && actor.active);
  if (!penguin || penguin.state !== "walk") return;
  const dx = penguin.x - world.footX;
  const dz = penguin.z - world.footZ;
  if (dx * dx + dz * dz < FOOT_SPACING * FOOT_SPACING) return;
  const foot = world.feet[world.footI % FOOT_SLOTS];
  foot.x = penguin.x;
  foot.z = penguin.z;
  foot.life = FOOT_LIFE_SEC;
  world.footI += 1;
  world.footX = penguin.x;
  world.footZ = penguin.z;
}

export function stepWorld(world, dt) {
  if (world.paused) return world;
  world.t += dt;
  for (const actor of world.actors) {
    if (!actor.active) continue;
    if (actor.bubbleT > 0) actor.bubbleT = Math.max(0, actor.bubbleT - dt);
    if (actor.greetCd > 0) actor.greetCd = Math.max(0, actor.greetCd - dt);
    if (actor.hopT > 0) actor.hopT = Math.max(0, actor.hopT - dt);
    const walking = actor.state === "walk" && !world.reduced;
    actor.phase += dt * (walking ? BOB_HZ : 0.45) * Math.PI * 2;
  }
  maybeGreet(world);
  maybeFollow(world, dt);
  for (const actor of world.actors) {
    if (actor.active) stepActor(world, actor, dt);
  }
  stepAmbient(world, dt);
  stepScenery(world, dt);
  return world;
}

export function applyStage(world, next, celebrate) {
  const rose = Boolean(celebrate) && next > world.stage;
  world.stage = next;
  for (const actor of world.actors) {
    const born = next >= actor.at && !actor.active;
    actor.active = next >= actor.at;
    if (!actor.active) {
      actor.hold = null;
      actor.path = [];
      continue;
    }
    if (born) placeActor(world, actor);
    if (rose) {
      actor.state = "celebrate";
      actor.timer = (world.hitstop || 0) + CELEBRATE_SEC;
      actor.path = [];
      actor.hold = null;
      actor.commanded = false;
      actor.following = false;
      actor.stall = 0;
    }
  }
  return rose;
}

export function commandActor(world, id) {
  const actor = world.actors.find((a) => a.id === id && a.active);
  if (!actor) return "";
  actor.hopT = HOP_SEC;
  actor.bubble = actor.line;
  actor.bubbleT = BUBBLE_SEC;
  world.selected = id;
  world.followCam = true;
  return actor.line;
}

export function commandProp(world, kind) {
  const actor = world.actors.find((a) => a.id === world.selected && a.active)
    || world.actors.find((a) => a.role === "mascot" && a.active);
  if (!actor) return "";
  const prop = PROPS.find((p) => p.kind === kind);
  actor.bubble = PROP_LINE[kind] || "여기를 봐요.";
  actor.bubbleT = BUBBLE_SEC;
  actor.hopT = HOP_SEC;
  actor.state = "act";
  actor.timer = ACT_SEC;
  actor.activity = kind === "bench" ? "sit" : kind === "lamp" ? "hug" : kind === "snowman" ? "admire" : kind === "cottage" ? "wave" : "kick";
  actor.path = [];
  actor.hold = null;
  actor.commanded = false;
  actor.stall = 0;
  if (prop) actor.yaw = Math.atan2(prop.x - actor.x, prop.z - actor.z);
  return actor.bubble;
}

export function commandGround(world, x, z) {
  const actor = world.actors.find((a) => a.role === "mascot" && a.active);
  if (!actor) return null;
  const hit = cellOf(x, z);
  const spot = nearestOpen(world, hit.c, hit.r, actor.id);
  const path = route(world, actor, spot.c, spot.r);
  if (!path.length) return null;
  actor.path = path;
  actor.hold = null;
  actor.state = "walk";
  actor.stall = 0;
  actor.commanded = true;
  actor.following = false;
  actor.activity = null;
  actor.goal = { c: spot.c, r: spot.r };
  return actor.goal;
}

export function poseOf(actor, reduced) {
  let y = 0;
  let squash = 1;
  if (actor.state === "celebrate" && actor.timer < CELEBRATE_SEC) {
    const u = 1 - actor.timer / CELEBRATE_SEC;
    y = Math.sin(Math.max(0, Math.min(1, u)) * Math.PI) * 0.28;
  } else if (actor.hopT > 0) {
    y = Math.sin((1 - actor.hopT / HOP_SEC) * Math.PI) * 0.18;
  } else if (actor.state === "greet" && !reduced) {
    y = Math.abs(Math.sin(actor.timer * 14)) * 0.08;
  } else if (actor.state === "walk" && !reduced) {
    y = Math.abs(Math.sin(actor.phase)) * BOB_AMP;
    squash = 1 - STEP_SQUASH * Math.abs(Math.sin(actor.phase));
  } else if (!reduced) {
    y = Math.sin(actor.phase) * 0.012;
  }
  if (actor.state === "act" && actor.activity === "sit") y -= 0.12;
  return { y, squash };
}

/** Idle motion from the shared clock. Reduced motion is breath and blink only. */
export function ambientOf(actor, t, reduced) {
  const wave = t * BREATH_HZ * Math.PI * 2 + actor.phase0 * Math.PI * 2;
  const amp = reduced ? REDUCED_BREATH_AMP : BREATH_AMP;
  const breath = 1 + Math.sin(wave) * amp;
  const blink = actor.blinkT > 0;
  if (reduced) return { breath, sway: 0, lean: 0, lid: 0, arm: 0, look: 0, spin: 0, hop: 0, blink };
  let sway = Math.sin(wave * 0.47) * SWAY_RAD;
  const lean = actor.role === "mascot" ? Math.sin(wave * 1.3) * WADDLE_RAD : 0;
  const lid = actor.role === "bin" ? Math.sin(wave * 1.15) * LID_RAD : 0;
  const arm = Math.sin(wave * 1.8) * ARM_RAD;
  let look = 0;
  if ((actor.state === "idle" || actor.state === "act") && actor.lookT > 0) {
    const along = 1 - actor.lookT / LOOK_HOLD_SEC;
    look = Math.sin(Math.max(0, Math.min(1, along)) * Math.PI) * LOOK_RAD * actor.lookDir;
  }
  let spin = 0;
  let hop = 0;
  if (actor.emoteT > 0) {
    const along = Math.max(0, Math.min(1, 1 - actor.emoteT / EMOTE_HOLD_SEC));
    if (actor.emoteKind === "hop") hop = Math.sin(along * Math.PI) * 0.16;
    else if (actor.emoteKind === "spin") spin = along * Math.PI * 2;
    else sway += Math.sin(along * Math.PI * 4) * 0.22;
  }
  return { breath, sway, lean, lid, arm, look, spin, hop, blink };
}
