import React from "react";
import {
  getLevelStory,
  nextShowcaseLevelDesc,
  prevShowcaseLevelDesc,
  SHOWCASE_ORDER_DESC,
  type TownLevel8,
} from "@/domain/villageShowcase";

export interface VillageShowcasePanelProps {
  activeLevel: TownLevel8;
  actualLevel: TownLevel8;
  isPreviewing: boolean;
  onSelectLevel: (lv: TownLevel8 | null) => void;
  onCelebrateDemo: () => void;
  hintText: string;
  engineCaption: string;
}

export const VillageShowcasePanel: React.FC<VillageShowcasePanelProps> = ({
  activeLevel,
  actualLevel,
  isPreviewing,
  onSelectLevel,
  onCelebrateDemo,
  hintText,
  engineCaption,
}) => {
  const story = getLevelStory(activeLevel);
  const nextLv = nextShowcaseLevelDesc(activeLevel);
  const prevLv = prevShowcaseLevelDesc(activeLevel);

  return (
    <div className="showcase-panel" aria-label="Lv.8부터 Lv.1까지 마을 단계 설명 및 미리보기">
      {/* 상단: 역순 가이드 헤더 (화려한 Lv.8 먼저 보여주고 설명) */}
      <div className="showcase-head">
        <div className="showcase-title-group">
          <span className={`pill${isPreviewing ? " ok" : ""}`} style={{ fontWeight: 800 }}>
            {isPreviewing ? `시연 미리보기 · Lv.${story.level}` : `내 실제 마을 · Lv.${story.level}`}
          </span>
          <b className="showcase-headline">{story.headline}</b>
        </div>
        <div className="row nowrap" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn sm"
            onClick={onCelebrateDemo}
            title="분리배출 완료 시 수거함 친구와 지구이 축하 연출 미리보기"
          >
            🎉 배출 축하 시연
          </button>
          {isPreviewing && (
            <button
              type="button"
              className="btn sm"
              onClick={() => onSelectLevel(null)}
            >
              내 마을(Lv.{actualLevel})
            </button>
          )}
        </div>
      </div>

      {/* 핵심 설명 본문 */}
      <p className="showcase-explain">{story.explain}</p>

      {/* 이 단계에서 눈에 띄는 변화 포인트 */}
      <div className="showcase-highlights" aria-label="현재 단계 핵심 변화">
        <span className="showcase-chip">달성 기준 {story.minDisposals}회</span>
        {story.highlights.map((h) => (
          <span key={h} className="showcase-chip accent">
            {h}
          </span>
        ))}
      </div>

      {/* Lv.8 → Lv.1 역순 단계 바 (화려한 완성 마을 먼저, 아래로 내려가며 설명) */}
      <div className="showcase-controls">
        <div className="showcase-step-nav">
          <button
            type="button"
            className="btn sm pri"
            onClick={() => onSelectLevel(nextLv)}
          >
            {activeLevel > 1 ? `다음 설명 · Lv.${nextLv} 보기 ↓` : "처음 완성 모습 · Lv.8 다시 보기 ↺"}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={activeLevel === 8}
            onClick={() => onSelectLevel(prevLv)}
          >
            {activeLevel === 8 ? "최상위 Lv.8" : `이전 · Lv.${prevLv} ↑`}
          </button>
        </div>

        <div className="village-stage-pills" role="group" aria-label="Lv.8에서 Lv.1 역순 선택">
          {SHOWCASE_ORDER_DESC.map((lv) => (
            <button
              key={lv}
              type="button"
              className={`btn sm${activeLevel === lv ? " pri" : ""}`}
              aria-pressed={activeLevel === lv}
              onClick={() => onSelectLevel(lv)}
            >
              Lv.{lv}
            </button>
          ))}
        </div>
      </div>

      <div className="showcase-meta-foot">
        <span className="tiny" style={{ margin: 0 }}>{hintText}</span>
        <span className="tiny" style={{ margin: 0 }}>{engineCaption}</span>
      </div>
    </div>
  );
};
