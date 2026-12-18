import type { CategoryId } from "./schemas";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface Camera25DSnapshot {
  panX: number;
  panY: number;
  zoom: number;
  tiltX: number;
  tiltY: number;
  displacementX: number;
  displacementY: number;
}

export interface Camera25DTarget {
  panX?: number;
  panY?: number;
  zoom?: number;
  tiltX?: number;
  tiltY?: number;
}

export interface Camera25DController {
  setTarget: (target: Camera25DTarget) => Camera25DSnapshot;
  nudge: (delta: { dx?: number; dy?: number; dz?: number }) => Camera25DSnapshot;
  step: (dtSec: number) => Camera25DSnapshot;
  projectLayer: (depth?: number) => { offsetX: number; offsetY: number; scale: number };
  getSnapshot: () => Camera25DSnapshot;
}

/**
 * Deterministic 2.5D free-camera physics mirrored from @frontier/workframe scene-actor.
 * Drives inertial pan/zoom, multi-plane parallax, and PixiJS DisplacementFilter micro-shift.
 */
export function createCamera25D(options?: {
  minZoom?: number;
  maxZoom?: number;
  maxPanX?: number;
  maxPanY?: number;
  damping?: number;
  initialPanX?: number;
  initialPanY?: number;
  initialZoom?: number;
}): Camera25DController {
  const minZoom = options?.minZoom ?? 1.04;
  const maxZoom = options?.maxZoom ?? 2.15;
  const maxPanX = options?.maxPanX ?? 24;
  const maxPanY = options?.maxPanY ?? 18;
  const damping = options?.damping ?? 8.5;

  const state = {
    panX: options?.initialPanX ?? 0,
    panY: options?.initialPanY ?? 0,
    zoom: clamp(options?.initialZoom ?? 1.12, minZoom, maxZoom),
    tiltX: 0,
    tiltY: 0,
    targetPanX: options?.initialPanX ?? 0,
    targetPanY: options?.initialPanY ?? 0,
    targetZoom: clamp(options?.initialZoom ?? 1.12, minZoom, maxZoom),
    targetTiltX: 0,
    targetTiltY: 0,
  };

  function panBoundsForZoom(z: number) {
    const extra = Math.max(0, (z - 1) * 48);
    return {
      x: Math.min(maxPanX, 5 + extra),
      y: Math.min(maxPanY, 4 + extra * 0.8),
    };
  }

  function getSnapshot(): Camera25DSnapshot {
    return {
      panX: state.panX,
      panY: state.panY,
      zoom: state.zoom,
      tiltX: state.tiltX,
      tiltY: state.tiltY,
      displacementX: Number((state.panX * 0.72 + state.tiltY * 1.45).toFixed(3)),
      displacementY: Number((state.panY * 0.58 - state.tiltX * 1.15).toFixed(3)),
    };
  }

  function setTarget({ panX, panY, zoom, tiltX, tiltY }: Camera25DTarget): Camera25DSnapshot {
    if (typeof zoom === "number" && Number.isFinite(zoom)) {
      state.targetZoom = clamp(zoom, minZoom, maxZoom);
    }
    const b = panBoundsForZoom(state.targetZoom);
    if (typeof panX === "number" && Number.isFinite(panX)) {
      state.targetPanX = clamp(panX, -b.x, b.x);
    } else {
      state.targetPanX = clamp(state.targetPanX, -b.x, b.x);
    }
    if (typeof panY === "number" && Number.isFinite(panY)) {
      state.targetPanY = clamp(panY, -b.y, b.y);
    } else {
      state.targetPanY = clamp(state.targetPanY, -b.y, b.y);
    }
    if (typeof tiltX === "number" && Number.isFinite(tiltX)) {
      state.targetTiltX = clamp(tiltX, -10, 10);
    }
    if (typeof tiltY === "number" && Number.isFinite(tiltY)) {
      state.targetTiltY = clamp(tiltY, -10, 10);
    }
    return getSnapshot();
  }

  function nudge({ dx = 0, dy = 0, dz = 0 }: { dx?: number; dy?: number; dz?: number }): Camera25DSnapshot {
    return setTarget({
      panX: state.targetPanX + dx,
      panY: state.targetPanY + dy,
      zoom: state.targetZoom + dz,
    });
  }

  function step(dtSec: number): Camera25DSnapshot {
    const dt = clamp(Number.isFinite(dtSec) ? dtSec : 0.016, 0.001, 0.1);
    const alpha = 1 - Math.exp(-damping * dt);
    state.panX += (state.targetPanX - state.panX) * alpha;
    state.panY += (state.targetPanY - state.panY) * alpha;
    state.zoom += (state.targetZoom - state.zoom) * alpha;
    state.tiltX += (state.targetTiltX - state.tiltX) * alpha;
    state.tiltY += (state.targetTiltY - state.tiltY) * alpha;
    return getSnapshot();
  }

  function projectLayer(depth = 1.0) {
    return {
      offsetX: state.panX * depth + state.tiltY * 0.48 * depth,
      offsetY: state.panY * depth - state.tiltX * 0.36 * depth,
      scale: 1 + (state.zoom - 1) * (0.62 + depth * 0.38),
    };
  }

  return { setTarget, nudge, step, projectLayer, getSnapshot };
}

export type VillageActorState = "idle" | "walk" | "peer_chat" | "celebrate" | "user_chat";

export interface VillageActor {
  id: "pet-ring" | "can-dori";
  name: string;
  specialty: string;
  accentColor: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  speed: number;
  state: VillageActorState;
  stateTimer: number;
  emote: string | null;
  speech: string | null;
  speechTimer: number;
  bobPhase: number;
  waypoints: Array<{ x: number; y: number }>;
  waypointIdx: number;
}

const BANTER_PAIRS: Array<[string, string]> = [
  ["투명 페트병 라벨까지 깔끔하게 뗐나 봐!", "덕분에 마을 시냇물이 더 맑아졌어!"],
  ["우리 꽃길 따라 한 바퀴 순찰할까?", "좋아! 새로 피어난 들꽃도 구경하자!"],
  ["어? 방금 나비가 내 뚜껑 위에 앉았어!", "ㅎㅎ 분리배출 잘해서 친구들이 모이나 봐!"],
  ["캔은 납작하게 눌러 버리면 최고지!", "페트병도 찌그러뜨리면 부피가 확 줄어!"],
];

export function createVillageActorDirector() {
  let elapsedSec = 0;
  let lastPeerChatSec = -6;
  let banterIdx = 0;

  const actors: VillageActor[] = [
    {
      id: "pet-ring",
      name: "페트링",
      specialty: "투명 페트병",
      accentColor: "#38bdf8",
      x: 0.34,
      y: 0.72,
      targetX: 0.44,
      targetY: 0.7,
      facing: 1,
      speed: 0.052,
      state: "walk",
      stateTimer: 4.5,
      emote: null,
      speech: "오늘도 반짝이는 마을 산책 중!",
      speechTimer: 3.4,
      bobPhase: 0,
      waypoints: [
        { x: 0.24, y: 0.74 },
        { x: 0.45, y: 0.7 },
        { x: 0.56, y: 0.75 },
        { x: 0.36, y: 0.68 },
      ],
      waypointIdx: 1,
    },
    {
      id: "can-dori",
      name: "캔돌이",
      specialty: "알루미늄 캔",
      accentColor: "#10b981",
      x: 0.66,
      y: 0.73,
      targetX: 0.56,
      targetY: 0.72,
      facing: -1,
      speed: 0.058,
      state: "walk",
      stateTimer: 4.8,
      emote: null,
      speech: null,
      speechTimer: 0,
      bobPhase: 2.1,
      waypoints: [
        { x: 0.64, y: 0.71 },
        { x: 0.52, y: 0.71 },
        { x: 0.44, y: 0.75 },
        { x: 0.6, y: 0.76 },
      ],
      waypointIdx: 1,
    },
  ];

  function step(dtSec: number): VillageActor[] {
    const dt = clamp(Number.isFinite(dtSec) ? dtSec : 0.016, 0.001, 0.1);
    elapsedSec += dt;

    for (const a of actors) {
      a.bobPhase += dt * (a.state === "walk" ? 8.8 : a.state === "celebrate" ? 12.2 : 3.4);
      if (a.speechTimer > 0) {
        a.speechTimer = Math.max(0, a.speechTimer - dt);
        if (a.speechTimer === 0) {
          a.speech = null;
          a.emote = null;
        }
      }
      a.stateTimer -= dt;

      if (a.state === "walk" || a.state === "celebrate") {
        const dx = a.targetX - a.x;
        const dy = a.targetY - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.008) {
          const speedMul = a.state === "celebrate" ? 1.7 : 1;
          const stepLen = Math.min(dist, a.speed * speedMul * dt);
          a.x = clamp(a.x + (dx / dist) * stepLen, 0.16, 0.84);
          a.y = clamp(a.y + (dy / dist) * stepLen, 0.62, 0.82);
          if (Math.abs(dx) > 0.002) a.facing = dx >= 0 ? 1 : -1;
        } else if (a.state === "walk") {
          a.state = "idle";
          a.stateTimer = 1.9 + ((a.waypointIdx * 5) % 9) * 0.15;
        }
      }

      if (a.stateTimer <= 0 && a.state !== "walk") {
        a.waypointIdx = (a.waypointIdx + 1) % a.waypoints.length;
        const wp = a.waypoints[a.waypointIdx];
        a.targetX = wp.x;
        a.targetY = wp.y;
        a.state = "walk";
        a.stateTimer = 6.2;
      }
    }

    // Autonomous observation: when the two bin mascots stroll close, they stop & chat
    if (elapsedSec - lastPeerChatSec >= 11) {
      const a = actors[0];
      const b = actors[1];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const bothReady =
        (a.state === "idle" || a.state === "walk") &&
        (b.state === "idle" || b.state === "walk") &&
        !a.speech &&
        !b.speech;
      if (dist <= 0.17 && bothReady) {
        const [lineA, lineB] = BANTER_PAIRS[banterIdx % BANTER_PAIRS.length];
        banterIdx += 1;
        lastPeerChatSec = elapsedSec;
        a.state = "peer_chat";
        b.state = "peer_chat";
        a.stateTimer = 4.4;
        b.stateTimer = 4.4;
        a.facing = b.x >= a.x ? 1 : -1;
        b.facing = a.x >= b.x ? 1 : -1;
        a.speech = lineA;
        b.speech = lineB;
        a.emote = null;
        b.emote = null;
        a.speechTimer = 4.4;
        b.speechTimer = 4.4;
      }
    }

    return actors;
  }

  function speak(actorId: VillageActor["id"], text: string, emote: string | null = null, durationSec = 4.8) {
    const target = actors.find((a) => a.id === actorId);
    if (!target) return;
    target.speech = text;
    target.emote = emote;
    target.speechTimer = durationSec;
    target.state = "user_chat";
    target.stateTimer = durationSec;
  }

  function celebrateAt(tx: number, ty: number, charmName: string) {
    actors.forEach((a, idx) => {
      a.state = "celebrate";
      a.stateTimer = 5.0;
      a.emote = null;
      a.speech = idx === 0 ? `와! ${charmName}이 뿅 생겼어!` : "반짝반짝 너무 귀여워!";
      a.speechTimer = 4.8;
      a.targetX = clamp(tx + (idx === 0 ? -0.14 : 0.14), 0.18, 0.66);
      a.targetY = clamp(ty + 0.03, 0.64, 0.82);
    });
  }

  function summonPairChat() {
    const a = actors[0];
    const b = actors[1];
    const [lineA, lineB] = BANTER_PAIRS[banterIdx % BANTER_PAIRS.length];
    banterIdx += 1;
    lastPeerChatSec = elapsedSec;
    a.targetX = 0.42;
    a.targetY = 0.72;
    b.targetX = 0.58;
    b.targetY = 0.72;
    a.state = "peer_chat";
    b.state = "peer_chat";
    a.stateTimer = 4.6;
    b.stateTimer = 4.6;
    a.facing = 1;
    b.facing = -1;
    a.speech = lineA;
    b.speech = lineB;
    a.emote = null;
    b.emote = null;
    a.speechTimer = 4.6;
    b.speechTimer = 4.6;
  }

  return {
    step,
    speak,
    celebrateAt,
    summonPairChat,
    getActors: () => actors,
  };
}

const UNSAFE_CHAT_PATTERN = /자살|죽고\s*싶|폭탄|해킹|비밀번호|주민등록번호/i;

export function replyAsVillageCharacter(
  actorId: VillageActor["id"],
  userText: string,
  facts: { stage: number; completedDisposals: number; recentItem?: string | null },
): { reply: string; emote: string; blocked: boolean } {
  const q = userText.trim();
  if (UNSAFE_CHAT_PATTERN.test(q)) {
    return {
      reply: "따뜻하고 안전한 이야기로 함께 나눠요!",
      emote: "",
      blocked: true,
    };
  }
  const isPet = actorId === "pet-ring";
  const name = isPet ? "페트링" : "캔돌이";
  const spec = isPet ? "투명 페트병" : "알루미늄 캔";
  const { stage, completedDisposals, recentItem } = facts;

  if (/안녕|반가|하이|이름/.test(q)) {
    return {
      reply: `안녕! 난 ${name}이야. 지금 ${stage}단계 마을에서 분리배출 ${completedDisposals}회를 함께 지키는 중이야!`,
      emote: "",
      blocked: false,
    };
  }
  if (/뭐해|관찰|놀|산책|기분/.test(q)) {
    return {
      reply: isPet
        ? `캔돌이랑 풀밭 순찰 중이야! 화면을 드래그하거나 확대해서 우리 구경해 봐!`
        : `페트링이랑 반짝이는 자원 보물 찾는 중! 휠이나 버튼으로 가까이 당겨봐도 좋아!`,
      emote: "",
      blocked: false,
    };
  }
  if (/팁|어떻게|버려|페트|캔|우유|종이|비닐|유리/.test(q)) {
    return {
      reply: isPet
        ? `비우고 → 헹구고 → 라벨 떼고 → 찌그러뜨리기! 완료하면 도트 3D 친구가 뿅 생겨!`
        : `캔은 안쪽 헹구고 이물질 빼서 납작하게! 배출 완료하면 마을에 별이 팡 터져!`,
      emote: "",
      blocked: false,
    };
  }
  if (/마을|단계|성장|어때|멋|귀여|칭찬|고마/.test(q)) {
    return {
      reply: `고마워! ${recentItem ? `${recentItem} ` : ""}분리배출 덕분에 지금 ${stage}단계(${completedDisposals}회)까지 화사해졌어!`,
      emote: "",
      blocked: false,
    };
  }
  return {
    reply: `${name}가 잘 들었어! ${spec} 분리배출이나 지금 ${stage}단계 마을 얘기를 더 물어봐 줘!`,
    emote: "",
    blocked: false,
  };
}

export interface Dot3DCharmMeta {
  charmName: string;
  charmArt: string;
  specimenArt: string;
  binArt: string;
  accentHex: string;
}

export function resolveDot3DCharm(category: CategoryId | null): Dot3DCharmMeta {
  switch (category) {
    case "can":
    case "special":
      return {
        charmName: "반짝 캔 등불 로봇",
        charmArt: "art/dot3d/can-charm.webp",
        specimenArt: category === "special" ? "art/specimens/special-battery.webp" : "art/specimens/can-aluminum.webp",
        binArt: "art/chars/can-dori.webp",
        accentHex: "#10b981",
      };
    case "paper":
    case "carton":
      return {
        charmName: "꽃지붕 우유팩 새집",
        charmArt: "art/dot3d/box-charm.webp",
        specimenArt: category === "carton" ? "art/specimens/carton-milk.webp" : "art/specimens/box-cardboard.webp",
        binArt: "art/bins/carton.webp",
        accentHex: "#f59e0b",
      };
    case "glass":
      return {
        charmName: "에메랄드 유리 테라리움",
        charmArt: "art/dot3d/pet-charm.webp",
        specimenArt: "art/specimens/glass-bottle.webp",
        binArt: "art/bins/glass.webp",
        accentHex: "#0ea5e9",
      };
    default:
      return {
        charmName: "별빛 페트 테라리움",
        charmArt: "art/dot3d/pet-charm.webp",
        specimenArt: "art/specimens/pet-crushed.webp",
        binArt: "art/chars/pet-ring.webp",
        accentHex: "#38bdf8",
      };
  }
}

export type CinematicPhase = "idle" | "bin_toss" | "dot_scanline_reveal" | "village_handoff" | "starburst_spawn";

export function createDisposalCinematicFSM(durations?: Partial<Record<Exclude<CinematicPhase, "idle">, number>>) {
  const dur: Record<Exclude<CinematicPhase, "idle">, number> = {
    bin_toss: durations?.bin_toss ?? 950,
    dot_scanline_reveal: durations?.dot_scanline_reveal ?? 1750,
    village_handoff: durations?.village_handoff ?? 420,
    starburst_spawn: durations?.starburst_spawn ?? 1800,
  };

  let phase: CinematicPhase = "idle";
  let elapsedMs = 0;

  function getState() {
    const phaseDur = phase === "idle" ? 1 : dur[phase];
    return {
      phase,
      progress: phase === "idle" ? 0 : clamp(elapsedMs / phaseDur, 0, 1),
    };
  }

  return {
    start() {
      phase = "bin_toss";
      elapsedMs = 0;
      return getState();
    },
    advanceMs(deltaMs: number) {
      if (phase === "idle") return getState();
      elapsedMs += Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
      while (elapsedMs >= dur[phase]) {
        elapsedMs -= dur[phase];
        if (phase === "bin_toss") phase = "dot_scanline_reveal";
        else if (phase === "dot_scanline_reveal") phase = "village_handoff";
        else if (phase === "village_handoff") phase = "starburst_spawn";
        else {
          phase = "idle";
          elapsedMs = 0;
          break;
        }
      }
      return getState();
    },
    getState,
  };
}
