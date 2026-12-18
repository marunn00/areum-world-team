import React, { Suspense } from "react";
import { MotionConfig } from "framer-motion";
import { AppDataProvider } from "./core/useAppData";
import { useAppStore } from "./core/featureRegistry";
import { ErrorBoundary } from "./shared/components/ErrorBoundary";

const RoomTab = React.lazy(() => import("./features/room"));

const Toast: React.FC = () => {
  const toast = useAppStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div className="toast-bar" role="status" aria-live="polite" style={{ transform: "translateX(-50%)" }}>
      {toast}
    </div>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <MotionConfig reducedMotion="user">
      <AppDataProvider>
        <div className="app-shell">
          <a className="skip-link" href="#main-content">본문 바로가기</a>
          <header className="app-header">
            <div className="hd-inner">
              <div className="brand">
                <div style={{ minWidth: 0 }}>
                  <div className="brand-title">우리 동네</div>
                  <div className="brand-sub">내 마을 · 3D 디오라마와 픽셀 마을</div>
                </div>
              </div>
            </div>
          </header>
          <main className="app-main" id="main-content" style={{ overflowX: "clip" }}>
            <Suspense fallback={<div className="stage-loading" role="status" style={{ minHeight: 240 }}>화면을 불러오고 있어요…</div>}>
              <RoomTab />
            </Suspense>
          </main>
          <Toast />
        </div>
      </AppDataProvider>
    </MotionConfig>
  </ErrorBoundary>
);

export default App;
