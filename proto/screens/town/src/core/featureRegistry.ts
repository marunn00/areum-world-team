import type React from "react";
import { create } from "zustand";
import type { CategoryId } from "@/domain/schemas";

export interface PendingVillageSpawn {
  id: string;
  item: string;
  category: CategoryId;
  charmName: string;
  charmArt: string;
  createdAt: number;
}

export type PrimaryTabId = "home" | "local" | "room" | "settings";
export type TabId = PrimaryTabId | "learn" | "rec";

export interface FeatureFlags {
  unboxingMode: boolean;
  piiAutoBlur: boolean;
  scaffolding4Stage: boolean;
  steamAchievements: boolean;
  regional3Layer: boolean;
  encryptedBackup: boolean;
}

export interface FeatureModule {
  id: string;
  name: string;
  description: string;
  flagKey?: keyof FeatureFlags;
  /** Primary bottom-bar tab; detail routes omit primaryNav or link to parentTab */
  parentTab?: PrimaryTabId;
  backLabel?: string;
  navItem?: {
    id: TabId;
    label: string;
    icon: "scan" | "calendar" | "village" | "settings" | "log" | "rec" | "stats" | "game";
    order: number;
    primary?: boolean;
  };
  Component?: React.ComponentType;
}

interface AppUIState {
  activeTab: TabId;
  roomSeg: "room" | "map" | "ach";
  learnSeg: "book" | "scans" | "quiz" | "mistakes" | "stats";
  recSeg: "rank" | "rate" | "nutri";
  toast: string | null;
  offline: boolean;
  flags: FeatureFlags;
  pendingScanId: string | null;
  quickSetupOpen: boolean;
  pendingVillageSpawn: PendingVillageSpawn | null;
  setTab: (tab: TabId) => void;
  setRoomSeg: (seg: AppUIState["roomSeg"]) => void;
  setLearnSeg: (seg: AppUIState["learnSeg"]) => void;
  setRecSeg: (seg: AppUIState["recSeg"]) => void;
  showToast: (msg: string) => void;
  setOffline: (v: boolean) => void;
  toggleFlag: (key: keyof FeatureFlags) => void;
  setPendingScanId: (id: string | null) => void;
  setQuickSetupOpen: (open: boolean) => void;
  setPendingVillageSpawn: (spawn: PendingVillageSpawn | null) => void;
}

let toastTimer: number | undefined;

export const useAppStore = create<AppUIState>((set) => ({
  activeTab: "home",
  roomSeg: "room",
  learnSeg: "book",
  recSeg: "rank",
  toast: null,
  offline: typeof navigator !== "undefined" ? !navigator.onLine : false,
  flags: {
    unboxingMode: false,
    piiAutoBlur: true,
    scaffolding4Stage: true,
    steamAchievements: true,
    regional3Layer: true,
    encryptedBackup: true,
  },
  pendingScanId: null,
  quickSetupOpen: false,
  pendingVillageSpawn: null,
  // 이 시제품에는 내 마을 화면만 있다. 다른 탭으로 가는 버튼은 막힌 이유를 알려 준다.
  setTab: (tab) => {
    if (tab === "room") {
      set({ activeTab: tab });
      return;
    }
    const names: Partial<Record<TabId, string>> = { home: "홈", local: "배출 일정", learn: "가이드", rec: "추천", settings: "설정" };
    useAppStore.getState().showToast(`${names[tab] ?? "다른"} 화면은 통합 앱에서 열려요. 이 시제품은 우리 동네만 담았어요.`);
  },
  setRoomSeg: (roomSeg) => set({ roomSeg }),
  setLearnSeg: (learnSeg) => set({ learnSeg }),
  setRecSeg: (recSeg) => set({ recSeg }),
  showToast: (msg) => {
    set({ toast: msg });
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2800);
  },
  setOffline: (v) => set({ offline: v }),
  toggleFlag: (key) => set((s) => ({ flags: { ...s.flags, [key]: !s.flags[key] } })),
  setPendingScanId: (id) => set({ pendingScanId: id }),
  setQuickSetupOpen: (quickSetupOpen) => set({ quickSetupOpen }),
  setPendingVillageSpawn: (pendingVillageSpawn) => set({ pendingVillageSpawn }),
}));
