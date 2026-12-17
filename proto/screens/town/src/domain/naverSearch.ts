import { getBackendApiBase } from "./googleCalendar";
import type { DropoffKind, DropoffPoint } from "./localDropoff";

export const NAVER_RECYCLE_SEARCH_TERM = "분리수거 회수 거점";

const NAVER_CACHE_KEY = "areum_naver_dropoffs_v1";
const NAVER_CACHE_TTL_MS = 15 * 60 * 1000;

export interface NaverSearchResult {
  status: "ok" | "unconfigured" | "unavailable";
  query: string;
  items: DropoffPoint[];
  message?: string;
}

interface NaverApiItem {
  id: string;
  name: string;
  kind: DropoffKind;
  category?: string;
  address?: string;
  telephone?: string;
  link?: string;
  lat: number;
  lon: number;
  source?: string;
}

export function buildNaverDropoffQuery(_placeLabel?: string | null): string {
  return NAVER_RECYCLE_SEARCH_TERM;
}

export function buildNaverMapSearchUrl(opts: {
  query?: string;
  lat?: number;
  lon?: number;
  zoom?: number;
}): string {
  const q = encodeURIComponent(opts.query?.trim() || NAVER_RECYCLE_SEARCH_TERM);
  if (typeof opts.lat === "number" && typeof opts.lon === "number" && Number.isFinite(opts.lat) && Number.isFinite(opts.lon)) {
    const z = opts.zoom ?? 15;
    return `https://map.naver.com/p/search/${q}?c=${opts.lon.toFixed(5)},${opts.lat.toFixed(5)},${z},0,0,0,dh`;
  }
  return `https://map.naver.com/p/search/${q}`;
}

function loadCached(query: string): DropoffPoint[] | null {
  try {
    const raw = window.localStorage.getItem(NAVER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { query: string; ts: number; items: DropoffPoint[] };
    if (parsed.query !== query || Date.now() - parsed.ts > NAVER_CACHE_TTL_MS) return null;
    return Array.isArray(parsed.items) ? parsed.items : null;
  } catch {
    return null;
  }
}

function saveCached(query: string, items: DropoffPoint[]): void {
  try {
    window.localStorage.setItem(NAVER_CACHE_KEY, JSON.stringify({ query, ts: Date.now(), items }));
  } catch {
    // ignore storage limits
  }
}

function resolveApiBases(): string[] {
  const bases: string[] = [];
  const configured = getBackendApiBase();
  if (configured) bases.push(configured);
  if (typeof window !== "undefined" && /^https?:$/i.test(window.location.protocol)) {
    const origin = window.location.origin.replace(/\/+$/, "");
    if (!bases.includes(origin)) bases.push(origin);
  }
  return bases;
}

const healthCapabilityCache = new Map<string, boolean>();

async function isNaverSearchEnabledOn(base: string): Promise<boolean | null> {
  if (healthCapabilityCache.has(base)) {
    return healthCapabilityCache.get(base) ?? null;
  }
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const j = (await res.json().catch(() => null)) as {
      ok?: boolean;
      features?: { naverSearch?: boolean };
    } | null;
    if (j?.ok && typeof j.features?.naverSearch === "boolean") {
      healthCapabilityCache.set(base, j.features.naverSearch);
      return j.features.naverSearch;
    }
    return null;
  } catch {
    window.clearTimeout(timer);
    return null;
  }
}

export async function fetchNaverDropoffs(
  placeLabel: string,
  centerLat: number,
  centerLon: number,
): Promise<NaverSearchResult> {
  const query = buildNaverDropoffQuery(placeLabel);
  const cacheKey = `${query}@${centerLat.toFixed(3)},${centerLon.toFixed(3)}`;
  const cached = loadCached(cacheKey);
  if (cached && cached.length > 0) {
    return { status: "ok", query, items: cached };
  }

  const bases = resolveApiBases();
  let sawUnconfigured = false;
  let unconfiguredMsg = "";

  for (const base of bases) {
    const enabled = await isNaverSearchEnabledOn(base);
    if (enabled === false) {
      sawUnconfigured = true;
      unconfiguredMsg =
        "서버 환경변수(NAVER_CLIENT_ID, NAVER_CLIENT_SECRET)를 등록하면 네이버 실시간 검색이 활성화됩니다.";
      continue;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 7000);
    try {
      const url = `${base}/api/naver-search?query=${encodeURIComponent(query)}&display=5&lat=${centerLat.toFixed(5)}&lon=${centerLon.toFixed(5)}`;
      const res = await fetch(url, { signal: ctrl.signal });
      window.clearTimeout(timer);

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        items?: NaverApiItem[];
        error?: { code?: string; message?: string };
      } | null;

      if (res.ok && json?.ok && Array.isArray(json.items)) {
        const mapped: DropoffPoint[] = json.items.map((el) => ({
          id: el.id,
          name: el.name,
          kind: el.kind,
          address: el.address || `${placeLabel} 인근`,
          hours: el.telephone ? `문의 ${el.telephone}` : "네이버 지도에서 운영시간 확인",
          rewardText: el.category || NAVER_RECYCLE_SEARCH_TERM,
          walkMin: 5,
          dx: 0,
          dz: 0,
          lat: el.lat,
          lon: el.lon,
          source: "naver",
        }));
        if (mapped.length > 0) saveCached(cacheKey, mapped);
        return { status: "ok", query, items: mapped };
      }

      if (json?.configured === false || json?.error?.code === "NAVER_API_NOT_CONFIGURED") {
        sawUnconfigured = true;
        unconfiguredMsg = json.error?.message || "";
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  if (sawUnconfigured) {
    return {
      status: "unconfigured",
      query,
      items: [],
      message: unconfiguredMsg,
    };
  }
  return { status: "unavailable", query, items: [] };
}
