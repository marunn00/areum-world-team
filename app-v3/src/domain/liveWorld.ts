import { create } from "zustand";
import { formatLocateAccuracy, locateUser, type LocateSource } from "./locateUser";

export type SunPeriod = "morning" | "day" | "sunset" | "night";
export type TimeMode = "auto" | SunPeriod;
export type WeatherCondition =
  | "clear"
  | "partly_cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "heavy_rain"
  | "snow"
  | "thunder";
export type WeatherMode = "auto" | "clear" | "cloudy" | "rain" | "snow";

export interface SunState {
  elevation: number;
  azimuth: number;
  progress: number;
  phase: "night" | "blue" | "golden_morning" | "day" | "golden_evening" | "twilight";
  period: SunPeriod;
  night: number;
  golden: number;
  glow: number;
  morning: boolean;
  light: [number, number];
  shift: number;
}

export interface WeatherData {
  condition: WeatherCondition;
  intensity: number;
  temperatureC: number | null;
  windKmh: number;
  pm10: number | null;
  pm25: number | null;
  source: string;
}

export interface UserLocation {
  lat: number;
  lon: number;
  label: string;
  full: string;
  city?: string;
  gu?: string;
  dong?: string;
  source: string;
  locateSource?: LocateSource;
  accuracyMeters?: number;
  updatedAt?: number;
}

export interface LiveDropoffSite {
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
  kind: "center" | "lamp_battery" | "clothing";
  spots: string[];
  source: string;
  distance: number;
  label?: string;
}

export const WEATHER_LABELS: Record<WeatherCondition | WeatherMode, string> = {
  auto: "실시간",
  clear: "맑음",
  partly_cloudy: "구름 조금",
  cloudy: "흐림",
  fog: "안개",
  drizzle: "이슬비",
  rain: "비",
  heavy_rain: "폭우",
  snow: "눈",
  thunder: "천둥번개",
};

export const TIME_LABELS: Record<TimeMode, string> = {
  auto: "실시간",
  morning: "아침",
  day: "낮",
  sunset: "노을",
  night: "밤",
};

const DAY_MS = 86_400_000;
const GEO_CACHE_MS = 10 * 60 * 1000;
const POI_CACHE_MS = 10 * 60 * 1000;
const LOC_STORAGE_KEY = "areum.live_location.v1";

function readSessionCache<T>(key: string, maxAgeMs: number): T | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) ?? "null") as { ts: number; data: T } | null;
    if (raw && Date.now() - raw.ts < maxAgeMs) return raw.data;
  } catch {
    // ignore
  }
  return null;
}

function writeSessionCache<T>(key: string, data: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore
  }
}

export function loadSavedLocation(): UserLocation | null {
  try {
    const raw = JSON.parse(localStorage.getItem(LOC_STORAGE_KEY) ?? "null") as UserLocation | null;
    if (raw && Number.isFinite(raw.lat) && Number.isFinite(raw.lon) && raw.label) return raw;
  } catch {
    // ignore
  }
  return null;
}

export function saveLocation(loc: UserLocation | null): void {
  try {
    if (!loc) localStorage.removeItem(LOC_STORAGE_KEY);
    else localStorage.setItem(LOC_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore
  }
}

export function estimateSunTimes(date: Date, lat = 37.5665, lon = 126.978): { sunrise: Date; sunset: Date } {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.floor((date.getTime() - start) / DAY_MS);
  const g = ((2 * Math.PI) / 365) * (doy - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const latR = (lat * Math.PI) / 180;
  const zen = (90.833 * Math.PI) / 180;
  const cosH = Math.cos(zen) / (Math.cos(latR) * Math.cos(decl)) - Math.tan(latR) * Math.tan(decl);
  const ha = (Math.acos(Math.max(-1, Math.min(1, cosH))) * 180) / Math.PI;
  const noonUtcMin = 720 - 4 * lon - eqTime;
  const base = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  let sunrise = new Date(base + (noonUtcMin - 4 * ha) * 60_000);
  let sunset = new Date(base + (noonUtcMin + 4 * ha) * 60_000);
  while (sunset.getTime() < date.getTime() - DAY_MS / 2) {
    sunrise = new Date(sunrise.getTime() + DAY_MS);
    sunset = new Date(sunset.getTime() + DAY_MS);
  }
  while (sunrise.getTime() > date.getTime() + DAY_MS / 2) {
    sunrise = new Date(sunrise.getTime() - DAY_MS);
    sunset = new Date(sunset.getTime() - DAY_MS);
  }
  return { sunrise, sunset };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function sunStateAt(now: Date, sunrise: Date, sunset: Date, maxElevation = 38): SunState {
  const t = now.getTime();
  const sr = sunrise.getTime();
  const ss = sunset.getTime();
  const dayLen = Math.max(1, ss - sr);
  const nightLen = DAY_MS - dayLen;
  let elevation: number;
  let azimuth: number;
  let morning: boolean;
  let progress: number;

  if (t >= sr && t <= ss) {
    const k = (t - sr) / dayLen;
    progress = k;
    elevation = Math.sin(Math.PI * k) * maxElevation;
    azimuth = 90 + 180 * k;
    morning = k < 0.5;
  } else {
    let since = t > ss ? t - ss : t + DAY_MS - ss;
    since = ((since % DAY_MS) + DAY_MS) % DAY_MS;
    const k = Math.min(1, since / Math.max(1, nightLen));
    progress = k;
    elevation = -Math.sin(Math.PI * k) * 30;
    azimuth = 270 + 180 * k;
    morning = k > 0.5;
  }

  const e = elevation;
  const night = 1 - smooth(-7, 1, e);
  const golden = e < 3 ? smooth(-6, 3, e) : 1 - smooth(3, 16, e);
  const glow = 1 - smooth(-3, 9, e);

  let phase: SunState["phase"];
  if (e < -6) phase = "night";
  else if (e < 0) phase = morning ? "blue" : "twilight";
  else if (e < 8) phase = morning ? "golden_morning" : "golden_evening";
  else phase = "day";

  const period: SunPeriod =
    phase === "night" || (phase === "twilight" && e < -3)
      ? "night"
      : !morning && e < 12
        ? "sunset"
        : morning && e < 22
          ? "morning"
          : "day";

  const light: [number, number] = period === "morning" ? [-1, -1] : period === "sunset" ? [1, -1] : [0, -1];
  return {
    elevation: e,
    azimuth: ((azimuth % 360) + 360) % 360,
    progress,
    phase,
    period,
    night,
    golden: Math.max(0, golden),
    glow,
    morning,
    light,
    shift: night > 0.65 ? -1 : 0,
  };
}

export function timeForPeriod(period: SunPeriod, baseDate = new Date()): Date {
  const d = new Date(baseDate.getTime());
  const hours: Record<SunPeriod, number> = { morning: 7, day: 13, sunset: 18, night: 22 };
  d.setHours(hours[period] ?? 13, period === "sunset" ? 10 : 0, 0, 0);
  return d;
}

export function seasonFor(date = new Date()): "spring" | "summer" | "autumn" | "winter" {
  const m = date.getMonth() + 1;
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 11) return "autumn";
  return "winter";
}

export function wmoToCondition(code: number): WeatherCondition {
  if (code === 0) return "clear";
  if (code === 1 || code === 2) return "partly_cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 63) || (code >= 80 && code <= 81)) return "rain";
  if ((code >= 65 && code <= 67) || code === 82) return "heavy_rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "thunder";
  return "partly_cloudy";
}

export function wwoToCondition(code: number | string): WeatherCondition {
  const c = Number(code);
  if (c === 113) return "clear";
  if (c === 116) return "partly_cloudy";
  if (c === 119 || c === 122) return "cloudy";
  if (c === 143 || c === 248 || c === 260) return "fog";
  if ([176, 263, 266, 281, 284, 293, 296, 353].includes(c)) return "drizzle";
  if ([299, 302, 311, 314, 356].includes(c)) return "rain";
  if ([305, 308, 359].includes(c)) return "heavy_rain";
  if ([200, 386, 389, 392, 395].includes(c)) return "thunder";
  if ([179, 182, 185, 227, 230, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362, 365, 368, 371, 374, 377].includes(c)) {
    return "snow";
  }
  return "partly_cloudy";
}

export function weatherTargets(condition: WeatherCondition, intensity = 0.6, windKmh?: number) {
  const i = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0.6));
  const k = 0.45 + 0.55 * i;
  const base = { cloud: 0, rain: 0, snow: 0, fog: 0, thunder: 0, wind: windKmh ?? 8 };
  switch (condition) {
    case "clear":
      return { ...base, cloud: 0.08 };
    case "partly_cloudy":
      return { ...base, cloud: 0.35 + 0.2 * i };
    case "cloudy":
      return { ...base, cloud: 0.72 + 0.25 * i };
    case "fog":
      return { ...base, cloud: 0.55, fog: 0.55 + 0.4 * i, wind: Math.min(base.wind, 6) };
    case "drizzle":
      return { ...base, cloud: 0.75, rain: 0.3 * k };
    case "rain":
      return { ...base, cloud: 0.85, rain: 0.65 * k, wind: windKmh ?? 15 };
    case "heavy_rain":
      return { ...base, cloud: 1, rain: k, wind: windKmh ?? 24 };
    case "snow":
      return { ...base, cloud: 0.8, snow: k, wind: windKmh ?? 9 };
    case "thunder":
      return { ...base, cloud: 1, rain: 0.85 * k + 0.15, thunder: 1, wind: windKmh ?? 28 };
    default:
      return { ...base, cloud: 0.25 };
  }
}

export async function fetchLiveWeather(lat: number, lon: number): Promise<WeatherData> {
  const key = `areum.weather.${lat.toFixed(1)},${lon.toFixed(1)}`;
  const cached = readSessionCache<WeatherData>(key, 15 * 60 * 1000);
  if (cached) return cached;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const wRes = await fetch(`https://wttr.in/${lat.toFixed(2)},${lon.toFixed(2)}?format=j1`, { signal: ctrl.signal });
    if (wRes.ok) {
      const wJson = (await wRes.json()) as {
        current_condition?: Array<{
          precipMM?: string;
          cloudcover?: string;
          temp_C?: string;
          windspeedKmph?: string;
          weatherCode?: string;
        }>;
      };
      const cur = wJson?.current_condition?.[0];
      if (cur) {
        const precip = Number(cur.precipMM ?? 0);
        const cloud = Number(cur.cloudcover ?? 20);
        const temp = Number(cur.temp_C);
        const wind = Number(cur.windspeedKmph);
        const data: WeatherData = {
          condition: wwoToCondition(cur.weatherCode ?? 116),
          intensity: precip > 4 ? 0.95 : precip > 0 ? 0.65 : Math.max(0.1, Math.min(1, cloud / 100)),
          temperatureC: Number.isFinite(temp) ? Math.round(temp) : null,
          windKmh: Number.isFinite(wind) ? Math.round(wind) : 8,
          pm10: null,
          pm25: null,
          source: "wttr.in 실시간",
        };
        writeSessionCache(key, data);
        return data;
      }
    }

    const backoffUntil = Number(localStorage.getItem("areum.openmeteo.backoff") ?? 0);
    if (Date.now() > backoffUntil) {
      const fq = new URLSearchParams({
        latitude: lat.toFixed(2),
        longitude: lon.toFixed(2),
        current: "temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,is_day",
        timezone: "Asia/Seoul",
      });
      const fRes = await fetch(`https://api.open-meteo.com/v1/forecast?${fq}`, { signal: ctrl.signal });
      if (fRes.status === 429) {
        try {
          localStorage.setItem("areum.openmeteo.backoff", String(Date.now() + 60 * 60 * 1000));
        } catch {
          // ignore
        }
      } else if (fRes.ok) {
        const fJson = (await fRes.json()) as {
          error?: boolean;
          current?: {
            weather_code?: number;
            precipitation?: number;
            cloud_cover?: number;
            temperature_2m?: number;
            wind_speed_10m?: number;
          };
        };
        const cur = fJson?.current;
        if (!fJson.error && cur) {
          const precip = cur.precipitation ?? 0;
          const data: WeatherData = {
            condition: wmoToCondition(cur.weather_code ?? 1),
            intensity: precip > 4 ? 0.95 : precip > 0 ? 0.65 : (cur.cloud_cover ?? 20) / 100,
            temperatureC: typeof cur.temperature_2m === "number" ? Math.round(cur.temperature_2m) : null,
            windKmh: typeof cur.wind_speed_10m === "number" ? Math.round(cur.wind_speed_10m) : 8,
            pm10: null,
            pm25: null,
            source: "Open-Meteo 실시간",
          };
          writeSessionCache(key, data);
          return data;
        }
      }
    }
  } catch {
    // fallback below
  } finally {
    clearTimeout(timer);
  }

  return {
    condition: "partly_cloudy",
    intensity: 0.35,
    temperatureC: null,
    windKmh: 8,
    pm10: null,
    pm25: null,
    source: "로컬 시뮬레이션",
  };
}

export async function reverseGeocode(lat: number, lon: number): Promise<Omit<UserLocation, "lat" | "lon">> {
  const key = `areum.rev.${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = readSessionCache<Omit<UserLocation, "lat" | "lon">>(key, GEO_CACHE_MS);
  if (cached) return cached;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=ko`,
      { signal: ctrl.signal },
    );
    if (res.ok) {
      const j = (await res.json()) as {
        principalSubdivision?: string;
        city?: string;
        locality?: string;
        localityInfo?: { administrative?: Array<{ name: string }> };
      };
      const city = j.principalSubdivision || j.city || "";
      const dong = j.locality || "";
      const gu = (j.localityInfo?.administrative ?? []).find((a) => /[구군시]$/.test(a.name) && a.name !== city)?.name ?? "";
      const parts = [city, gu, dong].filter((v, i, arr) => v && arr.indexOf(v) === i);
      const label = parts.slice(-2).join(" ") || parts[0] || `위도 ${lat.toFixed(3)}`;
      const out = { label, full: parts.join(" ") || label, city, gu, dong, source: "BigDataCloud 역지오코딩" };
      writeSessionCache(key, out);
      return out;
    }
  } catch {
    // fallback
  } finally {
    clearTimeout(timer);
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=ko`,
    );
    if (res.ok) {
      const j = (await res.json()) as {
        name?: string;
        address?: Record<string, string | undefined>;
      };
      const a = j.address ?? {};
      const city = a.city || a.province || a.state || "";
      const gu = a.borough || a.county || a.city_district || "";
      const dong = a.quarter || a.suburb || a.neighbourhood || a.town || a.village || "";
      const parts = [city, gu, dong].filter(Boolean);
      const label = parts.slice(-2).join(" ") || j.name || "내 현재 위치";
      const out = { label, full: parts.join(" ") || label, city, gu, dong, source: "OpenStreetMap Nominatim" };
      writeSessionCache(key, out);
      return out;
    }
  } catch {
    // ignore
  }

  return { label: `현재 위치 (${lat.toFixed(3)}, ${lon.toFixed(3)})`, full: "현재 GPS 위치", source: "GPS 좌표" };
}

export async function searchAddress(query: string): Promise<Array<{ name: string; label: string; full: string; lat: number; lon: number }>> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&countrycodes=kr&accept-language=ko&limit=5&q=${encodeURIComponent(q)}`,
  );
  if (!res.ok) throw new Error(`주소 검색 서버 응답 오류 (${res.status})`);
  const rows = (await res.json()) as Array<{ name?: string; display_name?: string; lat: string; lon: string }>;
  return rows.map((r) => {
    const cleanParts = String(r.display_name || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && s !== "대한민국" && !/^\d{5}$/.test(s))
      .reverse();
    return {
      name: r.name || cleanParts.at(-1) || q,
      label: cleanParts.slice(-2).join(" ") || r.name || q,
      full: cleanParts.join(" "),
      lat: Number(r.lat),
      lon: Number(r.lon),
    };
  });
}

export function distanceMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistanceKo(m: number, coarse = false): string {
  const body = m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  return coarse ? `대략 ${body}` : body;
}

function cleanOsmAddress(displayName: string | undefined, fallbackName: string): string {
  const parts = String(displayName || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "대한민국" && !/^\d{5}$/.test(s));
  if (parts.length <= 1) return fallbackName;
  const place = parts[0];
  const rest = parts.slice(1).reverse().slice(-3).join(" ");
  return rest ? `${place} (${rest})` : place;
}

async function queryNominatimPoi(origin: { lat: number; lon: number }, keyword: string, deltaDeg: number, limit = 8) {
  const viewbox = [
    (origin.lon - deltaDeg).toFixed(4),
    (origin.lat + deltaDeg).toFixed(4),
    (origin.lon + deltaDeg).toFixed(4),
    (origin.lat - deltaDeg).toFixed(4),
  ].join(",");
  const url = `https://nominatim.openstreetmap.org/search?format=json&accept-language=ko&bounded=1&viewbox=${viewbox}&limit=${limit}&q=${encodeURIComponent(keyword)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      osm_type?: string;
      osm_id?: number;
      place_id?: number;
      name?: string;
      display_name?: string;
      lat: string;
      lon: string;
    }>;
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function queryOverpassRecycling(origin: { lat: number; lon: number }, radiusM = 2000) {
  const q = `[out:json][timeout:5];(nwr(around:${radiusM},${origin.lat.toFixed(5)},${origin.lon.toFixed(5)})["amenity"="recycling"];);out center 12;`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(q)}`,
      signal: ctrl.signal,
    });
    if (!res.ok) return [];
    const text = await res.text();
    if (!text.trim().startsWith("{")) return [];
    const json = JSON.parse(text) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    return (json.elements ?? [])
      .map((el) => {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        const tags = el.tags ?? {};
        const kinds: string[] = [];
        if (tags["recycling:clothes"] === "yes") kinds.push("의류");
        if (tags["recycling:batteries"] === "yes") kinds.push("폐건전지");
        if (tags["recycling:plastic"] === "yes") kinds.push("플라스틱");
        if (tags["recycling:paper"] === "yes") kinds.push("종이");
        const name = tags.name || (kinds.length ? `${kinds.join("·")} 수거함` : "재활용 분리수거함");
        if (!lat || !lon) return null;
        return {
          id: `osm-rec-${el.id}`,
          name,
          address: tags["addr:full"] || tags["addr:street"] ? `${name} (${tags["addr:full"] || tags["addr:street"]})` : name,
          lat,
          lon,
          kind: (tags["recycling:clothes"] === "yes" ? "clothing" : "lamp_battery") as LiveDropoffSite["kind"],
          spots: [kinds.length ? `수거 품목: ${kinds.join(", ")}` : "재활용 수거 장소(OSM 등록)"],
          source: "OpenStreetMap Overpass 실시간",
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

interface SeongbukBinsBundle {
  meta?: { bbox?: { lat: [number, number]; lon: [number, number] } };
  sites?: Array<{
    id: string;
    address: string;
    lat: number;
    lon: number;
    kind: "lamp_battery" | "clothing";
    spots?: string[];
  }>;
}

let seongbukCache: SeongbukBinsBundle | null = null;
async function loadSeongbukBins(): Promise<SeongbukBinsBundle | null> {
  if (seongbukCache) return seongbukCache;
  try {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    const res = await fetch(`${base.replace(/\/?$/, "/")}data/town/bins.json`);
    if (res.ok) {
      seongbukCache = (await res.json()) as SeongbukBinsBundle;
      return seongbukCache;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchLiveCommunityDropoffs(
  origin: { lat: number; lon: number },
  kind: "center" | "lamp_battery" | "clothing" = "center",
): Promise<{ sites: LiveDropoffSite[]; sourcesUsed: string[] }> {
  const cacheKey = `areum.live_poi.${kind}.${origin.lat.toFixed(3)},${origin.lon.toFixed(3)}`;
  const cached = readSessionCache<{ sites: LiveDropoffSite[]; sourcesUsed: string[] }>(cacheKey, POI_CACHE_MS);
  if (cached) return cached;

  const collected: Array<Omit<LiveDropoffSite, "distance">> = [];
  const sourcesUsed: string[] = [];

  const localBins = await loadSeongbukBins();
  const bbox = localBins?.meta?.bbox;
  const inLocalBbox =
    bbox &&
    origin.lat >= bbox.lat[0] &&
    origin.lat <= bbox.lat[1] &&
    origin.lon >= bbox.lon[0] &&
    origin.lon <= bbox.lon[1];

  if (inLocalBbox && localBins?.sites && (kind === "lamp_battery" || kind === "clothing")) {
    const matched = localBins.sites
      .filter((s) => s.kind === kind)
      .map((s) => ({
        id: s.id,
        name: s.address,
        address: s.address,
        lat: s.lat,
        lon: s.lon,
        kind: s.kind,
        spots: s.spots ?? ["성북구 공공데이터 수거함"],
        source: "성북구 공공데이터포털",
      }));
    collected.push(...matched);
    if (matched.length) sourcesUsed.push("성북구 공공데이터포털");
  }

  const keywords = kind === "clothing" ? ["의류수거함", "재활용", "주민센터"] : ["주민센터", "행정복지센터"];
  let osmRows = (await Promise.all(keywords.map((kw) => queryNominatimPoi(origin, kw, 0.028, 8)))).flat();
  if (osmRows.length < 3) {
    const wider = (await Promise.all(keywords.slice(0, 2).map((kw) => queryNominatimPoi(origin, kw, 0.06, 8)))).flat();
    osmRows = [...osmRows, ...wider];
  }

  for (const r of osmRows) {
    const name = r.name || "주민센터";
    const isCenter = /주민센터|행정복지센터|동사무소|면사무소|읍사무소|구청/.test(name);
    collected.push({
      id: `nom-${r.osm_type?.[0] ?? "n"}${r.osm_id ?? r.place_id ?? Math.random()}`,
      name,
      address: cleanOsmAddress(r.display_name, name),
      lat: Number(r.lat),
      lon: Number(r.lon),
      kind,
      spots: [
        isCenter
          ? "동사무소·주민센터 폐건전지·폐형광등·종이팩 전용 수거함"
          : kind === "clothing"
            ? "의류·재활용 수거 장소"
            : "재활용·전용 수거 장소",
      ],
      source: "OpenStreetMap Nominatim 실시간",
    });
  }
  if (osmRows.length) sourcesUsed.push("OpenStreetMap Nominatim");

  if (kind === "clothing" || kind === "lamp_battery" || kind === "center") {
    const rec = await queryOverpassRecycling(origin, 2200);
    if (rec.length) {
      collected.push(...rec);
      sourcesUsed.push("OpenStreetMap Overpass");
    }
  }

  const deduped: Array<Omit<LiveDropoffSite, "distance">> = [];
  for (const item of collected) {
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lon)) continue;
    const dup = deduped.find((e) => distanceMeters(e, item) < 45 && (e.name === item.name || e.kind === item.kind));
    if (!dup) deduped.push(item);
  }

  const ranked = deduped
    .map((s) => ({ ...s, distance: distanceMeters(origin, s) }))
    .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))
    .slice(0, 8)
    .map((s, i) => ({ ...s, label: String.fromCharCode(65 + i) }));

  const result = { sites: ranked, sourcesUsed: Array.from(new Set(sourcesUsed)) };
  if (ranked.length > 0) writeSessionCache(cacheKey, result);
  return result;
}

export interface LiveWorldStoreState {
  location: UserLocation | null;
  locating: boolean;
  locError: string | null;
  timeMode: TimeMode;
  weatherMode: WeatherMode;
  liveWeather: WeatherData;
  setTimeMode: (m: TimeMode) => void;
  setWeatherMode: (m: WeatherMode) => void;
  setLocation: (loc: UserLocation) => Promise<void>;
  detectLocation: () => Promise<UserLocation | null>;
  refreshWeather: () => Promise<void>;
}

const DEFAULT_WEATHER: WeatherData = {
  condition: "partly_cloudy",
  intensity: 0.35,
  temperatureC: null,
  windKmh: 8,
  pm10: null,
  pm25: null,
  source: "로컬 시뮬레이션",
};

let detectAbort: AbortController | null = null;

export const useLiveWorldStore = create<LiveWorldStoreState>((set, get) => ({
  location: typeof window !== "undefined" ? loadSavedLocation() : null,
  locating: false,
  locError: null,
  timeMode: "auto",
  weatherMode: "auto",
  liveWeather: DEFAULT_WEATHER,

  setTimeMode: (timeMode) => set({ timeMode }),
  setWeatherMode: (weatherMode) => set({ weatherMode }),

  setLocation: async (loc) => {
    const withTs = { ...loc, updatedAt: Date.now() };
    saveLocation(withTs);
    set({ location: withTs, locError: null });
    const w = await fetchLiveWeather(withTs.lat, withTs.lon);
    set({ liveWeather: w });
  },

  detectLocation: async () => {
    detectAbort?.abort();
    const ctrl = new AbortController();
    detectAbort = ctrl;
    set({ locating: true, locError: null });
    try {
      const skipIp = get().location?.locateSource === "manual";
      const fix = await locateUser({
        signal: ctrl.signal,
        skipIp,
        onNotice: (text) => {
          if (detectAbort === ctrl) set({ locError: text });
        },
      });
      if (detectAbort !== ctrl) return null;
      if (!fix.ok) {
        set({ locating: false, locError: fix.aborted ? null : fix.message });
        return null;
      }
      let label = fix.placeLabel ?? "대략적인 위치";
      let full = label;
      let city: string | undefined;
      let gu: string | undefined;
      let dong: string | undefined;
      if (fix.source !== "ip") {
        const geo = await reverseGeocode(fix.lat, fix.lon);
        if (detectAbort !== ctrl) return null;
        label = geo.label;
        full = geo.full;
        city = geo.city;
        gu = geo.gu;
        dong = geo.dong;
      }
      const next: UserLocation = {
        lat: fix.lat,
        lon: fix.lon,
        label,
        full,
        city,
        gu,
        dong,
        source: formatLocateAccuracy(fix.source, fix.accuracyMeters),
        locateSource: fix.source,
        accuracyMeters: fix.accuracyMeters,
        updatedAt: Date.now(),
      };
      const followUp = [fix.notice, fix.hint].filter((line): line is string => Boolean(line));
      saveLocation(next);
      set({ location: next, locating: false, locError: followUp.length > 0 ? followUp.join(" ") : null });
      const w = await fetchLiveWeather(next.lat, next.lon);
      if (detectAbort !== ctrl) return next;
      set({ liveWeather: w });
      return next;
    } catch {
      if (detectAbort !== ctrl) return null;
      set({ locating: false, locError: "위치 확인에 실패했어요. 동네 이름이나 역 이름으로 검색해 주세요." });
      return null;
    }
  },

  refreshWeather: async () => {
    const loc = get().location;
    const lat = loc?.lat ?? 37.5665;
    const lon = loc?.lon ?? 126.978;
    const w = await fetchLiveWeather(lat, lon);
    set({ liveWeather: w });
  },
}));
