import { describe, expect, it } from "vitest";
import {
  askJiguAgent,
  buildWalkableMap,
  commandJiguWalk,
  computeTown8Stage,
  createJiguPetEngine,
  evolutionFormFor,
  findGridPath,
  proactiveJiguLine,
} from "@/domain/jiguPetAgent";
import {
  clampVisibleWalkPoint,
  groundHeightAt,
  HILL_CENTER_X,
  HILL_CENTER_Z,
  HILL_TOP_Y,
  MEADOW_TOP_Y,
} from "@/shared/three/villageDiorama";
import {
  clampTownLevel,
  getLevelStory,
  nextShowcaseLevelDesc,
  panoramaArtForLevel,
  prevShowcaseLevelDesc,
  SHOWCASE_ORDER_DESC,
  stage5FromLevel8,
} from "@/domain/villageShowcase";
import {
  distanceMeters,
  estimateSunTimes,
  sunStateAt,
  timeForPeriod,
  weatherTargets,
} from "@/domain/liveWorld";

describe("통합 우리 동네(지구이 에이전트 · 8단계 · 실시간 태양/날씨) 검증", () => {
  it("8단계 마을 성장과 4단계 지구이 진화가 완료 배출 수에 따라 결정된다", () => {
    expect(computeTown8Stage(0).level).toBe(1);
    expect(evolutionFormFor(1).form).toBe(1);

    expect(computeTown8Stage(3).level).toBe(3);
    expect(evolutionFormFor(3).aura).toBe("sprout");

    expect(computeTown8Stage(8).level).toBe(5);
    expect(evolutionFormFor(5).aura).toBe("petals");

    expect(computeTown8Stage(25).level).toBe(8);
    expect(evolutionFormFor(8).aura).toBe("crown");
  });

  it("8×8 격자 경로 탐색은 장애물을 피해 유효한 이동 경로를 반환한다", () => {
    const blocked = buildWalkableMap(4);
    expect(blocked[1][1]).toBe(true); // 집 위치는 막혀 있음
    const path = findGridPath(blocked, 3, 4, 6, 5);
    expect(path.length).toBeGreaterThan(0);
    for (const step of path) {
      expect(blocked[step.y][step.x]).toBe(false);
    }

    const pet = createJiguPetEngine();
    const moved = commandJiguWalk(pet, 4, 6, 5);
    expect(moved).toBe(true);
    expect(pet.state).toBe("walk");
    expect(pet.path.length).toBeGreaterThan(0);
  });

  it("지구이 분리수거 에이전트는 수거함 질문에 위치 이동 플래그를 켜고 품목별 주의를 안내한다", () => {
    const weather = {
      condition: "rain" as const,
      intensity: 0.7,
      temperatureC: 18,
      windKmh: 14,
      pm10: null,
      pm25: null,
      source: "테스트",
    };

    const binAsk = askJiguAgent("가까운 폐건전지 수거함 어디야?", { locationName: "역삼동", weather });
    expect(binAsk.jumpToLocal).toBe(true);
    expect(binAsk.reply).toContain("역삼동");

    const boneAsk = askJiguAgent("치킨 뼈", { locationName: "역삼동", weather });
    expect(boneAsk.item?.category).toBe("general");
    expect(boneAsk.reply).toContain("일반쓰레기");

    const rainTip = proactiveJiguLine({ level: 4, locationName: "역삼동", weather, sunPeriod: "day" });
    expect(rainTip).toContain("비");
  });

  it("태양 고도 모델과 날씨 물리 타깃은 시간대·좌표별로 일관되게 계산된다", () => {
    const dayDate = timeForPeriod("day");
    const nightDate = timeForPeriod("night");
    const { sunrise, sunset } = estimateSunTimes(dayDate, 37.5665, 126.978);
    const daySun = sunStateAt(dayDate, sunrise, sunset);
    const nightSun = sunStateAt(nightDate, sunrise, sunset);

    expect(daySun.period).toBe("day");
    expect(daySun.night).toBeLessThan(0.2);
    expect(nightSun.period).toBe("night");
    expect(nightSun.night).toBeGreaterThan(0.7);

    expect(weatherTargets("rain", 0.8).rain).toBeGreaterThan(0.4);
    expect(weatherTargets("snow", 0.8).snow).toBeGreaterThan(0.4);
    expect(distanceMeters({ lat: 37.5, lon: 127.0 }, { lat: 37.5, lon: 127.0 })).toBe(0);
  });

  it("Lv.8 → Lv.1 역순 테스트 시연은 가장 화려한 Lv.8부터 시작해 모든 단계의 설명과 2.5D 파노라마 배경을 제공한다", () => {
    expect([...SHOWCASE_ORDER_DESC]).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(nextShowcaseLevelDesc(8)).toBe(7);
    expect(nextShowcaseLevelDesc(2)).toBe(1);
    expect(nextShowcaseLevelDesc(1)).toBe(8);
    expect(prevShowcaseLevelDesc(1)).toBe(2);
    expect(prevShowcaseLevelDesc(8)).toBe(1);

    expect(clampTownLevel(0)).toBe(1);
    expect(clampTownLevel(99)).toBe(8);

    const lv8 = getLevelStory(8);
    const lv1 = getLevelStory(1);
    expect(lv8.litterCount).toBe(0);
    expect(lv1.litterCount).toBe(5);
    expect(lv8.panoramaArt).toBe("art/village/stage-5.webp");
    expect(lv1.panoramaArt).toBe("art/village/stage-1.webp");
    expect(stage5FromLevel8(8)).toBe(5);
    expect(stage5FromLevel8(1)).toBe(1);

    for (const lv of SHOWCASE_ORDER_DESC) {
      const st = getLevelStory(lv);
      expect(st.headline.length).toBeGreaterThan(5);
      expect(st.explain.length).toBeGreaterThan(15);
      expect(st.highlights.length).toBeGreaterThanOrEqual(3);
      expect(panoramaArtForLevel(lv)).toMatch(/^art\/village\/stage-[135]\.webp$/);
    }
  });

  it("3D 지형 높이 함수는 언덕 경사면에서 캐릭터가 묻히지 않도록 연속 높이를 반환하고 언덕 뒤 가림 좌표를 앞 광장으로 보정한다", () => {
    expect(groundHeightAt(HILL_CENTER_X, HILL_CENTER_Z)).toBe(HILL_TOP_Y);
    expect(groundHeightAt(0.5, 1.5)).toBe(MEADOW_TOP_Y);
    const slopeY = groundHeightAt(HILL_CENTER_X + 1.75, HILL_CENTER_Z);
    expect(slopeY).toBeGreaterThan(MEADOW_TOP_Y);
    expect(slopeY).toBeLessThan(HILL_TOP_Y);

    // 언덕·오두막 뒤편이나 연못 안쪽을 눌러도 캐릭터가 가려지지 않는 앞쪽 가시 구역으로 보정된다
    const behindHill = clampVisibleWalkPoint(-1.2, -1.2);
    expect(Math.hypot(behindHill.x - HILL_CENTER_X, behindHill.z - HILL_CENTER_Z)).toBeGreaterThanOrEqual(2.0);
    expect(behindHill.z).toBeGreaterThanOrEqual(-0.2);

    const inPond = clampVisibleWalkPoint(1.22, 0.96);
    expect(Math.hypot(inPond.x - 1.22, inPond.z - 0.96)).toBeGreaterThanOrEqual(0.9);
  });
});
