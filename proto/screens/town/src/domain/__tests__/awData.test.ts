import { describe, expect, it } from "vitest";
import seoulSource from "../../../../home/seoul-data.js?raw";
import {
  AW_RECORDS_KEY,
  AW_REGION_KEY,
  DEMO_TOWN_LEVEL,
  mapHomeCat,
  parseRecords,
  parseRegion,
  SEOUL_DISTRICTS,
  summarizeRecords,
} from "@/domain/awData";
import { computeTown8Stage } from "@/domain/jiguPetAgent";
import { resolveRegionSpatialData } from "@/domain/localDropoff";
import { computeEcoImpact, computeVillageGrowth } from "@/domain/villageGrowth";

const INJECTED_RECORDS = JSON.stringify([
  {
    id: "t1",
    at: "2026-12-18T05:00:00.000Z",
    items: [
      { name: "투명 페트병", material: "페트", cat: "pet", bin: "투명 페트병", spr: "pet" },
      { name: "맥주 캔", material: "알루미늄", cat: "can", bin: "캔류", spr: "can" },
    ],
  },
]);

const summarize = (raw: string | null) => summarizeRecords(parseRecords(raw));

describe("aw.records 읽기", () => {
  it("기록이 없으면 시연 Lv.8 상태이고 실제 배출은 0회다", () => {
    for (const raw of [null, "", "{깨진 json", "{}", '"문자열"', "[]"]) {
      const s = summarize(raw);
      expect(s.isDemo).toBe(true);
      expect(s.disposals).toBe(0);
    }
    expect(DEMO_TOWN_LEVEL).toBe(8);
    expect(computeTown8Stage(0).level).toBe(1);
  });

  it("기록 1개·품목 2개는 배출 1회이고 도감에 두 품목이 반영된다", () => {
    const s = summarize(INJECTED_RECORDS);
    expect(s.isDemo).toBe(false);
    expect(s.disposals).toBe(1);
    expect(s.categoryCounts.get("pet")).toBe(1);
    expect(s.categoryCounts.get("can")).toBe(1);
    expect(s.itemNames.get("pet")).toEqual(["투명 페트병"]);
    expect(s.itemNames.get("can")).toEqual(["맥주 캔"]);
    expect(computeTown8Stage(s.disposals).level).toBe(2);
    expect(computeVillageGrowth(s.disposals).stage).toBe(2);
    expect(computeEcoImpact(s.items.map((i) => i.cat), s.disposals).completedDisposals).toBe(1);
  });

  it("같은 id의 기록은 먼저 나온 것 하나만 센다", () => {
    const dup = JSON.stringify([
      { id: "a", at: "x", items: [{ name: "투명 페트병", material: "페트", cat: "pet", bin: "b", spr: "pet" }] },
      { id: "a", at: "y", items: [{ name: "맥주 캔", material: "금속", cat: "can", bin: "b", spr: "can" }] },
      { id: "b", at: "z", items: [{ name: "택배 상자", material: "골판지", cat: "paper", bin: "b", spr: "box" }] },
    ]);
    const s = summarize(dup);
    expect(s.disposals).toBe(2);
    expect(s.categoryCounts.get("can")).toBeUndefined();
    expect(s.records[0].items[0].name).toBe("투명 페트병");
  });

  it("id가 없거나 품목이 없는 기록은 건너뛴다", () => {
    const raw = JSON.stringify([
      { at: "x", items: [{ name: "a", cat: "pet" }] },
      { id: "no-items", at: "x", items: [] },
      { id: "bad-items", at: "x", items: "pet" },
      null,
      { id: "ok", at: "x", items: [{ name: "페트", cat: "pet" }, { cat: "pet" }] },
    ]);
    const s = summarize(raw);
    expect(s.disposals).toBe(1);
    expect(s.items).toHaveLength(1);
  });

  it("홈의 10개 분류는 모두 우리 동네 분류로 옮기고 모르는 값은 일반으로 둔다", () => {
    for (const cat of ["paper", "general", "can", "carton", "vinyl", "pet", "plastic", "styro", "special", "bulky"]) {
      expect(mapHomeCat(cat, "재질")).toBe(cat);
    }
    expect(mapHomeCat("can", "유리")).toBe("glass");
    expect(mapHomeCat("unknown")).toBe("general");
    expect(mapHomeCat(undefined)).toBe("general");
    expect(mapHomeCat(42)).toBe("general");
    const s = summarize(JSON.stringify([{ id: "m", at: "x", items: [{ name: "이름 없는 분류" }, { name: "새 분류", cat: "future" }] }]));
    expect(s.categoryCounts.get("general")).toBe(2);
  });
});

describe("aw.region 읽기", () => {
  it("dobong:all은 도봉구이고 시연 지역이 아니다", () => {
    const r = parseRegion("dobong:all");
    expect(r.districtId).toBe("dobong");
    expect(r.ruleId).toBe("서울특별시 도봉구");
    expect(r.isDemo).toBe(false);
    expect(parseRegion(" Dobong:안씨동 ").districtId).toBe("dobong");
  });

  it("없거나 알 수 없는 값은 예시 지역(관악구)이다", () => {
    for (const raw of [null, "", "unknown:all", ":all", "constructor:all"]) {
      const r = parseRegion(raw);
      expect(r.isDemo).toBe(true);
      expect(r.districtId).toBeNull();
      expect(r.ruleId).toBe("서울특별시 관악구");
    }
  });

  it("홈·가이드 seoul-data.js의 서울 25개 구가 모두 지도 지역으로 이어진다", () => {
    const fromData = [...seoulSource.matchAll(/^\s{4}id: '([a-z]+)', name: '([^']+)'/gm)].map((m) => [m[1], m[2]]);
    expect(fromData).toHaveLength(25);
    for (const [id, name] of fromData) {
      const r = parseRegion(`${id}:all`);
      expect(r.isDemo, id).toBe(false);
      expect(r.sigungu, id).toBe(name);
      const spatial = resolveRegionSpatialData({ id: r.ruleId, sido: r.sido, sigungu: r.sigungu }, null);
      expect(spatial.label).toBe(`서울특별시 ${name}`);
      expect(spatial.dropoffs.length).toBeGreaterThan(0);
    }
    expect(Object.keys(SEOUL_DISTRICTS).sort()).toEqual(fromData.map(([id]) => id).sort());
  });
});

describe("localStorage 읽기 전용", () => {
  it("읽어도 aw.records·aw.region 원문이 바뀌지 않고 쓰기 호출이 없다", () => {
    const data = new Map([
      [AW_RECORDS_KEY, INJECTED_RECORDS],
      [AW_REGION_KEY, "dobong:all"],
    ]);
    const calls: string[] = [];
    const store = {
      getItem: (k: string) => (calls.push(`get:${k}`), data.get(k) ?? null),
      setItem: (k: string) => calls.push(`set:${k}`),
      removeItem: (k: string) => calls.push(`remove:${k}`),
      clear: () => calls.push("clear"),
    };
    const before = JSON.stringify([...data]);
    summarizeRecords(parseRecords(store.getItem(AW_RECORDS_KEY)));
    parseRegion(store.getItem(AW_REGION_KEY));
    expect(JSON.stringify([...data])).toBe(before);
    expect(calls.filter((c) => !c.startsWith("get:"))).toEqual([]);
  });
});
