import type { CategoryId } from "./schemas";

export const AW_RECORDS_KEY = "aw.records";
export const AW_REGION_KEY = "aw.region";

/** 기록이 하나도 없을 때 시연용으로 보여 주는 마을 단계 */
export const DEMO_TOWN_LEVEL = 8;

export interface AwItem {
  name: string;
  material: string;
  cat: CategoryId;
  bin: string;
  spr: string | null;
}

export interface AwRecord {
  id: string;
  at: string;
  items: AwItem[];
}

export interface AwSummary {
  records: AwRecord[];
  /** 기록 1개 = 배출 1회 (같은 id는 한 번만) */
  disposals: number;
  /** 유효한 기록이 하나도 없을 때만 시연 상태 */
  isDemo: boolean;
  categoryCounts: Map<CategoryId, number>;
  itemNames: Map<CategoryId, string[]>;
  /** 모든 품목(최근 기록 순) */
  items: AwItem[];
}

const HOME_CATS: ReadonlySet<string> = new Set([
  "paper", "general", "can", "carton", "vinyl", "pet", "plastic", "styro", "special", "bulky",
]);

/** 홈의 cat을 우리 동네 분류로 옮긴다. 홈은 유리병을 can 통에 묶으므로 재질이 유리인 can만 glass로 나눈다. 모르는 값은 일반. */
export function mapHomeCat(cat: unknown, material?: unknown): CategoryId {
  if (typeof cat !== "string" || !HOME_CATS.has(cat)) return "general";
  if (cat === "can" && typeof material === "string" && material.includes("유리")) return "glass";
  return cat as CategoryId;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function toItem(raw: Record<string, unknown>): AwItem | null {
  const name = str(raw.name).trim();
  if (!name) return null;
  return {
    name,
    material: str(raw.material),
    cat: mapHomeCat(raw.cat, raw.material),
    bin: str(raw.bin),
    spr: typeof raw.spr === "string" ? raw.spr : null,
  };
}

/** localStorage 원문을 안전하게 읽는다. 없는 키·빈 문자열·깨진 JSON·배열이 아닌 값은 빈 목록. */
export function parseRecords(raw: string | null): AwRecord[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const out: AwRecord[] = [];
  for (const r of parsed) {
    if (!isObj(r) || typeof r.id !== "string" || r.id === "" || seen.has(r.id) || !Array.isArray(r.items)) continue;
    const items = r.items.filter(isObj).map(toItem).filter((i): i is AwItem => i !== null);
    if (items.length === 0) continue;
    seen.add(r.id);
    out.push({ id: r.id, at: str(r.at), items });
  }
  return out;
}

export function summarizeRecords(records: AwRecord[]): AwSummary {
  const categoryCounts = new Map<CategoryId, number>();
  const itemNames = new Map<CategoryId, string[]>();
  const items: AwItem[] = [];
  for (const rec of records) {
    for (const it of rec.items) {
      items.push(it);
      categoryCounts.set(it.cat, (categoryCounts.get(it.cat) ?? 0) + 1);
      const names = itemNames.get(it.cat) ?? [];
      if (!names.includes(it.name)) names.push(it.name);
      itemNames.set(it.cat, names);
    }
  }
  return { records, disposals: records.length, isDemo: records.length === 0, categoryCounts, itemNames, items };
}

/** 홈·가이드 seoul-data.js의 서울 25개 자치구 관리구역 id */
export const SEOUL_DISTRICTS: Readonly<Record<string, string>> = {
  jongno: "종로구",
  jung: "중구",
  yongsan: "용산구",
  seongdong: "성동구",
  gwangjin: "광진구",
  dongdaemun: "동대문구",
  jungnang: "중랑구",
  seongbuk: "성북구",
  gangbuk: "강북구",
  dobong: "도봉구",
  nowon: "노원구",
  eunpyeong: "은평구",
  seodaemun: "서대문구",
  mapo: "마포구",
  yangcheon: "양천구",
  gangseo: "강서구",
  guro: "구로구",
  geumcheon: "금천구",
  yeongdeungpo: "영등포구",
  dongjak: "동작구",
  gwanak: "관악구",
  seocho: "서초구",
  gangnam: "강남구",
  songpa: "송파구",
  gangdong: "강동구",
};

export interface AwRegion {
  /** 알 수 없거나 비어 있으면 null */
  districtId: string | null;
  sido: string;
  sigungu: string;
  /** regional_rules.json·수거함 자료의 지역 id */
  ruleId: string;
  /** 설정된 지역이 없어 예시 지역을 쓰는 중 */
  isDemo: boolean;
}

const SIDO = "서울특별시";
const DEMO_DISTRICT = "gwanak";

/** `dobong:all` 같은 관리구역 id에서 구 id만 뽑는다. */
export function parseRegion(raw: string | null): AwRegion {
  const id = (raw ?? "").split(":")[0].trim().toLowerCase();
  const known = Object.hasOwn(SEOUL_DISTRICTS, id);
  const districtId = known ? id : DEMO_DISTRICT;
  const sigungu = SEOUL_DISTRICTS[districtId];
  return { districtId: known ? id : null, sido: SIDO, sigungu, ruleId: `${SIDO} ${sigungu}`, isDemo: !known };
}
