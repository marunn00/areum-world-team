import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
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
import { clampTownLevel, type TownLevel8 } from "@/domain/villageShowcase";
import {
  createStudioContext,
  type CameraShot,
  type StudioController,
} from "@/shared/three/studio";
import {
  buildRadiantVillageDiorama,
  type LandmarkId,
  type VillageDioramaHandle,
} from "@/shared/three/villageDiorama";
import { VillageShowcasePanel } from "./VillageShowcasePanel";

export interface Village3DDioramaStageProps {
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

const LANDMARK_META: Record<LandmarkId, { label: string; minLv: number; tip: string }> = {
  cottage: { label: "오두막", minLv: 1, tip: "🏠 따뜻한 우리 집 오두막! 배출 전 용기를 한 번 헹구면 재활용률이 올라가요." },
  kiosk: { label: "수거함", minLv: 1, tip: "♻️ 동네 분리수거 스테이션! 투명페트·플라스틱·종이팩을 나눠 넣어 주세요." },
  fountain: { label: "분수대", minLv: 5, tip: "⛲ 맑은 광장 분수대! 물기가 빠진 깨끗한 재활용품이 마을을 지켜요." },
  windmill: { label: "풍차", minLv: 7, tip: "🌬️ 친환경 풍차 가동! 올바른 분리배출이 발전소 전력을 아껴줘요." },
};

type CamPresetId = "overview" | "cottage" | "windmill" | "jigu";

const CAM_PRESETS: Record<CamPresetId, { label: string; shot: CameraShot; mid: CameraShot }> = {
  overview: {
    label: "전체 섬",
    shot: { position: [5.1, 3.55, 6.7], target: [0, 0.55, 0], fov: 38 },
    mid: { position: [3.2, 4.6, 6.2], target: [0, 0.6, 0], fov: 38 },
  },
  cottage: {
    label: "오두막",
    shot: { position: [-2.6, 2.0, 2.4], target: [-0.95, 0.65, -0.75], fov: 33 },
    mid: { position: [-0.4, 3.0, 3.6], target: [-0.4, 0.55, -0.35], fov: 35 },
  },
  windmill: {
    label: "풍차·온실",
    shot: { position: [3.6, 2.15, 2.6], target: [0.45, 0.55, -0.25], fov: 34 },
    mid: { position: [2.2, 3.4, 3.9], target: [0.2, 0.5, -0.2], fov: 35 },
  },
  jigu: {
    label: "지구이",
    shot: { position: [1.55, 1.45, 2.45], target: [0.1, 0.42, 0.35], fov: 31 },
    mid: { position: [2.0, 2.35, 3.45], target: [0.05, 0.42, 0.25], fov: 34 },
  },
};

const LIGHT_PALETTE: Record<
  SunPeriod,
  {
    fogColor: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    rimColor: number;
    rimIntensity: number;
  }
> = {
  morning: {
    fogColor: 0xf4e3c8,
    hemiSky: 0xfff3dc,
    hemiGround: 0xd9e8d2,
    hemiIntensity: 0.98,
    keyColor: 0xffe4b8,
    keyIntensity: 1.42,
    rimColor: 0xbee8ff,
    rimIntensity: 0.76,
  },
  day: {
    fogColor: 0xcbeeff,
    hemiSky: 0xffffff,
    hemiGround: 0xd4ead3,
    hemiIntensity: 1.02,
    keyColor: 0xfffcf4,
    keyIntensity: 1.5,
    rimColor: 0xcfeff8,
    rimIntensity: 0.68,
  },
  sunset: {
    fogColor: 0xe8a782,
    hemiSky: 0xffcda2,
    hemiGround: 0xa08899,
    hemiIntensity: 0.86,
    keyColor: 0xff9b60,
    keyIntensity: 1.58,
    rimColor: 0xffd09a,
    rimIntensity: 0.88,
  },
  night: {
    fogColor: 0x243354,
    hemiSky: 0x7b96cc,
    hemiGround: 0x243140,
    hemiIntensity: 0.68,
    keyColor: 0xaecbff,
    keyIntensity: 0.88,
    rimColor: 0xffe08a,
    rimIntensity: 0.95,
  },
};

const DEMO_CATS: CategoryId[] = ["pet", "can", "paper", "plastic", "glass"];

export const Village3DDioramaStage: React.FC<Village3DDioramaStageProps> = ({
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
  const studioRef = useRef<StudioController | null>(null);
  const dioramaRef = useRef<VillageDioramaHandle | null>(null);
  const demoIdxRef = useRef(0);
  const appearanceInitRef = useRef(false);

  const pendingVillageSpawn = useAppStore((s) => s.pendingVillageSpawn);
  const setPendingVillageSpawn = useAppStore((s) => s.setPendingVillageSpawn);

  const [camPreset, setCamPreset] = useState<CamPresetId>("overview");
  const [tourOn, setTourOn] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [hintText, setHintText] = useState("지구이·통 친구·시설(오두막·수거함·분수·풍차)을 눌러 상호작용해 보세요!");

  const activeLevel = clampTownLevel(previewLevel ?? actualLevel);
  const stageMeta = TOWN_8_STAGES[activeLevel - 1];

  const now = timeMode === "auto" ? new Date() : timeForPeriod(timeMode);
  const { sunrise, sunset } = estimateSunTimes(now, lat, lon);
  const sun = sunStateAt(now, sunrise, sunset);
  const lights = LIGHT_PALETTE[sun.period];

  const callbacksRef = useRef({ onPetTap, onBinTap, onWalkMove, activeLevel });
  callbacksRef.current = { onPetTap, onBinTap, onWalkMove, activeLevel };

  const triggerLandmarkInteract = useCallback((id: LandmarkId) => {
    const diorama = dioramaRef.current;
    if (!diorama) return;
    diorama.triggerLandmark(id);
    setHintText(LANDMARK_META[id].tip);
  }, []);

  const handleCanvasTap = useCallback((pos: { clientX: number; clientY: number }) => {
    const studio = studioRef.current;
    const diorama = dioramaRef.current;
    if (!studio || !diorama) return;
    const rect = studio.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ndc = new THREE.Vector2(
      ((pos.clientX - rect.left) / rect.width) * 2 - 1,
      -((pos.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, studio.camera);

    const petHits = ray.intersectObject(diorama.petGroup, true);
    if (petHits.length > 0) {
      diorama.triggerPetHappy("pet");
      setHintText("지구이가 하트 별빛을 뿌리며 반가워해요!");
      callbacksRef.current.onPetTap?.();
      return;
    }

    const binHits = ray.intersectObject(diorama.binBuddyGroup, true);
    if (binHits.length > 0) {
      diorama.triggerBinHappy();
      setHintText("통 친구가 뚜껑을 흔들며 반가워해요! 화면 위 꾸미기에서 색과 모자를 바꿀 수 있어요.");
      callbacksRef.current.onBinTap?.();
      return;
    }

    const lv = callbacksRef.current.activeLevel;
    const landmarkOrder: LandmarkId[] = ["windmill", "fountain", "kiosk", "cottage"];
    for (const id of landmarkOrder) {
      if (lv < LANDMARK_META[id].minLv) continue;
      const obj = diorama.landmarkGroups[id];
      if (ray.intersectObject(obj, true).length > 0) {
        diorama.triggerLandmark(id);
        setHintText(LANDMARK_META[id].tip);
        return;
      }
    }

    const groundHits = ray.intersectObjects(diorama.walkTargets, false);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      diorama.setPetTarget(pt.x, pt.z);
      setHintText("지구이가 누른 자리로 총총 걸어가는 중이에요.");
      callbacksRef.current.onWalkMove?.();
    }
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const studio = createStudioContext(el, {
      fov: 36,
      initialShot: CAM_PRESETS.overview.shot,
      autoRotate: true,
      autoRotateSpeed: 0.13,
      enableZoom: true,
      minPolar: 0.3,
      maxPolar: Math.PI * 0.46,
      onTap: handleCanvasTap,
      onFrame: (elapsed, dt) => {
        dioramaRef.current?.update(elapsed, dt);
      },
    });
    if (!studio) {
      setWebglFailed(true);
      return;
    }
    studioRef.current = studio;
    const diorama = buildRadiantVillageDiorama(5);
    diorama.setLevel(activeLevel);
    diorama.setBinAppearance(binSkin, binHat);
    dioramaRef.current = diorama;
    studio.scene.add(diorama.root);

    return () => {
      dioramaRef.current = null;
      studioRef.current = null;
      studio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleCanvasTap]);

  useEffect(() => {
    dioramaRef.current?.setLevel(activeLevel);
  }, [activeLevel]);

  useEffect(() => {
    const diorama = dioramaRef.current;
    if (!diorama) return;
    diorama.setBinAppearance(binSkin, binHat);
    if (appearanceInitRef.current) {
      diorama.triggerBinHappy();
    } else {
      appearanceInitRef.current = true;
    }
  }, [binSkin, binHat]);

  useEffect(() => {
    const studio = studioRef.current;
    const diorama = dioramaRef.current;
    if (!studio || !diorama) return;
    diorama.setEnvironment(sun.period, weather.condition as WeatherCondition, sun.glow);
    const cloudy = weather.condition === "cloudy" || weather.condition === "rain" || weather.condition === "heavy_rain";
    // Blend rolling valley & distant mountains seamlessly into the 360° sky dome horizon
    studio.scene.fog = new THREE.FogExp2(lights.fogColor, cloudy ? 0.032 : 0.017);
    studio.lights.hemi.color.setHex(lights.hemiSky);
    studio.lights.hemi.groundColor.setHex(lights.hemiGround);
    studio.lights.hemi.intensity = cloudy ? lights.hemiIntensity * 0.85 : lights.hemiIntensity;
    studio.lights.key.color.setHex(lights.keyColor);
    studio.lights.key.intensity = cloudy ? lights.keyIntensity * 0.76 : lights.keyIntensity;
    studio.lights.rim.color.setHex(lights.rimColor);
    studio.lights.rim.intensity = lights.rimIntensity;
  }, [sun.period, sun.glow, weather.condition, lights]);

  useEffect(() => {
    if (!pendingVillageSpawn) return;
    onSelectPreviewLevel(null);
    dioramaRef.current?.triggerDisposalCelebrate(pendingVillageSpawn.category);
    setHintText(`🎉 '${pendingVillageSpawn.item}' 배출 완료! 수거함 친구와 지구이가 함께 축하해요.`);
    setPendingVillageSpawn(null);
  }, [pendingVillageSpawn, setPendingVillageSpawn, onSelectPreviewLevel]);

  const applyPreset = (id: CamPresetId) => {
    setCamPreset(id);
    setTourOn(false);
    const studio = studioRef.current;
    if (!studio) return;
    studio.setCinematicTour(false);
    if (id === "jigu" && dioramaRef.current) {
      const p = dioramaRef.current.getPetPos();
      const target: [number, number, number] = [p.x, p.y + 0.34, p.z];
      studio.setShotViaMidpoint(
        { position: [p.x + 1.8, p.y + 2.1, p.z + 3.0], target, fov: 34 },
        { position: [p.x + 1.15, p.y + 1.15, p.z + 1.95], target, fov: 30 },
        0.95,
      );
      return;
    }
    const spec = CAM_PRESETS[id];
    studio.setShotViaMidpoint(spec.mid, spec.shot, 0.95);
  };

  const toggleTour = () => {
    const next = !tourOn;
    setTourOn(next);
    studioRef.current?.setCinematicTour(next);
  };

  const handleCelebrateDemo = () => {
    const cat = DEMO_CATS[demoIdxRef.current % DEMO_CATS.length];
    demoIdxRef.current += 1;
    dioramaRef.current?.triggerDisposalCelebrate(cat);
    setHintText("🎉 3D 수거함 친구가 뚜껑을 흔들며 지구이와 배출 축하를 시작했어요!");
  };

  return (
    <div className="unified-stage-wrap">
      <div className={`village-3d-shell${expanded ? " fullscreen" : ""}`}>
        {webglFailed ? (
          <div className="stage-fallback">
            3D WebGL을 지원하지 않는 환경이에요. 위 탭에서 <b>픽셀 게임 · 2.5D</b> 모드로 전환해 주세요.
          </div>
        ) : (
          <div
            ref={hostRef}
            className="stage-canvas"
            role="application"
            aria-label="3D 입체 파노라마 계곡 마을 디오라마. 드래그로 회전, 휠로 확대/축소, 잔디를 누르면 지구이가 걸어갑니다."
          />
        )}

        <div className="village-hud-bar">
          <span className="hud-pill" style={{ whiteSpace: "nowrap" }}>
            Lv.{activeLevel} {stageMeta.name}
          </span>
          <div className="row nowrap" style={{ gap: 4 }}>
            <button
              type="button"
              className={`btn sm${tourOn ? " pri" : ""}`}
              style={{ whiteSpace: "nowrap" }}
              aria-pressed={tourOn}
              onClick={toggleTour}
            >
              {tourOn ? "투어 중" : "3D 투어"}
            </button>
            <button
              type="button"
              className="btn sm"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "축소" : "전체화면"}
            </button>
          </div>
        </div>

        {stageOverlay}

        <div className="stage-landmark-bar" role="group" aria-label="마을 시설 상호작용">
          {(["cottage", "kiosk", "fountain", "windmill"] as LandmarkId[]).map((id) => {
            const meta = LANDMARK_META[id];
            const unlocked = activeLevel >= meta.minLv;
            return (
              <button
                key={id}
                type="button"
                className="stage-landmark-btn"
                disabled={!unlocked}
                title={unlocked ? `${meta.label} 눌러보기` : `Lv.${meta.minLv}에서 열려요`}
                onClick={() => triggerLandmarkInteract(id)}
              >
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="village-cam-bar" role="group" aria-label="3D 카메라 시점">
          {(Object.keys(CAM_PRESETS) as CamPresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`village-cam-btn${camPreset === id && !tourOn ? " on" : ""}`}
              onClick={() => applyPreset(id)}
            >
              {CAM_PRESETS[id].label}
            </button>
          ))}
        </div>
      </div>

      {growthBar}

      {/* Lv.8 → Lv.1 역순 가이드 설명 & 픽셀 게임 동일 기능 제어 */}
      <VillageShowcasePanel
        activeLevel={activeLevel}
        actualLevel={actualLevel}
        isPreviewing={previewLevel !== null}
        onSelectLevel={onSelectPreviewLevel}
        onCelebrateDemo={handleCelebrateDemo}
        hintText={hintText}
        engineCaption={`Three.js PBR + 2.5D 파노라마 · 완료 배출 ${completedDisposals}회`}
      />
    </div>
  );
};

