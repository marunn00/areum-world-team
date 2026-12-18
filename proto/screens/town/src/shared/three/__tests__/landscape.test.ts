import { describe, expect, it } from "vitest";
import { Color } from "three";
import { bladeSites, seededRandom, skyPalette } from "../landscape";

describe("village landscape", () => {
  it("replays the same random sequence without coupling it to other generators", () => {
    const a = seededRandom(17);
    const b = seededRandom(17);
    const c = seededRandom(71);
    for (let i = 0; i < 64; i++) {
      const sample = a();
      expect(sample).toBe(b());
      expect(sample).not.toBe(c());
      expect(sample).toBeGreaterThanOrEqual(0);
      expect(sample).toBeLessThan(1);
    }
  });

  it("replants thousands of blades without invading the pond, cottage, or island rim", () => {
    const blades = bladeSites(2077);
    expect(blades).toEqual(bladeSites(2077));
    expect(blades.length).toBeGreaterThan(2000);
    expect(blades.every(({ x, z }) =>
      Math.hypot(x, z) < 3.32 &&
      Math.hypot(x - 1.22, z - 0.96) > 0.76 &&
      Math.hypot(x + 1.15, z + 0.88) > Math.hypot(1.16, 1.02) * 1.05 / 2,
    )).toBe(true);
  });

  it("keeps evening warmer than noon and night darker even in rain", () => {
    const noon = new Color(skyPalette("day", "clear").horizon);
    const sunset = new Color(skyPalette("sunset", "clear").horizon);
    expect(sunset.r / sunset.b).toBeGreaterThan(noon.r / noon.b);
    for (const weather of ["clear", "rain"] as const) {
      const day = new Color(skyPalette("day", weather).horizon);
      const night = new Color(skyPalette("night", weather).horizon);
      expect(night.r + night.g + night.b).toBeLessThan(day.r + day.g + day.b);
    }
    expect(skyPalette("morning", "rain").horizon).not.toBe(skyPalette("morning", "clear").horizon);
  });
});
