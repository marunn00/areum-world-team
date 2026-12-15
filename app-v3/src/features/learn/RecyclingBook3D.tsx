import React, { useState } from "react";
import { CATS } from "@/domain/kb";
import type { CategoryId } from "@/domain/schemas";
import { BIN_ART, type StepVisual } from "@/domain/sortVisual";
import { SpriteTurntable, type TurntableKind } from "@/shared/components/SpriteTurntable";

interface BookStepSpec {
  label: string;
  actionLabel: string;
}

interface BookChapter {
  num: string;
  cat: CategoryId;
  kind: TurntableKind;
  /** 단계별로 마친 뒤의 모습(시트 번호 또는 수거함 장면) */
  plan: StepVisual[];
  title: string;
  subtitle: string;
  trap: string;
  steps: BookStepSpec[];
}

const CHAPTERS: BookChapter[] = [
  {
    num: "01",
    cat: "plastic",
    kind: "tray",
    plan: [1, 2, "bin"],
    title: "배달 용기 (PP)",
    subtitle: "음식물 세척 · 비닐·스티커 제거",
    trap: "고춧가루·기름때가 씻기지 않거나 스티커가 남으면 일반쓰레기로 버려야 해요.",
    steps: [
      {
        label: "1단계 · 음식물과 기름기를 흐르는 물로 깨끗이 헹궈내요",
        actionLabel: "기름기 · 양념 세척",
      },
      {
        label: "2단계 · 용기 위에 붙은 비닐 실링과 매장 스티커를 완전히 떼어내요",
        actionLabel: "비닐 필름 · 스티커 제거",
      },
      {
        label: "3단계 · 물기를 턴 용기와 뚜껑을 모아 플라스틱류로 배출해요",
        actionLabel: "세척 완료 · 플라스틱 배출",
      },
    ],
  },
  {
    num: "02",
    cat: "pet",
    kind: "pet",
    plan: [0, 1, 2],
    title: "투명 페트병",
    subtitle: "무색 투명 PET · 단독 분리배출",
    trap: "색이 들어간 페트병이나 배달 컵은 일반 플라스틱으로 따로 버려요.",
    steps: [
      {
        label: "1단계 · 내용물을 비우고 흐르는 물로 가볍게 헹궈요",
        actionLabel: "물 세척 · 이물질 제거",
      },
      {
        label: "2단계 · 손끝으로 비닐 라벨을 잡고 깔끔하게 떼어내요",
        actionLabel: "비닐 라벨 완전 분리",
      },
      {
        label: "3단계 · 몸통을 찌그러뜨려 부피를 줄이고 뚜껑을 닫아 배출해요",
        actionLabel: "압착 · 전용함 배출 준비",
      },
    ],
  },
  {
    num: "03",
    cat: "carton",
    kind: "carton",
    plan: [0, 1, "bin"],
    title: "종이팩 · 우유팩",
    subtitle: "살균팩 · 멸균팩 전용 배출",
    trap: "일반 종이류와 섞이면 재활용이 어려워요. 종이팩 전용함으로 보내요.",
    steps: [
      {
        label: "1단계 · 남은 우유를 비우고 흐르는 물로 안쪽을 헹궈요",
        actionLabel: "내부 물 세척",
      },
      {
        label: "2단계 · 접힌 선을 따라 납작하게 눌러 펼쳐요",
        actionLabel: "접힘선 따라 펼치기",
      },
      {
        label: "3단계 · 물기를 말린 뒤 종이팩 전용 수거함으로 배출해요",
        actionLabel: "건조 · 전용함 배출",
      },
    ],
  },
  {
    num: "04",
    cat: "can",
    kind: "can",
    plan: [0, 1, "bin"],
    title: "알루미늄 캔",
    subtitle: "금속 캔 · 무한 재생 자원",
    trap: "담배꽁초·이물질이 들어간 캔은 선별장에서 탈락해요.",
    steps: [
      {
        label: "1단계 · 음료를 비우고 흐르는 물로 안을 가볍게 씻어내요",
        actionLabel: "내부 헹구기",
      },
      {
        label: "2단계 · 옆면을 눌러 찌그러뜨려 부피를 줄여요",
        actionLabel: "허리 압착 · 부피 축소",
      },
      {
        label: "3단계 · 납작해진 캔을 캔·고철 전용 수거함에 넣어요",
        actionLabel: "캔 전용함 배출",
      },
    ],
  },
  {
    num: "05",
    cat: "glass",
    kind: "glass",
    plan: [0, 1, "bin"],
    title: "유리병",
    subtitle: "온전한 병류 · 뚜껑 분리",
    trap: "깨진 유리·거울·도자기·내열유리는 종량제(불연성)로 버려야 해요.",
    steps: [
      {
        label: "1단계 · 병 안의 잔여 음료를 흐르는 물로 헹궈요",
        actionLabel: "병 내부 헹구기",
      },
      {
        label: "2단계 · 금속·플라스틱 뚜껑을 돌려 분리해요",
        actionLabel: "뚜껑 분리",
      },
      {
        label: "3단계 · 깨지지 않게 세워 보증금 반환 또는 유리병함에 배출해요",
        actionLabel: "파손 주의 배출",
      },
    ],
  },
  {
    num: "06",
    cat: "paper",
    kind: "box",
    plan: [0, 1, 2],
    title: "골판지 택배상자",
    subtitle: "테이프·송장 완전 제거",
    trap: "비닐 테이프와 개인정보 송장이 붙어 있으면 펄프 회수가 떨어져요.",
    steps: [
      {
        label: "1단계 · 상자 안 완충재와 내용물을 모두 비워요",
        actionLabel: "내부 비우기",
      },
      {
        label: "2단계 · 비닐 테이프와 운송장 스티커를 깔끔히 떼어요",
        actionLabel: "테이프 · 송장 제거",
      },
      {
        label: "3단계 · 상자를 펼쳐 납작하게 접어 종이류로 배출해요",
        actionLabel: "납작하게 접어 배출",
      },
    ],
  },
  {
    num: "07",
    cat: "special",
    kind: "special",
    plan: [0, 0, 0],
    title: "폐건전지 · 전용함",
    subtitle: "유해·중금속 분리 안전 수거",
    trap: "종량제 봉투에 버리면 매립·소각 중 화재와 토양 오염을 일으켜요.",
    steps: [
      {
        label: "1단계 · 단자에 녹이 슬지 않게 건전지를 따로 모아 둬요",
        actionLabel: "건조 보관 모으기",
      },
      {
        label: "2단계 · 외출 시 주민센터·아파트 전용수거함에 안전하게 넣어요",
        actionLabel: "전용수거함 투입",
      },
      {
        label: "3단계 · 보조배터리·폐의약품도 각각 전용 경로로 배출해요",
        actionLabel: "안전 회수 완료",
      },
    ],
  },
];

export const RecyclingBook3D: React.FC = () => {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);

  const chapter = CHAPTERS[chapterIdx];
  const step = chapter.steps[stepIdx];
  const catMeta = CATS[chapter.cat];
  const to = chapter.plan[stepIdx];
  const from = stepIdx === 0 ? 0 : chapter.plan[stepIdx - 1];

  const selectStep = (nextIdx: number) => {
    const safe = (nextIdx + chapter.steps.length) % chapter.steps.length;
    setStepIdx(safe);
  };

  const turnPage = (nextIdx: number) => {
    const safe = (nextIdx + CHAPTERS.length) % CHAPTERS.length;
    setChapterIdx(safe);
    setStepIdx(0);
  };

  return (
    <section className="card" aria-label="입체 3D 분리배출 도감">
      <div className="card-h">
        <div>
          <span className="eyebrow-tag">3D SPECIMEN · {chapter.num} / 0{CHAPTERS.length}</span>
          <div style={{ marginTop: 2 }}>{chapter.title} · 입체 도감</div>
        </div>
        <span className="pill ok">{chapter.subtitle}</span>
      </div>

      <div className="specimen-turntable">
        <SpriteTurntable
          kind={chapter.kind}
          from={from}
          to={to}
          bin={BIN_ART.includes(chapter.cat) ? chapter.cat : null}
          stepText={step.label}
          autoSpin={autoSpin}
          label={chapter.title}
        />

        <div className="specimen-hud-top">
          <span className="pill ok" style={{ background: "rgba(251, 246, 232, 0.94)" }}>
            {stepIdx + 1}/{chapter.steps.length} · {step.actionLabel}
          </span>
          <div className="row nowrap" style={{ gap: 6 }}>
            <button
              type="button"
              className={`village-cam-btn${autoSpin ? " on" : ""}`}
              onClick={() => setAutoSpin((v) => !v)}
              aria-pressed={autoSpin}
            >
              {autoSpin ? "자동 회전 중" : "자동 회전 켜기"}
            </button>
          </div>
        </div>

        <div className="specimen-hud-bottom" style={{ justifyContent: "space-between" }}>
          <span className="pill" style={{ background: "rgba(251, 246, 232, 0.92)", fontSize: 11.5 }}>
            좌우로 끌어 360° 회전
          </span>
          <button
            type="button"
            className="btn sm pri"
            style={{ flexShrink: 0, whiteSpace: "nowrap" }}
            onClick={() => selectStep(stepIdx + 1)}
          >
            {stepIdx + 1 < chapter.steps.length ? "다음 단계 →" : "처음부터 ↻"}
          </button>
        </div>
      </div>

      <div className="book-spread-sheet">
        <div className="book-page-head">
          <div>
            <div className="book-chapter-title">{chapter.title}</div>
            <div className="tiny" style={{ margin: 0 }}>{catMeta.mark} · 단계를 누르면 모형이 바로 변해요</div>
          </div>
          <div className="row nowrap" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn sm"
              aria-label="이전 페이지"
              onClick={() => turnPage(chapterIdx - 1)}
            >
              ← 이전
            </button>
            <button
              type="button"
              className="btn sm pri"
              aria-label="다음 페이지"
              onClick={() => turnPage(chapterIdx + 1)}
            >
              다음 →
            </button>
          </div>
        </div>

        <div className="book-steps-rail" role="tablist" aria-label="분리배출 단계">
          {chapter.steps.map((st, idx) => (
            <button
              key={st.label}
              type="button"
              role="tab"
              aria-selected={stepIdx === idx}
              className={`book-step-item${stepIdx === idx ? " on" : ""}`}
              onClick={() => selectStep(idx)}
            >
              <span className="book-step-num">{idx + 1}</span>
              <span>{st.label.replace(/^\d단계\s*·\s*/, "")}</span>
            </button>
          ))}
        </div>

        <div className="book-trap-note">
          <b>헷갈리기 쉬운 점</b> · {chapter.trap}
        </div>

        <div className="book-ref-strip">
          <span className="tiny" style={{ margin: 0, fontWeight: 700 }}>공식 지침 원문</span>
          <div className="row" style={{ gap: 8, marginTop: 4 }}>
            {catMeta.officialRefs.map((ref) => (
              <a
                key={ref.url}
                className="book-ref-link"
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {ref.org} · {ref.label} ↗
              </a>
            ))}
          </div>
        </div>

        <div className="book-chapter-dots" aria-label="도감 챕터 빠른 이동">
          {CHAPTERS.map((ch, idx) => (
            <button
              key={ch.num}
              type="button"
              className={`chip${idx === chapterIdx ? " on" : ""}`}
              onClick={() => turnPage(idx)}
            >
              {ch.num} {ch.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};


