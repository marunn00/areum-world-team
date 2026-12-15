import React from "react";
import type { FeatureModule, PrimaryTabId, TabId } from "@/core/featureRegistry";
import { homeModule } from "@/features/home";

// 4개 주 하단 탭(분리배출 · 배출 일정 · 내 마을 · 설정) + 2개 상세 모듈(입체 도감/퀴즈 · 상품 포장 3D)
// 홈 외 화면은 처음 진입할 때 lazy-load하여 초기 번들을 작게 유지한다.
const localModule: FeatureModule = {
  id: "local",
  name: "배출 일정",
  description: "지역 선택, 주간 배출표, 공식 규칙표·기준일, 배출 알림, 주변 수거함 찾기",
  flagKey: "regional3Layer",
  navItem: { id: "local", label: "배출 일정", icon: "calendar", order: 2, primary: true },
  Component: React.lazy(() => import("@/features/local")),
};

const roomModule: FeatureModule = {
  id: "room",
  name: "내 마을",
  description: "배출할수록 성장하는 3D 화사한 마을, 환경 보호 효과 시각화, 사진 도트 수집, 도전과제",
  navItem: { id: "room", label: "내 마을", icon: "village", order: 3, primary: true },
  Component: React.lazy(() => import("@/features/room")),
};

const settingsModule: FeatureModule = {
  id: "settings",
  name: "설정",
  description: "바로 맡기기 추천 설정, AI 친구 초간편 연결, 기능 토글, 암호화 백업",
  navItem: { id: "settings", label: "설정", icon: "settings", order: 4, primary: true },
  Component: React.lazy(() => import("@/features/settings")),
};

const recModule: FeatureModule = {
  id: "rec",
  name: "상품 포장 3D",
  description: "7대 포장 형태별 3D 실물 모형과 분리배출 요령, 대체 포장 비교",
  parentTab: "home",
  backLabel: "분리배출로 돌아가기",
  navItem: { id: "rec", label: "상품 포장 3D", icon: "rec", order: 10, primary: false },
  Component: React.lazy(() => import("@/features/rec")),
};

const learnModule: FeatureModule = {
  id: "learn",
  name: "입체 도감 · 퀴즈",
  description: "품목별 가이드·입체 도감, 분리배출 퀴즈·미니게임, 오답 전시관",
  parentTab: "room",
  backLabel: "내 마을로 돌아가기",
  navItem: { id: "learn", label: "입체 도감·퀴즈", icon: "log", order: 11, primary: false },
  Component: React.lazy(() => import("@/features/learn")),
};

export const FEATURE_MODULES: FeatureModule[] = [
  homeModule,
  localModule,
  roomModule,
  settingsModule,
  recModule,
  learnModule,
].sort((a, b) => (a.navItem?.order ?? 99) - (b.navItem?.order ?? 99));

export const PRIMARY_NAV_MODULES: FeatureModule[] = FEATURE_MODULES.filter(
  (m) => m.navItem && (m.navItem.primary ?? m.navItem.id === "home"),
);

export function getModuleByTab(tab: TabId): FeatureModule {
  return FEATURE_MODULES.find((m) => m.navItem?.id === tab) ?? homeModule;
}

export function resolvePrimaryTab(tab: TabId): PrimaryTabId {
  const mod = getModuleByTab(tab);
  if (mod.parentTab) return mod.parentTab;
  if (tab === "local" || tab === "room" || tab === "settings") return tab;
  return "home";
}
