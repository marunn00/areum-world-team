import { describe, expect, it } from "vitest";
import { computeEcoImpact, computeVillageGrowth } from "@/domain/villageGrowth";
import { quantizeRgbaToDotArt } from "@/domain/dotArt";
import { PRIMARY_NAV_MODULES, resolvePrimaryTab } from "@/app/moduleRegistry";
import type { DomainEvent } from "@/domain/schemas";
import { createAreumEdgeHandler } from "../../../worker/edgeCore.mjs";

function makeScanEvent(id: string): DomainEvent {
  return {
    id,
    ts: 1700000000000,
    tz_offset_min: -540,
    schema_ver: 1,
    type: "SCAN_RECORDED",
    payload: {
      item: "투명 페트병",
      inputText: "투명 페트병",
      category: "pet",
      baseCategory: "pet",
      material: "PET",
      confidence: 0.9,
      hold: false,
      contamination: false,
      contaminationApplied: false,
      source: "text",
      via: "keyword",
      blobId: null,
      piiBlurred: false,
      topCandidates: [],
      ocrMarks: [],
      barcode: null,
      matchedKey: "투명 페트병",
      steps: ["비우기", "헹구기", "라벨 떼기"],
      caution: "",
      ruleLayer: "national",
    },
  };
}

function makeConfirmedEvent(id: string, scanId: string): DomainEvent {
  return {
    id,
    ts: 1700000000100,
    tz_offset_min: -540,
    schema_ver: 1,
    type: "LABEL_CONFIRMED",
    payload: { scanId, category: "pet" },
  };
}

describe("4탭 구조·환경 보호 효과·Vercel 무설정 엣지 불변식 검증", () => {
  it("하단 주 탭은 분리배출·배출 일정·내 마을·설정 4개이며 상세 화면은 부모 탭으로 귀속된다", () => {
    expect(PRIMARY_NAV_MODULES.map((m) => m.navItem?.id)).toEqual(["home", "local", "room", "settings"]);
    expect(PRIMARY_NAV_MODULES.map((m) => m.navItem?.label)).toEqual(["분리배출", "배출 일정", "내 마을", "설정"]);
    expect(resolvePrimaryTab("rec")).toBe("home");
    expect(resolvePrimaryTab("learn")).toBe("room");
    expect(resolvePrimaryTab("local")).toBe("local");
    expect(resolvePrimaryTab("settings")).toBe("settings");
  });

  it("환경 보호 효과(computeEcoImpact)는 scanId 중복을 제거하고 CO₂·매립지·전력을 결정적으로 계산한다", () => {
    const events: DomainEvent[] = [
      makeScanEvent("s1"),
      makeConfirmedEvent("c1", "s1"),
      makeConfirmedEvent("c1_dup", "s1"),
      {
        id: "c2",
        ts: 1700000000200,
        tz_offset_min: -540,
        schema_ver: 1,
        type: "LABEL_CONFIRMED",
        payload: { scanId: "s2", category: "can" },
      },
    ];
    const impact = computeEcoImpact(events);
    expect(impact.completedDisposals).toBe(2);
    // pet (82g) + can (195g) = 277g = 0.28kg
    expect(impact.co2SavedKg).toBe(0.28);
    expect(impact.landfillSavedG).toBe(28 + 18);
    expect(impact.energySavedWh).toBe(145 + 320);
    expect(impact.byCategory[0]?.category).toBe("can");
    expect(impact.sourceNote.length).toBeGreaterThan(5);
  });

  it("마을 성장은 스캔 기록만으로 오르지 않고 중복 제거된 배출 완료(LABEL_CONFIRMED)로만 오른다", () => {
    const scanOnly = [makeScanEvent("s1"), makeScanEvent("s2"), makeScanEvent("s3")];
    const g0 = computeVillageGrowth(scanOnly);
    expect(g0.completedDisposals).toBe(0);
    expect(g0.stage).toBe(1);

    const dupConfirm = [...scanOnly, makeConfirmedEvent("c1", "s1"), makeConfirmedEvent("c2", "s1")];
    const g1 = computeVillageGrowth(dupConfirm);
    expect(g1.completedDisposals).toBe(1);
    expect(g1.stage).toBe(2);

    const fiveDone = Array.from({ length: 5 }, (_, i) => makeConfirmedEvent(`c_${i}`, `s_${i}`));
    const g3 = computeVillageGrowth(fiveDone);
    expect(g3.completedDisposals).toBe(5);
    expect(g3.stage).toBe(3);
  });

  it("사진 도트 변환기는 투명 픽셀을 '.'으로, 불투명 RGBA를 팔레트 인덱스로 결정적 양자화한다", () => {
    const size = 8;
    const rgba = new Uint8ClampedArray(size * size * 4);
    // 픽셀 0: 완전 투명, 픽셀 1: 순수 검정, 픽셀 2: 순수 흰색
    rgba[4] = 0; rgba[5] = 0; rgba[6] = 0; rgba[7] = 255;
    rgba[8] = 255; rgba[9] = 255; rgba[10] = 255; rgba[11] = 255;
    const item = quantizeRgbaToDotArt(rgba, size, "테스트 병", 1700000000000);
    expect(item.size).toBe(8);
    expect(item.grid.length).toBe(64);
    expect(item.grid[0]).toBe(".");
    expect(item.grid[1]).toBe("0");
    expect(item.grid[2]).toBe("1");
  });

  it("Cloudflare/Vercel 공용 edgeCore는 /api/health 응답과 SSRF 사설 IP 차단을 강제한다", async () => {
    const handler = createAreumEdgeHandler({ runtime: "vercel-edge" });
    const healthRes = await handler(new Request("https://areum.example/api/health"), {});
    expect(healthRes.status).toBe(200);
    const health = await healthRes.json();
    expect(health.ok).toBe(true);
    expect(health.runtime).toBe("vercel-edge");
    expect(health.features?.icalProxy).toBe(true);
    expect(health.features?.osmDropoff).toBe(true);
    expect(health.features?.mcp).toBe(true);
    expect(health.features?.agentStorage).toBe("ephemeral-memory");

    const oauthMetaRes = await handler(
      new Request("https://areum.example/.well-known/oauth-protected-resource"),
      {},
    );
    expect(oauthMetaRes.status).toBe(200);
    expect((await oauthMetaRes.json()).resource).toBe("https://areum.example/mcp");

    const kvHealthRes = await handler(
      new Request("https://areum.example/api/health"),
      { KV_REST_API_URL: "https://kv.example", KV_REST_API_TOKEN: "tok" },
    );
    expect((await kvHealthRes.json()).features?.agentStorage).toBe("vercel-kv");

    const ssrfHttpRes = await handler(
      new Request("https://areum.example/api/ical-proxy?url=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data"),
      {},
    );
    expect(ssrfHttpRes.status).toBe(400);
    expect((await ssrfHttpRes.json()).ok).toBe(false);

    const ssrfHttpsPrivateRes = await handler(
      new Request("https://areum.example/api/ical-proxy?url=https%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data"),
      {},
    );
    expect(ssrfHttpsPrivateRes.status).toBe(400);
    expect((await ssrfHttpsPrivateRes.json()).ok).toBe(false);
  });
});
