import type { AwSummary } from "./awData";

// 같은 종류 5개 내외
export const GRADUATE_AT = 5;

export function computeGraduation({ categoryCounts, isDemo }: AwSummary) {
  const progress = isDemo ? [] : Array.from(categoryCounts, ([category, count]) => ({ category, count }));
  const graduated = progress.filter(({ count }) => count >= GRADUATE_AT);
  return { progress, graduated };
}
