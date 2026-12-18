import { z } from "zod";
import type { DropoffKind, DropoffPoint } from "./localDropoff";
import data from "../../public/data/seoul_bins.json";
import { KOREAN_STATIONS, matchLocalStations } from "./stationSearch";

const kind = z.enum(["clothing", "lamp_battery", "nephron", "exchange", "icepack"]);
export type BinKind = z.infer<typeof kind>;
export const binKinds = kind.options;
export const binLabels: Record<BinKind, string> = {
  clothing: "의류",
  lamp_battery: "폐형광등·폐건전지",
  nephron: "무인회수기",
  exchange: "교환·수거소",
  icepack: "아이스팩",
};

const site = z.object({
  id: z.string(),
  address: z.string(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  kind,
}).and(z.union([
  z.object({ name: z.string() }),
  z.object({ dong: z.string(), spots: z.array(z.string()) }),
]));

export type SeoulBin = z.infer<typeof site>;
export type Center = Pick<SeoulBin, "lat" | "lon">;
export const seoulBins = site.array().parse(data.sites);
export const binSources = data.meta;
export const seoulStations = KOREAN_STATIONS.filter(station => station.subLabel.startsWith("서울"));

export function searchSeoulStations(query: string) {
  return matchLocalStations(query).filter(station => seoulStations.includes(station));
}

export function districtCentroid(label: string): Center | null {
  const district = label.replace(/^서울특별시 /, "");
  const bins = seoulBins.filter(({ address }) =>
    address.replace(/^서울특별시 /, "").split(" ")[0] === district
  );
  if (!bins.length) return null;
  return {
    lat: bins.reduce((sum, bin) => sum + bin.lat, 0) / bins.length,
    lon: bins.reduce((sum, bin) => sum + bin.lon, 0) / bins.length,
  };
}

function meters(from: Center, to: Center) {
  const rad = Math.PI / 180;
  const a = Math.sin((to.lat - from.lat) * rad / 2) ** 2 +
    Math.cos(from.lat * rad) * Math.cos(to.lat * rad) *
    Math.sin((to.lon - from.lon) * rad / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

export function nearbyBins(center: Center, filter: BinKind | null, sites = seoulBins) {
  const sorted = sites.filter(bin => !filter || bin.kind === filter)
    .map(bin => {
      const distance = meters(center, bin);
      return { bin, distance, minutes: Math.ceil(distance / 75) };
    })
    .sort((a, b) => a.distance - b.distance);
  const within = sorted.filter(item => item.distance <= 2000);
  return within.length
    ? { results: within, outside: false }
    : { results: sorted.slice(0, 1), outside: true };
}

const DROPOFF_KIND: Record<BinKind, DropoffKind> = {
  clothing: "clothes",
  lamp_battery: "battery_lamp",
  nephron: "nephron",
  exchange: "exchange",
  icepack: "icepack",
};

/** 기준점 2km 안의 수록 수거함(가까운 순, 최대 80곳). 없으면 가장 가까운 1곳만 돌려준다. */
export function staticDropoffs(lat: number, lon: number): DropoffPoint[] {
  const { results } = nearbyBins({ lat, lon }, null);
  return results.slice(0, 80).map(({ bin, minutes }) => ({
    id: bin.id,
    name: "name" in bin ? bin.name : `${bin.dong ? `${bin.dong} ` : ""}${binLabels[bin.kind]}`,
    kind: DROPOFF_KIND[bin.kind],
    address: bin.address,
    hours: "운영 시간은 현장에서 확인해 주세요",
    rewardText: bin.address,
    walkMin: minutes,
    dx: 0,
    dz: 0,
    lat: bin.lat,
    lon: bin.lon,
    source: "local",
  }));
}
