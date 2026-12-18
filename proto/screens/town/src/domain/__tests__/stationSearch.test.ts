import { describe, expect, it } from "vitest";
import {
  matchLocalStations,
  POPULAR_STATIONS,
} from "../stationSearch";

describe("역 검색", () => {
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

});
