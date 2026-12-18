import { describe, expect, it } from "vitest";
import { buildCleanVectorStyle } from "@/features/local/mapStyles";

describe("vector map styles", () => {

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
