import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CategoryId } from "@/domain/schemas";
import { CATS } from "@/domain/kb";
import {
  createDisposalCinematicFSM,
  resolveDot3DCharm,
  type CinematicPhase,
} from "@/domain/villageEngine";

function assetUrl(rel: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${rel.replace(/^\//, "")}`;
}

export interface DisposalCinematicProps {
  open: boolean;
  item: string;
  category: CategoryId;
  onEnterVillage: () => void;
  onClose: () => void;
}

/**
 * 3-beat interactive disposal reward sequence:
 * 1. bin_toss: photorealistic waste item arcs cleanly into the bouncing bin ("통에 쏙!")
 * 2. dot_scanline_reveal: glowing white scanline sweeps from bottom to top, materializing a rotating cute 3D voxel-dot charm
 * 3. village_handoff: warm radial bloom transition straight into the PixiJS village tab for starburst pop-in!
 */
export const DisposalCinematicModal: React.FC<DisposalCinematicProps> = ({
  open,
  item,
  category,
  onEnterVillage,
  onClose,
}) => {
  const charm = useMemo(() => resolveDot3DCharm(category), [category]);
  const catMeta = CATS[category];
  const [phase, setPhase] = useState<CinematicPhase>("bin_toss");
  const [progress, setProgress] = useState(0);
  const handedOffRef = useRef(false);
  const onEnterRef = useRef(onEnterVillage);
  onEnterRef.current = onEnterVillage;

  useEffect(() => {
    if (!open) return;
    handedOffRef.current = false;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const fsm = createDisposalCinematicFSM(
      reduced
        ? { bin_toss: 350, dot_scanline_reveal: 600, village_handoff: 220, starburst_spawn: 100 }
        : { bin_toss: 980, dot_scanline_reveal: 1950, village_handoff: 460, starburst_spawn: 200 },
    );
    const s0 = fsm.start();
    setPhase(s0.phase);
    setProgress(0);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(60, now - last);
      last = now;
      const st = fsm.advanceMs(dt);
      setPhase(st.phase);
      setProgress(st.progress);

      if ((st.phase === "starburst_spawn" || st.phase === "idle") && !handedOffRef.current) {
        handedOffRef.current = true;
        onEnterRef.current();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, item, category]);

  if (!open) return null;

  // Phase 1 parabolic toss arc into the recycling bin
  const tossT = phase === "bin_toss" ? progress : 1;
  const arcX = -95 * (1 - tossT);
  const arcY = -135 * (1 - tossT) - Math.sin(tossT * Math.PI) * 76 + tossT * 42;
  const tossScale = Math.max(0.24, 1 - tossT * 0.72);
  const tossRot = tossT * 420;
  const binGulp = phase === "bin_toss" && tossT > 0.72;

  // Phase 2 bottom-to-top white scanline 3D dot reveal
  const revealPct =
    phase === "bin_toss" ? 0 : phase === "dot_scanline_reveal" ? Math.round(progress * 100) : 100;
  const scanSpinDeg = phase === "dot_scanline_reveal" ? Math.sin(progress * Math.PI * 2.2) * 24 : 0;

  return (
    <div
      className={`disposal-cine-backdrop${phase === "village_handoff" ? " handoff" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="분리배출 완료 및 3D 도트 수집물 생성 연출"
    >
      <div className="disposal-cine-card">
        <div className="disposal-cine-head">
          <span className="pill ok">
            {phase === "bin_toss"
              ? "1/3 · 수거함에 쏙! 투입"
              : phase === "dot_scanline_reveal"
                ? "2/3 · 3D 도트 모델 생성 중"
                : "3/3 · 내 마을로 이동 중 ✨"}
          </span>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              if (!handedOffRef.current) {
                handedOffRef.current = true;
                onEnterVillage();
              }
            }}
          >
            바로 마을로 →
          </button>
        </div>

        <div className="disposal-cine-stage">
          {phase === "bin_toss" ? (
            <div className="cine-toss-scene">
              <div className="cine-toss-sparkles" aria-hidden="true">
                <span>✦</span>
                <span>★</span>
                <span>✧</span>
              </div>
              <img
                src={assetUrl(charm.specimenArt)}
                alt={`${item} 투입 중`}
                className="cine-flying-item"
                style={{
                  transform: `translate3d(${arcX}px, ${arcY}px, 0) scale(${tossScale}) rotate(${tossRot}deg)`,
                  opacity: tossT > 0.9 ? Math.max(0, 1 - (tossT - 0.9) * 10) : 1,
                }}
              />
              <div className={`cine-bin-catcher${binGulp ? " gulp" : ""}`}>
                <div className="cine-bin-ring" />
                <img src={assetUrl(charm.binArt)} alt={`${catMeta.name} 수거함`} className="cine-bin-img" />
                {binGulp && <span className="cine-gulp-pop">쏙! ♻️</span>}
              </div>
            </div>
          ) : (
            <div className="cine-reveal-scene">
              <div className="cine-holo-grid" aria-hidden="true" />

              {/* Wireframe silhouette preview behind the rising white scanline */}
              <div
                className="cine-voxel-wrap"
                style={{
                  transform: `perspective(760px) rotateY(${scanSpinDeg}deg) scale(${0.92 + (revealPct / 100) * 0.12})`,
                }}
              >
                <img
                  src={assetUrl(charm.charmArt)}
                  alt=""
                  aria-hidden="true"
                  className="cine-voxel-ghost"
                />
                {/* Bottom-to-top clipped crisp 3D dot sculpture */}
                <img
                  src={assetUrl(charm.charmArt)}
                  alt={`${charm.charmName} 3D 도트 수집물`}
                  className="cine-voxel-solid"
                  style={{
                    clipPath: `inset(${100 - revealPct}% 0% 0% 0%)`,
                  }}
                />
                {/* Glowing white rising scanline sweep */}
                {phase === "dot_scanline_reveal" && (
                  <div
                    className="cine-white-scanline"
                    style={{ bottom: `${revealPct}%` }}
                    aria-hidden="true"
                  >
                    <span className="cine-scan-glow" />
                    <i className="cine-scan-spark s1" />
                    <i className="cine-scan-spark s2" />
                    <i className="cine-scan-spark s3" />
                    <i className="cine-scan-spark s4" />
                  </div>
                )}
              </div>

              <div className="cine-pedestal-base" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="disposal-cine-foot">
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {phase === "bin_toss"
              ? `${item} → ${catMeta.name}에 쏙 들어갔어요!`
              : phase === "dot_scanline_reveal"
                ? `✨ ${charm.charmName} · 3D 도트 조각 생성 ${revealPct}%`
                : `마을 잔디에 별과 함께 뿅! 배치할게요`}
          </div>
          <div className="meter" style={{ marginTop: 8 }}>
            <i
              style={{
                width: `${
                  phase === "bin_toss"
                    ? Math.round(progress * 32)
                    : phase === "dot_scanline_reveal"
                      ? 32 + Math.round(progress * 58)
                      : 100
                }%`,
              }}
            />
          </div>
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
            <button type="button" className="quiet-link" onClick={onClose}>
              홈에 머무르기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
