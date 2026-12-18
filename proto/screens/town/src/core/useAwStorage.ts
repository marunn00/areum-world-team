import { useMemo, useSyncExternalStore } from "react";
import {
  AW_RECORDS_KEY,
  AW_REGION_KEY,
  parseRecords,
  parseRegion,
  summarizeRecords,
  type AwRegion,
  type AwSummary,
} from "@/domain/awData";

// aw.records · aw.region은 홈·설정이 쓰는 값이다. 여기서는 읽기만 한다.
function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

const readRaw = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const readRecordsRaw = () => readRaw(AW_RECORDS_KEY);
const readRegionRaw = () => readRaw(AW_REGION_KEY);
const serverSnapshot = () => null;

export function useAwRecords(): AwSummary {
  const raw = useSyncExternalStore(subscribe, readRecordsRaw, serverSnapshot);
  return useMemo(() => summarizeRecords(parseRecords(raw)), [raw]);
}

export function useAwRegion(): AwRegion {
  const raw = useSyncExternalStore(subscribe, readRegionRaw, serverSnapshot);
  return useMemo(() => parseRegion(raw), [raw]);
}
