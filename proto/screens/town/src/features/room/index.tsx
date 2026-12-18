import React, { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/core/featureRegistry";
import { ENABLE_LEGACY_EXTRAS } from "@/core/legacyExtras";
import { useAppData } from "@/core/useAppData";
import { useAwRecords, useAwRegion } from "@/core/useAwStorage";
import { ACHIEVEMENTS } from "@/domain/achievements";
import type { AwSummary } from "@/domain/awData";
import { computeGraduation, GRADUATE_AT } from "@/domain/graduation";
import { CATS } from "@/domain/kb";
import type { CategoryId } from "@/domain/schemas";
import { BIN_FRIENDS, BIN_OF, BinSprite, ItemSprite, type ItemSpriteKey } from "@/shared/pixel/sprites";
import { computeEcoImpact, computeVillageGrowth } from "@/domain/villageGrowth";
import {
  loadDropoffBundle,
  resolveRegionSpatialData,
  type DropoffBundleJson,
  type RegionSpatialData,
} from "@/domain/localDropoff";
import { lazy3D } from "@/shared/components/Lazy3D";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { VillageUnifiedStage } from "./VillageUnifiedStage";
import "./helpPanel.css";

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

const CATEGORY_ITEM_SPRITE: Partial<Record<CategoryId, ItemSpriteKey>> = {
  pet: "pet",
  can: "can",
  glass: "glass",
  carton: "milk",
  paper: "box",
  plastic: "delivery",
};

const CategoryIcon: React.FC<{ category: CategoryId }> = ({ category }) => {
  const sprite = CATEGORY_ITEM_SPRITE[category];
  const friend = BIN_FRIENDS.find((f) => f.k === (BIN_OF[category] ?? "general"));
  return (
    <span className="eco-cat-icon" aria-hidden="true">
      {sprite ? <ItemSprite name={sprite} /> : friend ? <BinSprite colors={friend.c} /> : null}
    </span>
  );
};

const catName = (c: string) => CATS[c as CategoryId]?.name ?? c;

const HelpPanel: React.FC<{ aw: AwSummary }> = ({ aw }) => {
  const [sheet, setSheet] = useState<"help" | "grad" | null>(null);
  const { progress, graduated } = computeGraduation(aw);
  return (
    <div className="card" aria-label="도감 및 도움말">
      <h2 className="card-h">도감 및 도움말</h2>
      <div className="room-guide-links">
        <a className="btn" href="../../guide/catalog.html">
          <span>품목별 가이드 · 입체 도감 (부품 분해·예외)</span>
          <span aria-hidden="true">▸</span>
        </a>
        <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setSheet("grad")}>
          <span>졸업식 · 마당 졸업 도우미 ({graduated.length}명)</span>
          <span aria-hidden="true">▸</span>
        </button>
        <button type="button" className="btn" aria-haspopup="dialog" onClick={() => setSheet("help")}>
          <span>이용 방법</span>
          <span aria-hidden="true">▸</span>
        </button>
      </div>
      <BottomSheet open={sheet === "help"} title="이용 방법" onClose={() => setSheet(null)}>
        <ol className="room-help">
          <li>홈에서 ‘배출 완료’를 눌러 분리배출을 기록해요.</li>
          <li>기록이 쌓일수록 마을이 자라요.</li>
          <li>새로 배출한 품목으로 도감이 채워져요.</li>
          <li>같은 종류를 {GRADUATE_AT}개 버리면 도우미가 졸업해 마당에서 쉬어요.</li>
        </ol>
      </BottomSheet>
      <BottomSheet open={sheet === "grad"} title="졸업식 · 마당 졸업 도우미" onClose={() => setSheet(null)}>
        <div className="room-help">
          <strong>같은 종류를 {GRADUATE_AT}개 버리면 졸업해요.</strong>
          <p>예: 투명 페트병을 {GRADUATE_AT}개 배출하면 페트 도우미가 졸업해요.</p>
          {progress.length === 0 ? (
            <p>홈에서 ‘배출 완료’를 누르면 여기서 종류별 기록을 볼 수 있어요.</p>
          ) : (
            <dl aria-label="종류별 졸업 진행도">
              {progress.map(({ category, count }) => (
                <div key={category}>
                  <dt>{CATS[category].name}</dt>
                  <dd>{Math.min(count, GRADUATE_AT)}/{GRADUATE_AT}</dd>
                </div>
              ))}
            </dl>
          )}
          <strong>마당에서 쉬는 졸업 도우미 ({graduated.length}명)</strong>
          <p>{graduated.length === 0
            ? "아직 졸업한 도우미가 없어요."
            : graduated.map(({ category }) => `${category === "pet" ? "페트" : CATS[category].short} 도우미`).join(", ")}</p>
        </div>
      </BottomSheet>
    </div>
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
              <div className="tiny">{a.reward}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const RoomSection: React.FC<{ aw: AwSummary }> = ({ aw }) => {
  const village = useMemo(() => computeVillageGrowth(aw.disposals), [aw.disposals]);
  const eco = useMemo(() => computeEcoImpact(aw.items.map((i) => i.cat), aw.disposals), [aw]);
  const maxCatCo2 = Math.max(1, ...eco.byCategory.map((b) => b.co2SavedG));

  return (
    <>
      <VillageUnifiedStage key={aw.isDemo ? "demo" : "real"} aw={aw} villageGrowth={village} />

      <div className="card" aria-label="환경 보호 효과 요약">
        <h2 className="card-h">
          <span>내가 만든 환경 보호 효과</span>
          <span className="pill ok">생태 회복 {eco.ecoRecoveryPct}%</span>
        </h2>
        <p className="sub-text" style={{ marginTop: 0 }}>
          홈에서 [배출 완료]를 누른 기록이 줄인 탄소·매립 쓰레기·전력을 한눈에 보여줘요.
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
                    <span className="sp eco-cat-label">
                      <CategoryIcon category={b.category} />
                      {catName(b.category)} ({b.count}건)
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
            아직 완료한 배출이 없어요. 홈에서 첫 품목을 <b>배출 완료</b>로 남기면 마을이 자라요.
          </div>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <a className="btn pri sp" href="../../home/">
            분리배출하고 마을 키우기 →
          </a>
        </div>
        <p className="tiny" style={{ marginTop: 8, marginBottom: 0 }}>{eco.sourceNote}</p>
      </div>

      <HelpPanel aw={aw} />
    </>
  );
};

const RoomTab: React.FC = () => {
  const seg = useAppStore((s) => s.roomSeg);
  const setSeg = useAppStore((s) => s.setRoomSeg);
  const aw = useAwRecords();
  const region = useAwRegion();
  const [dropoffBundle, setDropoffBundle] = useState<DropoffBundleJson | null>(null);

  useEffect(() => {
    void loadDropoffBundle().then((b) => {
      if (b) setDropoffBundle(b);
    });
  }, []);

  const spatial = useMemo<RegionSpatialData>(
    () => resolveRegionSpatialData({ id: region.ruleId, sido: region.sido, sigungu: region.sigungu }, dropoffBundle),
    [region, dropoffBundle],
  );

  const visibleSegs = ENABLE_LEGACY_EXTRAS ? SEGS : SEGS.filter((s) => s.id !== "ach");
  const activeSeg = !ENABLE_LEGACY_EXTRAS && seg === "ach" ? "room" : seg;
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
      {activeSeg === "room" && <RoomSection aw={aw} />}
      {activeSeg === "map" && <NearbyDropoffMap spatial={spatial} regionDemo={region.isDemo} />}
      {ENABLE_LEGACY_EXTRAS && activeSeg === "ach" && <AchievementSection />}
    </div>
  );
};

export default RoomTab;
