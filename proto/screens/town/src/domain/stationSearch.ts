import { searchAddress } from "./liveWorld";
import type { DropoffPoint } from "./localDropoff";

export interface StationPlace {
  id: string;
  name: string;
  subLabel: string;
  lat: number;
  lon: number;
  source: "preset" | "osm";
  aliases?: string[];
}

export const POPULAR_STATIONS: StationPlace[] = [
  { id: "st_snu", name: "서울대입구역", subLabel: "서울 관악구 · 2호선", lat: 37.4812, lon: 126.9527, source: "preset", aliases: ["설입", "서울대입구", "관악구청"] },
  { id: "st_gangnam", name: "강남역", subLabel: "서울 강남·서초 · 2호선·신분당", lat: 37.4979, lon: 127.0276, source: "preset", aliases: ["강남"] },
  { id: "st_hongdae", name: "홍대입구역", subLabel: "서울 마포구 · 2호선·경의중앙", lat: 37.5572, lon: 126.9245, source: "preset", aliases: ["홍대", "홍대입구"] },
  { id: "st_jamsil", name: "잠실역", subLabel: "서울 송파구 · 2·8호선", lat: 37.5133, lon: 127.1001, source: "preset", aliases: ["잠실"] },
  { id: "st_seongsu", name: "성수역", subLabel: "서울 성동구 · 2호선", lat: 37.5446, lon: 127.056, source: "preset", aliases: ["성수"] },
];

export const KOREAN_STATIONS: StationPlace[] = [
  ...POPULAR_STATIONS,
  { id: "st_nakseong", name: "낙성대역", subLabel: "서울 관악구 · 2호선", lat: 37.4769, lon: 126.9637, source: "preset", aliases: ["낙성대"] },
  { id: "st_sillim", name: "신림역", subLabel: "서울 관악구 · 2호선·신림선", lat: 37.4843, lon: 126.9296, source: "preset", aliases: ["신림"] },
  { id: "st_bongcheon", name: "봉천역", subLabel: "서울 관악구 · 2호선", lat: 37.4824, lon: 126.9419, source: "preset", aliases: ["봉천"] },
  { id: "st_sadang", name: "사당역", subLabel: "서울 동작·서초 · 2·4호선", lat: 37.4765, lon: 126.9816, source: "preset", aliases: ["사당"] },
  { id: "st_yeoksam", name: "역삼역", subLabel: "서울 강남구 · 2호선", lat: 37.5006, lon: 127.0365, source: "preset", aliases: ["역삼"] },
  { id: "st_seolleung", name: "선릉역", subLabel: "서울 강남구 · 2호선·수인분당", lat: 37.5045, lon: 127.049, source: "preset", aliases: ["선릉"] },
  { id: "st_samsung", name: "삼성역", subLabel: "서울 강남구 · 2호선", lat: 37.5088, lon: 127.0631, source: "preset", aliases: ["삼성", "코엑스"] },
  { id: "st_gyodae", name: "교대역", subLabel: "서울 서초구 · 2·3호선", lat: 37.4934, lon: 127.0141, source: "preset", aliases: ["교대"] },
  { id: "st_sinchon", name: "신촌역", subLabel: "서울 서대문구 · 2호선", lat: 37.5551, lon: 126.9369, source: "preset", aliases: ["신촌"] },
  { id: "st_hapjeong", name: "합정역", subLabel: "서울 마포구 · 2·6호선", lat: 37.5495, lon: 126.9138, source: "preset", aliases: ["합정"] },
  { id: "st_kondae", name: "건대입구역", subLabel: "서울 광진구 · 2·7호선", lat: 37.5404, lon: 127.0692, source: "preset", aliases: ["건대", "건대입구"] },
  { id: "st_wangsimni", name: "왕십리역", subLabel: "서울 성동구 · 2·5호선", lat: 37.5612, lon: 127.037, source: "preset", aliases: ["왕십리"] },
  { id: "st_seoul", name: "서울역", subLabel: "서울 용산·중구 · 1·4호선·KTX", lat: 37.5547, lon: 126.9707, source: "preset", aliases: ["서울"] },
  { id: "st_cityhall", name: "시청역", subLabel: "서울 중구 · 1·2호선", lat: 37.5657, lon: 126.9769, source: "preset", aliases: ["시청"] },
  { id: "st_jonggak", name: "종각역", subLabel: "서울 종로구 · 1호선", lat: 37.5702, lon: 126.9831, source: "preset", aliases: ["종각", "종로"] },
  { id: "st_gwanghwamun", name: "광화문역", subLabel: "서울 종로구 · 5호선", lat: 37.5716, lon: 126.9765, source: "preset", aliases: ["광화문"] },
  { id: "st_hyehwa", name: "혜화역", subLabel: "서울 종로구 · 4호선", lat: 37.5823, lon: 127.0018, source: "preset", aliases: ["혜화", "대학로"] },
  { id: "st_myeongdong", name: "명동역", subLabel: "서울 중구 · 4호선", lat: 37.5609, lon: 126.9863, source: "preset", aliases: ["명동"] },
  { id: "st_yongsan", name: "용산역", subLabel: "서울 용산구 · 1호선·경의중앙", lat: 37.5299, lon: 126.9648, source: "preset", aliases: ["용산"] },
  { id: "st_yeouido", name: "여의도역", subLabel: "서울 영등포구 · 5·9호선", lat: 37.5216, lon: 126.9242, source: "preset", aliases: ["여의도"] },
  { id: "st_yeongdeungpo", name: "영등포역", subLabel: "서울 영등포구 · 1호선", lat: 37.5156, lon: 126.9076, source: "preset", aliases: ["영등포"] },
  { id: "st_gudi", name: "구로디지털단지역", subLabel: "서울 구로구 · 2호선", lat: 37.4852, lon: 126.9015, source: "preset", aliases: ["구디", "구로디지털"] },
  { id: "st_gadi", name: "가산디지털단지역", subLabel: "서울 금천구 · 1·7호선", lat: 37.4811, lon: 126.8826, source: "preset", aliases: ["가디", "가산디지털"] },
  { id: "st_nowon", name: "노원역", subLabel: "서울 노원구 · 4·7호선", lat: 37.6552, lon: 127.0615, source: "preset", aliases: ["노원"] },
  { id: "st_cheonho", name: "천호역", subLabel: "서울 강동구 · 5·8호선", lat: 37.5384, lon: 127.1238, source: "preset", aliases: ["천호"] },
  { id: "st_mokdong", name: "목동역", subLabel: "서울 양천구 · 5호선", lat: 37.5261, lon: 126.8643, source: "preset", aliases: ["목동"] },
  { id: "st_pangyo", name: "판교역", subLabel: "경기 성남시 · 신분당·경강선", lat: 37.3948, lon: 127.1112, source: "preset", aliases: ["판교"] },
  { id: "st_suwon", name: "수원역", subLabel: "경기 수원시 · 1호선·수인분당", lat: 37.2659, lon: 127.0001, source: "preset", aliases: ["수원"] },
  { id: "st_bupyeong", name: "부평역", subLabel: "인천 부평구 · 1호선·인천1", lat: 37.4895, lon: 126.7245, source: "preset", aliases: ["부평"] },
  { id: "st_seomyeon", name: "서면역", subLabel: "부산 부산진구 · 1·2호선", lat: 35.1578, lon: 129.0592, source: "preset", aliases: ["서면"] },
  { id: "st_busan", name: "부산역", subLabel: "부산 동구 · 1호선·KTX", lat: 35.1152, lon: 129.0422, source: "preset", aliases: ["부산"] },
  { id: "st_dongdaegu", name: "동대구역", subLabel: "대구 동구 · 1호선·KTX", lat: 35.8778, lon: 128.6285, source: "preset", aliases: ["동대구", "대구"] },
  { id: "st_daejeon", name: "대전역", subLabel: "대전 동구 · 1호선·KTX", lat: 36.3324, lon: 127.4342, source: "preset", aliases: ["대전"] },
  { id: "st_gwangju", name: "광주송정역", subLabel: "광주 광산구 · 1호선·KTX", lat: 35.1375, lon: 126.7911, source: "preset", aliases: ["광주송정", "송정역"] },
];

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, "");
}

export function matchLocalStations(query: string): StationPlace[] {
  const q = norm(query);
  if (!q) return POPULAR_STATIONS;
  const qNoYeok = q.endsWith("역") && q.length > 1 ? q.slice(0, -1) : q;

  const scored: Array<{ place: StationPlace; score: number }> = [];
  for (const st of KOREAN_STATIONS) {
    const n = norm(st.name);
    const sub = norm(st.subLabel);
    const aliases = (st.aliases ?? []).map(norm);
    let score = 0;
    if (n === q || aliases.includes(q)) score = 100;
    else if (n.startsWith(q) || n.startsWith(qNoYeok)) score = 85;
    else if (aliases.some((a) => a.startsWith(q) || a.startsWith(qNoYeok))) score = 78;
    else if (n.includes(q) || n.includes(qNoYeok)) score = 64;
    else if (sub.includes(q)) score = 45;
    if (score > 0) scored.push({ place: st, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.place).slice(0, 6);
}

export async function searchStationsAndPlaces(query: string): Promise<StationPlace[]> {
  const trimmed = query.trim();
  if (!trimmed) return POPULAR_STATIONS;

  const local = matchLocalStations(trimmed);
  const exactLocal = local.find((st) => norm(st.name) === norm(trimmed));
  if (exactLocal) return local;

  try {
    const osmRows = await searchAddress(trimmed);
    const mapped: StationPlace[] = osmRows.map((r, idx) => ({
      id: `osm_place_${idx}_${r.lat.toFixed(4)}_${r.lon.toFixed(4)}`,
      name: r.name || trimmed,
      subLabel: r.label || r.full || "대한민국",
      lat: r.lat,
      lon: r.lon,
      source: "osm",
    }));

    // Merge without duplicates within ~150m
    const merged: StationPlace[] = [...local];
    for (const item of mapped) {
      const dup = merged.some(
        (m) => Math.abs(m.lat - item.lat) < 0.0015 && Math.abs(m.lon - item.lon) < 0.0015,
      );
      if (!dup) merged.push(item);
    }
    return merged.slice(0, 6);
  } catch {
    return local;
  }
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 10000;
}

/**
 * Generates realistic neighborhood dropoff anchors around any searched station/place
 * covering all 5 disposal item categories so the map is immediately informative.
 */
export function buildStationAnchorDropoffs(centerName: string, lat: number, lon: number): DropoffPoint[] {
  const s = hashSeed(centerName);
  const jitter = (idx: number, scale: number) => ((((s + idx * 53) % 100) / 100) - 0.5) * scale;
  const cleanName = centerName.replace(/\s*\(.*?\)\s*/g, "").trim();

  return [
    {
      id: `st_${s}_nephron`,
      name: `${cleanName} 출구 투명페트·캔 무인회수기`,
      kind: "nephron",
      address: `${cleanName} 인근 광장·보행로`,
      hours: "24시간 운영",
      rewardText: "투명 페트병·알루미늄 캔 개당 10원 적립",
      walkMin: 4,
      dx: 24,
      dz: -22,
      lat: Number((lat + 0.0024 + jitter(1, 0.0005)).toFixed(5)),
      lon: Number((lon + 0.0031 + jitter(2, 0.0005)).toFixed(5)),
      source: "local",
    },
    {
      id: `st_${s}_exchange`,
      name: `${cleanName} 인근 주민센터 종이팩 교환소`,
      kind: "exchange",
      address: `${cleanName} 도보 생활권 행정복지센터`,
      hours: "평일 09:00~18:00",
      rewardText: "우유팩·종이팩 1kg → 재생 화장지 교환",
      walkMin: 5,
      dx: -28,
      dz: 18,
      lat: Number((lat - 0.0024 + jitter(3, 0.0005)).toFixed(5)),
      lon: Number((lon - 0.0033 + jitter(4, 0.0005)).toFixed(5)),
      source: "local",
    },
    {
      id: `st_${s}_battery`,
      name: `${cleanName} 스마트 폐건전지·형광등 수거함`,
      kind: "battery_lamp",
      address: `${cleanName} 주변 주거지·주민편의 거점`,
      hours: "상시 배출 가능",
      rewardText: "폐건전지·폐형광등 안전 분리수거",
      walkMin: 4,
      dx: -24,
      dz: -22,
      lat: Number((lat + 0.0023 + jitter(5, 0.0005)).toFixed(5)),
      lon: Number((lon - 0.0032 + jitter(6, 0.0005)).toFixed(5)),
      source: "local",
    },
    {
      id: `st_${s}_clothes`,
      name: `${cleanName} 헌옷·의류 전용 수거함`,
      kind: "clothes",
      address: `${cleanName} 인근 주거단지 입구`,
      hours: "상시 배출 가능",
      rewardText: "깨끗한 의류·신발·가방 재사용 수거",
      walkMin: 5,
      dx: 26,
      dz: 20,
      lat: Number((lat - 0.0019 + jitter(7, 0.0005)).toFixed(5)),
      lon: Number((lon + 0.0034 + jitter(8, 0.0005)).toFixed(5)),
      source: "local",
    },
    {
      id: `st_${s}_icepack`,
      name: `${cleanName} 아이스팩 재사용 수거 거점`,
      kind: "icepack",
      address: `${cleanName} 인근 전통시장·제로웨이스트 거점`,
      hours: "평일·토 10:00~19:00",
      rewardText: "세척·건조한 젤 아이스팩 무료 재사용",
      walkMin: 6,
      dx: 2,
      dz: 32,
      lat: Number((lat - 0.0036 + jitter(9, 0.0004)).toFixed(5)),
      lon: Number((lon + 0.0002 + jitter(10, 0.0004)).toFixed(5)),
      source: "local",
    },
  ];
}
