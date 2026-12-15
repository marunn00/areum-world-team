import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { CategoryId } from "@/domain/schemas";
import type { ModelKey, StepVisual } from "@/domain/sortVisual";

export type TurntableKind = ModelKey | "special";

const FRAMES = 12;
// public/art/manifest.json 의 품목별 상태(시트) 수
const STATES: Record<ModelKey, number> = { box: 3, can: 2, carton: 2, glass: 2, pet: 3, styro: 3, tray: 3, vinyl: 2 };

type StepEffect = "rinse" | "strip" | "crush" | null;

function stepEffect(text: string): StepEffect {
  if (/찌그러|압착|접어|접고|눌러|납작|펼/.test(text)) return "crush";
  if (/라벨|테이프|송장|스티커|비닐|떼|뚜껑|분리해/.test(text)) return "strip";
  if (/헹|씻|물로|비우|세척/.test(text)) return "rinse";
  return null;
}

function artUrl(rel: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  return `${base.replace(/\/?$/, "/")}${rel}`;
}

interface Props {
  kind: TurntableKind;
  /** 이 단계에 들어오기 직전 모습 */
  from: StepVisual;
  /** 이 단계를 마친 모습 ("bin"이면 수거함에 넣는 장면) */
  to: StepVisual;
  bin: CategoryId | null;
  stepText: string;
  autoSpin: boolean;
  label: string;
}

export function SpriteTurntable({ kind, from, to, bin, stepText, autoSpin, label }: Props) {
  const [frame, setFrame] = useState(0);
  const [settled, setSettled] = useState(false);
  const drag = useRef<{ x: number; f: number } | null>(null);

  const sheetCount = kind === "special" ? 1 : STATES[kind];
  const toSheet = (v: StepVisual) => (v === "bin" ? sheetCount - 1 : Math.min(v, sheetCount - 1));
  const shown = settled ? toSheet(to) : toSheet(from);
  const effect = stepEffect(stepText);
  const playKey = `${kind}|${String(from)}|${String(to)}|${stepText}`;

  useEffect(() => {
    setSettled(false);
    const t = window.setTimeout(() => setSettled(true), 650);
    return () => window.clearTimeout(t);
  }, [playKey]);

  useEffect(() => {
    if (!autoSpin) return;
    const id = window.setInterval(() => {
      if (!drag.current) setFrame((f) => (f + 1) % FRAMES);
    }, 150);
    return () => window.clearInterval(id);
  }, [autoSpin]);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, f: frame };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const step = Math.round((e.clientX - drag.current.x) / 16);
    setFrame((((drag.current.f - step) % FRAMES) + FRAMES) % FRAMES);
  };
  const onUp = () => {
    drag.current = null;
  };

  const dropping = to === "bin" && settled;
  const itemClass = [
    "spt-item",
    !settled && effect === "crush" ? "spt-crush" : "",
    !settled && (effect === "strip" || effect === null) ? "spt-strip" : "",
    dropping ? "spt-drop" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="spt-stage"
      role="img"
      aria-label={`${label} — 좌우로 끌어 돌려 보기`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="specimen-pedestal-wrap" aria-hidden>
        <div className="specimen-pedestal-ring" />
        <div className="specimen-ground-shadow" />
      </div>

      <div key={playKey} className={itemClass}>
        {kind === "special" ? (
          <img className="spt-photo" src={artUrl("art/specimens/special-battery.webp")} alt="" draggable={false} />
        ) : (
          Array.from({ length: sheetCount }, (_, i) => (
            <div
              key={i}
              className={`spt-sheet${i === shown ? " on" : ""}`}
              style={{
                backgroundImage: `url(${artUrl(`art/items/${kind}-s${i}.webp`)})`,
                backgroundPositionX: `${(frame / (FRAMES - 1)) * 100}%`,
              }}
            />
          ))
        )}
      </div>

      {!settled && effect === "rinse" && (
        <div className="specimen-rinse-fx" aria-hidden>
          <i /><i /><i /><i /><i /><i />
        </div>
      )}
      {settled && to !== "bin" && <div key={`spark-${playKey}`} className="spt-sparkle" aria-hidden>✦</div>}
      {to === "bin" && bin && (
        <img className="spt-bin" src={artUrl(`art/bins/${bin}.webp`)} alt="" draggable={false} />
      )}
    </div>
  );
}
