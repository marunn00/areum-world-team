import React, { useMemo } from "react";
import type { SunPeriod, WeatherCondition } from "@/domain/liveWorld";
import { clampTownLevel, panoramaArtForLevel } from "@/domain/villageShowcase";

export interface Panorama25DBackdropProps {
  level: number;
  sunPeriod: SunPeriod;
  sunProgress: number;
  weatherCondition: WeatherCondition;
  /** CSS parallax layer ref controlled via --pano-x / --pano-y without React re-renders */
  parallaxRef?: React.RefObject<HTMLDivElement | null>;
  variant?: "diorama" | "pixel";
}

const PANORAMA_ARTS = [
  "art/village/stage-1.webp",
  "art/village/stage-3.webp",
  "art/village/stage-5.webp",
] as const;

function assetUrl(rel: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${rel.replace(/^\//, "")}`;
}

const SKY_GRADIENT: Record<SunPeriod, string> = {
  morning: "linear-gradient(180deg, #74c4ee 0%, #c8e9f8 48%, #ffe7c0 100%)",
  day: "linear-gradient(180deg, #5fbff2 0%, #b5e7fa 50%, #dff5e6 100%)",
  sunset: "linear-gradient(180deg, #4b5598 0%, #c07a9c 46%, #f7a774 100%)",
  night: "linear-gradient(180deg, #121a32 0%, #24345c 54%, #31446b 100%)",
};

const TINT_VEIL: Record<SunPeriod, string> = {
  morning: "linear-gradient(180deg, rgba(255, 232, 188, 0.20) 0%, rgba(255, 245, 224, 0.08) 55%, rgba(255, 244, 214, 0.24) 100%)",
  day: "linear-gradient(180deg, rgba(164, 224, 255, 0.14) 0%, rgba(255, 255, 255, 0.02) 55%, rgba(226, 248, 236, 0.22) 100%)",
  sunset: "linear-gradient(180deg, rgba(84, 72, 146, 0.28) 0%, rgba(244, 134, 92, 0.24) 55%, rgba(255, 198, 134, 0.28) 100%)",
  night: "linear-gradient(180deg, rgba(14, 22, 46, 0.62) 0%, rgba(24, 38, 74, 0.48) 58%, rgba(20, 32, 58, 0.66) 100%)",
};

export const Panorama25DBackdrop: React.FC<Panorama25DBackdropProps> = ({
  level,
  sunPeriod,
  sunProgress,
  weatherCondition,
  parallaxRef,
  variant = "diorama",
}) => {
  const lv = clampTownLevel(level);
  const activeArt = panoramaArtForLevel(lv);

  const imageFilter = useMemo(() => {
    const satBase = lv === 1 ? 0.34 : lv === 2 ? 0.68 : lv <= 4 ? 0.94 : lv <= 6 ? 1.06 : 1.15;
    const periodBright =
      sunPeriod === "night" ? 0.56 : sunPeriod === "sunset" ? 0.88 : sunPeriod === "morning" ? 1.02 : 1.05;
    const isRain =
      weatherCondition === "rain" ||
      weatherCondition === "heavy_rain" ||
      weatherCondition === "drizzle" ||
      weatherCondition === "thunder";
    const isCloudy = weatherCondition === "cloudy" || weatherCondition === "fog";
    const weatherSat = isRain ? 0.78 : isCloudy ? 0.88 : 1;
    const weatherBright = isRain ? 0.86 : isCloudy ? 0.94 : 1;
    const sep = sunPeriod === "sunset" ? " sepia(0.22)" : sunPeriod === "morning" ? " sepia(0.08)" : "";
    const hue = sunPeriod === "night" ? " hue-rotate(-14deg)" : "";
    const blur = variant === "diorama" ? " blur(0.6px)" : "";
    return `saturate(${(satBase * weatherSat).toFixed(2)}) brightness(${(periodBright * weatherBright).toFixed(2)})${sep}${hue}${blur}`;
  }, [lv, sunPeriod, weatherCondition, variant]);

  const orbLeft = `${Math.round(14 + Math.max(0, Math.min(1, sunProgress)) * 72)}%`;
  const orbTop = `${Math.round(34 - Math.sin(Math.PI * Math.max(0, Math.min(1, sunProgress))) * 22)}%`;
  const isNight = sunPeriod === "night";
  const showRadiantRays = lv >= 6 && !isNight && weatherCondition === "clear";

  return (
    <div
      className={`pano-25d-root pano-25d-${variant}`}
      style={{ background: SKY_GRADIENT[sunPeriod] }}
      aria-hidden="true"
    >
      {/* Plane 0: Celestial sun/moon aura */}
      <div
        className={`pano-25d-orb${isNight ? " is-moon" : ""}`}
        style={{ left: orbLeft, top: orbTop }}
      />

      {/* Plane 1: Parallax 2.5D high-res storybook panorama (smooth crossfade across Lv.1~8) */}
      <div ref={parallaxRef} className="pano-25d-parallax">
        {PANORAMA_ARTS.map((rel) => {
          const isOn = rel === activeArt;
          return (
            <img
              key={rel}
              src={assetUrl(rel)}
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              className={`pano-25d-img${isOn ? " on" : ""}`}
              style={{ filter: imageFilter }}
            />
          );
        })}
        {/* Plane 1.5: Depth-graded sunlit mist for figure-ground clarity */}
        <div className="pano-25d-mist" style={{ background: TINT_VEIL[sunPeriod] }} />
      </div>

      {/* Plane 2: Radiant sun shafts at Lv.6~8 clear sky */}
      {showRadiantRays && <div className="pano-25d-rays" />}

      {/* Plane 3: Soft horizon floor cushion so floating 3D / pixel island pops crisply */}
      <div className={`pano-25d-vignette${isNight ? " is-night" : ""}`} />
    </div>
  );
};
