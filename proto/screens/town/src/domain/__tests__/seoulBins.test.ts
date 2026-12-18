import { assert, describe, expect, it } from "vitest";
import { districtCentroid, nearbyBins, searchSeoulStations, seoulStations, type SeoulBin } from "../seoulBins";
import { KOREAN_STATIONS } from "../stationSearch";

const origin = { lat: 37.5, lon: 127 };
const near: SeoulBin = { ...origin, id: "near", name: "가", address: "가", kind: "clothing", lon: 127.01 };
const far: SeoulBin = { ...near, id: "far", kind: "exchange", lat: 37.51, lon: 127 };
const outside: SeoulBin = { ...far, id: "outside", lat: 37.52 };

describe("서울 수거함", () => {
  it("성북구 기본 위치가 원자료 범위 안에 있고 반경 2km 내 수거함을 찾아요", () => {
    const center = districtCentroid("서울특별시 성북구");
    assert.isNotNull(center);
    // 성북구 bins.json의 meta.bbox
    expect(center.lat).toBeGreaterThanOrEqual(37.57);
    expect(center.lat).toBeLessThanOrEqual(37.63);
    expect(center.lon).toBeGreaterThanOrEqual(126.98);
    expect(center.lon).toBeLessThanOrEqual(127.07);
    expect(nearbyBins(center, null).outside).toBe(false);
  });

  it("미수록 구에는 기본 위치를 만들지 않아요", () => {
    expect(districtCentroid("서울특별시 종로구")).toBeNull();
  });

  it("동일한 각도 차이에서 위도에 따른 경도 거리를 반영하고 도보 시간을 올림해요", () => {
    const { results, outside: fallback } = nearbyBins(origin, null, [outside, far, near]);
    expect(fallback).toBe(false);
    expect(results.map(r => r.bin.id)).toEqual(["near", "far"]);
    expect(results[0].distance).toBeCloseTo(882, -1);
    expect(results[0].minutes).toBe(12);
  });

  it("반경 밖에서는 가장 가까운 한 곳만 보여줘요", () => {
    const found = nearbyBins(origin, null, [{ ...far, lat: 37.53 }, outside]);
    expect(found.outside).toBe(true);
    expect(found.results.map(r => r.bin)).toEqual([outside]);
  });

  it("종류를 먼저 걸러서 반경 밖에서도 다른 종류를 추천하지 않아요", () => {
    expect(nearbyBins(origin, "exchange", [near, outside]).results.map(r => r.bin)).toEqual([outside]);
  });

  it("서울 역만 선택하고 별칭으로도 검색해요", () => {
    expect(seoulStations).toEqual(KOREAN_STATIONS.filter(s => s.subLabel.startsWith("서울")));
    expect(searchSeoulStations("설입")[0].name).toBe("서울대입구역");
    expect(searchSeoulStations("부산역")).toEqual([]);
  });

  it("실제 서울대입구역 좌표의 기존 거점을 그대로 찾아요", () => {
    const station = searchSeoulStations("서울대입구역")[0];
    expect(nearbyBins(station, "lamp_battery").results[0]).toMatchObject({
      bin: { name: "서울대입구역 3번출구 인근 스마트 그린스테이션" }, distance: 0,
    });
  });
});
