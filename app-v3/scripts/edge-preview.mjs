#!/usr/bin/env node
/**
 * 배포 미리보기 서버: dist 정적 앱 + 같은 주소의 /api 를 Vercel·Cloudflare와 같은 규칙으로 내보낸다.
 *   node scripts/edge-preview.mjs          → http://127.0.0.1:4180 에서 계속 실행
 *   node scripts/edge-preview.mjs --check  → 띄운 뒤 핵심 경로를 호출해 통과/실패를 출력하고 종료
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createAreumEdgeHandler } from "../worker/edgeCore.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const PORT = Number(process.env.PORT || 4180);
const HOST = process.env.HOST || "127.0.0.1";
const CHECK = process.argv.includes("--check");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".onnx": "application/octet-stream",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), geolocation=(self)",
};

function isEdgePath(pathname) {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/mcp" ||
    pathname.startsWith("/oauth/") ||
    pathname.startsWith("/.well-known/oauth-")
  );
}

function cacheControlFor(pathname) {
  if (pathname.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  if (pathname.startsWith("/data/") && pathname.endsWith(".json")) {
    return "public, max-age=3600, stale-while-revalidate=604800";
  }
  return "no-cache";
}

function resolveStatic(pathname) {
  const decoded = decodeURIComponent(pathname);
  const file = path.normalize(path.join(DIST, decoded));
  if (!file.startsWith(DIST + path.sep) && file !== DIST) return null;
  try {
    const stat = fs.statSync(file);
    if (stat.isFile()) return file;
    if (stat.isDirectory()) {
      const index = path.join(file, "index.html");
      if (fs.existsSync(index)) return index;
    }
  } catch {
    return null;
  }
  return null;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

function loadLocalEnv(baseEnv) {
  const merged = { ...baseEnv };
  for (const name of [".env", ".env.local"]) {
    const file = path.join(ROOT, name);
    try {
      if (!fs.existsSync(file)) continue;
      for (const rawLine of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
        if (key && !(key in merged)) merged[key] = val;
      }
    } catch {
      // ignore unreadable env files
    }
  }
  return merged;
}

export function createEdgePreviewServer({ env = loadLocalEnv(process.env) } = {}) {
  const handleEdge = createAreumEdgeHandler({ runtime: "edge-preview" });
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || `${HOST}:${PORT}`}`);
      if (isEdgePath(url.pathname)) {
        const body = req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);
        const webReq = new Request(url, {
          method: req.method,
          headers: Object.entries(req.headers).flatMap(([k, v]) =>
            v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => [k, x]),
          ),
          body,
        });
        const webRes = await handleEdge(webReq, env);
        res.writeHead(webRes.status, { ...SECURITY_HEADERS, ...Object.fromEntries(webRes.headers) });
        res.end(Buffer.from(await webRes.arrayBuffer()));
        return;
      }
      const file = resolveStatic(url.pathname) || (path.extname(url.pathname) ? null : path.join(DIST, "index.html"));
      if (!file || !fs.existsSync(file)) {
        res.writeHead(404, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not Found");
        return;
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
        "Cache-Control": cacheControlFor(url.pathname),
      });
      fs.createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(String(err?.message || err));
    }
  });
}

async function runChecks(base) {
  const checks = [
    ["첫 화면 HTML", "/", (r, t) => r.status === 200 && t.includes('<div id="root">')],
    ["SPA 깊은 경로 → index.html", "/room", (r, t) => r.status === 200 && t.includes('<div id="root">')],
    ["서비스 워커", "/sw.js", (r) => r.status === 200],
    ["PWA manifest", "/manifest.webmanifest", (r) => r.status === 200],
    ["지역 규칙 데이터", "/data/regional_rules.json", (r) => r.status === 200],
    ["엣지 상태 점검 /api/health", "/api/health", (r, t) => {
      const j = JSON.parse(t);
      return r.status === 200 && j.ok === true && j.features?.mcp === true && typeof j.features?.naverSearch === "boolean";
    }],
    ["네이버 검색 계약(빈 검색어 400)", "/api/naver-search?query=", (r, t) => {
      const j = JSON.parse(t);
      return r.status === 400 && j.ok === false && j.error?.code === "INVALID_QUERY";
    }],
    ["네이버 검색 계약('분리수거 회수 거점')", `/api/naver-search?query=${encodeURIComponent("서울대입구역 분리수거 회수 거점")}`, (r, t) => {
      const j = JSON.parse(t);
      if (r.status === 200) return j.ok === true && j.source === "naver-local" && Array.isArray(j.items);
      return r.status === 503 && j.configured === false && j.error?.code === "NAVER_API_NOT_CONFIGURED";
    }],
    ["MCP OAuth 메타데이터", "/.well-known/oauth-protected-resource", (r, t) => r.status === 200 && JSON.parse(t).resource?.endsWith("/mcp")],
    [
      "사설 IP 캘린더 요청 차단",
      "/api/ical-proxy?url=https%3A%2F%2F169.254.169.254%2Fx.ics",
      (r, t) => r.status === 400 && JSON.parse(t).ok === false,
    ],
    ["없는 정적 파일 404", "/assets/does-not-exist.js", (r) => r.status === 404],
  ];
  let failed = 0;
  for (const [name, p, ok] of checks) {
    const r = await fetch(base + p);
    const t = await r.text();
    let pass = false;
    try {
      pass = Boolean(ok(r, t));
    } catch {
      pass = false;
    }
    if (!pass) failed += 1;
    console.log(`${pass ? "PASS" : "FAIL"}  ${name}  (${r.status} ${p})`);
  }
  return failed;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  if (!fs.existsSync(path.join(DIST, "index.html"))) {
    console.error("dist/index.html 이 없습니다. 먼저 `npm run build` 를 실행하세요.");
    process.exit(1);
  }

  const server = createEdgePreviewServer();
  server.listen(CHECK ? 0 : PORT, HOST, async () => {
    const { port } = server.address();
    const base = `http://${HOST}:${port}`;
    if (!CHECK) {
      console.log(`[areum-v3] 배포 미리보기: ${base}`);
      return;
    }
    const failed = await runChecks(base);
    server.close();
    console.log(failed ? `\n${failed}개 실패` : "\n모든 배포 점검 통과");
    process.exit(failed ? 1 : 0);
  });
}
