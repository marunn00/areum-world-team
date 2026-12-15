import React, { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureFlags } from "@/core/featureRegistry";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import {
  appendEvent,
  db,
  loadPreRestoreSnapshot,
  resetAllData,
  rollbackLastRestore,
  savePreRestoreSnapshot,
  seedDemoData,
  updatePrefs,
  type BarcodeDictRow,
  type PreRestoreSnapshot,
} from "@/core/db";
import { recClient } from "@/core/recClient";
import { ACHIEVEMENTS } from "@/domain/achievements";
import { decryptBackup, encryptBackup } from "@/domain/cryptoBackup";
import { imageFileToDotArt, STARTER_DOT_ITEMS } from "@/domain/dotArt";
import { CATS } from "@/domain/kb";
import {
  DomainEventSchema,
  type CategoryId,
  type DomainEvent,
  type DotArtItem,
  type UserPrefs,
} from "@/domain/schemas";
import { computeEcoImpact, computeVillageGrowth } from "@/domain/villageGrowth";
import {
  loadDropoffBundle,
  resolveRegionSpatialData,
  type DropoffBundleJson,
  type RegionSpatialData,
} from "@/domain/localDropoff";
import { lazy3D } from "@/shared/components/Lazy3D";
import { ItemSprite } from "@/shared/pixel/sprites";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { VillageUnifiedStage } from "./VillageUnifiedStage";

const NearbyDropoffMap = lazy3D(
  () => import("@/features/local/NearbyDropoffMap").then((m) => m.NearbyDropoffMap),
  380,
);

type Seg = "room" | "map" | "ach";

const SEGS: Array<{ id: Seg; label: string }> = [
  { id: "room", label: "3D 내 마을" },
  { id: "map", label: "수거함 지도" },
  { id: "ach", label: "도전과제(16)" },
];

const FLAG_LABELS: Partial<Record<keyof FeatureFlags, string>> = {
  piiAutoBlur: "개인정보 자동 가리기",
  scaffolding4Stage: "4단계 도움 줄이기",
  steamAchievements: "도전과제",
  regional3Layer: "동네 3단계 규칙",
  encryptedBackup: "암호화 백업",
};

const catName = (c: string) => CATS[c as CategoryId]?.name ?? c;

const DotArtSvg: React.FC<{ item: DotArtItem }> = ({ item }) => {
  const rects: React.ReactElement[] = [];
  for (let i = 0; i < item.grid.length; i++) {
    const ch = item.grid[i];
    if (ch === ".") continue;
    const palIdx = parseInt(ch, 36);
    const fill = item.palette[palIdx];
    if (!fill) continue;
    const x = i % item.size;
    const y = Math.floor(i / item.size);
    rects.push(<rect key={i} x={x} y={y} width={1.04} height={1.04} fill={fill} />);
  }
  return (
    <svg viewBox={`0 0 ${item.size} ${item.size}`} shapeRendering="crispEdges" style={{ width: 44, height: 44 }} aria-hidden="true">
      {rects}
    </svg>
  );
};

const RoomSection: React.FC<{ spatial: RegionSpatialData }> = ({ spatial }) => {
  const { prefs, events, derived } = useAppData();
  const showToast = useAppStore((s) => s.showToast);
  const setTab = useAppStore((s) => s.setTab);
  const setLearnSeg = useAppStore((s) => s.setLearnSeg);
  const dotInputRef = useRef<HTMLInputElement>(null);
  const [dotBusy, setDotBusy] = useState(false);
  const [guideSheet, setGuideSheet] = useState<"dot" | "grad" | null>(null);

  const village = useMemo(() => computeVillageGrowth(events), [events]);
  const eco = useMemo(() => computeEcoImpact(events), [events]);
  const recentCharms = useMemo(() => {
    const out: Array<{ id: string; item: string; category: CategoryId }> = [];
    for (let i = events.length - 1; i >= 0 && out.length < 5; i--) {
      const ev = events[i];
      if (ev.type === "LABEL_CONFIRMED") {
        const cat = (ev.payload as { category?: CategoryId }).category ?? "pet";
        const scanId = (ev.payload as { scanId?: string }).scanId ?? ev.id;
        out.push({ id: scanId, item: CATS[cat]?.name ?? "재활용품", category: cat });
      }
    }
    return out;
  }, [events]);
  const dotItems = prefs.dotItems ?? [];

  const cats = Object.keys(derived.mastery) as CategoryId[];
  const mastered = cats.filter((c) => derived.mastery[c].stage === "mastered");
  const graduated = cats.filter((c) => derived.mastery[c].stage === "graduated");

  const handleAddDotPhoto = async (file: File | undefined) => {
    if (!file) return;
    setDotBusy(true);
    try {
      const created = await imageFileToDotArt(file);
      const next = [created, ...dotItems].slice(0, 24);
      await updatePrefs({ dotItems: next });
      showToast(`'${created.label}' 사진 도트 아이템을 수집했어요!`);
    } catch {
      showToast("사진을 도트로 변환하지 못했어요. 다른 이미지를 선택해 주세요.");
    } finally {
      setDotBusy(false);
      if (dotInputRef.current) dotInputRef.current.value = "";
    }
  };

  const removeDotItem = async (id: string) => {
    await updatePrefs({ dotItems: dotItems.filter((d) => d.id !== id) });
    showToast("도트 아이템을 보관함에서 뺐어요.");
  };

  const confirmGrad = async (c: CategoryId) => {
    await updatePrefs({ graduatedConfirmed: { ...prefs.graduatedConfirmed, [c]: Date.now() } });
    await appendEvent("MASTERY_STAGE_CHANGED", { category: c, prevStage: 3, nextStage: 4 });
    showToast(`${catName(c)} 친구가 졸업했어요! 🎓`);
  };

  const resume = async (c: CategoryId) => {
    const next = { ...prefs.graduatedConfirmed };
    delete next[c];
    await updatePrefs({ graduatedConfirmed: next });
    await appendEvent("MASTERY_STAGE_CHANGED", { category: c, prevStage: 4, nextStage: 3 });
    showToast(`${catName(c)} 친구와 다시 연습해요.`);
  };

  const maxCatCo2 = Math.max(1, ...eco.byCategory.map((b) => b.co2SavedG));

  return (
    <>
      {/* 구조도 기능 13: 3D 입체 디오라마 + 60fps 픽셀 게임 + 지구이/꾸미기 모달 + 하단 부착 성장 게이지 */}
      <VillageUnifiedStage
        actualStage={village.stage}
        completedDisposals={village.completedDisposals}
        recentCharms={recentCharms}
        villageGrowth={village}
      />

      {/* 내 마을 탭 통합: 감각적 ~역 검색 · 물건 모형 주변 수거함 지도 */}
      <NearbyDropoffMap spatial={spatial} />

      {/* 환경 보호 효과 극명 시각화 */}
      <div className="card" aria-label="환경 보호 효과 요약">
        <h2 className="card-h">
          <span>내가 만든 환경 보호 효과</span>
          <span className="pill ok">생태 회복 {eco.ecoRecoveryPct}%</span>
        </h2>
        <p className="sub-text" style={{ marginTop: 0 }}>
          확정한 분리배출이 줄인 탄소·매립 쓰레기·전력을 한눈에 보여줘요.
        </p>
        <div className="eco-impact-grid">
          <div className="eco-stat-card">
            <small>CO₂ 감축량</small>
            <b>{eco.co2SavedKg.toFixed(2)} kg</b>
            <span>소나무 {eco.pineTreeDaysEq}일 흡수량</span>
          </div>
          <div className="eco-stat-card">
            <small>매립지 절감</small>
            <b>{eco.landfillSavedG >= 1000 ? `${(eco.landfillSavedG / 1000).toFixed(2)} kg` : `${eco.landfillSavedG} g`}</b>
            <span>자원순환 회수 무게</span>
          </div>
          <div className="eco-stat-card">
            <small>절약 전력</small>
            <b>{eco.energySavedWh.toLocaleString()} Wh</b>
            <span>스마트폰 약 {eco.phoneChargesEq}회 충전</span>
          </div>
          <div className="eco-stat-card">
            <small>마을 생태 지수</small>
            <b>{eco.ecoRecoveryPct}%</b>
            <span>완료 배출 {eco.completedDisposals}건 기준</span>
          </div>
        </div>

        {eco.byCategory.length > 0 ? (
          <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
            <div className="tiny" style={{ fontWeight: 700 }}>품목별 탄소 감축 기여</div>
            {eco.byCategory.slice(0, 5).map((b) => {
              const pct = Math.max(8, Math.round((b.co2SavedG / maxCatCo2) * 100));
              return (
                <div key={b.category} style={{ display: "grid", gap: 3 }}>
                  <div className="row nowrap" style={{ fontSize: 12.5 }}>
                    <span className="sp">
                      {CATS[b.category]?.icon ?? "♻️"} {catName(b.category)} ({b.count}건)
                    </span>
                    <b>-{b.co2SavedG} g CO₂</b>
                  </div>
                  <div className="meter" style={{ height: 7 }} aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="caution-box" style={{ marginTop: 10 }}>
            아직 완료한 배출이 없어요. 첫 품목을 <b>배출했어요</b>로 확정하면 실시간으로 탄소 감축과 3D 마을이 살아나요.
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn pri sp"
            onClick={() => setTab("home")}
          >
            분리배출하고 마을 키우기 →
          </button>
        </div>
        <p className="tiny" style={{ marginTop: 8, marginBottom: 0 }}>{eco.sourceNote}</p>
      </div>

      {/* 하단 통합: 도감 및 도움말 (입체 도감 · 퀴즈 · 사진 도트 아이템 수집 · 졸업식 및 마당 졸업 도우미) */}
      <div className="card" aria-label="도감 및 도움말">
        <h2 className="card-h">
          <span>도감 및 도움말</span>
          <span className="pill">모음 4종</span>
        </h2>
        <div className="room-guide-links">
          <button
            type="button"
            className="btn"
            style={{ justifyContent: "space-between", width: "100%", minHeight: 46 }}
            onClick={() => {
              setLearnSeg("book");
              setTab("learn");
            }}
          >
            <span>📖 품목별 가이드 · 입체 도감 (부품 분해·예외)</span>
            <span aria-hidden="true">▸</span>
          </button>
          <button
            type="button"
            className="btn"
            style={{ justifyContent: "space-between", width: "100%", minHeight: 46 }}
            onClick={() => {
              setLearnSeg("quiz");
              setTab("learn");
            }}
          >
            <span>🎮 분리배출 퀴즈 · 미니게임 3종 · 오답 전시관</span>
            <span aria-hidden="true">▸</span>
          </button>
          <button
            type="button"
            className="btn"
            style={{ justifyContent: "space-between", width: "100%", minHeight: 46 }}
            aria-haspopup="dialog"
            onClick={() => setGuideSheet("dot")}
          >
            <span>🖼️ 사진 도트 아이템 수집 ({STARTER_DOT_ITEMS.length + dotItems.length}개)</span>
            <span aria-hidden="true">▸</span>
          </button>
          <button
            type="button"
            className="btn"
            style={{ justifyContent: "space-between", width: "100%", minHeight: 46 }}
            aria-haspopup="dialog"
            onClick={() => setGuideSheet("grad")}
          >
            <span>
              🎓 졸업식 · 마당 졸업 도우미 ({graduated.length}명
              {mastered.length > 0 ? ` · 준비 ${mastered.length}` : ""})
            </span>
            <span aria-hidden="true">▸</span>
          </button>
        </div>
      </div>

      {/* 사진 도트 아이템 수집 모달 (EXIF 자동 제거 유지) */}
      <BottomSheet
        open={guideSheet === "dot"}
        title={`사진 도트 아이템 수집 (${STARTER_DOT_ITEMS.length + dotItems.length}개)`}
        onClose={() => setGuideSheet(null)}
      >
        <p className="sub-text" style={{ marginTop: 0 }}>
          분리배출한 물건 사진을 올리면 위치 정보(EXIF)를 자동으로 지우고 16×16 도트 아이템으로 보관해요.
        </p>
        <input
          ref={dotInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => void handleAddDotPhoto(e.target.files?.[0])}
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))",
            gap: 8,
          }}
        >
          {STARTER_DOT_ITEMS.map((st) => (
            <div
              key={st.id}
              style={{
                background: "var(--cream)",
                border: "1px solid var(--line)",
                borderRadius: 10,
                padding: 8,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
              }}
            >
              <div style={{ width: 42, height: 42 }}>
                <ItemSprite name={st.sprite} />
              </div>
              <span className="tiny" style={{ margin: 0, textAlign: "center" }}>{st.label}</span>
            </div>
          ))}
          {dotItems.map((it) => (
            <button
              key={it.id}
              type="button"
              title="누르면 보관함에서 제거"
              onClick={() => void removeDotItem(it.id)}
              style={{
                background: "#fff",
                border: "1px solid var(--line)",
                borderRadius: 10,
                padding: 8,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                cursor: "pointer",
              }}
            >
              <DotArtSvg item={it} />
              <span className="tiny" style={{ margin: 0, textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                {it.label}
              </span>
            </button>
          ))}
          <button
            type="button"
            disabled={dotBusy}
            onClick={() => dotInputRef.current?.click()}
            style={{
              background: "transparent",
              border: "1.5px dashed var(--line)",
              borderRadius: 10,
              padding: 8,
              minHeight: 78,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              cursor: "pointer",
              fontWeight: 700,
              fontSize: 12.5,
              color: "var(--ink)",
            }}
          >
            <span style={{ fontSize: 18 }} aria-hidden="true">+</span>
            <span>{dotBusy ? "변환 중" : "사진 추가"}</span>
          </button>
        </div>
      </BottomSheet>

      {/* 졸업식 · 마당에서 쉬는 졸업 도우미 통합 모달 */}
      <BottomSheet
        open={guideSheet === "grad"}
        title="졸업식 · 마당 졸업 도우미"
        onClose={() => setGuideSheet(null)}
      >
        <div style={{ display: "grid", gap: 14 }}>
          <div>
            <b style={{ display: "block", marginBottom: 6 }}>졸업식</b>
            {mastered.length === 0 ? (
              <p className="sub-text" style={{ margin: 0 }}>
                아직 졸업 준비를 마친 통 친구가 없어요. 도움 없이 여러 날 맞히면 졸업식을 열 수 있어요.
              </p>
            ) : (
              mastered.map((c) => (
                <div key={c} className="row nowrap" style={{ minHeight: 44, marginBottom: 6 }}>
                  <div className="sp">
                    <b>{CATS[c].icon} {CATS[c].name}</b>
                    <div className="tiny">혼자서도 잘해요. 졸업을 확정할까요?</div>
                  </div>
                  <button type="button" className="btn pri" onClick={() => void confirmGrad(c)}>졸업 확정하기</button>
                </div>
              ))
            )}
          </div>
          <div style={{ borderTop: "1px dashed var(--line)", paddingTop: 12 }}>
            <b style={{ display: "block", marginBottom: 6 }}>마당에서 쉬는 졸업 도우미 ({graduated.length})</b>
            {graduated.length === 0 ? (
              <p className="sub-text" style={{ margin: 0 }}>졸업한 친구가 생기면 마당에서 쉬어요.</p>
            ) : (
              graduated.map((c) => (
                <div key={c} className="row nowrap" style={{ minHeight: 44, marginBottom: 6 }}>
                  <div className="sp">
                    <b>🎓 {CATS[c].name}</b>
                    <div className="tiny">마당에서 쉬는 중</div>
                  </div>
                  <button type="button" className="btn" onClick={() => void resume(c)}>다시 연습하기</button>
                </div>
              ))
            )}
          </div>
        </div>
      </BottomSheet>
    </>
  );
};

const AchievementSection: React.FC = () => {
  const { unlocked } = useAppData();
  const done = ACHIEVEMENTS.filter((a) => unlocked[a.id]).length;
  return (
    <div className="card">
      <h2 className="card-h">
        <span>도전과제</span>
        <span className="pill ok">{done} / {ACHIEVEMENTS.length} 달성</span>
      </h2>
      <p className="sub-text">보상은 모양과 칭호뿐이에요. 달성 비율은 추정값이에요.</p>
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const got = !!unlocked[a.id];
          const masked = a.hidden && !got;
          return (
            <div key={a.id} className={`ach-card tier-${a.rarityTier}${got ? "" : " locked"}`}>
              <div className="row nowrap">
                <b className="sp" style={{ fontSize: 14 }}>{masked ? "???" : a.name}</b>
                <span className={`pill ${got ? "ok" : ""}`}>{got ? "달성" : "미달성"}</span>
              </div>
              <div className="tiny">{masked ? "숨겨진 도전과제예요. 달성하면 조건이 공개돼요." : a.condition}</div>
              <div className="tiny">달성률 {a.rarityEst}</div>
              <div className="tiny">🎁 {a.reward}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BackupSection: React.FC = () => {
  const { prefs, events } = useAppData();
  const flags = useAppStore((s) => s.flags);
  const toggleFlag = useAppStore((s) => s.toggleFlag);
  const showToast = useAppStore((s) => s.showToast);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    exportedAt?: number;
    prefs: UserPrefs;
    events: DomainEvent[];
    barcodeDict: BarcodeDictRow[];
  } | null>(null);
  const [rollbackSnap, setRollbackSnap] = useState<PreRestoreSnapshot | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadPreRestoreSnapshot().then(setRollbackSnap);
  }, []);

  const exportBackup = async () => {
    setBusy(true);
    try {
      const barcodeDict = await db.barcodeDict.toArray();
      const enc = await encryptBackup({ version: 3, exportedAt: Date.now(), prefs, events, barcodeDict }, password);
      const url = URL.createObjectURL(new Blob([enc], { type: "text/plain" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `areum-backup-${new Date().toISOString().slice(0, 10)}.areum`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("암호화 백업 파일을 저장했어요.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "백업에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const previewBackup = async (file: File) => {
    setBusy(true);
    try {
      const data = await decryptBackup<{
        version: number;
        exportedAt?: number;
        prefs: UserPrefs;
        events: unknown[];
        barcodeDict?: BarcodeDictRow[];
      }>(await file.text(), password);
      if (data.version !== 3 || !Array.isArray(data.events) || !data.prefs) throw new Error("지원하지 않는 백업 형식이에요.");
      const parsed = DomainEventSchema.array().parse(data.events);
      setPendingRestore({
        exportedAt: data.exportedAt,
        prefs: data.prefs,
        events: parsed,
        barcodeDict: Array.isArray(data.barcodeDict) ? data.barcodeDict : [],
      });
    } catch (e) {
      showToast(
        e instanceof SyntaxError || (e instanceof DOMException && e.name === "OperationError")
          ? "암호가 맞지 않거나 파일이 손상됐어요."
          : e instanceof Error
          ? e.message
          : "백업 파일을 확인하지 못했어요."
      );
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    try {
      const snap = await savePreRestoreSnapshot();
      await db.transaction("rw", db.events, db.kvState, db.barcodeDict, async () => {
        await db.events.clear();
        if (pendingRestore.events.length) await db.events.bulkAdd(pendingRestore.events);
        await db.kvState.put({ key: "user_prefs", value: pendingRestore.prefs, updatedAt: Date.now() });
        await db.barcodeDict.clear();
        if (pendingRestore.barcodeDict.length) await db.barcodeDict.bulkAdd(pendingRestore.barcodeDict);
      });
      setRollbackSnap(snap);
      showToast(`기록 ${pendingRestore.events.length}건을 복원했어요. 필요하면 바로 되돌릴 수 있어요.`);
      setPendingRestore(null);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "복원에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const undoRestore = async () => {
    setBusy(true);
    try {
      const res = await rollbackLastRestore();
      setRollbackSnap(null);
      showToast(res ? `복원 전 기록 ${res.restoredEvents}건으로 되돌렸어요.` : "되돌릴 스냅샷이 없어요.");
    } catch {
      showToast("복원 되돌리기에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const seed = async () => {
    setBusy(true);
    try {
      await recClient.load();
      await seedDemoData(await recClient.sampleForDemo());
      showToast("14일치 데모 데이터를 채웠어요.");
    } catch {
      showToast("데모 데이터를 채우지 못했어요.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    await resetAllData();
    setResetOpen(false);
    showToast("모든 데이터를 초기화했어요.");
  };

  return (
    <>
      {flags.encryptedBackup && (
      <div className="card">
        <h2 className="card-h">암호화 백업</h2>
        <p className="sub-text">기록·설정·바코드 사전을 AES-GCM으로 암호화해 파일로 보관해요. 암호는 저장되지 않으니 꼭 기억해 주세요.</p>
        <label className="tiny" htmlFor="backup-pw" style={{ fontWeight: 700 }}>백업 암호 (4자 이상)</label>
        <input
          id="backup-pw"
          className="input-box"
          type="password"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ marginBottom: 10 }}
        />
        <div className="row">
          <button type="button" className="btn pri sp" disabled={busy || password.length < 4} onClick={() => void exportBackup()}>
            백업 내보내기
          </button>
          <button type="button" className="btn sp" disabled={busy || password.length < 4} onClick={() => fileRef.current?.click()}>
            백업 가져오기
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".areum,text/plain"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void previewBackup(f);
          }}
        />
        <p className="tiny">가져오기 전에 바뀔 기록 건수를 먼저 보여 주고, 복원 뒤에도 한 번 되돌릴 수 있어요.</p>
        {pendingRestore && (
          <div className="caution-box" role="region" aria-label="복원 미리보기" style={{ marginTop: 10 }}>
            <b>복원 전 미리보기</b>
            <p className="tiny" style={{ margin: "4px 0" }}>
              현재 기록 {events.length}건 → 백업 기록 <b>{pendingRestore.events.length}건</b> · 바코드 사전 {pendingRestore.barcodeDict.length}건
              {pendingRestore.exportedAt ? ` · 백업일 ${new Date(pendingRestore.exportedAt).toLocaleDateString("ko-KR")}` : ""}
            </p>
            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn pri sp" disabled={busy} onClick={() => void confirmRestore()}>
                이 내용으로 복원하기
              </button>
              <button type="button" className="btn sp" disabled={busy} onClick={() => setPendingRestore(null)}>
                취소
              </button>
            </div>
          </div>
        )}
        {rollbackSnap && !pendingRestore && (
          <div className="row" style={{ marginTop: 10, alignItems: "center" }}>
            <span className="tiny sp" style={{ margin: 0 }}>
              복원 직전 기록({rollbackSnap.events.length}건)이 임시 보관되어 있어요.
            </span>
            <button type="button" className="btn sm" disabled={busy} onClick={() => void undoRestore()}>
              방금 복원 되돌리기
            </button>
          </div>
        )}
      </div>
      )}

      <div className="card">
        <h2 className="card-h">기능 켜고 끄기</h2>
        {(Object.keys(FLAG_LABELS) as Array<keyof FeatureFlags>).map((k) => {
          const label = FLAG_LABELS[k];
          if (!label) return null;
          return (
            <div key={k} className="row nowrap" style={{ minHeight: 44 }}>
              <span className="sp">{label}</span>
              <button
                type="button"
                className={`btn sm${flags[k] ? " pri" : ""}`}
                style={{ minHeight: 44, minWidth: 64 }}
                role="switch"
                aria-checked={flags[k]}
                aria-label={label}
                onClick={() => toggleFlag(k)}
              >
                {flags[k] ? "켜짐" : "꺼짐"}
              </button>
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2 className="card-h">데모 · 초기화</h2>
        <p className="sub-text">데모 데이터를 채우면 지금 기록이 지워지고 14일치 예시 기록으로 바뀌어요.</p>
        <div className="row">
          <button type="button" className="btn sp" disabled={busy} onClick={() => void seed()}>14일 데모 데이터 채우기</button>
          <button type="button" className="btn bad sp" onClick={() => setResetOpen(true)}>전체 초기화</button>
        </div>
      </div>

      <BottomSheet open={resetOpen} title="전체 초기화" onClose={() => setResetOpen(false)}>
        <p>기록, 설정, 사진, 바코드 사전이 모두 지워지고 되돌릴 수 없어요. 먼저 백업을 해 두는 걸 권해요. 정말 초기화할까요?</p>
        <div className="row">
          <button type="button" className="btn sp" onClick={() => setResetOpen(false)}>취소</button>
          <button type="button" className="btn bad sp" onClick={() => void reset()}>모두 지우기</button>
        </div>
      </BottomSheet>
    </>
  );
};

const RoomTab: React.FC = () => {
  const { publicRule } = useAppData();
  const seg = useAppStore((s) => s.roomSeg);
  const setSeg = useAppStore((s) => s.setRoomSeg);
  const steamOn = useAppStore((s) => s.flags.steamAchievements);
  const [dropoffBundle, setDropoffBundle] = useState<DropoffBundleJson | null>(null);

  useEffect(() => {
    void loadDropoffBundle().then((b) => {
      if (b) setDropoffBundle(b);
    });
  }, []);

  const spatial = useMemo(
    () => resolveRegionSpatialData(publicRule, dropoffBundle),
    [publicRule, dropoffBundle],
  );

  const visibleSegs = steamOn ? SEGS : SEGS.filter((s) => s.id !== "ach");
  const activeSeg = !steamOn && seg === "ach" ? "room" : seg;
  return (
    <div>
      <div className="seg-bar" role="tablist">
        {visibleSegs.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={activeSeg === s.id}
            className={`seg-btn${activeSeg === s.id ? " on" : ""}`}
            style={{ minHeight: 44 }}
            onClick={() => setSeg(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {activeSeg === "room" && <RoomSection spatial={spatial} />}
      {activeSeg === "map" && <NearbyDropoffMap spatial={spatial} />}
      {activeSeg === "ach" && <AchievementSection />}
    </div>
  );
};

export default RoomTab;
