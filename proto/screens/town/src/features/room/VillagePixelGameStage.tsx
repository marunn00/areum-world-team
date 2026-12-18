import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "@/core/featureRegistry";
import { TOWN_8_STAGES } from "@/domain/jiguPetAgent";
import {
  estimateSunTimes,
  sunStateAt,
  timeForPeriod,
  type SunPeriod,
  type TimeMode,
  type WeatherCondition,
  type WeatherData,
} from "@/domain/liveWorld";
import type { CategoryId } from "@/domain/schemas";
import { clampTownLevel, panoramaArtForLevel, type TownLevel8 } from "@/domain/villageShowcase";
import {
  createTownPixelScene,
  loadTownSprites,
  type PixelLandmarkId,
  type TownPixelSceneController,
} from "@/shared/pixel/townEngine";
import { VillageShowcasePanel } from "./VillageShowcasePanel";

export interface VillagePixelGameStageProps {
  actualLevel: TownLevel8;
  previewLevel: TownLevel8 | null;
  onSelectPreviewLevel: (lv: TownLevel8 | null) => void;
  completedDisposals: number;
  timeMode: TimeMode;
  weather: WeatherData;
  lat: number;
  lon: number;
  binSkin: string;
  binHat: string;
  onPetTap?: () => void;
  onBinTap?: () => void;
  onWalkMove?: () => void;
  stageOverlay?: React.ReactNode;
  growthBar?: React.ReactNode;
}

const PIXEL_LANDMARK_META: Record<PixelLandmarkId, { label: string; minLv: number; tip: string }> = {
  cottage: { label: "오두막", minLv: 1, tip: "🏠 따뜻한 우리 집 오두막! 배출 전 용기를 한 번 헹구면 재활용률이 올라가요." },
  kiosk: { label: "수거함", minLv: 1, tip: "♻️ 동네 분리수거 스테이션! 투명페트·플라스틱·종이팩을 나눠 넣어 주세요." },
  fountain: { label: "분수대", minLv: 5, tip: "⛲ 맑은 광장 분수대! 물기가 빠진 깨끗한 재활용품이 마을을 지켜요." },
  windmill: { label: "풍차", minLv: 7, tip: "🌬️ 친환경 풍차 가동! 올바른 분리배출이 발전소 전력을 아껴줘요." },
};

const DEMO_CATS: CategoryId[] = ["pet", "can", "paper", "plastic", "glass"];
const PANORAMA_ARTS = [
  "art/village/stage-1.webp",
  "art/village/stage-3.webp",
  "art/village/stage-5.webp",
] as const;

const WORLD_TINT: Record<SunPeriod, string> = {
  morning: "linear-gradient(180deg, rgba(255, 224, 174, 0.16) 0%, rgba(255, 244, 214, 0.05) 60%, rgba(255, 232, 190, 0.12) 100%)",
  day: "none",
  sunset: "linear-gradient(180deg, rgba(72, 58, 128, 0.28) 0%, rgba(244, 128, 84, 0.24) 55%, rgba(255, 186, 118, 0.22) 100%)",
  night: "linear-gradient(180deg, rgba(12, 18, 42, 0.62) 0%, rgba(20, 32, 66, 0.48) 58%, rgba(14, 24, 46, 0.56) 100%)",
};

function assetUrl(rel: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${rel.replace(/^\//, "")}`;
}

export const VillagePixelGameStage: React.FC<VillagePixelGameStageProps> = ({
  actualLevel,
  previewLevel,
  onSelectPreviewLevel,
  completedDisposals,
  timeMode,
  weather,
  lat,
  lon,
  binSkin,
  binHat,
  onPetTap,
  onBinTap,
  onWalkMove,
  stageOverlay,
  growthBar,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<TownPixelSceneController | null>(null);
  const pointerOffsetRef = useRef({ x: 0, y: 0 });
  const demoIdxRef = useRef(0);
  const appearanceInitRef = useRef(false);

  const pendingVillageSpawn = useAppStore((s) => s.pendingVillageSpawn);
  const setPendingVillageSpawn = useAppStore((s) => s.setPendingVillageSpawn);

  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [hintText, setHintText] = useState("지구이·통 친구·시설(오두막·수거함·분수·풍차)을 눌러 상호작용해 보세요!");

  const activeLevel = clampTownLevel(previewLevel ?? actualLevel);
  const stageMeta = TOWN_8_STAGES[activeLevel - 1];
  const activeArt = panoramaArtForLevel(activeLevel);

  const now = timeMode === "auto" ? new Date() : timeForPeriod(timeMode);
  const { sunrise, sunset } = estimateSunTimes(now, lat, lon);
  const sun = sunStateAt(now, sunrise, sunset);

  const worldFilter = useMemo(() => {
    const satBase = activeLevel === 1 ? 0.28 : activeLevel === 2 ? 0.64 : activeLevel <= 4 ? 0.94 : activeLevel <= 6 ? 1.05 : 1.12;
    const periodBright =
      sun.period === "night" ? 0.56 : sun.period === "sunset" ? 0.88 : sun.period === "morning" ? 1.02 : 1.03;
    const cond = weather.condition as WeatherCondition;
    const isRain = cond === "rain" || cond === "heavy_rain" || cond === "drizzle" || cond === "thunder";
    const isCloudy = cond === "cloudy" || cond === "fog";
    const wSat = isRain ? 0.78 : isCloudy ? 0.88 : 1;
    const wBright = isRain ? 0.86 : isCloudy ? 0.94 : 1;
    const sep = sun.period === "sunset" ? " sepia(0.22)" : sun.period === "morning" ? " sepia(0.08)" : "";
    const hue = sun.period === "night" ? " hue-rotate(-14deg)" : "";
    return `saturate(${(satBase * wSat).toFixed(2)}) brightness(${(periodBright * wBright).toFixed(2)})${sep}${hue}`;
  }, [activeLevel, sun.period, weather.condition]);

  const callbacksRef = useRef({ onPetTap, onBinTap, onWalkMove });
  callbacksRef.current = { onPetTap, onBinTap, onWalkMove };

  useEffect(() => {
    let alive = true;
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let ctrl: TownPixelSceneController | null = null;
    let ro: ResizeObserver | null = null;

    loadTownSprites()
      .then((sprites) => {
        if (!alive) return;
        ctrl = createTownPixelScene(canvas, sprites, {
          reducedMotion,
          transparentBackdrop: true,
          panoramaGrounded: true,
          onPetTap: () => {
            setHintText("지구이가 하트를 띄우며 좋아해요!");
            callbacksRef.current.onPetTap?.();
          },
          onBinTap: () => {
            setHintText("통 친구가 뚜껑을 흔들며 인사해요! 화면 위 꾸미기에서 색과 모자를 바꿀 수 있어요.");
            callbacksRef.current.onBinTap?.();
          },
          onLandmarkTap: (id) => {
            setHintText(PIXEL_LANDMARK_META[id].tip);
          },
          onParallax: (nx, ny) => {
            // 배경 원화와 픽셀 캔버스를 동일한 worldRef 컨테이너 안에서 함께 이동시켜 발 미끄러짐 0px 유지
            const world = worldRef.current;
            if (!world || reducedMotion) return;
            const px = Math.max(-14, Math.min(14, -nx * 7 + pointerOffsetRef.current.x));
            const py = Math.max(-7, Math.min(7, -ny * 3 + pointerOffsetRef.current.y));
            world.style.setProperty("--pano-x", `${px.toFixed(1)}px`);
            world.style.setProperty("--pano-y", `${py.toFixed(1)}px`);
          },
        });
        sceneRef.current = ctrl;
        ctrl.resize(host.clientWidth || 360, host.clientHeight || 410);
        ctrl.setLevel(activeLevel);
        ctrl.setBinAppearance(binSkin, binHat);
        ctrl.setTimeMode(timeMode);
        ctrl.setWeather(weather);
        ctrl.setLocation(lat, lon);

        ro = new ResizeObserver(() => {
          if (!host || !ctrl) return;
          ctrl.resize(host.clientWidth || 360, host.clientHeight || 410);
        });
        ro.observe(host);
      })
      .catch((e) => {
        if (alive) setLoadErr(e instanceof Error ? e.message : "픽셀 마을 데이터를 불러오지 못했어요.");
      });

    return () => {
      alive = false;
      ro?.disconnect();
      ctrl?.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setLevel(activeLevel);
  }, [activeLevel]);

  useEffect(() => {
    const ctrl = sceneRef.current;
    if (!ctrl) return;
    ctrl.setBinAppearance(binSkin, binHat);
    if (appearanceInitRef.current) {
      ctrl.triggerBinHappy();
    } else {
      appearanceInitRef.current = true;
    }
  }, [binSkin, binHat]);

  useEffect(() => {
    sceneRef.current?.setTimeMode(timeMode);
  }, [timeMode]);

  useEffect(() => {
    sceneRef.current?.setWeather(weather);
  }, [weather]);

  useEffect(() => {
    sceneRef.current?.setLocation(lat, lon);
  }, [lat, lon]);

  useEffect(() => {
    if (!pendingVillageSpawn || !sceneRef.current) return;
    onSelectPreviewLevel(null);
    sceneRef.current.triggerCelebrate("dispose", pendingVillageSpawn.category);
    setHintText(`🎉 '${pendingVillageSpawn.item}' 배출 완료! 수거함 친구가 길 위로 축하하러 왔어요.`);
    setPendingVillageSpawn(null);
  }, [pendingVillageSpawn, setPendingVillageSpawn, onSelectPreviewLevel]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const res = sceneRef.current?.handleTapAt(e.clientX, e.clientY);
    if (res === "walk") {
      setHintText("지구이가 파노라마 길 위로 걸어가고 있어요.");
      callbacksRef.current.onWalkMove?.();
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rx = (e.clientX - rect.left) / rect.width - 0.5;
    const ry = (e.clientY - rect.top) / rect.height - 0.5;
    pointerOffsetRef.current = { x: -rx * 9, y: -ry * 5 };
  };

  const handleCelebrateDemo = () => {
    const cat = DEMO_CATS[demoIdxRef.current % DEMO_CATS.length];
    demoIdxRef.current += 1;
    sceneRef.current?.triggerCelebrate("dispose", cat);
    setHintText("🎉 픽셀 수거함 친구가 길 위로 달려와 뚜껑을 흔들며 축하해요!");
  };

  return (
    <div className="unified-stage-wrap">
      <div
        className="pixel-game-shell has-pano-25d"
        ref={hostRef}
        onPointerMove={onPointerMove}
      >
        {/* 단일 좌표계 월드 컨테이너: 2.5D 원화와 접지된 픽셀 캔버스가 완전히 함께 이동 */}
        <div ref={worldRef} className="pano-world-stage">
          {PANORAMA_ARTS.map((rel) => (
            <img
              key={rel}
              src={assetUrl(rel)}
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              className={`pano-25d-img${rel === activeArt ? " on" : ""}`}
              style={{ filter: worldFilter }}
            />
          ))}
          {WORLD_TINT[sun.period] !== "none" && (
            <div className="pano-world-tint" style={{ background: WORLD_TINT[sun.period] }} aria-hidden="true" />
          )}
          {loadErr ? (
            <div className="stage-fallback">{loadErr}</div>
          ) : (
            <canvas
              ref={canvasRef}
              className="pixel-game-canvas grounded"
              onClick={onCanvasClick}
              role="application"
              aria-label="2.5D 파노라마 픽셀 우리 동네. 길 위를 누르면 지구이가 걸어가고 지구이를 누르면 반응합니다."
            />
          )}
        </div>

        <div className="village-hud-bar">
          <span className="hud-pill">
            Lv.{activeLevel} {stageMeta.name}
          </span>
          <span className="hud-pill ok">
            픽셀 · 2.5D
          </span>
        </div>

        {stageOverlay}

        <div className="stage-landmark-bar" role="group" aria-label="마을 시설 상호작용">
          {(["cottage", "kiosk", "fountain", "windmill"] as PixelLandmarkId[]).map((id) => {
            const meta = PIXEL_LANDMARK_META[id];
            const unlocked = activeLevel >= meta.minLv;
            return (
              <button
                key={id}
                type="button"
                className="stage-landmark-btn"
                disabled={!unlocked}
                title={unlocked ? `${meta.label} 눌러보기` : `Lv.${meta.minLv}에서 열려요`}
                onClick={() => {
                  sceneRef.current?.triggerLandmark(id);
                  setHintText(meta.tip);
                }}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="pixel-game-caption">
          {stageMeta.line}
        </div>
      </div>

      {growthBar}

      {/* Lv.8 → Lv.1 역순 가이드 설명 & 시연 */}
      <VillageShowcasePanel
        activeLevel={activeLevel}
        actualLevel={actualLevel}
        isPreviewing={previewLevel !== null}
        onSelectLevel={onSelectPreviewLevel}
        onCelebrateDemo={handleCelebrateDemo}
        hintText={hintText}
        engineCaption={`2.5D 파노라마 접지 픽셀 엔진 · 완료 배출 ${completedDisposals}회`}
      />
    </div>
  );
};


