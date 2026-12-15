import { describe, expect, it } from "vitest";
import { createAreumEdgeHandler } from "../edgeCore.mjs";
import { classifyNaverDropoffKind, parseNaverCoord, stripNaverHtml } from "../naverLocal.mjs";

describe("Naver Local Search API proxy contract (/api/naver-search)", () => {
  it("normalizes Naver HTML tags and 1e7-scaled WGS84 coordinates", () => {
    expect(stripNaverHtml("관악구 &amp; <b>분리수거</b> 회수 거점")).toBe("관악구 & 분리수거 회수 거점");
    expect(parseNaverCoord("1269527000", "374812000")).toEqual({ lat: 37.4812, lon: 126.9527 });
    expect(parseNaverCoord("0", "0")).toBeNull();
    expect(parseNaverCoord("10000000", "10000000")).toBeNull();
    expect(classifyNaverDropoffKind("봉천동 의류수거함", "생활편의")).toBe("clothes");
    expect(classifyNaverDropoffKind("관악구청 폐건전지 수거함", "")).toBe("battery_lamp");
    expect(classifyNaverDropoffKind("청룡동 주민센터 종이팩 교환", "")).toBe("exchange");
    expect(classifyNaverDropoffKind("서울대입구 네프론 무인회수기", "")).toBe("nephron");
  });

  it("rejects empty/short query with 400 INVALID_QUERY", async () => {
    const handler = createAreumEdgeHandler({ runtime: "test" });
    const res = await handler(new Request("https://edge.test/api/naver-search?query=a"), {});
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("INVALID_QUERY");
  });

  it("returns 503 NAVER_API_NOT_CONFIGURED when server secrets are absent", async () => {
    const handler = createAreumEdgeHandler({ runtime: "test" });
    const res = await handler(
      new Request(`https://edge.test/api/naver-search?query=${encodeURIComponent("서울대입구역 분리수거 회수 거점")}`),
      {},
    );
    const body = await res.json();
    expect(res.status).toBe(503);
    expect(body.configured).toBe(false);
    expect(body.error.code).toBe("NAVER_API_NOT_CONFIGURED");
  });

  it("forwards credentials server-side and returns normalized Naver items", async () => {
    let seenHeaders: Record<string, string> = {};
    const mockFetch = async (_url: string, init?: RequestInit) => {
      seenHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          items: [
            {
              title: "서울대입구 <b>분리수거</b> 자원순환 회수 거점",
              category: "공공기관>재활용",
              roadAddress: "서울 관악구 관악로 145",
              telephone: "02-879-5000",
              mapx: "1269527100",
              mapy: "374812300",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const handler = createAreumEdgeHandler({ runtime: "test", fetchImpl: mockFetch });
    const res = await handler(
      new Request(`https://edge.test/api/naver-search?query=${encodeURIComponent("서울대입구역 분리수거 회수 거점")}`),
      { NAVER_CLIENT_ID: "test-id", NAVER_CLIENT_SECRET: "test-secret" },
    );
    const body = await res.json();

    expect(seenHeaders["X-Naver-Client-Id"]).toBe("test-id");
    expect(seenHeaders["X-Naver-Client-Secret"]).toBe("test-secret");
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.source).toBe("naver-local");
    expect(body.items).toHaveLength(1);
    expect(body.items[0].name).toBe("서울대입구 분리수거 자원순환 회수 거점");
    expect(body.items[0].lat).toBeCloseTo(37.48123, 4);
    expect(body.items[0].lon).toBeCloseTo(126.95271, 4);
  });

  it("opens circuit breaker after 3 consecutive upstream failures", async () => {
    const failingFetch = async () => new Response("upstream error", { status: 502 });
    const handler = createAreumEdgeHandler({ runtime: "test", fetchImpl: failingFetch });
    const env = { NAVER_CLIENT_ID: "id", NAVER_CLIENT_SECRET: "sec" };
    const reqUrl = `https://edge.test/api/naver-search?query=${encodeURIComponent("강남역 분리수거 회수 거점")}`;

    for (let i = 0; i < 3; i++) {
      const r = await handler(new Request(reqUrl), env);
      expect(r.status).toBe(502);
    }

    const blocked = await handler(new Request(reqUrl), env);
    const body = await blocked.json();
    expect(blocked.status).toBe(503);
    expect(body.error.code).toBe("CIRCUIT_OPEN");
  });
});
