import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { districtCentroid, staticDropoffs } from "@/domain/seoulBins";
import "./boxPin.css";
import {
  DROPOFF_KIND_META,
  type DropoffKind,
  type DropoffPoint,
  type RegionSpatialData,
} from "@/domain/localDropoff";
import {
  buildNaverDropoffQuery,
  buildNaverMapSearchUrl,
  NAVER_RECYCLE_SEARCH_TERM,
} from "@/domain/naverSearch";
import {
  matchLocalStations,
  POPULAR_STATIONS,
  searchStationsAndPlaces,
  type StationPlace,
} from "@/domain/stationSearch";
import {
  buildCleanVectorStyle,
  buildWalkingHaloGeoJson,
  type MapLabelMode,
  type MapThemeId,
} from "./mapStyles";

const GEO_CACHE_KEY = "areum_geo_conservative_v1";
/** Conservative location caching: reuse for 10 minutes, minimum manual refresh gap 5 minutes. */
export const GEO_CACHE_TTL_MS = 10 * 60 * 1000;
export const GEO_COOLDOWN_MS = 5 * 60 * 1000;

const MAP_THEME_LABELS: Record<MapThemeId, string> = {
  terrain: "클린 지형",
  minimal: "미니멀 화이트",
};

const LABEL_MODE_LABELS: Record<MapLabelMode, string> = {
  none: "글씨 없음",
  minimal: "핵심 표기",
};


const CLOTHES_MODEL_SVG = `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
  <path d="M16 9 L20 13 Q24 15.5 28 13 L32 9 L42 15 L37 23 L33 21 L33 40 Q33 42 31 42 L17 42 Q15 42 15 40 L15 21 L11 23 L6 15 Z" fill="#8b5cf6" stroke="#3b1d7a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M16 10.5 L20 14 Q24 16.5 28 14 L32 10.5 L39.5 15.2 L36 20.5 L32 18.8 L32 23 L16 23 L16 18.8 L12 20.5 L8.5 15.2 Z" fill="#a78bfa" opacity="0.72"/>
  <path d="M19 10.5 Q24 14.5 29 10.5" fill="none" stroke="#f5f3ff" stroke-width="2.2" stroke-linecap="round"/>
  <rect x="20" y="22" width="8" height="3.2" rx="1.6" fill="rgba(255,255,255,0.52)"/>
  <path d="M17 37 H31" stroke="#5b21b6" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
</svg>`;

const ICEPACK_MODEL_SVG = `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
  <rect x="9" y="8" width="30" height="33" rx="7.5" fill="#38bdf8" stroke="#075985" stroke-width="2"/>
  <rect x="11" y="10" width="26" height="14" rx="5.5" fill="#bae6fd" opacity="0.65"/>
  <rect x="13" y="11.5" width="22" height="4.5" rx="2.2" fill="rgba(255,255,255,0.75)"/>
  <g stroke="#ffffff" stroke-width="2.3" stroke-linecap="round">
    <line x1="24" y1="19.5" x2="24" y2="33.5"/>
    <line x1="17" y1="26.5" x2="31" y2="26.5"/>
    <line x1="19.2" y1="21.7" x2="28.8" y2="31.3"/>
    <line x1="28.8" y1="21.7" x2="19.2" y2="31.3"/>
  </g>
</svg>`;

export const DROPOFF_ITEM_MODEL: Record<
  DropoffKind,
  { itemLabel: string; accent: string; softBg: string; imgRel?: string; svgHtml?: string }
> = {
  nephron: {
    itemLabel: "페트·캔",
    accent: "#0d9488",
    softBg: "#e6faf7",
    imgRel: "art/specimens/pet-crushed.webp",
  },
  exchange: {
    itemLabel: "종이팩",
    accent: "#0284c7",
    softBg: "#e8f5fe",
    imgRel: "art/specimens/carton-milk.webp",
  },
  battery_lamp: {
    itemLabel: "건전지",
    accent: "#d97706",
    softBg: "#fef5e6",
    imgRel: "art/specimens/special-battery.webp",
  },
  clothes: {
    itemLabel: "의류",
    accent: "#7c3aed",
    softBg: "#f3ecff",
    svgHtml: CLOTHES_MODEL_SVG,
  },
  icepack: {
    itemLabel: "아이스팩",
    accent: "#0284c7",
    softBg: "#e6f7ff",
    svgHtml: ICEPACK_MODEL_SVG,
  },
};

const DropoffModelThumb: React.FC<{ kind: DropoffKind; size?: number }> = ({ size = 28 }) => {
  return <span className="dropoff-box-thumb" style={{ width: size, height: size }} aria-hidden="true" />;
};

interface CachedGeo {
  lat: number;
  lon: number;
  accuracyM: number;
  updatedAt: number;
}

interface EnrichedDropoff extends DropoffPoint {
  distM: number;
  walkMinCalc: number;
}

export function haversineDistanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

function loadCachedGeo(): CachedGeo | null {
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedGeo;
    if (
      typeof parsed?.lat !== "number" ||
      typeof parsed?.lon !== "number" ||
      typeof parsed?.updatedAt !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.updatedAt > GEO_CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedGeo(g: CachedGeo): void {
  try {
    window.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(g));
  } catch {
    // ignore storage limits
  }
}

function sourceBadgeLabel(source: DropoffPoint["source"]): string {
  return source === "local" ? "수록 자료" : source === "naver" ? "네이버" : "OSM";
}

function createItemModelPinEl(kind: DropoffKind, active: boolean, title: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "areum-box-pin-btn";
  btn.title = title;
  btn.setAttribute("aria-label", `${DROPOFF_KIND_META[kind].short} · ${title}`);
  btn.innerHTML = `<span class="areum-box-pin${active ? " is-active" : ""}"></span>`;
  return btn;
}

function createCenterAnchorEl(label: string, isGps: boolean): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.className = `areum-center-anchor${isGps ? " is-gps" : ""}`;
  const pill = document.createElement("span");
  pill.className = "areum-center-pill";
  pill.textContent = isGps ? "내 위치" : label;
  const pulse = document.createElement("span");
  pulse.className = "areum-center-pulse";
  wrap.appendChild(pill);
  wrap.appendChild(pulse);
  return wrap;
}

function buildPopupNode(pt: EnrichedDropoff): HTMLDivElement {
  const model = DROPOFF_ITEM_MODEL[pt.kind];
  const box = document.createElement("div");
  box.style.fontFamily = "var(--f-ui)";
  box.style.minWidth = "180px";

  const head = document.createElement("div");
  head.style.display = "flex";
  head.style.alignItems = "center";
  head.style.gap = "8px";

  const thumb = document.createElement("span");
  thumb.style.width = "28px";
  thumb.style.height = "28px";
  thumb.className = "dropoff-box-thumb";
  thumb.style.flexShrink = "0";
  head.appendChild(thumb);

  const titleWrap = document.createElement("div");
  const tag = document.createElement("div");
  tag.style.fontSize = "12px";
  tag.style.fontWeight = "800";
  tag.style.color = model.accent;
  tag.textContent = `${model.itemLabel} · ${sourceBadgeLabel(pt.source)}`;
  titleWrap.appendChild(tag);

  const title = document.createElement("div");
  title.style.fontWeight = "700";
  title.style.fontSize = "13px";
  title.style.lineHeight = "1.25";
  title.textContent = pt.name;
  titleWrap.appendChild(title);
  head.appendChild(titleWrap);
  box.appendChild(head);

  const meta = document.createElement("div");
  meta.style.fontSize = "12px";
  meta.style.color = "#4b5563";
  meta.style.marginTop = "6px";
  meta.textContent = `${pt.distM < 1000 ? `${pt.distM}m` : `${(pt.distM / 1000).toFixed(1)}km`} · 도보 약 ${pt.walkMinCalc}분`;
  box.appendChild(meta);

  const info = document.createElement("div");
  info.style.fontSize = "12px";
  info.style.marginTop = "2px";
  info.textContent = pt.address || pt.rewardText;
  box.appendChild(info);

  return box;
}

export interface NearbyDropoffMapProps {
  spatial: RegionSpatialData;
  /** aw.region이 없거나 알 수 없어 예시 지역을 보여 주는 중 */
  regionDemo: boolean;
}

export const NearbyDropoffMap: React.FC<NearbyDropoffMapProps> = ({ spatial, regionDemo }) => {
  const mapHostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const centerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const activePopupRef = useRef<maplibregl.Popup | null>(null);

  const [userGeo, setUserGeo] = useState<CachedGeo | null>(() => loadCachedGeo());
  const [searchedStation, setSearchedStation] = useState<StationPlace | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState<StationPlace[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);

  const [mapTheme, setMapTheme] = useState<MapThemeId>("minimal");
  const [labelMode, setLabelMode] = useState<MapLabelMode>("none");

  const [filterKind, setFilterKind] = useState<DropoffKind | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>(
    `서울대입구역·강남역 등 역 이름으로 '${NAVER_RECYCLE_SEARCH_TERM}'을 검색하거나 내 위치로 확인하세요.`,
  );

  const regionCenter = useMemo(
    () => districtCentroid(spatial.label) ?? { lat: spatial.lat, lon: spatial.lon },
    [spatial.label, spatial.lat, spatial.lon],
  );
  const centerLat = searchedStation?.lat ?? userGeo?.lat ?? regionCenter.lat;
  const centerLon = searchedStation?.lon ?? userGeo?.lon ?? regionCenter.lon;
  const centerLabel = searchedStation
    ? searchedStation.name
    : userGeo
      ? "내 현재 위치"
      : spatial.label;

  const anchorDropoffs = useMemo<DropoffPoint[]>(
    () => staticDropoffs(centerLat, centerLon),
    [centerLat, centerLon],
  );

  const allDropoffs = useMemo<EnrichedDropoff[]>(
    () =>
      anchorDropoffs
        .map((pt) => {
          const distM = haversineDistanceM(centerLat, centerLon, pt.lat, pt.lon);
          return { ...pt, distM, walkMinCalc: Math.max(1, Math.round(distM / 75)) };
        })
        .sort((a, b) => a.distM - b.distM),
    [anchorDropoffs, centerLat, centerLon],
  );

  const visibleDropoffs = useMemo(() => {
    if (filterKind === "all") return allDropoffs;
    return allDropoffs.filter((d) => d.kind === filterKind);
  }, [allDropoffs, filterKind]);

  const selected = useMemo(
    () => visibleDropoffs.find((d) => d.id === selectedId) ?? visibleDropoffs[0] ?? null,
    [visibleDropoffs, selectedId],
  );

  // Initialize clean MapLibre GL vector terrain map (label-free by default)
  useEffect(() => {
    const el = mapHostRef.current;
    if (!el || mapRef.current) return;

    const map = new maplibregl.Map({
      container: el,
      style: buildCleanVectorStyle(mapTheme, labelMode, centerLat, centerLon),
      center: [centerLon, centerLat],
      zoom: 14.15,
      minZoom: 12,
      maxZoom: 18,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "OpenFreeMap · OSM",
      }),
      "bottom-right",
    );
    map.once("load", () => {
      el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    });

    mapRef.current = map;

    const resizeObs =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => map.resize())
        : null;
    resizeObs?.observe(el);

    return () => {
      resizeObs?.disconnect();
      activePopupRef.current?.remove();
      activePopupRef.current = null;
      centerMarkerRef.current?.remove();
      centerMarkerRef.current = null;
      for (const m of markersRef.current.values()) m.remove();
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update vector map theme or label mode cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(buildCleanVectorStyle(mapTheme, labelMode, centerLat, centerLon));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapTheme, labelMode]);

  // 기준 위치와 기본 수거함 핀이 모두 화면 안에 들어오게 맞춘다(가로로 잘리는 핀 방지)
  const fitToAnchors = (duration: number) => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new maplibregl.LngLatBounds([centerLon, centerLat], [centerLon, centerLat]);
    for (const d of anchorDropoffs) bounds.extend([d.lon, d.lat]);
    map.fitBounds(bounds, { padding: 64, maxZoom: 14.15, duration, essential: true });
  };

  // Move map and walking halo smoothly whenever center changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    fitToAnchors(520);
    const updateHalo = () => {
      const src = map.getSource("walking-halo") as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(buildWalkingHaloGeoJson(centerLat, centerLon, 750));
    };
    if (map.isStyleLoaded()) updateHalo();
    else map.once("styledata", updateHalo);
  }, [centerLat, centerLon]);

  // Sync center anchor & 3D disposal item model markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    centerMarkerRef.current?.remove();
    centerMarkerRef.current = new maplibregl.Marker({
      element: createCenterAnchorEl(centerLabel, !searchedStation && !!userGeo),
      anchor: "bottom",
    })
      .setLngLat([centerLon, centerLat])
      .addTo(map);

    for (const m of markersRef.current.values()) m.remove();
    markersRef.current.clear();

    const shown = visibleDropoffs.slice(0, 24);
    for (const pt of shown) {
      const isSelected = selected?.id === pt.id;
      const pinEl = createItemModelPinEl(pt.kind, isSelected, pt.name);
      pinEl.style.zIndex = isSelected ? "20" : "10";
      pinEl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setSelectedId(pt.id);
        activePopupRef.current?.remove();
        activePopupRef.current = new maplibregl.Popup({ offset: 48, closeButton: true, maxWidth: "240px" })
          .setLngLat([pt.lon, pt.lat])
          .setDOMContent(buildPopupNode(pt))
          .addTo(map);
      });

      const marker = new maplibregl.Marker({ element: pinEl, anchor: "bottom" })
        .setLngLat([pt.lon, pt.lat])
        .addTo(map);
      markersRef.current.set(pt.id, marker);
    }
  }, [visibleDropoffs, selected?.id, userGeo, searchedStation, centerLat, centerLon, centerLabel]);

  const handleFocusPoint = useCallback((pt: EnrichedDropoff) => {
    setSelectedId(pt.id);
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ center: [pt.lon, pt.lat], duration: 350 });
    activePopupRef.current?.remove();
    activePopupRef.current = new maplibregl.Popup({ offset: 48, closeButton: true, maxWidth: "240px" })
      .setLngLat([pt.lon, pt.lat])
      .setDOMContent(buildPopupNode(pt))
      .addTo(map);
  }, []);

  const fetchDropoffsForCenter = async (label: string, lat: number, lon: number) => {
    const pts = staticDropoffs(lat, lon);
    const nearest = pts.length > 0 ? haversineDistanceM(lat, lon, pts[0].lat, pts[0].lon) : 0;
    setStatusMsg(
      pts.length === 0
        ? `${label} 주변에는 수록된 수거함이 없어요. 서울 안의 다른 역을 골라 보세요.`
        : nearest > 2000
          ? `${label} 2km 안에는 수록된 수거함이 없어요. 가장 가까운 ${pts.length}곳을 표시했어요.`
          : `${label} 주변 수거함 ${pts.length}곳을 표시했어요. (일부 구만 수록)`,
    );
  };

  useEffect(() => {
    if (searchedStation || userGeo) return;
    void fetchDropoffsForCenter(spatial.label, regionCenter.lat, regionCenter.lon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spatial.label, regionCenter.lat, regionCenter.lon]);

  const selectStationPlace = async (place: StationPlace) => {
    setSearchedStation(place);
    setSearchQuery(place.name);
    setSearchSuggestions([]);
    setSelectedId(null);
    activePopupRef.current?.remove();
    await fetchDropoffsForCenter(place.name, place.lat, place.lon);
  };

  const handleSearchInputChange = (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchSuggestions([]);
      return;
    }
    setSearchSuggestions(matchLocalStations(val));
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchBusy(true);
    try {
      const results = await searchStationsAndPlaces(q);
      if (results.length === 0) {
        setStatusMsg(`'${q}' 위치를 찾지 못했어요. 서울대입구역·강남역 등 역 이름이나 동 이름으로 입력해 주세요.`);
        setSearchSuggestions([]);
      } else {
        await selectStationPlace(results[0]);
      }
    } finally {
      setSearchBusy(false);
    }
  };

  const handleCheckMyLocation = async () => {
    if (busy) return;
    const now = Date.now();
    if (userGeo && now - userGeo.updatedAt < GEO_COOLDOWN_MS) {
      setSearchedStation(null);
      setSearchQuery("");
      await fetchDropoffsForCenter("내 주변", userGeo.lat, userGeo.lon);
      return;
    }

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatusMsg("이 브라우저에서는 위치 확인을 지원하지 않아 위에서 ~역 검색을 이용해 주세요.");
      return;
    }

    setBusy(true);
    setStatusMsg("현재 위치를 저전력 모드로 1회만 확인하는 중…");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextGeo: CachedGeo = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy || 150),
          updatedAt: Date.now(),
        };
        saveCachedGeo(nextGeo);
        setUserGeo(nextGeo);
        setSearchedStation(null);
        setSearchQuery("");
        await fetchDropoffsForCenter("내 주변", nextGeo.lat, nextGeo.lon);
      },
      async () => {
        await fetchDropoffsForCenter(spatial.label, regionCenter.lat, regionCenter.lon);
      },
      {
        enableHighAccuracy: false,
        maximumAge: GEO_CACHE_TTL_MS,
        timeout: 8000,
      },
    );
  };

  const naverSearchQuery = buildNaverDropoffQuery(centerLabel);
  const naverRecycleMapUrl = buildNaverMapSearchUrl({
    query: naverSearchQuery,
    lat: centerLat,
    lon: centerLon,
    zoom: 15,
  });
  const naverSelectedPlaceUrl =
    selected && (selected.source === "naver" || selected.source === "osm")
      ? buildNaverMapSearchUrl({
          query: selected.name,
          lat: selected.lat,
          lon: selected.lon,
          zoom: 16,
        })
      : "";

  return (
    <section className="card nearby-map-card" aria-label="주변 수거함 지도">
      <div className="card-h">
        <span>주변 수거함 지도</span>
        <span className="pill ok">
          {spatial.label}
        </span>
        {regionDemo && <span className="pill">시연용 예시</span>}
        {centerLabel !== spatial.label && <span className="pill">{centerLabel} 기준</span>}
      </div>

      {/* ~역(서울대입구역 등) 검색창 + 실시간 자동완성 */}
      <form className="station-search-form" onSubmit={(e) => void handleSearchSubmit(e)}>
        <div className="station-search-bar">
          <input
            type="search"
            className="station-search-inp"
            value={searchQuery}
            placeholder="역·동네 검색 (예: 서울대입구역, 강남역, 홍대입구역)"
            aria-label="지하철역 또는 동네 검색"
            onChange={(e) => handleSearchInputChange(e.target.value)}
          />
          <button type="submit" className="btn sm pri" disabled={searchBusy || busy}>
            {searchBusy ? "검색 중" : "검색"}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            title="내 현재 위치로 이동"
            onClick={() => void handleCheckMyLocation()}
          >
            내 위치
          </button>
        </div>

        {searchSuggestions.length > 0 && (
          <div className="station-suggest-list" role="listbox" aria-label="역 검색 추천">
            {searchSuggestions.map((st) => (
              <button
                key={st.id}
                type="button"
                role="option"
                className="station-suggest-item"
                onClick={() => void selectStationPlace(st)}
              >
                <b>{st.name}</b>
                <span>{st.subLabel}</span>
              </button>
            ))}
          </div>
        )}
      </form>

      {/* 인기 ~역 빠른 선택 칩 */}
      <div className="station-quick-chips" role="group" aria-label="인기 역 바로 검색">
        {POPULAR_STATIONS.map((st) => {
          const on = searchedStation?.id === st.id;
          return (
            <button
              key={st.id}
              type="button"
              className={`station-chip${on ? " on" : ""}`}
              aria-pressed={on}
              onClick={() => void selectStationPlace(st)}
            >
              {st.name}
            </button>
          );
        })}
      </div>

      <p className="tiny" style={{ margin: "6px 0 8px" }}>
        {statusMsg}
      </p>

      {/* 지도 테마 · 글씨 표시 바 (지도 핀 가림 방지) */}
      <div className="map-theme-toolbar">
        <div className="map-style-toggle" role="group" aria-label="지도 테마 선택">
          {(["minimal", "terrain"] as MapThemeId[]).map((tid) => (
            <button
              key={tid}
              type="button"
              className={`map-style-btn${mapTheme === tid ? " on" : ""}`}
              aria-pressed={mapTheme === tid}
              onClick={() => setMapTheme(tid)}
            >
              {MAP_THEME_LABELS[tid]}
            </button>
          ))}
        </div>
        <div className="map-style-toggle" role="group" aria-label="지도 글씨 표시">
          {(["none", "minimal"] as MapLabelMode[]).map((lm) => (
            <button
              key={lm}
              type="button"
              className={`map-style-btn${labelMode === lm ? " on" : ""}`}
              aria-pressed={labelMode === lm}
              onClick={() => setLabelMode(lm)}
            >
              {LABEL_MODE_LABELS[lm]}
            </button>
          ))}
        </div>
      </div>

      {/* 글씨 없는 클린 지형 / 미니멀 화이트 벡터 지도 + 3D 물건 모형 핀 */}
      <div className="nearby-map-frame sleek">
        <div
          ref={mapHostRef}
          className={`nearby-map-canvas theme-${mapTheme}`}
          role="region"
          aria-label="주변 재활용 수거함 클린 지형 지도"
        />

        {/* 지도 우측 상단 확대/축소 · 중심 복귀 */}
        <div className="map-float-controls map-float-right-only">
          <div className="map-zoom-stack" role="group" aria-label="지도 확대 축소">
            <button
              type="button"
              className="map-zoom-btn"
              aria-label="지도 확대"
              onClick={() => mapRef.current?.zoomIn()}
            >
              +
            </button>
            <button
              type="button"
              className="map-zoom-btn"
              aria-label="지도 축소"
              onClick={() => mapRef.current?.zoomOut()}
            >
              −
            </button>
            <button
              type="button"
              className="map-zoom-btn"
              aria-label="기준 위치로 중심 복귀"
              title="기준 위치로 복귀"
              onClick={() => fitToAnchors(420)}
            >
              ◎
            </button>
          </div>
        </div>
      </div>

      {/* 선택된 수거함 상세 + 네이버 지도 '분리수거 회수 거점' 정확 검색 링크 (카카오맵 제거) */}
      {selected && (
        <div className="nearby-selected-box sleek">
          <div className="row nowrap" style={{ gap: 10, alignItems: "center" }}>
            <DropoffModelThumb kind={selected.kind} size={42} />
            <div className="sp" style={{ minWidth: 0 }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <b style={{ fontSize: 14 }}>{selected.name}</b>
                <span className="pill ok" style={{ flexShrink: 0 }}>
                  {selected.distM < 1000 ? `${selected.distM}m` : `${(selected.distM / 1000).toFixed(1)}km`} · 도보 {selected.walkMinCalc}분
                </span>
              </div>
              <div className="tiny" style={{ margin: "3px 0 0" }}>
                <b>{sourceBadgeLabel(selected.source)}</b> · {selected.address} · {selected.hours}
              </div>
            </div>
          </div>
          <div className="row" style={{ marginTop: 8, gap: 6 }}>
            <a
              className="btn sm pri sp"
              href={naverRecycleMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ textAlign: "center", textDecoration: "none" }}
            >
              네이버 지도 · '{NAVER_RECYCLE_SEARCH_TERM}' 검색
            </a>
            {naverSelectedPlaceUrl && (
              <a
                className="btn sm sp"
                href={naverSelectedPlaceUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ textAlign: "center", textDecoration: "none" }}
              >
                이 장소 바로 보기
              </a>
            )}
          </div>
        </div>
      )}

      {/* 물건 모형 필터 칩 */}
      <div className="chips" role="tablist" aria-label="버릴 물건 종류 필터" style={{ margin: "10px 0 8px" }}>
        <button
          type="button"
          role="tab"
          aria-selected={filterKind === "all"}
          className={`chip${filterKind === "all" ? " on" : ""}`}
          onClick={() => setFilterKind("all")}
        >
          전체 ({allDropoffs.length})
        </button>
        {(Object.keys(DROPOFF_KIND_META) as DropoffKind[]).map((k) => {
          const cnt = allDropoffs.filter((d) => d.kind === k).length;
          if (cnt === 0) return null;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filterKind === k}
              className={`chip dropoff-filter-chip${filterKind === k ? " on" : ""}`}
              onClick={() => setFilterKind(k)}
            >
              <DropoffModelThumb kind={k} size={20} />
              <span>{DROPOFF_ITEM_MODEL[k].itemLabel} ({cnt})</span>
            </button>
          );
        })}
      </div>

      {/* 물건 모형 기반 수거함 목록 */}
      <div className="dropoff-list">
        {visibleDropoffs.slice(0, 8).map((d) => {
          const picked = selected?.id === d.id;
          return (
            <button
              key={d.id}
              type="button"
              className={`dropoff-row${picked ? " on" : ""}`}
              aria-pressed={picked}
              onClick={() => handleFocusPoint(d)}
            >
              <div className="row nowrap" style={{ gap: 9, alignItems: "center", justifyContent: "flex-start" }}>
                <DropoffModelThumb kind={d.kind} size={34} />
                <div className="sp" style={{ minWidth: 0, flex: 1 }}>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <b style={{ fontSize: 13.5, textAlign: "left" }}>{d.name}</b>
                    <span className="pill ok" style={{ fontSize: 12, flexShrink: 0 }}>
                      {d.distM < 1000 ? `${d.distM}m` : `${(d.distM / 1000).toFixed(1)}km`} · {d.walkMinCalc}분
                    </span>
                  </div>
                  <div className="tiny" style={{ margin: "2px 0 0", textAlign: "left" }}>
                    {DROPOFF_ITEM_MODEL[d.kind].itemLabel} · {sourceBadgeLabel(d.source)} · {d.rewardText}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};


