import { describe, expect, it } from "vitest";
import {
  buildNaverDropoffQuery,
  buildNaverMapSearchUrl,
  NAVER_RECYCLE_SEARCH_TERM,
} from "../naverSearch";
import { buildCleanVectorStyle } from "@/features/local/mapStyles";

describe("naverSearch & clean label-free vector map styles", () => {
  it("keeps exact '분리수거 회수 거점' Naver search term without prefix or suffix", () => {
    expect(buildNaverDropoffQuery("서울대입구역")).toBe(NAVER_RECYCLE_SEARCH_TERM);
    expect(buildNaverDropoffQuery("강남역")).toBe(NAVER_RECYCLE_SEARCH_TERM);
    expect(buildNaverDropoffQuery("내 현재 위치")).toBe(NAVER_RECYCLE_SEARCH_TERM);

    const url = buildNaverMapSearchUrl({
      query: buildNaverDropoffQuery("서울대입구역"),
      lat: 37.4812,
      lon: 126.9527,
    });
    expect(url).toBe(
      `https://map.naver.com/p/search/${encodeURIComponent("분리수거 회수 거점")}?c=126.95270,37.48120,15,0,0,0,dh`,
    );
  });

  it("strips all symbol text layers in default label-free mode and keeps 1 sparse layer in minimal mode", () => {
    const labelFree = buildCleanVectorStyle("terrain", "none", 37.4812, 126.9527);
    expect(labelFree.layers.filter((l) => l.type === "symbol")).toHaveLength(0);
    expect(labelFree.glyphs).toBeUndefined();

    const minimalLabels = buildCleanVectorStyle("minimal", "minimal", 37.4812, 126.9527);
    const symLayers = minimalLabels.layers.filter((l) => l.type === "symbol");
    expect(symLayers).toHaveLength(1);
    expect(minimalLabels.glyphs).toContain("tiles.openfreemap.org/fonts");
  });
});
