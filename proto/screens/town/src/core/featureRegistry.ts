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

interface AppUIState {
  roomSeg: "room" | "map" | "ach";
  toast: string | null;
  offline: boolean;
  pendingScanId: string | null;
  quickSetupOpen: boolean;
  pendingVillageSpawn: PendingVillageSpawn | null;
  setRoomSeg: (seg: AppUIState["roomSeg"]) => void;
  showToast: (msg: string) => void;
  setOffline: (v: boolean) => void;
  setPendingScanId: (id: string | null) => void;
  setQuickSetupOpen: (open: boolean) => void;
  setPendingVillageSpawn: (spawn: PendingVillageSpawn | null) => void;
}

let toastTimer: number | undefined;

export const useAppStore = create<AppUIState>((set) => ({
  roomSeg: "room",
  toast: null,
  offline: typeof navigator !== "undefined" ? !navigator.onLine : false,
  pendingScanId: null,
  quickSetupOpen: false,
  pendingVillageSpawn: null,
  setRoomSeg: (roomSeg) => set({ roomSeg }),
  showToast: (msg) => {
    set({ toast: msg });
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2800);
  },
  setOffline: (v) => set({ offline: v }),
  setPendingScanId: (id) => set({ pendingScanId: id }),
  setQuickSetupOpen: (quickSetupOpen) => set({ quickSetupOpen }),
  setPendingVillageSpawn: (pendingVillageSpawn) => set({ pendingVillageSpawn }),
}));
