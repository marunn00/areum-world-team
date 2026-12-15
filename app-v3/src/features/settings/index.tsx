import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { agentBackendBase } from "@/domain/agentBridge";
import { CATS } from "@/domain/kb";
import type { CategoryId } from "@/domain/schemas";
import { computeEcoImpact, computeVillageGrowth } from "@/domain/villageGrowth";
import { BackupSection } from "@/features/room";

const LazyAgentConnectCard = React.lazy(() =>
  import("@/features/daily/AgentBridge").then((m) => ({ default: m.AgentConnectCard })),
);

function buildAiContextPrompt(params: {
  regionName: string;
  completedDisposals: number;
  stageLabel: string;
  co2SavedKg: number;
  landfillSavedG: number;
  recentItems: string[];
}): string {
  const recent = params.recentItems.length
    ? params.recentItems.join(", ")
    : "아직 기록 없음";
  return [
    "[아름다운 세상 · 내 분리배출 요약]",
    `- 우리 동네: ${params.regionName}`,
    `- 완료한 분리배출: ${params.completedDisposals}회 (${params.stageLabel})`,
    `- 누적 환경 보호 효과: CO₂ ${params.co2SavedKg.toFixed(2)}kg 절감, 매립지 ${params.landfillSavedG}g 절감`,
    `- 최근 판별 품목: ${recent}`,
    "",
    "위 정보를 참고해서 내가 물어보는 품목의 분리배출 방법과 우리 동네 배출 요령을 3줄 이내로 쉽게 알려줘.",
  ].join("\n");
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

const SettingsTab: React.FC = () => {
  const { prefs, events, regionalBundle } = useAppData();
  const flags = useAppStore((s) => s.flags);
  const showToast = useAppStore((s) => s.showToast);
  const setQuickSetupOpen = useAppStore((s) => s.setQuickSetupOpen);

  const [showAdvancedBridge, setShowAdvancedBridge] = useState(false);
  const [hubStatus, setHubStatus] = useState<"checking" | "ready" | "offline">("checking");
  const [hubStorage, setHubStorage] = useState<string>("");

  const village = useMemo(() => computeVillageGrowth(events), [events]);
  const eco = useMemo(() => computeEcoImpact(events), [events]);

  const regionName = useMemo(() => {
    const found = regionalBundle?.regions.find((r) => r.id === prefs.regionId);
    return found ? `${found.sido} ${found.sigungu}` : "전국 기본 규칙";
  }, [regionalBundle, prefs.regionId]);

  const recentItems = useMemo(() => {
    const out: string[] = [];
    for (let i = events.length - 1; i >= 0 && out.length < 5; i--) {
      const ev = events[i];
      if (ev.type === "SCAN_RECORDED") {
        const cat = CATS[ev.payload.category as CategoryId]?.name ?? ev.payload.category;
        out.push(`${ev.payload.item}(${cat})`);
      }
    }
    return out;
  }, [events]);

  const backendBase = useMemo(() => agentBackendBase(), []);
  const mcpEndpoint = `${backendBase}/mcp`;

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 4500);
    fetch(`${backendBase}/api/health`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.ok && data?.features?.mcp) {
          setHubStatus("ready");
          setHubStorage(String(data?.features?.agentStorage ?? ""));
        } else {
          setHubStatus("offline");
        }
      })
      .catch(() => {
        if (active) setHubStatus("offline");
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      active = false;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [backendBase]);

  const contextPrompt = useMemo(
    () =>
      buildAiContextPrompt({
        regionName,
        completedDisposals: village.completedDisposals,
        stageLabel: village.stageLabel,
        co2SavedKg: eco.co2SavedKg,
        landfillSavedG: eco.landfillSavedG,
        recentItems,
      }),
    [regionName, village.completedDisposals, village.stageLabel, eco.co2SavedKg, eco.landfillSavedG, recentItems],
  );

  const handleCopyPrompt = async () => {
    const ok = await copyText(contextPrompt);
    showToast(ok ? "AI 대화창에 붙여넣을 요약 프롬프트를 복사했어요!" : "복사에 실패했어요.");
  };

  const handleSharePrompt = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "아름다운 세상 분리배출 요약", text: contextPrompt });
        return;
      } catch {
        // user cancelled or unsupported; fallback to copy
      }
    }
    await handleCopyPrompt();
  };

  const handleCopyMcpUrl = async () => {
    const ok = await copyText(mcpEndpoint);
    showToast(ok ? `원격 MCP 주소(${mcpEndpoint})를 복사했어요.` : "주소 복사에 실패했어요.");
  };

  const handleCopyMcpJson = async () => {
    const snippet = JSON.stringify(
      {
        mcpServers: {
          "areum-world": {
            url: mcpEndpoint,
          },
        },
      },
      null,
      2,
    );
    const ok = await copyText(snippet);
    showToast(ok ? "Claude · Cursor용 MCP 설정 JSON을 복사했어요." : "JSON 복사에 실패했어요.");
  };

  return (
    <div>
      {/* 1. 바로 맡기기 · 추천 설정 요약 */}
      <div className="card">
        <h2 className="card-h">
          <span>바로 맡기기 · 추천 설정</span>
          <span className="pill ok">{regionName}</span>
        </h2>
        <p className="sub-text" style={{ marginTop: 0 }}>
          우리 동네 규칙, 개인정보 자동 가리기, 저녁 배출 알림을 한 화면에서 바로 바꿀 수 있어요.
        </p>
        <div className="chips" style={{ marginBottom: 10 }}>
          <span className="chip on">동네: {regionName}</span>
          <span className={`chip${flags.piiAutoBlur ? " on" : ""}`}>
            송장 자동 가림: {flags.piiAutoBlur ? "켜짐" : "꺼짐"}
          </span>
          <span className={`chip${prefs.notify ? " on" : ""}`}>
            저녁 알림: {prefs.notify ? "켜짐" : "꺼짐"}
          </span>
        </div>
        <button
          type="button"
          className="btn pri"
          style={{ width: "100%" }}
          onClick={() => setQuickSetupOpen(true)}
        >
          추천 설정 창 다시 열기
        </button>
      </div>

      {/* 2. AI 친구 초간편 연결 (설치 0초 + Vercel 원격 MCP) */}
      <div className="card" aria-label="AI 친구 초간편 연결">
        <h2 className="card-h">
          <span>AI 친구 초간편 연결</span>
          <span className={`pill ${hubStatus === "ready" ? "ok" : ""}`}>
            {hubStatus === "ready"
              ? hubStorage === "ephemeral-memory"
                ? "즉시 연결 가능"
                : "MCP 준비됨"
              : hubStatus === "checking"
                ? "연결 확인 중"
                : "복사 모드"}
          </span>
        </h2>
        <p className="sub-text" style={{ marginTop: 0 }}>
          복잡한 서버 설정 없이 버튼 한 번으로 ChatGPT · Claude · Gemini에 내 분리배출 현황을 전달하거나 원격 MCP로 바로 연결할 수 있어요.
        </p>

        <div className="easy-ai-grid">
          <button type="button" className="easy-ai-btn pri" onClick={() => void handleCopyPrompt()}>
            <b>1초 대화 복붙 (가장 쉬움)</b>
            <small>내 동네·기록·환경효과를 복사해 AI 창에 바로 붙여넣기</small>
          </button>
          <button type="button" className="easy-ai-btn" onClick={() => void handleSharePrompt()}>
            <b>모바일 앱으로 바로 공유</b>
            <small>기기의 공유 시트로 ChatGPT · Claude 앱에 즉시 전송</small>
          </button>
          <button type="button" className="easy-ai-btn" onClick={() => void handleCopyMcpUrl()}>
            <b>원격 MCP 주소 복사</b>
            <small>{mcpEndpoint}</small>
          </button>
          <button type="button" className="easy-ai-btn" onClick={() => void handleCopyMcpJson()}>
            <b>Claude · Cursor 설정 복사</b>
            <small>mcpServers JSON 조각을 1클릭으로 복사</small>
          </button>
        </div>

        <div className="row" style={{ marginTop: 6 }}>
          <button
            type="button"
            className="btn sp"
            aria-expanded={showAdvancedBridge}
            onClick={() => setShowAdvancedBridge((v) => !v)}
          >
            {showAdvancedBridge
              ? "실시간 양방향 연결(OAuth·코드) 접기 ▴"
              : "실시간 양방향 연결(OAuth·6자리 코드) 열기 ▾"}
          </button>
        </div>

        {showAdvancedBridge && (
          <div style={{ marginTop: 12 }}>
            <Suspense fallback={<div className="stage-loading">AI 연결 마법사를 불러오는 중…</div>}>
              <LazyAgentConnectCard />
            </Suspense>
          </div>
        )}
      </div>

      {/* 3. 기능 켜고 끄기 · 암호화 백업 · 데모/초기화 */}
      <BackupSection />
    </div>
  );
};

export default SettingsTab;
