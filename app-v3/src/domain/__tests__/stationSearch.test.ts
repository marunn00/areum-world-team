import { describe, expect, it } from "vitest";
import {
  buildStationAnchorDropoffs,
  matchLocalStations,
  POPULAR_STATIONS,
} from "../stationSearch";

describe("stationSearch (~역 검색 및 물건 모형 수거 거점)", () => {
  it("서울대입구역과 줄임말(설입)을 정확히 우선 매칭한다", () => {
    const exact = matchLocalStations("서울대입구역");
    expect(exact[0]?.name).toBe("서울대입구역");
    expect(exact[0]?.lat).toBeCloseTo(37.4812, 3);

    const alias = matchLocalStations("설입");
    expect(alias[0]?.name).toBe("서울대입구역");
  });

  it("역 접미사 유무와 무관하게 주요 지하철역을 찾는다", () => {
    expect(matchLocalStations("강남")[0]?.name).toBe("강남역");
    expect(matchLocalStations("홍대입구")[0]?.name).toBe("홍대입구역");
    expect(matchLocalStations("성수역")[0]?.name).toBe("성수역");
  });

  it("검색어가 비어 있으면 인기 역 프리셋을 반환한다", () => {
    expect(matchLocalStations("   ")).toEqual(POPULAR_STATIONS);
  });

  it("검색된 역 주변에 5대 배출 물건 모형 카테고리 거점을 생성한다", () => {
    const pts = buildStationAnchorDropoffs("서울대입구역", 37.4812, 126.9527);
    const kinds = new Set(pts.map((p) => p.kind));
    expect(kinds).toEqual(new Set(["nephron", "exchange", "battery_lamp", "clothes", "icepack"]));
    for (const pt of pts) {
      expect(pt.name).toContain("서울대입구역");
      expect(Math.abs(pt.lat - 37.4812)).toBeLessThan(0.01);
      expect(Math.abs(pt.lon - 126.9527)).toBeLessThan(0.01);
    }
  });
});
