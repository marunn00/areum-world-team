import React, { useEffect, useId, useRef, useState } from "react";
import { updatePrefs } from "@/core/db";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { EarthSprite, BinSprite, BIN_FRIENDS } from "@/shared/pixel/sprites";

interface QuickSetupModalProps {
  open: boolean;
  onClose: () => void;
}

const RECOMMENDED_REGIONS: ReadonlyArray<{ id: string; label: string; hint: string }> = [
  { id: "서울특별시 관악구", label: "서울 관악구", hint: "일~금 18:00~00:00" },
  { id: "서울특별시 강남구", label: "서울 강남구", hint: "일~금 20:00~05:00" },
  { id: "서울특별시 송파구", label: "서울 송파구", hint: "매일 18:00~22:00" },
  { id: "서울특별시 강서구", label: "서울 강서구", hint: "월·수·금 19:00~23:59" },
  { id: "경기도 성남시", label: "경기 성남시", hint: "일~금 19:00~24:00" },
  { id: "", label: "전국 공통 기준", hint: "나중에 지역 선택" },
];

const FOCUSABLE_SEL =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const QuickSetupModal: React.FC<QuickSetupModalProps> = ({ open, onClose }) => {
  const { prefs } = useAppData();
  const flags = useAppStore((s) => s.flags);
  const toggleFlag = useAppStore((s) => s.toggleFlag);
  const setTab = useAppStore((s) => s.setTab);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedRegion, setSelectedRegion] = useState<string>(prefs.regionId ?? "서울특별시 관악구");
  const [autopilot, setAutopilot] = useState<boolean>(true);
  const [notify, setNotify] = useState<boolean>(prefs.notify);
  const [piiBlur, setPiiBlur] = useState<boolean>(flags.piiAutoBlur);
  const [nextDestination, setNextDestination] = useState<"home" | "room" | "settings">("home");
  const [saving, setSaving] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    setSelectedRegion(prefs.regionId ?? "서울특별시 관악구");
    setAutopilot(prefs.agentAutopilot ?? true);
    setNotify(prefs.notify);
    setPiiBlur(flags.piiAutoBlur);
  }, [open, prefs.regionId, prefs.agentAutopilot, prefs.notify, flags.piiAutoBlur]);

  useEffect(() => {
    if (!open) return;
    prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFirst = () => {
      const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SEL);
      first?.focus({ preventScroll: true });
    };
    const raf = window.requestAnimationFrame(focusFirst);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void dismissLater();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SEL));
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function applyRecommended() {
    setSaving(true);
    try {
      if (flags.piiAutoBlur !== piiBlur) {
        toggleFlag("piiAutoBlur");
      }
      await updatePrefs({
        regionId: selectedRegion || null,
        agentAutopilot: autopilot,
        notify,
        onboardingCompleted: true,
      });
      onClose();
      if (nextDestination !== "home") {
        setTab(nextDestination);
      }
      showToast("바로 맡기기 추천 설정을 적용했어요!");
    } finally {
      setSaving(false);
    }
  }

  async function dismissLater() {
    if (!prefs.onboardingCompleted) {
      await updatePrefs({ onboardingCompleted: true });
    }
    onClose();
  }

  if (!open) return null;

  return (
    <div
      className="qmodal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) void dismissLater();
      }}
    >
      <div
        ref={panelRef}
        className="qmodal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="qmodal-top">
          <div className="qmodal-brand">
            <EarthSprite size={42} />
            <div>
              <span className="qmodal-badge">바로 맡기기 · 추천 설정</span>
              <h2 id={titleId} className="qmodal-title">
                3초 만에 내 분리배출 세팅 끝내기
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => void dismissLater()}
            aria-label="추천 설정 닫기"
          >
            닫기
          </button>
        </div>

        <div className="qmodal-buddy">
          <div className="qmodal-buddy-chr">
            <BinSprite colors={BIN_FRIENDS[4].c} happy />
          </div>
          <div className="qmodal-buddy-say">
            안녕! 복잡한 메뉴 없이 <b>우리 동네 규칙 · 자동 처리 · 내 마을 성장</b>까지 추천값으로 한 번에 맞춰 둘게.
          </div>
        </div>

        <div className="qmodal-sec">
          <div className="qmodal-sec-h">1. 우리 동네 기준 선택</div>
          <div className="qmodal-grid" role="radiogroup" aria-label="추천 지역 선택">
            {RECOMMENDED_REGIONS.map((r) => {
              const active = selectedRegion === r.id;
              return (
                <button
                  key={r.id || "national"}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`qmodal-opt${active ? " on" : ""}`}
                  onClick={() => setSelectedRegion(r.id)}
                >
                  <b>{r.label}</b>
                  <small>{r.hint}</small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="qmodal-sec">
          <div className="qmodal-sec-h">2. 바로 맡기기 추천 자동화</div>
          <div className="qmodal-toggles">
            <label className="qmodal-toggle-row">
              <span>
                <b>알아서 처리 (바로 맡기기 Autopilot)</b>
                <small>오늘 배출 요일과 헷갈리는 품목을 자동으로 정리해요</small>
              </span>
              <input
                type="checkbox"
                className="px-toggle"
                checked={autopilot}
                onChange={(e) => setAutopilot(e.target.checked)}
              />
            </label>
            <label className="qmodal-toggle-row">
              <span>
                <b>사진 개인정보 자동 가리기</b>
                <small>송장 주소·위치 정보(EXIF)를 기기 안에서 바로 지워요</small>
              </span>
              <input
                type="checkbox"
                className="px-toggle"
                checked={piiBlur}
                onChange={(e) => setPiiBlur(e.target.checked)}
              />
            </label>
            <label className="qmodal-toggle-row">
              <span>
                <b>배출 시작 알림</b>
                <small>오늘 버릴 수 있는 시각이 되면 알려 드려요</small>
              </span>
              <input
                type="checkbox"
                className="px-toggle"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
              />
            </label>
          </div>
        </div>

        <div className="qmodal-sec">
          <div className="qmodal-sec-h">3. 적용 후 바로 이동할 화면</div>
          <div className="qmodal-dest-row" role="radiogroup" aria-label="시작 화면 선택">
            {(
              [
                { id: "home", label: "분리배출 판별" },
                { id: "room", label: "3D 내 마을" },
                { id: "settings", label: "AI 친구 연결" },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={nextDestination === d.id}
                className={`btn sm sp${nextDestination === d.id ? " dark" : ""}`}
                onClick={() => setNextDestination(d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="qmodal-actions">
          <button
            type="button"
            className="btn-pixel-cta"
            disabled={saving}
            onClick={() => void applyRecommended()}
          >
            {saving ? "적용하는 중…" : "추천 설정으로 바로 시작하기"}
          </button>
          <button
            type="button"
            className="quiet-link"
            style={{ width: "100%", textAlign: "center" }}
            onClick={() => void dismissLater()}
          >
            나중에 설정할게요
          </button>
        </div>
      </div>
    </div>
  );
};
