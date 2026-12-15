import { useCallback, useEffect, useMemo, useState } from "react";
import type { CategoryId } from "@/domain/schemas";
import { CATS } from "@/domain/kb";
import { resolveSortVisual } from "@/domain/sortVisual";
import { SpriteTurntable } from "@/shared/components/SpriteTurntable";

function buildStepActionLabels(steps: string[]): string[] {
  const list = steps.length ? steps : ["내용물을 비우고 물로 헹궈요"];
  return list.map((t, idx) => {
    if (/헹|씻|물로|물·/.test(t)) return "물 헹굼 · 이물질 제거";
    if (/비우|남은|음식/.test(t)) return "내용물 비우기";
    if (/라벨|테이프|송장|스티커|비닐|떼|뚜껑/.test(t)) return "라벨 · 비닐 · 부속 분리";
    if (/찌그러|압착|접|눌러|납작|펼/.test(t)) return "압착 · 부피 줄이기";
    return idx === list.length - 1 ? "전용함 배출 준비" : `${idx + 1}단계 변형 확인`;
  });
}

export function SortBoard({ item, category, steps }: { item: string; category: CategoryId | null; steps: string[] }) {
  const visual = resolveSortVisual(item, category, steps.length);
  const actionLabels = useMemo(() => buildStepActionLabels(steps), [steps]);

  const [idx, setIdx] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);

  useEffect(() => {
    setIdx(0);
  }, [item, category]);

  const go = useCallback(
    (nextRaw: number) => {
      const total = Math.max(1, steps.length);
      const next = ((nextRaw % total) + total) % total;
      setIdx(next);
    },
    [steps.length],
  );

  if (!visual.model && !visual.bin) return null;
  const catName = visual.bin ? CATS[visual.bin].name : "분리배출";
  const currentAction = actionLabels[idx] ?? actionLabels[0];
  const kind = visual.model;
  const to = visual.frames[idx] ?? "bin";
  const from = idx === 0 ? 0 : visual.frames[idx - 1] ?? to;

  return (
    <div className="sb-board" role="region" aria-label={`${item} 분리배출 단계 보드`}>
      <div className="sb-head">
        <span className="sb-title">분리배출 모형</span>
        <span className="tiny" style={{ margin: 0 }}>{visual.label || catName} · 좌우로 끌어 회전</span>
      </div>

      <div className="specimen-turntable sb-turntable">
        {kind && (
          <SpriteTurntable
            kind={kind}
            from={from}
            to={to}
            bin={visual.bin}
            stepText={steps[idx] ?? ""}
            autoSpin={autoSpin}
            label={item}
          />
        )}

        <div className="specimen-hud-top">
          <span className="hud-pill" style={{ whiteSpace: "nowrap", fontSize: 11.5 }}>
            {idx + 1}/{Math.max(1, steps.length)} · {currentAction}
          </span>
          <div className="row nowrap" style={{ gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              className={`btn sm${autoSpin ? " pri" : ""}`}
              style={{ whiteSpace: "nowrap", padding: "5px 8px", fontSize: 11.5 }}
              onClick={() => setAutoSpin((v) => !v)}
            >
              {autoSpin ? "회전 중" : "정지"}
            </button>
          </div>
        </div>
      </div>

      <p className="sb-step" aria-live="polite">{steps[idx]}</p>
      <div className="sb-nav">
        <div className="sb-dots" role="group" aria-label="배출 단계 선택">
          {steps.map((_, i) => (
            <button
              key={i}
              type="button"
              className={`sb-dot ${i === idx ? "on" : ""}`}
              aria-label={`${i + 1}단계`}
              aria-current={i === idx ? "step" : undefined}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <button type="button" className="btn sm pri" onClick={() => go(idx + 1)}>
          {idx + 1 < steps.length ? "다음 단계 →" : "처음부터 다시 ↻"}
        </button>
      </div>
    </div>
  );
}



