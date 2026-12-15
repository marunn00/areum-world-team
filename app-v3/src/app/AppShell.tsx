import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAppStore, type PrimaryTabId, type TabId } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { computeVillageGrowth } from "@/domain/villageGrowth";
import { EarthSprite, PixelNavIcon } from "@/shared/pixel/sprites";
import { TOSS_SPRING, TossPageSlide } from "@/shared/motion/toss";
import { OfflineStatusPill } from "@/shared/components/OfflineStatusPill";
import { AgentBridgeHost } from "@/features/daily/AgentBridge";
import { QuickSetupModal } from "@/features/home/QuickSetupModal";
import { PRIMARY_NAV_MODULES, getModuleByTab, resolvePrimaryTab } from "./moduleRegistry";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PRIMARY_ORDER: PrimaryTabId[] = ["home", "local", "room", "settings"];

export const AppShell: React.FC = () => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setTab = useAppStore((s) => s.setTab);
  const toast = useAppStore((s) => s.toast);
  const offline = useAppStore((s) => s.offline);
  const showToast = useAppStore((s) => s.showToast);
  const quickSetupOpen = useAppStore((s) => s.quickSetupOpen);
  const setQuickSetupOpen = useAppStore((s) => s.setQuickSetupOpen);

  const { prefs, events, derived, publicRule } = useAppData();
  const [installEv, setInstallEv] = useState<BeforeInstallPromptEvent | null>(null);
  const prevPrimaryRef = useRef<PrimaryTabId>(resolvePrimaryTab(activeTab));
  const autoOpenedRef = useRef(false);
  const [direction, setDirection] = useState(1);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEv(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (autoOpenedRef.current) return;
    if (prefs.onboardingCompleted === false) {
      autoOpenedRef.current = true;
      setQuickSetupOpen(true);
    }
  }, [prefs.onboardingCompleted, setQuickSetupOpen]);

  const village = useMemo(() => computeVillageGrowth(events), [events]);

  const exceptionCount = derived.scans.filter(
    (s) => (s.hold && s.status === "unconfirmed") || s.conflictWithRule,
  ).length;

  const currentMod = getModuleByTab(activeTab);
  const ActiveComponent = currentMod.Component;
  const activePrimary = resolvePrimaryTab(activeTab);
  const isDetailRoute = Boolean(currentMod.parentTab);

  function switchTab(next: TabId) {
    if (next === activeTab) return;
    const prevIdx = PRIMARY_ORDER.indexOf(prevPrimaryRef.current);
    const nextPrimary = resolvePrimaryTab(next);
    const nextIdx = PRIMARY_ORDER.indexOf(nextPrimary);
    setDirection(nextIdx >= prevIdx ? 1 : -1);
    prevPrimaryRef.current = nextPrimary;
    setTab(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function triggerInstall() {
    if (!installEv) return;
    await installEv.prompt();
    const res = await installEv.userChoice;
    if (res.outcome === "accepted") {
      showToast("홈 화면에 아름다운 세상을 추가했어요!");
      setInstallEv(null);
    }
  }

  const regionShort = publicRule ? publicRule.sigungu : prefs.regionId ? prefs.regionId : "지역 선택";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">본문 바로가기</a>
      <header className="app-hd">
        <div className="hd-inner">
          <div className="brand">
            <div className="avatar-box" aria-hidden="true">
              <EarthSprite size={34} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">아름다운 세상</div>
              <div className="brand-sub">
                {village.stageLabel} · 배출 {village.completedDisposals}회
              </div>
            </div>
          </div>

          <div className="hd-pills">
            <OfflineStatusPill offline={offline} />
            {installEv && (
              <button type="button" className="week-pill" style={{ minHeight: 34 }} onClick={triggerInstall}>
                앱 설치
              </button>
            )}
            <button
              type="button"
              className="week-pill"
              style={{ minHeight: 34, cursor: "pointer" }}
              title="지역 및 배출 일정 설정으로 이동"
              onClick={() => switchTab("local")}
            >
              📍 {regionShort} ▾
            </button>
          </div>
        </div>
      </header>

      <main className="app-main" id="main-content" style={{ overflowX: "clip" }}>
        {isDetailRoute && currentMod.parentTab && (
          <div className="row nowrap" style={{ marginBottom: 10, justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => switchTab(currentMod.parentTab!)}
            >
              ← {currentMod.backLabel ?? "돌아가기"}
            </button>
            <span className="tiny" style={{ fontWeight: 700, margin: 0 }}>{currentMod.name}</span>
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <TossPageSlide pageKey={activeTab} direction={direction}>
            <Suspense fallback={<div className="stage-loading" role="status" style={{ minHeight: 240 }}>화면을 불러오고 있어요…</div>}>
              {ActiveComponent ? <ActiveComponent /> : null}
            </Suspense>
          </TossPageSlide>
        </AnimatePresence>
      </main>
      <AgentBridgeHost />
      <QuickSetupModal open={quickSetupOpen} onClose={() => setQuickSetupOpen(false)} />

      <nav className="app-nav" aria-label="주요 메뉴">
        {PRIMARY_NAV_MODULES.map((mod) => {
          if (!mod.navItem) return null;
          const isOn = activePrimary === mod.navItem.id;
          const badge = mod.navItem.id === "home" && exceptionCount > 0 ? exceptionCount : 0;
          return (
            <motion.button
              key={mod.id}
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={TOSS_SPRING}
              className={`nav-btn ${isOn ? "on" : ""}`}
              aria-current={isOn ? "page" : undefined}
              onClick={() => switchTab(mod.navItem!.id)}
            >
              {isOn && (
                <motion.span
                  layoutId="nav-active-bar"
                  className="nav-active-bar"
                  transition={TOSS_SPRING}
                />
              )}
              <span className="ico">
                <PixelNavIcon name={mod.navItem.icon} />
              </span>
              <span>{mod.navItem.label}</span>
              {badge > 0 && <span className="nav-badge" title="확인이 필요한 보류·예외 건">{badge > 99 ? "99+" : badge}</span>}
            </motion.button>
          );
        })}
      </nav>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast-bar"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 12, x: "-50%" }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

