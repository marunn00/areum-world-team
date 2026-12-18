export type LocateSource = "gps" | "network" | "ip" | "manual";

export type LocationPermission = PermissionState | "unknown";
export type LocationPrompt = "none" | "ask" | "denied-help";

export function locationPromptState({ isPhone, permission }: {
  isPhone: boolean; permission: LocationPermission;
}): LocationPrompt {
  if (!isPhone || permission === "granted") return "none";
  return permission === "denied" ? "denied-help" : "ask";
}

const LATER_KEY = "areum.location.later";
export function createLocationFlow() {
  let later = false;
  try { later = sessionStorage.getItem(LATER_KEY) === "1"; } catch { /* private mode */ }
  let dialog: LocationPrompt = "none";
  return {
    start(prompt: LocationPrompt, measure: () => void) {
      dialog = later && prompt === "ask" ? "none" : prompt;
      if (dialog === "none") measure();
      return dialog;
    },
    choose(action: "measure" | "manual" | "later" | "close", measure: () => void, manual: () => void) {
      if (dialog === "none") return;
      dialog = "none";
      if (action === "measure") measure();
      if (action === "manual") manual();
      if (action === "later") {
        later = true;
        try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* private mode */ }
      }
    },
  };
}

// Street-level precision is sufficient to distinguish nearby corners.
export const TARGET_ACCURACY_METERS = 20;
// Allow successive high-accuracy updates while reserving time for fallback.
export const GPS_HIGH_TIMEOUT_MS = 14_000;
/** One network retry after timeout or an unavailable signal. */
export const GPS_LOW_TIMEOUT_MS = 3_000;
export const GPS_LOW_MAXIMUM_AGE_MS = 0;
export const LOCATE_CHAIN_BUDGET_MS = 20_000;
export const IP_LOOKUP_TIMEOUT_MS = LOCATE_CHAIN_BUDGET_MS - GPS_HIGH_TIMEOUT_MS - GPS_LOW_TIMEOUT_MS;
// Beyond a city block nearest-bin ordering can be especially misleading.
export const COARSE_ACCURACY_METERS = 100;
export const IP_ASSUMED_ACCURACY_METERS = 20_000;

/**
 * Free HTTPS IP lookup with browser CORS and no API key.
 * The request sends no coordinates; the provider sees only the connection IP.
 * Replace this URL to swap the provider.
 */
export const IP_GEO_ENDPOINT = "https://get.geojs.io/v1/ip/geo.json";

export const IP_LOOKUP_NOTICE = "대략 위치를 찾으려고 외부 서비스에 접속해요";
export const MSG_INSECURE = "https 주소로 열어야 위치를 쓸 수 있어요";
export const MSG_MAC_DENIED =
  "위치 권한이 거부됐어요. 시스템 설정 > 개인정보 보호 및 보안 > 위치 서비스에서 브라우저 허용해 주세요.";
export const MSG_BRAVE = "위치 서비스가 꺼져 있으면 실패할 수 있으니 역 검색을 사용해 주세요.";
export const MSG_DENIED = "위치 권한이 거부됐어요. 브라우저 주소창의 위치 권한을 허용하거나 역 검색을 써 주세요.";
export const MSG_UNAVAILABLE = "현재 기기에서 위치 신호를 잡지 못했어요. 역 검색으로 장소를 골라 주세요.";
export const MSG_TIMEOUT = "위치 확인 시간이 초과됐어요. 다시 시도하거나 역 검색을 써 주세요.";
export const MSG_UNSUPPORTED = "이 브라우저에서는 위치 확인을 지원하지 않아요. 역 검색을 써 주세요.";
export const MSG_IP_FAILED = "대략 위치도 찾지 못했어요. 역 검색을 써 주세요.";
export const MSG_CANCELLED = "위치 확인을 취소했어요.";

const IP_NOTICE_KEY = "areum.ip_locate_notice.v1";

export interface LocateEnv {
  brave: boolean;
  macDesktop: boolean;
  insecureContext: boolean;
  hasGeolocation: boolean;
}

export interface LocateGeo {
  watchPosition?: Geolocation["watchPosition"];
  clearWatch?: Geolocation["clearWatch"];
  getCurrentPosition: (
    success: PositionCallback,
    error?: PositionErrorCallback | null,
    options?: PositionOptions,
  ) => void;
}

export interface LocateFix {
  ok: true;
  lat: number;
  lon: number;
  accuracyMeters: number;
  source: Exclude<LocateSource, "manual">;
  placeLabel?: string;
  notice?: string;
  hint?: string;
}

export interface LocateFailure {
  ok: false;
  message: string;
  aborted?: boolean;
}

export type LocateResult = LocateFix | LocateFailure;

export interface LocateDeps {
  onRefining?: (fix: LocateFix) => void;
  geolocation?: LocateGeo | null;
  fetchImpl?: typeof fetch;
  env?: Partial<LocateEnv>;
  signal?: AbortSignal;
  /** Skip the IP lookup when the user already picked a place. */
  skipIp?: boolean;
  ipNoticeSeen?: boolean;
  markIpNoticeSeen?: () => void;
  onNotice?: (text: string) => void;
}

export function locateFailureMessage(code: number | undefined, env: LocateEnv): string {
  if (env.insecureContext) return MSG_INSECURE;
  if (!env.hasGeolocation) return MSG_UNSUPPORTED;
  if (code === 1 && env.macDesktop) return MSG_MAC_DENIED;
  if (env.brave && (code === 1 || code === 2)) return MSG_BRAVE;
  if (code === 1) return MSG_DENIED;
  if (code === 2) return MSG_UNAVAILABLE;
  if (code === 3) return MSG_TIMEOUT;
  return MSG_UNAVAILABLE;
}

export function isCoarseFix(accuracyMeters: number | undefined, source: LocateSource | undefined): boolean {
  if (source === "manual") return false;
  if (source === "ip") return true;
  return typeof accuracyMeters === "number" && accuracyMeters > COARSE_ACCURACY_METERS;
}

export function formatLocateAccuracy(source: LocateSource, accuracyMeters?: number): string {
  if (source === "manual") return "직접 선택";
  const meters =
    typeof accuracyMeters === "number" && Number.isFinite(accuracyMeters) ? Math.round(accuracyMeters) : null;
  const rough = meters == null || isCoarseFix(meters, source);
  const label = source === "ip" ? "IP 추정" : source === "gps" ? "기기 고정밀 요청(GPS 등)" : "네트워크 요청";
  const accuracy = meters == null ? "정확도 미상" : `정확도 약 ${meters} m`;
  return `${label} · ${accuracy}${rough ? " — 정확한 위치가 아니에요" : ""}`;
}

export function formatLocationLabel(
  label: string,
  source?: LocateSource,
  accuracyMeters?: number,
  fallback?: string,
): string {
  if (source) return `${label} · ${formatLocateAccuracy(source, accuracyMeters)}`;
  if (fallback && fallback !== label) return `${label} · ${fallback}`;
  return label;
}

export function formatNearbyDistance(meters: number, coarse: boolean): string {
  const body = meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(1)}km`;
  return coarse ? `대략 ${body}` : body;
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function ipAccuracyMeters(raw: unknown): number {
  const n = asNumber(raw);
  if (n == null || n <= 0) return IP_ASSUMED_ACCURACY_METERS;
  return Math.round(n * 1000);
}

function detectEnv(geo: LocateGeo | null): LocateEnv {
  const nav = typeof navigator === "undefined" ? undefined : navigator;
  const ua = nav?.userAgent ?? "";
  const platform = nav?.platform ?? "";
  return {
    brave: Boolean(nav && "brave" in nav),
    macDesktop: /Mac/i.test(platform) && !/Mobile|iPhone|iPad|Android/i.test(ua),
    insecureContext: typeof window !== "undefined" && window.isSecureContext === false,
    hasGeolocation: geo != null,
  };
}

function resolveGeo(deps: LocateDeps): LocateGeo | null {
  if (deps.geolocation !== undefined) return deps.geolocation;
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return navigator.geolocation;
}

function codeOf(e: unknown): number | undefined {
  if (typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "number") {
    return (e as { code: number }).code;
  }
  return undefined;
}

function isAbortError(e: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (typeof e === "object" && e !== null && (e as { aborted?: boolean }).aborted === true) return true;
  return e instanceof Error && e.name === "AbortError";
}

function readNoticeSeen(): boolean {
  try {
    return globalThis.sessionStorage?.getItem(IP_NOTICE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeNoticeSeen(): void {
  try {
    globalThis.sessionStorage?.setItem(IP_NOTICE_KEY, "1");
  } catch {
    // private mode or no storage
  }
}

function readPosition(
  geo: LocateGeo,
  options: PositionOptions,
  timeoutMs: number,
  signal: AbortSignal,
  onRefining?: LocateDeps["onRefining"],
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject({ aborted: true });
      return;
    }
    let settled = false;
    let watch: number | undefined;
    let best: GeolocationPosition | undefined;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      if (watch !== undefined) geo.clearWatch?.(watch);
      fn();
    };
    const deadline = () => finish(() => best ? resolve(best) : reject({ code: 3 }));
    const timer = setTimeout(deadline, timeoutMs);
    const onAbort = () => finish(() => reject({ aborted: true }));
    signal.addEventListener("abort", onAbort);
    try {
      const refining = options.enableHighAccuracy && geo.watchPosition && geo.clearWatch;
      const accept = (pos: GeolocationPosition) => {
        if (settled) return;
        const { latitude, longitude, accuracy } = pos.coords;
        if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && Number.isFinite(accuracy) && accuracy > 0)) return;
        if (best && accuracy >= best.coords.accuracy) return;
        best = pos;
        if (!refining || accuracy <= TARGET_ACCURACY_METERS) deadline();
        else onRefining?.(fixFromPosition(pos, "gps"));
      };
      const fail = (err: GeolocationPositionError) => {
        if (refining && (err.code === 2 || err.code === 3)) return;
        finish(() => reject(err));
      };
      if (refining && geo.watchPosition) {
        watch = geo.watchPosition(accept, fail, options);
        if (settled) geo.clearWatch?.(watch);
      } else geo.getCurrentPosition(accept, fail, options);
    } catch (err) {
      finish(() => reject(err));
    }
  });
}

function fixFromPosition(pos: GeolocationPosition, source: "gps" | "network"): LocateFix {
  return {
    ok: true,
    lat: pos.coords.latitude,
    lon: pos.coords.longitude,
    accuracyMeters: Math.ceil(pos.coords.accuracy),
    source,
  };
}

function parseIp(data: unknown): Pick<LocateFix, "lat" | "lon" | "accuracyMeters" | "placeLabel"> | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  if (row.success === false) return null;
  const lat = asNumber(row.latitude ?? row.lat);
  const lon = asNumber(row.longitude ?? row.lon ?? row.lng);
  if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const bits = [row.region, row.city].filter((v): v is string => typeof v === "string" && /[가-힣]/.test(v));
  const placeLabel = bits.filter((v, i) => bits.indexOf(v) === i).join(" ") || undefined;
  return { lat, lon, accuracyMeters: ipAccuracyMeters(row.accuracy), placeLabel };
}

async function fetchIp(fetchImpl: typeof fetch, signal: AbortSignal, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  if (signal.aborted) ctrl.abort();
  else signal.addEventListener("abort", onAbort);
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(IP_GEO_ENDPOINT, {
      method: "GET",
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}

function cancelled(budgetHit: boolean, outer: AbortSignal | undefined): LocateFailure {
  if (outer?.aborted) return { ok: false, aborted: true, message: MSG_CANCELLED };
  if (budgetHit) return { ok: false, message: MSG_TIMEOUT };
  return { ok: false, aborted: true, message: MSG_CANCELLED };
}

export async function locateUser(deps: LocateDeps = {}): Promise<LocateResult> {
  const geo = resolveGeo(deps);
  const env: LocateEnv = { ...detectEnv(geo), ...deps.env };
  const fetchImpl = deps.fetchImpl ?? fetch;
  const outer = deps.signal;
  const inner = new AbortController();
  const onOuterAbort = () => inner.abort();
  outer?.addEventListener("abort", onOuterAbort);
  let budgetHit = false;
  const budget = setTimeout(() => {
    budgetHit = true;
    inner.abort();
  }, LOCATE_CHAIN_BUDGET_MS);

  try {
    if (outer?.aborted) return cancelled(false, outer);

    let hint: string | undefined;
    let receivedFix = false;
    const canGps = Boolean(geo) && env.hasGeolocation && !env.insecureContext;
    if (!canGps) {
      hint = locateFailureMessage(undefined, { ...env, hasGeolocation: Boolean(geo) && env.hasGeolocation });
    } else {
      try {
        const high = await readPosition(
          geo as LocateGeo,
          { enableHighAccuracy: true, timeout: GPS_HIGH_TIMEOUT_MS, maximumAge: 0 },
          GPS_HIGH_TIMEOUT_MS,
          inner.signal,
          fix => {
            receivedFix = true;
            deps.onRefining?.(fix);
          },
        );
        return fixFromPosition(high, "gps");
      } catch (err) {
        if (isAbortError(err, inner.signal)) return cancelled(budgetHit, outer);
        const code = codeOf(err);
        hint = locateFailureMessage(code, env);
        if (receivedFix) return { ok: false, message: hint };
        if (code === 2 || code === 3) {
          try {
            const low = await readPosition(
              geo as LocateGeo,
              {
                enableHighAccuracy: false,
                timeout: GPS_LOW_TIMEOUT_MS,
                maximumAge: GPS_LOW_MAXIMUM_AGE_MS,
              },
              GPS_LOW_TIMEOUT_MS,
              inner.signal,
            );
            return fixFromPosition(low, "network");
          } catch (err2) {
            if (isAbortError(err2, inner.signal)) return cancelled(budgetHit, outer);
            hint = locateFailureMessage(codeOf(err2), env);
          }
        }
      }
    }

    if (deps.skipIp) return { ok: false, message: hint ?? locateFailureMessage(undefined, env) };
    if (inner.signal.aborted) return cancelled(budgetHit, outer);

    const seen = deps.ipNoticeSeen ?? readNoticeSeen();
    let notice: string | undefined;
    if (!seen) {
      notice = IP_LOOKUP_NOTICE;
      deps.onNotice?.(IP_LOOKUP_NOTICE);
      if (deps.markIpNoticeSeen) deps.markIpNoticeSeen();
      else writeNoticeSeen();
    }

    let payload: unknown;
    try {
      payload = await fetchIp(fetchImpl, inner.signal, IP_LOOKUP_TIMEOUT_MS);
    } catch (err) {
      if (isAbortError(err, inner.signal)) return cancelled(budgetHit, outer);
      return { ok: false, message: hint ?? MSG_IP_FAILED };
    }
    const parsed = parseIp(payload);
    if (!parsed) return { ok: false, message: hint ?? MSG_IP_FAILED };
    return { ok: true, source: "ip", notice, hint, ...parsed };
  } finally {
    clearTimeout(budget);
    outer?.removeEventListener("abort", onOuterAbort);
  }
}
