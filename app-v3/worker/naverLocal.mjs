/**
 * Pure Web-Standard Naver Local Search OpenAPI proxy helper (SSOT).
 * Shared by Cloudflare Workers (`edgeCore.mjs`), Vercel Edge, edge-preview, and local Node server.
 * Security boundary: reads NAVER_CLIENT_ID / NAVER_CLIENT_SECRET exclusively on the server.
 */

export const NAVER_LOCAL_SEARCH_ENDPOINT = "https://openapi.naver.com/v1/search/local.json";
export const NAVER_DEFAULT_RECYCLE_KEYWORD = "분리수거 회수 거점";

export function stripNaverHtml(raw) {
  return String(raw ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Naver Search Local API returns WGS84 coordinates scaled by 1e7 since Aug 2023
 * (e.g., mapx="1269527000" -> lon=126.9527, mapy="374812000" -> lat=37.4812).
 */
export function parseNaverCoord(mapx, mapy) {
  const rawX = Number(mapx);
  const rawY = Number(mapy);
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY) || rawX === 0 || rawY === 0) return null;

  const lon = Math.abs(rawX) > 1000 ? rawX / 1e7 : rawX;
  const lat = Math.abs(rawY) > 1000 ? rawY / 1e7 : rawY;

  if (lat < 32.5 || lat > 39.2 || lon < 124.0 || lon > 132.5) return null;
  return {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
  };
}

export function classifyNaverDropoffKind(title, category = "") {
  const text = `${title} ${category}`.toLowerCase();
  if (/(의류|헌옷|옷수거|신발|가방|아름다운가게|굿윌)/.test(text)) return "clothes";
  if (/(건전지|배터리|형광등|폐가전|소형가전|폐전)/.test(text)) return "battery_lamp";
  if (/(아이스팩|보냉팩|제로웨이스트)/.test(text)) return "icepack";
  if (/(종이팩|우유팩|주민센터|행정복지|동사무소|구청|교환)/.test(text)) return "exchange";
  return "nephron";
}

export function normalizeNaverLocalItems(rawItems, fallbackLat = null, fallbackLon = null) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  for (let idx = 0; idx < rawItems.length; idx++) {
    const row = rawItems[idx];
    if (!row || typeof row !== "object") continue;
    const name = stripNaverHtml(row.title);
    if (!name) continue;
    const coord = parseNaverCoord(row.mapx, row.mapy);
    const lat = coord?.lat ?? (Number.isFinite(fallbackLat) ? fallbackLat : null);
    const lon = coord?.lon ?? (Number.isFinite(fallbackLon) ? fallbackLon : null);
    if (lat == null || lon == null) continue;

    const category = stripNaverHtml(row.category);
    const roadAddress = stripNaverHtml(row.roadAddress);
    const address = stripNaverHtml(row.address);
    out.push({
      id: `naver_${idx}_${Math.round(lat * 1e5)}_${Math.round(lon * 1e5)}`,
      name,
      kind: classifyNaverDropoffKind(name, category),
      category: category || "분리수거 회수 거점",
      address: roadAddress || address || "네이버 지도 위치 확인",
      telephone: stripNaverHtml(row.telephone),
      link: typeof row.link === "string" && /^https?:\/\//i.test(row.link) ? row.link : "",
      lat,
      lon,
      source: "naver-local",
    });
  }
  return out;
}

export function resolveNaverCredentials(env = {}) {
  const clientId = String(env.NAVER_CLIENT_ID || env.NAVER_SEARCH_CLIENT_ID || "").trim();
  const clientSecret = String(env.NAVER_CLIENT_SECRET || env.NAVER_SEARCH_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export async function queryNaverLocalApi({
  query,
  display = 5,
  fallbackLat = null,
  fallbackLon = null,
  env = {},
  fetchImpl = (...args) => globalThis.fetch(...args),
  circuit = null,
  timeoutMs = 6500,
}) {
  const cleanQuery = String(query ?? "").trim().slice(0, 100);
  if (cleanQuery.length < 2) {
    return {
      status: 400,
      body: {
        ok: false,
        error: {
          code: "INVALID_QUERY",
          message: "검색어는 2글자 이상 입력해 주세요.",
        },
      },
    };
  }

  const creds = resolveNaverCredentials(env);
  if (!creds) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        items: [],
        error: {
          code: "NAVER_API_NOT_CONFIGURED",
          message: "서버 환경변수(NAVER_CLIENT_ID, NAVER_CLIENT_SECRET)를 설정하면 네이버 실시간 장소 검색이 활성화됩니다.",
        },
      },
    };
  }

  if (circuit && !circuit.canExecute()) {
    return {
      status: 503,
      headers: { "Retry-After": "30" },
      body: {
        ok: false,
        degraded: true,
        items: [],
        circuit: circuit.snapshot(),
        error: {
          code: "CIRCUIT_OPEN",
          message: "네이버 검색 API가 잠시 혼잡합니다. 잠시 뒤 다시 시도해 주세요.",
        },
      },
    };
  }

  const boundedDisplay = Math.min(5, Math.max(1, Math.round(Number(display) || 5)));
  const upstreamUrl = new URL(NAVER_LOCAL_SEARCH_ENDPOINT);
  upstreamUrl.searchParams.set("query", cleanQuery);
  upstreamUrl.searchParams.set("display", String(boundedDisplay));
  upstreamUrl.searchParams.set("start", "1");
  upstreamUrl.searchParams.set("sort", "random");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const upstream = await fetchImpl(upstreamUrl.toString(), {
      method: "GET",
      signal: ctrl.signal,
      headers: {
        "X-Naver-Client-Id": creds.clientId,
        "X-Naver-Client-Secret": creds.clientSecret,
        Accept: "application/json",
      },
    });
    if (!upstream.ok) {
      if (upstream.status >= 500 || upstream.status === 429) circuit?.recordFailure();
      return {
        status: upstream.status === 401 || upstream.status === 403 ? 502 : 502,
        body: {
          ok: false,
          items: [],
          error: {
            code: upstream.status === 401 || upstream.status === 403 ? "NAVER_AUTH_FAILED" : "UPSTREAM_ERROR",
            message: `네이버 검색 API 응답 오류 (HTTP ${upstream.status})`,
          },
        },
      };
    }

    const raw = await upstream.json();
    const items = normalizeNaverLocalItems(raw?.items, fallbackLat, fallbackLon);
    circuit?.recordSuccess();
    return {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=180, s-maxage=600, stale-while-revalidate=1800",
      },
      body: {
        ok: true,
        configured: true,
        source: "naver-local",
        query: cleanQuery,
        count: items.length,
        items,
      },
    };
  } catch (err) {
    circuit?.recordFailure();
    const isTimeout = err?.name === "AbortError";
    return {
      status: isTimeout ? 504 : 502,
      body: {
        ok: false,
        items: [],
        error: {
          code: isTimeout ? "UPSTREAM_TIMEOUT" : "UPSTREAM_FETCH_ERROR",
          message: isTimeout
            ? "네이버 검색 API 응답 시간이 초과됐어요."
            : "네이버 검색 API에 연결하지 못했어요.",
        },
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
