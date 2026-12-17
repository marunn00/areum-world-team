import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as PIXI from "pixi.js";
import { useAppStore, type PendingVillageSpawn } from "@/core/featureRegistry";
import type { CategoryId } from "@/domain/schemas";
import {
  createCamera25D,
  createVillageActorDirector,
  replyAsVillageCharacter,
  resolveDot3DCharm,
  type VillageActor,
} from "@/domain/villageEngine";

export interface VillageCharmRecord {
  id: string;
  item: string;
  category: CategoryId;
}

export interface Village3DStageProps {
  actualStage: 1 | 2 | 3 | 4 | 5;
  completedDisposals: number;
  recentCharms?: VillageCharmRecord[];
}

type CamPresetId = "overview" | "cottage" | "stream" | "meadow";

const CAM_PRESETS: Record<CamPresetId, { label: string; panX: number; panY: number; zoom: number }> = {
  overview: { label: "전체 조감", panX: 0, panY: 0, zoom: 1.12 },
  cottage: { label: "동화 오두막", panX: -12, panY: -3, zoom: 1.52 },
  stream: { label: "시냇물·데크", panX: 5, panY: -9, zoom: 1.48 },
  meadow: { label: "숲·꽃길", panX: 13, panY: -4, zoom: 1.46 },
};

const STAGE_META: Record<
  1 | 2 | 3 | 4 | 5,
  {
    art: string;
    caption: string;
    hotspots: Array<{ id: string; xPct: number; yPct: number; label: string; tip: string }>;
  }
> = {
  1: {
    art: "art/village/stage-1.webp",
    caption: "1단계 · 맑은 시냇물과 첫 새싹 화단",
    hotspots: [
      { id: "sprout", xPct: 31, yPct: 58, label: "새싹 화단", tip: "첫 배출을 확정하면 화단에 들꽃과 3D 도트 수집물이 피어나요!" },
      { id: "brook", xPct: 68, yPct: 56, label: "맑은 시냇물", tip: "플라스틱을 헹궈 버릴수록 물빛이 맑아져요." },
    ],
  },
  2: {
    art: "art/village/stage-1.webp",
    caption: "2단계 · 민들레·데이지 들꽃이 피어난 언덕",
    hotspots: [
      { id: "pine", xPct: 22, yPct: 35, label: "에메랄드 소나무", tip: "종이·페트병 분리배출로 푸른 숲이 자랐어요." },
      { id: "bridge", xPct: 69, yPct: 56, label: "나무 징검다리", tip: "다음 단계에는 시냇물 너머 오두막이 지어져요!" },
    ],
  },
  3: {
    art: "art/village/stage-3.webp",
    caption: "3단계 · 덩굴 오두막과 아치형 나무 다리",
    hotspots: [
      { id: "cottage", xPct: 71, yPct: 40, label: "덩굴 정원 오두막", tip: "분리배출 5회 달성! 따뜻한 텃밭 오두막이 완성됐어요." },
      { id: "arch", xPct: 52, yPct: 56, label: "아치형 다리", tip: "다리 건너 꽃길에서 수거함 친구들이 산책해요." },
    ],
  },
  4: {
    art: "art/village/stage-3.webp",
    caption: "4단계 · 벚꽃과 햇살이 가득한 에코 타운",
    hotspots: [
      { id: "blossom", xPct: 74, yPct: 36, label: "봄꽃 가로수", tip: "배출 15회 달성! 마을 전체에 벚꽃잎이 흩날려요." },
      { id: "lantern", xPct: 44, yPct: 47, label: "숲속 가로등", tip: "30회를 달성하면 무지개 뜬 요정 낙원이 열려요!" },
    ],
  },
  5: {
    art: "art/village/stage-5.webp",
    caption: "5단계 · 무지개와 꽃잎 저택이 빛나는 초록 낙원",
    hotspots: [
      { id: "fairy", xPct: 48, yPct: 44, label: "꽃잎 요정 저택", tip: "최고 단계 달성! 분리배출로 만든 꿈의 초록 마을이에요." },
      { id: "pier", xPct: 52, yPct: 74, label: "청록 연못 데크", tip: "깨끗하게 지켜낸 물가에서 반짝이는 빛이 올라와요." },
      { id: "windmill", xPct: 75, yPct: 34, label: "친환경 풍차", tip: "재활용으로 아낀 에너지가 마을의 바람을 돌려요!" },
    ],
  },
};

// 수집물은 오른쪽 아래 2열 선반에 정렬해 캐릭터 산책 길(x ≤ 0.66)과 겹치지 않게 한다.
const CHARM_SLOTS: Array<{ x: number; y: number }> = [
  { x: 0.9, y: 0.78 },
  { x: 0.78, y: 0.78 },
  { x: 0.9, y: 0.66 },
  { x: 0.78, y: 0.66 },
  { x: 0.9, y: 0.54 },
];

const ACTOR_BIN_ART: Record<VillageActor["id"], string> = {
  "pet-ring": "art/bins/pet.webp",
  "can-dori": "art/bins/can.webp",
};

const QUICK_CHATS = ["안녕!", "지금 뭐해?", "분리배출 팁", "마을 어때?"];

function assetUrl(rel: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${rel.replace(/^\//, "")}`;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function createDepthDisplacementCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "rgb(112,118,128)");
  grad.addColorStop(0.42, "rgb(128,128,128)");
  grad.addColorStop(0.75, "rgb(174,158,128)");
  grad.addColorStop(1, "rgb(225,196,128)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const leftMound = ctx.createRadialGradient(42, 165, 10, 42, 165, 92);
  leftMound.addColorStop(0, "rgba(255,210,128,0.65)");
  leftMound.addColorStop(1, "rgba(128,128,128,0)");
  ctx.fillStyle = leftMound;
  ctx.fillRect(0, 0, 256, 256);

  const rightMound = ctx.createRadialGradient(216, 155, 10, 216, 155, 86);
  rightMound.addColorStop(0, "rgba(240,200,128,0.58)");
  rightMound.addColorStop(1, "rgba(128,128,128,0)");
  ctx.fillStyle = rightMound;
  ctx.fillRect(0, 0, 256, 256);

  return c;
}

interface BurstStar {
  g: PIXI.Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

interface AmbientMote {
  g: PIXI.Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  kind: "sparkle" | "petal";
}

interface ActorOverlayView {
  id: VillageActor["id"];
  name: string;
  screenX: number;
  screenY: number;
  state: VillageActor["state"];
  speech: string | null;
  emote: string | null;
}

function drawFourPointStar(g: PIXI.Graphics, r: number, color: number) {
  const inner = r * 0.42;
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : inner;
    pts.push(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  g.poly(pts).fill({ color });
}

function stateLabelKo(state: VillageActor["state"]): string {
  switch (state) {
    case "peer_chat":
      return "둘이 수다 중";
    case "celebrate":
      return "별 뿅! 축하 중";
    case "user_chat":
      return "대화 중";
    case "walk":
      return "마을 순찰 중";
    default:
      return "풍경 구경 중";
  }
}

export const Village3DStage: React.FC<Village3DStageProps> = ({
  actualStage,
  completedDisposals,
  recentCharms = [],
}) => {
  const pendingVillageSpawn = useAppStore((s) => s.pendingVillageSpawn);
  const setPendingVillageSpawn = useAppStore((s) => s.setPendingVillageSpawn);

  const [previewStage, setPreviewStage] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [camPreset, setCamPreset] = useState<CamPresetId>("overview");
  const [zoomPct, setZoomPct] = useState(112);
  const [expanded, setExpanded] = useState(false);
  const [activeTip, setActiveTip] = useState<{ label: string; tip: string } | null>(null);
  const [engineReady, setEngineReady] = useState(false);

  const [selectedActorId, setSelectedActorId] = useState<VillageActor["id"]>("pet-ring");
  const [actorOverlays, setActorOverlays] = useState<ActorOverlayView[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<Array<{ id: string; speaker: string; text: string; mine?: boolean }>>([
    {
      id: "welcome",
      speaker: "페트링",
      text: "안녕! 화면을 드래그하거나 확대해서 우리 마을을 구경해 봐! 나랑 캔돌이를 눌러 말 걸 수도 있어!",
    },
  ]);
  const [spawnBanner, setSpawnBanner] = useState<string | null>(null);
  const [localSpawns, setLocalSpawns] = useState<PendingVillageSpawn[]>([]);

  const activeStage = previewStage ?? actualStage;
  const meta = STAGE_META[activeStage];

  const hostRef = useRef<HTMLDivElement | null>(null);
  const pixiHostRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef(createCamera25D({ initialZoom: 1.12 }));
  const directorRef = useRef(createVillageActorDirector());
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; basePanX: number; basePanY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
  });
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 1.12,
  });

  const pixiApiRef = useRef<{
    setPanorama: (artPath: string) => void;
    syncCharms: (list: Array<{ id: string; name: string; art: string; fresh?: boolean }>) => void;
    burstAtNorm: (nx: number, ny: number, count?: number) => void;
  } | null>(null);

  const combinedCharms = useMemo(() => {
    const out: Array<{ id: string; name: string; art: string; fresh?: boolean }> = [];
    const seen = new Set<string>();
    for (const sp of localSpawns) {
      if (seen.has(sp.id)) continue;
      seen.add(sp.id);
      out.push({ id: sp.id, name: sp.charmName, art: sp.charmArt, fresh: true });
    }
    for (const rc of recentCharms) {
      if (seen.has(rc.id)) continue;
      seen.add(rc.id);
      const m = resolveDot3DCharm(rc.category);
      out.push({ id: rc.id, name: m.charmName, art: m.charmArt });
    }
    if (out.length === 0 && completedDisposals > 0) {
      const starter = resolveDot3DCharm("pet");
      out.push({ id: "starter_pet", name: starter.charmName, art: starter.charmArt });
    }
    return out.slice(0, CHARM_SLOTS.length);
  }, [localSpawns, recentCharms, completedDisposals]);

  const applyPreset = useCallback((id: CamPresetId) => {
    const p = CAM_PRESETS[id];
    setCamPreset(id);
    cameraRef.current.setTarget({ panX: p.panX, panY: p.panY, zoom: p.zoom, tiltX: 0, tiltY: 0 });
  }, []);

  const nudgeZoom = useCallback((delta: number) => {
    cameraRef.current.nudge({ dz: delta });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "w", "a", "s", "d", "W", "A", "S", "D"].includes(e.key)) {
        keysRef.current.add(e.key.toLowerCase());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const containerEl = pixiHostRef.current;
    if (!containerEl) return;

    let destroyed = false;
    let app: PIXI.Application | null = null;
    const loadedTextures: PIXI.Texture[] = [];
    const burstStars: BurstStar[] = [];
    const motes: AmbientMote[] = [];
    const charmEntries = new Map<
      string,
      {
        holder: PIXI.Container;
        sprite: PIXI.Sprite;
        slotIdx: number;
        name: string;
        popProgress: number;
      }
    >();

    const boot = async () => {
      const nextApp = new PIXI.Application();
      try {
        await nextApp.init({
          resizeTo: containerEl,
          backgroundAlpha: 0,
          antialias: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
          autoDensity: true,
        });
      } catch {
        return;
      }
      if (destroyed) {
        nextApp.destroy(true);
        return;
      }
      app = nextApp;
      containerEl.innerHTML = "";
      containerEl.appendChild(app.canvas);
      app.canvas.style.width = "100%";
      app.canvas.style.height = "100%";
      app.canvas.style.display = "block";

      const skyLayer = new PIXI.Container();
      const panoLayer = new PIXI.Container();
      const charmLayer = new PIXI.Container();
      const actorLayer = new PIXI.Container();
      const fxLayer = new PIXI.Container();
      app.stage.addChild(skyLayer, panoLayer, charmLayer, actorLayer, fxLayer);

      const rays = new PIXI.Graphics();
      for (let i = 0; i < 4; i++) {
        const bx = i * 190 - 80;
        rays.poly([bx, -40, bx + 95, -40, bx + 220, 480, bx + 85, 480]).fill({ color: 0xfff8d6, alpha: 0.09 });
      }
      skyLayer.addChild(rays);

      const panoSprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
      panoSprite.anchor.set(0.5);
      panoLayer.addChild(panoSprite);

      const dispCanvas = createDepthDisplacementCanvas();
      const dispTex = PIXI.Texture.from(dispCanvas);
      loadedTextures.push(dispTex);
      const dispSprite = new PIXI.Sprite(dispTex);
      dispSprite.anchor.set(0.5);
      dispSprite.renderable = false;
      panoLayer.addChild(dispSprite);

      let dispFilter: PIXI.DisplacementFilter | null = null;
      try {
        dispFilter = new PIXI.DisplacementFilter({ sprite: dispSprite, scale: { x: 0, y: 0 } });
        panoSprite.filters = [dispFilter];
      } catch {
        dispFilter = null;
      }

      const loadTextureSafe = async (relPath: string): Promise<PIXI.Texture | null> => {
        try {
          const img = await loadHtmlImage(assetUrl(relPath));
          if (destroyed) return null;
          const tex = PIXI.Texture.from(img);
          loadedTextures.push(tex);
          return tex;
        } catch {
          return null;
        }
      };

      const setPanorama = async (artPath: string) => {
        const tex = await loadTextureSafe(artPath);
        if (!tex || destroyed) return;
        panoSprite.texture = tex;
      };
      void setPanorama(meta.art);

      const w0 = Math.max(320, app.screen.width);
      const h0 = Math.max(240, app.screen.height);
      for (let i = 0; i < 36; i++) {
        const kind = i < 22 ? "sparkle" : "petal";
        const g = new PIXI.Graphics();
        if (kind === "sparkle") {
          drawFourPointStar(g, 3.2 + (i % 3) * 1.1, i % 2 === 0 ? 0xffffff : 0xfff3a8);
        } else {
          g.ellipse(0, 0, 5.2, 2.7).fill({ color: i % 2 === 0 ? 0xffd1dc : 0xfff5c0, alpha: 0.85 });
        }
        g.x = Math.random() * w0;
        g.y = Math.random() * h0;
        fxLayer.addChild(g);
        motes.push({
          g,
          x: g.x,
          y: g.y,
          vx: kind === "petal" ? 14 + Math.random() * 14 : (Math.random() - 0.5) * 10,
          vy: kind === "petal" ? 10 + Math.random() * 12 : -(8 + Math.random() * 10),
          phase: Math.random() * Math.PI * 2,
          kind,
        });
      }

      const burstAtNorm = (nx: number, ny: number, count = 34) => {
        if (!app || destroyed) return;
        const w = app.screen.width;
        const h = app.screen.height;
        const cam = cameraRef.current.projectLayer(1.06);
        const cx = w * 0.5 + (nx - 0.5) * w * cam.scale + (cam.offsetX / 100) * w;
        const cy = h * 0.5 + (ny - 0.5) * h * cam.scale + (cam.offsetY / 100) * h;
        const palette = [0xffe066, 0xffffff, 0x6ee7b7, 0x7dd3fc, 0xfda4af];

        for (let i = 0; i < count; i++) {
          const g = new PIXI.Graphics();
          drawFourPointStar(g, 5 + Math.random() * 7, palette[i % palette.length]);
          g.x = cx;
          g.y = cy;
          fxLayer.addChild(g);
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
          const speed = 70 + Math.random() * 175;
          burstStars.push({
            g,
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 48,
            life: 0,
            maxLife: 0.78 + Math.random() * 0.52,
            rotSpeed: (Math.random() - 0.5) * 8,
          });
        }
      };

      const actorNodes = new Map<
        VillageActor["id"],
        { holder: PIXI.Container; sprite: PIXI.Sprite; shadow: PIXI.Graphics }
      >();

      for (const actor of directorRef.current.getActors()) {
        const holder = new PIXI.Container();
        holder.eventMode = "static";
        holder.cursor = "pointer";

        const shadow = new PIXI.Graphics();
        shadow.ellipse(0, 26, 22, 8).fill({ color: 0x1e293b, alpha: 0.26 });
        holder.addChild(shadow);

        const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
        sprite.anchor.set(0.5, 0.85);
        sprite.y = 24;
        holder.addChild(sprite);

        holder.on("pointertap", () => {
          setSelectedActorId(actor.id);
          const reply = replyAsVillageCharacter(actor.id, "안녕!", {
            stage: actualStage,
            completedDisposals,
          });
          directorRef.current.speak(actor.id, reply.reply, reply.emote, 4.6);
          burstAtNorm(actor.x, actor.y - 0.06, 12);
          setChatLog((prev) => [
            ...prev.slice(-5),
            { id: `tap_${Date.now()}`, speaker: actor.name, text: reply.reply },
          ]);
        });

        actorLayer.addChild(holder);
        actorNodes.set(actor.id, { holder, sprite, shadow });

        void loadTextureSafe(ACTOR_BIN_ART[actor.id]).then((tex) => {
          if (tex && !destroyed) sprite.texture = tex;
        });
      }

      const syncCharms = (list: Array<{ id: string; name: string; art: string; fresh?: boolean }>) => {
        if (destroyed) return;
        const keep = new Set(list.map((c) => c.id));
        for (const [id, entry] of charmEntries) {
          if (!keep.has(id)) {
            charmLayer.removeChild(entry.holder);
            entry.holder.destroy({ children: true });
            charmEntries.delete(id);
          }
        }
        list.forEach((c, idx) => {
          if (charmEntries.has(c.id)) {
            charmEntries.get(c.id)!.slotIdx = idx;
            return;
          }
          const holder = new PIXI.Container();
          holder.eventMode = "static";
          holder.cursor = "pointer";

          const shadow = new PIXI.Graphics();
          shadow.ellipse(0, 22, 20, 7).fill({ color: 0x1e293b, alpha: 0.24 });
          holder.addChild(shadow);

          const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
          sprite.anchor.set(0.5, 0.88);
          sprite.y = 20;
          holder.addChild(sprite);

          holder.on("pointertap", () => {
            const slot = CHARM_SLOTS[idx % CHARM_SLOTS.length];
            burstAtNorm(slot.x, slot.y - 0.05, 16);
            setActiveTip({
              label: `3D 도트 수집물 · ${c.name}`,
              tip: "분리배출을 완료해 마을 잔디에 뿅하고 태어난 나만의 에코 조각상이에요!",
            });
          });

          charmLayer.addChild(holder);
          charmEntries.set(c.id, {
            holder,
            sprite,
            slotIdx: idx,
            name: c.name,
            popProgress: c.fresh ? 0.01 : 1,
          });

          void loadTextureSafe(c.art).then((tex) => {
            if (tex && !destroyed) sprite.texture = tex;
          });
        });
      };

      pixiApiRef.current = {
        setPanorama: (p) => void setPanorama(p),
        syncCharms,
        burstAtNorm,
      };
      syncCharms(combinedCharms);
      setEngineReady(true);

      let uiSyncAccum = 0;
      let totalTime = 0;

      app.ticker.add((ticker) => {
        if (!app || destroyed) return;
        const dt = Math.min(0.05, ticker.deltaMS / 1000);
        totalTime += dt;

        const keys = keysRef.current;
        if (keys.size > 0) {
          const spd = 28 * dt;
          let dx = 0;
          let dy = 0;
          if (keys.has("arrowleft") || keys.has("a")) dx += spd;
          if (keys.has("arrowright") || keys.has("d")) dx -= spd;
          if (keys.has("arrowup") || keys.has("w")) dy += spd;
          if (keys.has("arrowdown") || keys.has("s")) dy -= spd;
          if (dx || dy) cameraRef.current.nudge({ dx, dy });
        }

        const snap = cameraRef.current.step(dt);
        const w = app.screen.width;
        const h = app.screen.height;

        const panoProj = cameraRef.current.projectLayer(1.0);
        if (panoSprite.texture && panoSprite.texture.width > 1) {
          const cover = Math.max(w / panoSprite.texture.width, h / panoSprite.texture.height) * 1.18;
          panoSprite.scale.set(cover * panoProj.scale);
        }
        panoSprite.x = w * 0.5 + (panoProj.offsetX / 100) * w;
        panoSprite.y = h * 0.5 + (panoProj.offsetY / 100) * h;

        dispSprite.width = w * 1.3;
        dispSprite.height = h * 1.3;
        dispSprite.x = w * 0.5;
        dispSprite.y = h * 0.5;
        if (dispFilter) {
          dispFilter.scale.x = snap.displacementX;
          dispFilter.scale.y = snap.displacementY;
        }

        const skyProj = cameraRef.current.projectLayer(0.55);
        rays.x = (skyProj.offsetX / 100) * w + Math.sin(totalTime * 0.35) * 18;
        rays.y = (skyProj.offsetY / 100) * h * 0.5;

        const charmProj = cameraRef.current.projectLayer(1.06);
        const basePropPx = Math.max(40, Math.min(64, w * 0.11));
        for (const entry of charmEntries.values()) {
          const slot = CHARM_SLOTS[entry.slotIdx % CHARM_SLOTS.length];
          if (entry.popProgress < 1) {
            entry.popProgress = Math.min(1, entry.popProgress + dt * 2.1);
          }
          const t = entry.popProgress;
          const elastic =
            t >= 1 ? 1 : 1 + Math.sin(t * Math.PI * 2.2) * Math.pow(1 - t, 1.5) * 0.45 - (1 - t);
          const bob = Math.sin(totalTime * 2.4 + entry.slotIdx * 1.5) * 1.2;

          entry.holder.x = w * 0.5 + (slot.x - 0.5) * w * charmProj.scale + (charmProj.offsetX / 100) * w;
          entry.holder.y = h * 0.5 + (slot.y - 0.5) * h * charmProj.scale + (charmProj.offsetY / 100) * h;
          if (entry.sprite.texture && entry.sprite.texture.width > 1) {
            const s = ((basePropPx * charmProj.scale) / entry.sprite.texture.width) * Math.max(0.05, elastic);
            entry.sprite.scale.set(s);
            entry.sprite.y = 20 + bob;
          }
        }

        const actorProj = cameraRef.current.projectLayer(1.12);
        const actors = directorRef.current.step(dt);
        const charBasePx = Math.max(44, Math.min(64, w * 0.11));
        const nextOverlays: ActorOverlayView[] = [];

        for (const a of actors) {
          const node = actorNodes.get(a.id);
          if (!node) continue;
          const sx = w * 0.5 + (a.x - 0.5) * w * actorProj.scale + (actorProj.offsetX / 100) * w;
          const sy = h * 0.5 + (a.y - 0.5) * h * actorProj.scale + (actorProj.offsetY / 100) * h;
          const walkAmp = a.state === "celebrate" ? 11 : a.state === "walk" ? 5.5 : 2.2;
          const hop = Math.abs(Math.sin(a.bobPhase)) * walkAmp;
          const tilt = a.state === "walk" ? Math.sin(a.bobPhase) * 0.08 : 0;

          node.holder.x = sx;
          node.holder.y = sy;
          if (node.sprite.texture && node.sprite.texture.width > 1) {
            const fit = (charBasePx * actorProj.scale) / node.sprite.texture.width;
            const squashY = a.state === "celebrate" ? 1 + Math.sin(a.bobPhase) * 0.08 : 1;
            const squashX = 1 / squashY;
            node.sprite.scale.set(fit * a.facing * squashX, fit * squashY);
            node.sprite.y = 24 - hop;
            node.sprite.rotation = tilt;
          }
          node.shadow.scale.set(Math.max(0.7, 1 - hop * 0.025) * actorProj.scale);

          nextOverlays.push({
            id: a.id,
            name: a.name,
            screenX: sx,
            screenY: sy - charBasePx * actorProj.scale * 0.72,
            state: a.state,
            speech: a.speech,
            emote: a.emote,
          });
        }

        const fgProj = cameraRef.current.projectLayer(1.3);
        for (const m of motes) {
          m.phase += dt * 2.2;
          m.x += m.vx * dt;
          m.y += m.vy * dt + Math.sin(m.phase) * 0.35;
          if (m.x > w + 24) m.x = -24;
          if (m.x < -24) m.x = w + 24;
          if (m.y > h + 24) m.y = -24;
          if (m.y < -24) m.y = h + 24;
          m.g.x = m.x + (fgProj.offsetX / 100) * w * 0.45;
          m.g.y = m.y + (fgProj.offsetY / 100) * h * 0.45;
          m.g.alpha = m.kind === "sparkle" ? 0.38 + 0.58 * (0.5 + 0.5 * Math.sin(m.phase * 1.4)) : 0.8;
          if (m.kind === "petal") m.g.rotation = m.phase * 0.6;
        }

        for (let i = burstStars.length - 1; i >= 0; i--) {
          const s = burstStars[i];
          s.life += dt;
          if (s.life >= s.maxLife) {
            fxLayer.removeChild(s.g);
            s.g.destroy();
            burstStars.splice(i, 1);
            continue;
          }
          s.vy += 210 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          const k = 1 - s.life / s.maxLife;
          s.g.x = s.x;
          s.g.y = s.y;
          s.g.alpha = k;
          s.g.scale.set(0.55 + k * 0.85);
          s.g.rotation += s.rotSpeed * dt;
        }

        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.065) {
          uiSyncAccum = 0;
          setActorOverlays(nextOverlays);
          setZoomPct(Math.round(snap.zoom * 100));
        }
      });
    };

    void boot();

    return () => {
      destroyed = true;
      pixiApiRef.current = null;
      if (app) app.destroy(true, { children: true });
      for (const tex of loadedTextures) {
        try {
          tex.destroy(true);
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pixiApiRef.current?.setPanorama(meta.art);
  }, [meta.art]);

  useEffect(() => {
    pixiApiRef.current?.syncCharms(combinedCharms);
  }, [combinedCharms]);

  useEffect(() => {
    if (!pendingVillageSpawn || !engineReady) return;
    const sp = pendingVillageSpawn;
    setLocalSpawns((prev) => [sp, ...prev.filter((p) => p.id !== sp.id)].slice(0, CHARM_SLOTS.length));
    setSpawnBanner(`✨ ${sp.charmName}이 마을 잔디에 뿅! 나타났어요!`);
    setPendingVillageSpawn(null);

    const slot = CHARM_SLOTS[0];
    cameraRef.current.setTarget({ panX: 0, panY: -5, zoom: 1.48, tiltX: 1.5, tiltY: 0 });
    directorRef.current.celebrateAt(slot.x, slot.y, sp.charmName);
    setChatLog((prev) => [
      ...prev.slice(-5),
      { id: `spawn_${sp.id}`, speaker: "페트링", text: `와! 방금 버린 ${sp.item}이 '${sp.charmName}'으로 뿅 태어났어!` },
    ]);

    const t1 = window.setTimeout(() => pixiApiRef.current?.burstAtNorm(slot.x, slot.y - 0.04, 38), 120);
    const t2 = window.setTimeout(() => pixiApiRef.current?.burstAtNorm(slot.x, slot.y - 0.08, 22), 460);
    const t3 = window.setTimeout(() => setSpawnBanner(null), 4600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [pendingVillageSpawn, engineReady, setPendingVillageSpawn]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    const snap = cameraRef.current.getSnapshot();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: snap.panX,
      basePanY: snap.panY,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (dragRef.current.active) {
      const dxPct = ((e.clientX - dragRef.current.startX) / rect.width) * 52;
      const dyPct = ((e.clientY - dragRef.current.startY) / rect.height) * 44;
      cameraRef.current.setTarget({
        panX: dragRef.current.basePanX + dxPct,
        panY: dragRef.current.basePanY + dyPct,
        tiltY: Math.max(-7, Math.min(7, dxPct * 0.25)),
        tiltX: Math.max(-6, Math.min(6, -dyPct * 0.22)),
      });
      return;
    }
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    cameraRef.current.setTarget({ tiltY: nx * 3.8, tiltX: -ny * 3.0 });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    cameraRef.current.nudge({ dz: e.deltaY < 0 ? 0.14 : -0.14 });
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      if (!pinchRef.current.active) {
        pinchRef.current = { active: true, startDist: d, startZoom: cameraRef.current.getSnapshot().zoom };
      } else {
        cameraRef.current.setTarget({ zoom: pinchRef.current.startZoom * (d / Math.max(20, pinchRef.current.startDist)) });
      }
    }
  };

  const onTouchEnd = () => {
    pinchRef.current.active = false;
  };

  const sendCharacterChat = (textRaw: string) => {
    const text = textRaw.trim();
    if (!text) return;
    const actor = directorRef.current.getActors().find((a) => a.id === selectedActorId);
    const actorName = actor?.name ?? "페트링";
    const res = replyAsVillageCharacter(selectedActorId, text, {
      stage: activeStage,
      completedDisposals,
      recentItem: localSpawns[0]?.item ?? recentCharms[0]?.item ?? null,
    });
    directorRef.current.speak(selectedActorId, res.reply, res.emote, 5.2);
    if (actor) {
      pixiApiRef.current?.burstAtNorm(actor.x, actor.y - 0.06, 14);
      cameraRef.current.setTarget({
        panX: (0.5 - actor.x) * 36,
        panY: (0.55 - actor.y) * 24,
        zoom: Math.max(1.28, cameraRef.current.getSnapshot().zoom),
      });
    }
    setChatLog((prev) => [
      ...prev.slice(-4),
      { id: `u_${Date.now()}`, speaker: "나", text, mine: true },
      { id: `a_${Date.now() + 1}`, speaker: actorName, text: res.reply },
    ]);
    setChatInput("");
  };

  const selectedOverlay = actorOverlays.find((o) => o.id === selectedActorId);

  return (
    <div className="village-stage-wrap">
      <div
        ref={hostRef}
        className={`stage-viewport village-viewport village-storybook${expanded ? " expanded" : ""}`}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        aria-label="PixiJS 2.5D 자유 카메라 에코 마을 — 드래그·휠·방향키로 시점 이동 및 확대·축소, 캐릭터 클릭으로 대화"
      >
        <div ref={pixiHostRef} className="village-pixi-host" />

        {actorOverlays.map((ov) =>
          ov.speech ? (
            <div
              key={ov.id}
              className={`village-char-bubble${ov.id === selectedActorId ? " active" : ""}`}
              style={{
                left: `${Math.max(82, Math.min(340, ov.screenX))}px`,
                top: `${Math.max(54, ov.screenY)}px`,
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedActorId(ov.id);
              }}
            >
              <span className="village-char-tag">
                {ov.emote ? `${ov.emote} ` : ""}
                {ov.name}
              </span>
              <span>{ov.speech}</span>
            </div>
          ) : null,
        )}

        {meta.hotspots.map((hs) => (
          <button
            key={hs.id}
            type="button"
            className={`village-hotspot${activeTip?.label === hs.label ? " on" : ""}`}
            style={{ left: `${hs.xPct}%`, top: `${hs.yPct}%` }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActiveTip((cur) => (cur?.label === hs.label ? null : { label: hs.label, tip: hs.tip }));
              cameraRef.current.setTarget({
                panX: (50 - hs.xPct) * 0.42,
                panY: (50 - hs.yPct) * 0.34,
                zoom: 1.42,
              });
            }}
          >
            <span className="village-hotspot-dot" aria-hidden="true" />
            <span>{hs.label}</span>
          </button>
        ))}

        <div className="stage-hud-top">
          <span className="hud-pill">
            {previewStage ? `미리보기 · ${previewStage}단계` : `내 마을 · ${actualStage}단계`} · {zoomPct}%
          </span>
          <div className="row" style={{ gap: 4 }}>
            <button
              type="button"
              className="btn sm"
              aria-label="마을 축소"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                nudgeZoom(-0.22);
              }}
            >
              −
            </button>
            <button
              type="button"
              className="btn sm"
              aria-label="마을 확대"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                nudgeZoom(0.22);
              }}
            >
              +
            </button>
            <button
              type="button"
              className="btn sm"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
            >
              {expanded ? "축소" : "전체화면"}
            </button>
          </div>
        </div>

        {spawnBanner && (
          <div className="village-spawn-banner" role="status" aria-live="polite">
            {spawnBanner}
          </div>
        )}

        {activeTip && (
          <div className="village-tip-pop" role="status" onPointerDown={(e) => e.stopPropagation()}>
            <b>{activeTip.label}</b>
            <span>{activeTip.tip}</span>
            <button
              type="button"
              className="village-tip-close"
              aria-label="안내 닫기"
              onClick={() => setActiveTip(null)}
            >
              ✕
            </button>
          </div>
        )}

        <div className="stage-hud-bottom village-cam-row" onPointerDown={(e) => e.stopPropagation()}>
          {(Object.keys(CAM_PRESETS) as CamPresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`btn sm${camPreset === id ? " pri" : ""}`}
              onClick={() => applyPreset(id)}
            >
              {CAM_PRESETS[id].label}
            </button>
          ))}
        </div>
      </div>

      <div className="village-chat-panel" aria-label="마을 수거함 친구 관찰 및 대화">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <div className="row" style={{ gap: 6 }}>
            {(
              [
                { id: "pet-ring", label: "페트링", icon: "💧" },
                { id: "can-dori", label: "캔돌이", icon: "⭐" },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn sm${selectedActorId === c.id ? " pri" : ""}`}
                onClick={() => setSelectedActorId(c.id)}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              directorRef.current.summonPairChat();
              pixiApiRef.current?.burstAtNorm(0.5, 0.68, 16);
              const pair = directorRef.current.getActors();
              setChatLog((prev) => [
                ...prev.slice(-4),
                { id: `p1_${Date.now()}`, speaker: pair[0].name, text: pair[0].speech ?? "같이 놀자!" },
                { id: `p2_${Date.now() + 1}`, speaker: pair[1].name, text: pair[1].speech ?? "좋아!" },
              ]);
            }}
          >
            둘이 대화 보기 💬
          </button>
        </div>

        <div className="tiny" style={{ margin: "0 0 6px" }}>
          관찰 상태: <b>{selectedActorId === "pet-ring" ? "페트링" : "캔돌이"}</b> ·{" "}
          {stateLabelKo(selectedOverlay?.state ?? "walk")} · 드래그/휠/WASD로 자유 이동
        </div>

        <div className="village-chat-feed" aria-live="polite">
          {chatLog.slice(-3).map((m) => (
            <div key={m.id} className={`village-chat-line${m.mine ? " mine" : ""}`}>
              <b>{m.speaker}</b> <span>{m.text}</span>
            </div>
          ))}
        </div>

        <div className="chips" style={{ margin: "6px 0" }}>
          {QUICK_CHATS.map((q) => (
            <button key={q} type="button" className="chip" onClick={() => sendCharacterChat(q)}>
              {q}
            </button>
          ))}
        </div>

        <form
          className="row"
          style={{ gap: 6 }}
          onSubmit={(e) => {
            e.preventDefault();
            sendCharacterChat(chatInput);
          }}
        >
          <input
            type="text"
            className="inp sp"
            value={chatInput}
            maxLength={60}
            placeholder={`${selectedActorId === "pet-ring" ? "페트링" : "캔돌이"}에게 한마디 건네보세요…`}
            onChange={(e) => setChatInput(e.target.value)}
          />
          <button type="submit" className="btn sm pri">
            말 걸기
          </button>
        </form>
      </div>

      <div className="village-stage-picker" role="group" aria-label="마을 성장 5단계 미리보기">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <b style={{ fontSize: 13 }}>성장 변화 미리보기 (1단계 → 5단계)</b>
          {previewStage ? (
            <button type="button" className="quiet-link" onClick={() => setPreviewStage(null)}>
              내 실제 단계({actualStage}단계)로 돌아가기
            </button>
          ) : (
            <span className="tiny" style={{ margin: 0 }}>
              현재 실제 배출 {completedDisposals}회
            </span>
          )}
        </div>
        <p className="tiny" style={{ marginTop: 0, marginBottom: 8 }}>
          {meta.caption} · PixiJS 2.5D 깊이 변위 카메라로 이동·확대에 따라 풍경이 반응해요.
        </p>
        <div className="village-stage-grid">
          {([1, 2, 3, 4, 5] as const).map((s) => (
            <button
              key={s}
              type="button"
              className={`btn sm${activeStage === s ? " pri" : ""}`}
              aria-pressed={activeStage === s}
              onClick={() => setPreviewStage(s === actualStage ? null : s)}
            >
              {s}단계
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
