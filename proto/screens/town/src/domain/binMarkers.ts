/** Points within this distance share one map marker. */
export const MERGE_RADIUS_M = 50;

export const COORDS_NOTE =
  "원본에는 좌표가 없어요. exact는 공공데이터포털 전국휴지통표준데이터와 도로명주소가 같은 행이에요. station은 도로명주소나 세부위치에 적힌 지하철역의 중심(출구가 아니라 역 근처)이에요. road는 같은 구에서 도로명이 같고 좌표종류가 exact인 행들의 중심이에요. station과 road는 대략 위치예요.";

export type CoordPrecision = "exact" | "station" | "road" | "";
export type OfficialLike = [
  string, string, string, string, string,
  number | null, number | null, CoordPrecision,
];
type ShardLike = readonly [string, number, number, string, string, string, string, ...unknown[]];
type DropoffKindName = "recycle" | "battery" | "clothes" | "medicine";
type KindSet = ReadonlySet<DropoffKindName>;

function chosen(kinds: KindSet, kind: string): kind is DropoffKindName {
  return (kind === "recycle" || kind === "battery" || kind === "clothes" || kind === "medicine") && kinds.has(kind);
}

export interface PlaceCounts {
  exact: number;
  station: number;
  road: number;
  unplaced: number;
}

export interface DropoffPoint {
  lat: number;
  lon: number;
  precision: Exclude<CoordPrecision, "">;
  kinds: string[];
  address: string;
  title: string;
}

export interface MergedDropoff {
  lat: number;
  lon: number;
  label: string;
  approximate: boolean;
  count: number;
  kinds: string[];
  precision: Exclude<CoordPrecision, "">;
}

const EARTH_RADIUS_M = 6371000;
const RAD = Math.PI / 180;
const KIND_ORDER = ["recycle", "cigarette", "battery", "clothes", "medicine"];
const KNOWN = new Set<string>(KIND_ORDER);

export function metersBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function roadName(address: string) {
  const trimmed = address.replace(/\s+/g, " ").trim();
  const match = trimmed.match(/^(.+?)\s+\d/);
  return (match ? match[1] : trimmed).replace(/\s+/g, "");
}

/** Longest station name wins. A shop name such as "미아역점" is not a station. */
export function stationOf(text: string, stations: ReadonlyMap<string, readonly [number, number]>) {
  const taken = Array.from({ length: text.length }, () => false);
  let found: string | null = null;
  const names = [...stations.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b, "ko"));
  for (const name of names) {
    const key = `${name}역`;
    let start = text.indexOf(key);
    while (start >= 0) {
      if (text.startsWith("점", start + key.length)) break;
      let overlap = false;
      for (let i = start; i < start + key.length; i++) if (taken[i]) overlap = true;
      if (!overlap) {
        for (let i = start; i < start + key.length; i++) taken[i] = true;
        found ??= name;
        break;
      }
      start = text.indexOf(key, start + 1);
    }
  }
  return found;
}

function round6(value: number) {
  return Math.round(value * 1e6) / 1e6;
}

export function placeOfficialRows(
  rows: readonly OfficialLike[],
  stations: ReadonlyMap<string, readonly [number, number]>,
): { rows: OfficialLike[]; counts: PlaceCounts } {
  const groups = new Map<string, Array<readonly [number, number]>>();
  for (const row of rows) {
    if (row[4] === "general" || row[7] !== "exact" || row[5] === null || row[6] === null) continue;
    const key = `${row[0]}|${roadName(row[1])}`;
    const list = groups.get(key) ?? [];
    list.push([row[5], row[6]]);
    groups.set(key, list);
  }
  const placed = rows.map((row): OfficialLike => {
    if (row[4] === "general" || row[7] !== "" || row[5] !== null || row[6] !== null) return [...row];
    const station = stationOf(`${row[1]} ${row[2]}`, stations);
    const hit = station ? stations.get(station) : undefined;
    if (hit) return [row[0], row[1], row[2], row[3], row[4], round6(hit[0]), round6(hit[1]), "station"];
    const points = groups.get(`${row[0]}|${roadName(row[1])}`);
    if (!points?.length) return [...row];
    const lat = points.reduce((sum, point) => sum + point[0], 0) / points.length;
    const lon = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    return [row[0], row[1], row[2], row[3], row[4], round6(lat), round6(lon), "road"];
  });
  const counts: PlaceCounts = { exact: 0, station: 0, road: 0, unplaced: 0 };
  for (const row of placed) {
    if (row[7] === "exact") counts.exact++;
    else if (row[7] === "station") counts.station++;
    else if (row[7] === "road") counts.road++;
    else counts.unplaced++;
  }
  return { rows: placed, counts };
}

function knownKinds(kind: string) {
  return kind.split("+").filter((part): part is "recycle" | "cigarette" | "battery" | "clothes" | "medicine" => KNOWN.has(part));
}

function shardPoints(rows: readonly ShardLike[], kinds: KindSet): DropoffPoint[] {
  const points: DropoffPoint[] = [];
  for (const [type, lat, lon, name, address, detail, sub] of rows) {
    if (type === "trash" && sub !== "recycle" && sub !== "both") continue;
    const kind = type === "trash" ? "recycle" : type;
    if (!chosen(kinds, kind)) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    points.push({
      lat, lon, precision: "exact", kinds: [kind],
      address: address || name, title: name || detail || address,
    });
  }
  return points;
}

function officialPoints(rows: readonly OfficialLike[], kinds: KindSet): DropoffPoint[] {
  const points: DropoffPoint[] = [];
  for (const [gu, road, detail, , kind, lat, lon, precision] of rows) {
    if (kind === "general" || precision === "" || lat === null || lon === null) continue;
    const parts = knownKinds(kind);
    if (!parts.some(part => chosen(kinds, part))) continue;
    points.push({
      lat, lon, precision, kinds: parts,
      address: `서울특별시 ${gu} ${road}`.trim(),
      title: detail || road,
    });
  }
  return points;
}

function stationCaption(texts: string[]) {
  const names: string[] = [];
  for (const text of texts) {
    for (const match of text.matchAll(/([가-힣A-Za-z0-9]{2,}역)(?!점)/g)) names.push(match[1]);
  }
  if (!names.length) return null;
  names.sort((a, b) => b.length - a.length || a.localeCompare(b, "ko"));
  return `${names[0]} 근처`;
}

function sortKinds(kinds: string[]) {
  return [...new Set(kinds)].sort((a, b) => {
    const ai = KIND_ORDER.indexOf(a);
    const bi = KIND_ORDER.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b, "ko");
  });
}

function comparePoints(a: DropoffPoint, b: DropoffPoint) {
  return a.lat - b.lat || a.lon - b.lon
    || a.address.localeCompare(b.address, "ko")
    || a.title.localeCompare(b.title, "ko")
    || a.kinds.join().localeCompare(b.kinds.join());
}

export function mergeDropoffs(points: readonly DropoffPoint[], radiusM = MERGE_RADIUS_M): MergedDropoff[] {
  const latStep = radiusM / 111320;
  const lonStep = radiusM / (111320 * Math.cos(37.5 * RAD));
  const cell = (lat: number, lon: number) => `${Math.floor(lat / latStep)}:${Math.floor(lon / lonStep)}`;
  type Cluster = { lat: number; lon: number; members: DropoffPoint[] };
  const clusters: Cluster[] = [];
  const buckets = new Map<string, number[]>();
  for (const point of [...points].sort(comparePoints)) {
    const latCell = Math.floor(point.lat / latStep);
    const lonCell = Math.floor(point.lon / lonStep);
    let best = -1;
    let bestDist = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const id of buckets.get(`${latCell + dy}:${lonCell + dx}`) ?? []) {
          const dist = metersBetween(point, clusters[id]);
          if (dist <= radiusM && (dist < bestDist || (dist === bestDist && id < best))) {
            best = id;
            bestDist = dist;
          }
        }
      }
    }
    if (best < 0) {
      const id = clusters.length;
      clusters.push({ lat: point.lat, lon: point.lon, members: [point] });
      const key = cell(point.lat, point.lon);
      buckets.set(key, [...(buckets.get(key) ?? []), id]);
      continue;
    }
    const cluster = clusters[best];
    const previous = cell(cluster.lat, cluster.lon);
    cluster.members.push(point);
    cluster.lat = cluster.members.reduce((sum, member) => sum + member.lat, 0) / cluster.members.length;
    cluster.lon = cluster.members.reduce((sum, member) => sum + member.lon, 0) / cluster.members.length;
    const next = cell(cluster.lat, cluster.lon);
    if (next !== previous) {
      buckets.set(previous, (buckets.get(previous) ?? []).filter(id => id !== best));
      buckets.set(next, [...(buckets.get(next) ?? []), best]);
    }
  }
  return clusters.map(cluster => {
    const stationBased = cluster.members.some(member => member.precision === "station");
    const closest = cluster.members.slice().sort((a, b) => metersBetween(cluster, a) - metersBetween(cluster, b)
      || a.address.localeCompare(b.address, "ko") || a.title.localeCompare(b.title, "ko"))[0];
    const precision = stationBased ? "station"
      : cluster.members.some(member => member.precision === "road") ? "road" : "exact";
    return {
      lat: cluster.lat,
      lon: cluster.lon,
      label: stationBased
        ? stationCaption(cluster.members.filter(member => member.precision === "station").flatMap(member => [member.title, member.address])) ?? "역 근처"
        : closest.address || closest.title,
      approximate: precision !== "exact",
      count: cluster.members.length,
      kinds: sortKinds(cluster.members.flatMap(member => member.kinds)),
      precision,
    };
  });
}

/** City markers from every coordinated row. A user position is not an input. */
export function cityDropoffs(
  shard: readonly ShardLike[] | undefined,
  official: readonly OfficialLike[] | undefined,
  kinds: KindSet,
): MergedDropoff[] {
  return mergeDropoffs([
    ...shardPoints(shard ?? [], kinds),
    ...officialPoints(official ?? [], kinds),
  ]);
}
