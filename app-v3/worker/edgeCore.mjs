/**
 * Areum v3 Pure Web-Standard Edge Backend Core (SSOT)
 * Shared by Cloudflare Workers (`worker/index.ts`) and Vercel Edge/Functions (`api/[...route].ts`).
 * - Pure Fetch API (zero Node-only imports)
 * - SSRF-hardened iCal proxy with upstream Circuit Breaker
 * - Edge-cached Overpass dropoff lookup with SWR & Circuit Breaker
 * - Sliding-window per-IP rate limiting + strict security headers
 * - Agent Hub (Cloudflare KV directly or optional upstream CF_WORKER_ORIGIN proxy on Vercel)
 */

import { createKvStore, createMemoryStore, handleAgentHub, isAgentHubPath } from "./agentHub.mjs";
import { queryNaverLocalApi, resolveNaverCredentials } from "./naverLocal.mjs";

/**
 * Pure Web-Standard Upstash / Vercel KV REST adapter (zero Node deps).
 */
export function createUpstashRestStore(restUrl, restToken, fetchImpl = (...args) => globalThis.fetch(...args)) {
  const base = String(restUrl || "").replace(/\/+$/, "");
  const auth = `Bearer ${restToken}`;
  const run = async (cmd) => {
    const res = await fetchImpl(base, {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
    });
    if (!res.ok) throw new Error(`KV REST HTTP ${res.status}`);
    const body = await res.json();
    return body?.result ?? null;
  };
  return {
    async get(key) {
      const raw = await run(["GET", key]);
      if (raw == null) return null;
      return typeof raw === "string" ? JSON.parse(raw) : raw;
    },
    async put(key, value, ttlSec) {
      const serialized = JSON.stringify(value);
      if (ttlSec && ttlSec > 0) {
        await run(["SET", key, serialized, "EX", String(Math.max(1, Math.ceil(ttlSec)))]);
      } else {
        await run(["SET", key, serialized]);
      }
    },
    async delete(key) {
      await run(["DEL", key]);
    },
  };
}

const TRUSTED_ICAL_HOSTS = [
  "calendar.google.com",
  "calendar.naver.com",
  "outlook.live.com",
  "outlook.office365.com",
  "calendar.kakao.com",
];

const SECURITY_HEADERS = Object.freeze({
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), geolocation=(self)",
});

export class EdgeCircuitBreaker {
  constructor({ failureThreshold = 3, cooldownMs = 30_000, now = () => Date.now() } = {}) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.state = "closed";
    this.failures = 0;
    this.openedAt = 0;
  }

  canExecute() {
    if (this.state === "closed") return true;
    if (this.state === "open" && this.now() - this.openedAt >= this.cooldownMs) {
      this.state = "half_open";
      return true;
    }
    return this.state === "half_open";
  }

  recordSuccess() {
    this.state = "closed";
    this.failures = 0;
    this.openedAt = 0;
  }

  recordFailure() {
    this.failures += 1;
    if (this.state === "half_open" || this.failures >= this.failureThreshold) {
      this.state = "open";
      this.openedAt = this.now();
    }
  }

  snapshot() {
    return {
      state: this.state,
      failures: this.failures,
      cooldownRemainingMs:
        this.state === "open" ? Math.max(0, this.cooldownMs - (this.now() - this.openedAt)) : 0,
    };
  }
}

class IsolateRateLimiter {
  constructor({ limit = 60, windowMs = 60_000, now = () => Date.now() } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
    this.hits = new Map();
  }

  check(key) {
    const t = this.now();
    const cutoff = t - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterS: Math.max(1, Math.ceil((recent[0] + this.windowMs - t) / 1000)) };
    }
    recent.push(t);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterS: 0 };
  }
}

export function isPrivateOrForbiddenHost(hostname) {
  const h = String(hostname ?? "").replace(/^\[|\]$/g, "").toLowerCase().trim();
  if (!h || h === "localhost" || h === "::1" || h === "0.0.0.0") return true;
  if (h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^(fc|fd|fe80|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|::ffff:169\.254\.)/i.test(h)) return true;
  return false;
}

export function isAllowedIcalUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    if (isPrivateOrForbiddenHost(u.hostname)) return null;
    const host = u.hostname.toLowerCase();
    const isTrustedHost =
      TRUSTED_ICAL_HOSTS.some((d) => host === d || host.endsWith(`.${d}`)) ||
      host.endsWith(".icloud.com") ||
      host === "icloud.com";
    const looksLikeIcs = /\.ics(\?|$)/i.test(u.pathname) || u.pathname.includes("/ical/");
    if (!isTrustedHost && !looksLikeIcs) return null;
    return u;
  } catch {
    return null;
  }
}

function isAllowedReturnTo(raw, allowList) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") return false;
    if (allowList.includes("*")) return true;
    return allowList.some((origin) => origin === u.origin || (origin.includes("*") && u.origin.endsWith(origin.replace(/^https?:\/\/\*/, ""))));
  } catch {
    return false;
  }
}

function corsHeaders(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowList = String(env.ALLOWED_ORIGINS || "*")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const matchesOrigin =
    allowList.includes("*") ||
    allowList.includes(origin) ||
    (origin && allowList.some((p) => p.startsWith("https://*.") && origin.startsWith("https://") && origin.endsWith(p.slice("https://*".length))));
  const allowOrigin = matchesOrigin ? origin || "*" : allowList[0] || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Idempotency-Key",
    Vary: "Origin",
    ...SECURITY_HEADERS,
  };
}

function jsonResp(data, status, req, env, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(req, env),
      ...extraHeaders,
    },
  });
}

function clientIpFrom(req) {
  return (
    req.headers.get("CF-Connecting-IP") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export function createAreumEdgeHandler({
  runtime = "edge",
  fetchImpl = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
  rateLimitPerMin = 90,
} = {}) {
  const icalCircuit = new EdgeCircuitBreaker({ failureThreshold: 3, cooldownMs: 30_000, now });
  const overpassCircuit = new EdgeCircuitBreaker({ failureThreshold: 3, cooldownMs: 30_000, now });
  const naverCircuit = new EdgeCircuitBreaker({ failureThreshold: 3, cooldownMs: 30_000, now });
  const rateLimiter = new IsolateRateLimiter({ limit: rateLimitPerMin, windowMs: 60_000, now });
  const ephemeralStore = createMemoryStore();

  function resolveAgentStorage(env) {
    if (env.AGENT_KV) return { mode: "cf-kv", store: createKvStore(env.AGENT_KV) };
    const kvUrl = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
    const kvToken = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
    if (kvUrl && kvToken) {
      return { mode: "vercel-kv", store: createUpstashRestStore(kvUrl, kvToken, fetchImpl) };
    }
    if (env.CF_WORKER_ORIGIN && /^https:\/\/[^/\s]+$/i.test(env.CF_WORKER_ORIGIN)) {
      return { mode: "cf-proxy", store: null };
    }
    return { mode: "ephemeral-memory", store: ephemeralStore };
  }

  async function handleIcalProxy(req, url, env) {
    const rawTarget = url.searchParams.get("url") || "";
    const target = isAllowedIcalUrl(rawTarget.replace(/^webcal:\/\//i, "https://"));
    if (!target) {
      return jsonResp(
        { ok: false, error: "허용된 HTTPS 캘린더(.ics) 주소만 불러올 수 있어요." },
        400,
        req,
        env,
      );
    }
    if (!icalCircuit.canExecute()) {
      return jsonResp(
        { ok: false, error: "캘린더 서버가 일시적으로 불안정해요. 잠시 뒤 다시 시도해 주세요.", circuit: icalCircuit.snapshot() },
        503,
        req,
        env,
      );
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);
    try {
      const upstream = await fetchImpl(target.toString(), {
        signal: ctrl.signal,
        headers: { "User-Agent": "Areum-v3-CalendarProxy/2.0" },
      });
      if (!upstream.ok) {
        if (upstream.status >= 500) icalCircuit.recordFailure();
        return jsonResp({ ok: false, error: `Upstream returned ${upstream.status}` }, 502, req, env);
      }
      const text = await upstream.text();
      if (text.length > 1_200_000) {
        return jsonResp({ ok: false, error: "캘린더 파일 크기가 1.2MB를 초과해요." }, 413, req, env);
      }
      if (!text.includes("BEGIN:VCALENDAR")) {
        return jsonResp({ ok: false, error: "유효한 iCal(VCALENDAR) 응답이 아니에요." }, 422, req, env);
      }
      icalCircuit.recordSuccess();
      return new Response(text, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Cache-Control": "private, max-age=120",
          ...corsHeaders(req, env),
        },
      });
    } catch {
      icalCircuit.recordFailure();
      return jsonResp({ ok: false, error: "캘린더 서버 응답 시간이 초과됐어요." }, 504, req, env);
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleDropoffs(req, url, env) {
    const lat = Number(url.searchParams.get("lat"));
    const lon = Number(url.searchParams.get("lon"));
    const radius = Math.min(2500, Math.max(300, Number(url.searchParams.get("radius")) || 1000));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return jsonResp({ ok: false, error: "올바른 위도(lat)·경도(lon)가 필요해요." }, 400, req, env);
    }
    if (!overpassCircuit.canExecute()) {
      return jsonResp(
        { ok: false, degraded: true, items: [], error: "지도 API가 잠시 혼잡해요. 앱 내 기본 수거함 목록을 먼저 보여드려요." },
        503,
        req,
        env,
        { "Retry-After": "30" },
      );
    }

    const query = `[out:json][timeout:6];(node["amenity"="recycling"](around:${radius},${lat},${lon});way["amenity"="recycling"](around:${radius},${lat},${lon}););out center 20;`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);
    try {
      const upstream = await fetchImpl("https://overpass-api.de/api/interpreter", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!upstream.ok) {
        if (upstream.status >= 500 || upstream.status === 429) overpassCircuit.recordFailure();
        return jsonResp({ ok: false, error: `Overpass returned ${upstream.status}` }, 502, req, env);
      }
      const raw = await upstream.json();
      const items = (raw.elements || []).slice(0, 20).map((el) => ({
        id: `osm_${el.id}`,
        name: el.tags?.name || el.tags?.operator || "주변 재활용 수거함",
        lat: el.lat ?? el.center?.lat ?? lat,
        lon: el.lon ?? el.center?.lon ?? lon,
        accepts: Object.keys(el.tags || {})
          .filter((k) => k.startsWith("recycling:") && el.tags?.[k] === "yes")
          .map((k) => k.replace("recycling:", "")),
        source: "osm-overpass",
      }));
      overpassCircuit.recordSuccess();
      return new Response(JSON.stringify({ ok: true, count: items.length, items }), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
          ...corsHeaders(req, env),
        },
      });
    } catch {
      overpassCircuit.recordFailure();
      return jsonResp({ ok: false, error: "주변 수거함 API 조회 중 오류가 발생했어요." }, 502, req, env);
    } finally {
      clearTimeout(timer);
    }
  }

  return async function handleRequest(req, env = {}) {
    const url = new URL(req.url);
    const hubPath = url.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(req, env) });
    }

    const rate = rateLimiter.check(clientIpFrom(req));
    if (!rate.allowed) {
      return jsonResp(
        { ok: false, error: "요청이 너무 많아요. 잠시 뒤에 다시 시도해 주세요." },
        429,
        req,
        env,
        { "Retry-After": String(rate.retryAfterS) },
      );
    }

    if (isAgentHubPath(hubPath)) {
      const storage = resolveAgentStorage(env);
      if (storage.mode === "cf-proxy") {
        const upstreamUrl = `${env.CF_WORKER_ORIGIN.replace(/\/+$/, "")}${url.pathname}${url.search}`;
        const forwarded = new Request(upstreamUrl, {
          method: req.method,
          headers: req.headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
        });
        return fetchImpl(forwarded);
      }
      if (storage.store) {
        const res = await handleAgentHub(req, {
          store: storage.store,
          env: {
            ALLOWED_ORIGINS: env.ALLOWED_ORIGINS || url.origin,
            PUBLIC_BASE_URL: env.PUBLIC_BASE_URL || url.origin,
          },
          clientIp: clientIpFrom(req),
          maxInboxWaitS: 8,
        });
        if (res) return res;
      }
      return jsonResp(
        { ok: false, error: "에이전트 허브 요청을 처리하지 못했어요." },
        503,
        req,
        env,
      );
    }

    if (hubPath === "/api/health" || hubPath === "/") {
      const storage = resolveAgentStorage(env);
      return jsonResp(
        {
          ok: true,
          service: "areum-v3-edge",
          runtime,
          version: "3.4.0",
          features: {
            icalProxy: true,
            osmDropoff: true,
            naverSearch: Boolean(resolveNaverCredentials(env)),
            googleOAuth: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
            agentHub: true,
            mcp: true,
            agentStorage: storage.mode,
          },
          circuits: {
            ical: icalCircuit.snapshot(),
            overpass: overpassCircuit.snapshot(),
            naver: naverCircuit.snapshot(),
          },
        },
        200,
        req,
        env,
      );
    }

    if (hubPath === "/api/ical-proxy" && req.method === "GET") {
      return handleIcalProxy(req, url, env);
    }
    if (hubPath === "/api/dropoffs" && req.method === "GET") {
      return handleDropoffs(req, url, env);
    }
    if (hubPath === "/api/naver-search" && req.method === "GET") {
      const rawLat = url.searchParams.get("lat");
      const rawLon = url.searchParams.get("lon");
      const fallbackLat = rawLat !== null && rawLat !== "" ? Number(rawLat) : null;
      const fallbackLon = rawLon !== null && rawLon !== "" ? Number(rawLon) : null;
      const result = await queryNaverLocalApi({
        query: url.searchParams.get("query") || "",
        display: url.searchParams.get("display") || 5,
        fallbackLat: Number.isFinite(fallbackLat) ? fallbackLat : null,
        fallbackLon: Number.isFinite(fallbackLon) ? fallbackLon : null,
        env,
        fetchImpl,
        circuit: naverCircuit,
      });
      return jsonResp(result.body, result.status, req, env, result.headers || {});
    }
    if (hubPath === "/api/oauth/google/start" && req.method === "GET") {
      if (!env.GOOGLE_CLIENT_ID) {
        return jsonResp(
          { ok: false, error: "GOOGLE_CLIENT_ID 시크릿이 아직 등록되지 않았어요." },
          501,
          req,
          env,
        );
      }
      const allowList = String(env.ALLOWED_ORIGINS || "*")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const requestedReturn = url.searchParams.get("return_to") || "https://marunn00.github.io/areum-world/";
      const returnTo = isAllowedReturnTo(requestedReturn, allowList)
        ? requestedReturn
        : "https://marunn00.github.io/areum-world/";
      const params = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: `${url.origin}/api/oauth/google/callback`,
        response_type: "token",
        scope: "https://www.googleapis.com/auth/calendar.events",
        include_granted_scopes: "true",
        prompt: "select_account consent",
        state: returnTo,
      });
      return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, 302);
    }

    return jsonResp({ ok: false, error: "Not Found" }, 404, req, env);
  };
}
