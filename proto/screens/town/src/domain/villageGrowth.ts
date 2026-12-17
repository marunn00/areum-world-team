import type { CategoryId, DomainEvent } from "./schemas";

export interface VillageGrowthState {
  completedDisposals: number;
  stage: 1 | 2 | 3 | 4 | 5;
  stageLabel: string;
  trees: number;
  flowers: number;
  nextMilestone: number | null;
  remainingForNext: number;
  headline: string;
}

export interface EcoImpactBreakdown {
  category: CategoryId;
  count: number;
  co2SavedG: number;
  landfillSavedG: number;
}

export interface EcoImpactSummary {
  completedDisposals: number;
  co2SavedKg: number;
  landfillSavedG: number;
  energySavedWh: number;
  phoneChargesEq: number;
  pineTreeDaysEq: number;
  ecoRecoveryPct: number;
  byCategory: EcoImpactBreakdown[];
  sourceNote: string;
}

/**
 * Deterministic per-item recycling impact factors (estimated averages per household item).
 * Source reference: 환경부·한국환경공단 자원순환 온실가스 감축 계수 기반 1개 품목 평균 추정치.
 */
const ECO_FACTORS: Record<CategoryId, { co2G: number; weightG: number; wh: number }> = {
  pet: { co2G: 82, weightG: 28, wh: 145 },
  plastic: { co2G: 65, weightG: 32, wh: 110 },
  vinyl: { co2G: 34, weightG: 12, wh: 58 },
  paper: { co2G: 115, weightG: 140, wh: 180 },
  carton: { co2G: 72, weightG: 34, wh: 125 },
  can: { co2G: 195, weightG: 18, wh: 320 },
  glass: { co2G: 110, weightG: 220, wh: 165 },
  styro: { co2G: 54, weightG: 25, wh: 90 },
  food: { co2G: 48, weightG: 150, wh: 40 },
  special: { co2G: 140, weightG: 45, wh: 95 },
  bulky: { co2G: 320, weightG: 800, wh: 260 },
  general: { co2G: 12, weightG: 0, wh: 15 },
};

const STAGE_THRESHOLDS: ReadonlyArray<{
  min: number;
  stage: 1 | 2 | 3 | 4 | 5;
  trees: number;
  flowers: number;
  headline: string;
}> = [
  { min: 0, stage: 1, trees: 1, flowers: 0, headline: "첫 배출을 마치면 마을에 새싹이 돋아요" },
  { min: 1, stage: 2, trees: 2, flowers: 1, headline: "마을에 꽃이 한 송이 피었어요" },
  { min: 5, stage: 3, trees: 3, flowers: 2, headline: "마을 숲이 한층 푸르러졌어요" },
  { min: 15, stage: 4, trees: 4, flowers: 4, headline: "동네 길목마다 꽃밭이 이어졌어요" },
  { min: 30, stage: 5, trees: 5, flowers: 6, headline: "아름다운 초록 마을이 완성됐어요" },
];

/**
 * Computes village growth strictly from completed disposals (`LABEL_CONFIRMED`).
 * Scanning or searching alone (`SCAN_RECORDED`) never advances the village.
 */
export function computeVillageGrowth(events: readonly DomainEvent[]): VillageGrowthState {
  const confirmedScans = new Set<string>();
  for (const ev of events) {
    if (ev.type === "LABEL_CONFIRMED") {
      confirmedScans.add(ev.payload.scanId);
    }
  }
  const completedDisposals = confirmedScans.size;

  let current = STAGE_THRESHOLDS[0];
  let next: (typeof STAGE_THRESHOLDS)[number] | null = STAGE_THRESHOLDS[1];
  for (let i = 0; i < STAGE_THRESHOLDS.length; i++) {
    if (completedDisposals >= STAGE_THRESHOLDS[i].min) {
      current = STAGE_THRESHOLDS[i];
      next = STAGE_THRESHOLDS[i + 1] ?? null;
    }
  }

  return {
    completedDisposals,
    stage: current.stage,
    stageLabel: `성장 ${current.stage}단계`,
    trees: current.trees,
    flowers: current.flowers,
    nextMilestone: next ? next.min : null,
    remainingForNext: next ? Math.max(0, next.min - completedDisposals) : 0,
    headline: current.headline,
  };
}

/**
 * Computes deterministic environmental protection impact from confirmed disposals.
 * Deduplicates by scanId (latest confirmed category wins) so repeated clicks never double-count.
 */
export function computeEcoImpact(events: readonly DomainEvent[]): EcoImpactSummary {
  const confirmedByScan = new Map<string, CategoryId>();
  for (const ev of events) {
    if (ev.type === "LABEL_CONFIRMED") {
      confirmedByScan.set(ev.payload.scanId, ev.payload.category);
    }
  }

  const counts = new Map<CategoryId, { count: number; co2G: number; landfillG: number }>();
  let totalCo2G = 0;
  let totalLandfillG = 0;
  let totalWh = 0;

  for (const cat of confirmedByScan.values()) {
    const f = ECO_FACTORS[cat] ?? ECO_FACTORS.general;
    totalCo2G += f.co2G;
    totalLandfillG += f.weightG;
    totalWh += f.wh;
    const prev = counts.get(cat) ?? { count: 0, co2G: 0, landfillG: 0 };
    counts.set(cat, {
      count: prev.count + 1,
      co2G: prev.co2G + f.co2G,
      landfillG: prev.landfillG + f.weightG,
    });
  }

  const byCategory: EcoImpactBreakdown[] = Array.from(counts.entries())
    .map(([category, v]) => ({
      category,
      count: v.count,
      co2SavedG: v.co2G,
      landfillSavedG: v.landfillG,
    }))
    .sort((a, b) => b.co2SavedG - a.co2SavedG);

  const completedDisposals = confirmedByScan.size;
  const co2SavedKg = Math.round((totalCo2G / 1000) * 100) / 100;
  // 30년생 소나무 1그루 연간 CO2 흡수량 약 6.6kg -> 일일 약 18.08g 환산
  const pineTreeDaysEq = Math.round(totalCo2G / 18.08);
  // 스마트폰 1회 완충 약 15Wh 기준
  const phoneChargesEq = Math.round((totalWh / 15) * 10) / 10;
  const ecoRecoveryPct = Math.min(100, Math.round((completedDisposals / 30) * 100));

  return {
    completedDisposals,
    co2SavedKg,
    landfillSavedG: totalLandfillG,
    energySavedWh: totalWh,
    phoneChargesEq,
    pineTreeDaysEq,
    ecoRecoveryPct,
    byCategory,
    sourceNote: "환경부·한국환경공단 재활용 감축 계수 기반 품목별 평균 추정치(배출 완료 기록만 반영)",
  };
}
