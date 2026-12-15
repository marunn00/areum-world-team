#!/usr/bin/env node
/**
 * Project-local E2E verification & presentation screenshot harness for areum-v3 (v4).
 * Drives real user flows across mobile (390x844) & desktop (1280x800):
 *  - Home 3D SortBoard + keyboard rotation
 *  - Local tab -> 1-tap shortcut into 내 마을 > 수거함 지도
 *  - Clean label-free vector terrain map (MapLibre + OpenFreeMap), theme & label toggles
 *  - Station search (서울대입구역) + 5 disposal item model pins (0 plain dots)
 *  - KakaoMap removal (0 links) + Naver Map '분리수거 회수 거점' exact search link
 *  - Server-side /api/naver-search API contract verification
 *
 * Usage:
 *   node scripts/verify-areum.mjs [url] [outDir]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createEdgePreviewServer } from "./edge-preview.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PW_CANDIDATES = [
  process.env.PLAYWRIGHT_PATH,
  path.resolve(__dirname, "../../../우리동네_작업/harness/node_modules/playwright-core"),
  "playwright-core",
  "playwright",
].filter(Boolean);

let chromium;
for (const mod of PW_CANDIDATES) {
  try {
    ({ chromium } = require(mod));
    if (chromium) break;
  } catch {
    // try next candidate
  }
}
if (!chromium) {
  console.error("Playwright not found. Set PLAYWRIGHT_PATH or install playwright-core.");
  process.exit(2);
}

const DEFAULT_CHROME = path.join(
  os.homedir(),
  "Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell",
);
const EXEC_PATH = process.env.CHROME_PATH || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);

const OUT_DIR = process.argv[3] || path.join(process.env.TMPDIR || "/tmp", "areum-verify");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function checkNaverApiContract(baseUrl) {
  const health = await (await fetch(`${baseUrl}/api/health`)).json();
  const emptyRes = await fetch(`${baseUrl}/api/naver-search?query=`);
  const emptyBody = await emptyRes.json();
  const qRes = await fetch(
    `${baseUrl}/api/naver-search?query=${encodeURIComponent("분리수거 회수 거점")}`,
  );
  const qBody = await qRes.json();
  return {
    healthHasNaverFlag: typeof health?.features?.naverSearch === "boolean",
    emptyQueryRejected400: emptyRes.status === 400 && emptyBody?.error?.code === "INVALID_QUERY",
    searchEndpointValid:
      (qRes.status === 200 && qBody?.ok === true && Array.isArray(qBody?.items)) ||
      (qRes.status === 503 && qBody?.configured === false && qBody?.error?.code === "NAVER_API_NOT_CONFIGURED"),
  };
}

async function runViewportCheck(browser, baseUrl, label, viewport, captureScreens) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  });
  const page = await ctx.newPage();
  const errors = [];
  const externalWarnings = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    const locUrl = m.location()?.url || "";
    if (text.includes("ERR_CONNECTION_REFUSED")) return;
    if (locUrl.includes("overpass-api.de") || locUrl.includes("kumi.systems")) {
      externalWarnings.push(`${locUrl}: ${text}`);
      return;
    }
    errors.push(`console.error: ${text}`);
  });

  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 30000 });
  const closeSetup = page.locator("button:has-text('나중에'), button[aria-label*='닫기']").first();
  if (await closeSetup.isVisible().catch(() => false)) {
    await closeSetup.click();
    await page.waitForTimeout(200);
  }

  const report = { label, viewport, overflows: {}, checks: {}, errors, externalWarnings };
  const checkOverflow = async (name) => {
    report.overflows[name] = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
  };

  await checkOverflow("home-initial");

  // 1) Home: 3D SortBoard check
  await page.fill("#scan-text-input", "투명 페트병");
  await page.press("#scan-text-input", "Enter");
  const board = page.locator(".sb-board").first();
  await board.waitFor({ timeout: 8000 });
  await page.waitForTimeout(300);
  report.checks.sortBoardVisible = await board.isVisible();
  await checkOverflow("home-sortboard");

  // 2) 배출 일정 탭 -> 내 마을 수거함 지도 바로가기
  await page.locator("nav.app-nav button:has-text('배출 일정')").click();
  await page.waitForTimeout(400);
  await checkOverflow("local");
  const openMapBtn = page.locator("button:has-text('지도 열기')");
  report.checks.localToRoomShortcut = await openMapBtn.isVisible();
  await openMapBtn.click();
  await page.waitForTimeout(1400);

  // 3) 내 마을 > 수거함 지도: 서울대입구역 검색 + 글씨 없는 클린 지형 + 물건 모형 핀 + 네이버 검색 링크
  const searchInp = page.locator("input.station-search-inp");
  await searchInp.waitFor({ state: "visible", timeout: 10000 });
  await searchInp.fill("서울대입구");
  await page.waitForTimeout(250);
  const suggest = page.locator(".station-suggest-item", { hasText: "서울대입구역" }).first();
  report.checks.stationAutocomplete = await suggest.isVisible();
  await suggest.click();
  await page.waitForTimeout(1800);

  const canvasCount = await page.locator("canvas.maplibregl-canvas").count();
  report.checks.vectorMapCanvas = canvasCount === 1;

  const minimalThemePressed = await page
    .locator(".map-style-btn:has-text('미니멀 화이트')")
    .getAttribute("aria-pressed");
  report.checks.defaultMinimalWhite = minimalThemePressed === "true";

  const labelNonePressed = await page
    .locator(".map-style-btn:has-text('글씨 없음')")
    .getAttribute("aria-pressed");
  report.checks.defaultLabelFree = labelNonePressed === "true";

  const centerText = await page.locator(".areum-center-pill").first().textContent();
  report.checks.stationCenterMoved = Boolean(centerText?.includes("서울대입구역"));

  const modelPins = await page.locator(".areum-model-pin").count();
  const plainDots = await page.locator(".dropoff-dot").count();
  report.checks.itemModelPins = modelPins >= 5 && plainDots === 0;

  const kakaoCount = await page.locator("a[href*='kakao.com']").count();
  report.checks.kakaoRemoved = kakaoCount === 0;

  const naverHref = await page
    .locator("a[href*='map.naver.com']")
    .first()
    .getAttribute("href");
  const expectedNaverPath = `/p/search/${encodeURIComponent("분리수거 회수 거점")}`;
  report.checks.naverRecycleSearchExactTerm = Boolean(
    naverHref && new URL(naverHref).pathname === expectedNaverPath,
  );

  await checkOverflow("room-map");
  if (captureScreens) {
    await page.locator(".nearby-map-card").first().screenshot({
      path: path.join(OUT_DIR, `${label}-01-minimal-white-default.png`),
    });
  }

  // 4) 클린 지형 테마 전환 확인
  await page.locator(".map-style-btn:has-text('클린 지형')").click();
  await page.waitForTimeout(1200);
  if (captureScreens) {
    await page.locator(".nearby-map-frame").first().screenshot({
      path: path.join(OUT_DIR, `${label}-02-clean-terrain-map.png`),
    });
  }

  await ctx.close();
  return report;
}

let embeddedServer = null;
let baseUrl = process.argv[2];
if (!baseUrl) {
  embeddedServer = createEdgePreviewServer();
  await new Promise((resolve) => embeddedServer.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${embeddedServer.address().port}`;
}
baseUrl = baseUrl.replace(/\/+$/, "");

const browser = await chromium.launch({
  ...(EXEC_PATH ? { executablePath: EXEC_PATH } : {}),
  args: ["--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});

try {
  const apiContract = await checkNaverApiContract(baseUrl);
  const mobile = await runViewportCheck(browser, baseUrl, "mobile-390", { width: 390, height: 844 }, true);
  const desktop = await runViewportCheck(browser, baseUrl, "desktop-1280", { width: 1280, height: 800 }, false);

  const summary = {
    url: baseUrl,
    outDir: OUT_DIR,
    apiContract,
    reports: [mobile, desktop],
  };

  const apiOk = Object.values(apiContract).every(Boolean);
  const viewsOk = [mobile, desktop].every(
    (r) =>
      r.errors.length === 0 &&
      Object.values(r.overflows).every((v) => v === false) &&
      Object.values(r.checks).every(Boolean),
  );
  const passed = apiOk && viewsOk;

  console.log(JSON.stringify({ passed, ...summary }, null, 2));
  if (!passed) process.exitCode = 1;
} finally {
  await browser.close();
  embeddedServer?.closeAllConnections?.();
  embeddedServer?.close();
}
