import { DROPOFF_KIND_META, type DropoffKind, type OfficialRow } from "@/domain/bins";

type Kind = DropoffKind | OfficialRow[4];

export const STATION_NOTICE = "역 중심이라 대략 위치예요. 출구는 세부 위치를 확인해 주세요.";
export const ROAD_NOTICE = "같은 구·같은 도로의 실측 지점 가운데라 대략 위치예요.";

export function BinBadge({ kind, sub, precision }: { kind: Kind; sub?: string; precision?: OfficialRow[7] }) {
  if (precision === "station" || precision === "road") return <><BinBadge kind={kind} sub={sub} /> <b className="bin-badge station-badge">대략 위치</b></>;
  if (kind === "recycle+cigarette") return <><BinBadge kind="recycle" /> <BinBadge kind="cigarette" /></>;
  const label = kind === "cigarette" ? "담배꽁초" : DROPOFF_KIND_META[kind].short;
  return <b className="bin-badge">
    <span className="bin-marker" aria-hidden="true" /> {kind === "battery" && sub ? sub : label}
  </b>;
}
