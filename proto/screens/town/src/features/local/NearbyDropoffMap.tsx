import { useState } from "react";
import type { RegionSpatialData } from "@/domain/localDropoff";
import type { StationPlace } from "@/domain/stationSearch";
import {
  binKinds, binLabels, binSources, districtCentroid, nearbyBins, searchSeoulStations,
  type BinKind, type Center, type SeoulBin,
} from "@/domain/seoulBins";
import "./seoulBins.css";

export interface NearbyDropoffMapProps {
  spatial: RegionSpatialData;
  regionDemo: boolean;
}

function BinPlot({ center, bins }: { center: Center; bins: SeoulBin[] }) {
  const points = bins.map(bin => ({
    id: bin.id,
    x: (bin.lon - center.lon) * Math.cos(center.lat * Math.PI / 180),
    y: center.lat - bin.lat,
  }));
  const extent = Math.max(...points.map(p => Math.max(Math.abs(p.x) / 138, Math.abs(p.y) / 58)));
  const scale = extent ? 1 / extent : 1;
  return (
    <svg className="sb-plot" viewBox="-150 -70 300 140" role="img"
      aria-label="위쪽이 북쪽이에요. 가운데 마름모는 기준점, 네모는 목록의 수거함이에요.">
      <path d="M-150 0H150 M0-70V70" stroke="var(--line)" strokeDasharray="3 3" />
      <path d="M0-10L10 0 0 10-10 0Z" fill="var(--yellow)" stroke="var(--ink)" strokeWidth="2" />
      {points.map(p => (
        <rect key={p.id} x={p.x * scale - 4} y={p.y * scale - 4} width="8" height="8"
          fill="var(--accent)" stroke="var(--paper)" />
      ))}
    </svg>
  );
}

export function NearbyDropoffMap({ spatial, regionDemo }: NearbyDropoffMapProps) {
  const [station, setStation] = useState<StationPlace | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BinKind | null>(null);
  const choices = searchSeoulStations(query);
  const center = station ?? districtCentroid(spatial.label);

  function select(place: StationPlace | null) {
    setStation(place);
    setQuery("");
  }

  return (
    <section className="sb-finder" aria-label="서울 수거함 찾기">
      <div className="sb-row">
        <h2>서울 주요 역 근처 수거함</h2>
        {regionDemo && <span className="pill">시연용 예시</span>}
      </div>
      <input type="search" aria-label="서울 주요 역 검색" placeholder="역 이름을 입력해요"
        value={query} onChange={event => setQuery(event.target.value)} />
      <div className="sb-row" role="group" aria-label="기준 위치">
        <button type="button" aria-pressed={!station} onClick={() => select(null)}>내 동네</button>
        {choices.map(place => (
          <button key={place.id} type="button" aria-pressed={station?.id === place.id}
            onClick={() => select(place)}>{place.name}</button>
        ))}
        {!choices.length && <span role="status">일치하는 서울 주요 역이 없어요.</span>}
      </div>
      {center ? (
        <BinResults center={center} label={station?.name ?? `${spatial.label} 수거함 평균 위치`}
          filter={filter} setFilter={setFilter} />
      ) : (
        <p role="status"><strong>{spatial.label} 기준</strong><br />이 구는 아직 수록되지 않았어요. 위에서 역을 골라 주세요.</p>
      )}
      <p>일부 구만 수록 · 성북구 공공데이터 {binSources.sources.map(s => `${binLabelsForSource(s.label)} ${s.asOf}`).join(", ")} ·
        관악·강남·마포구 자체 자료 {binSources.curated.updatedAt} 기준이에요. 설치 여부는 달라질 수 있어요.</p>
    </section>
  );
}

function BinResults({ center, label, filter, setFilter }: {
  center: Center;
  label: string;
  filter: BinKind | null;
  setFilter: (kind: BinKind | null) => void;
}) {
  const { results, outside } = nearbyBins(center, filter);
  const visible = results.slice(0, 5);
  return (
    <>
      <div className="sb-row sb-kinds" role="group" aria-label="수거함 종류">
        <button type="button" aria-pressed={!filter} onClick={() => setFilter(null)}>전체</button>
        {binKinds.map(kind => (
          <button key={kind} type="button" aria-pressed={filter === kind}
            onClick={() => setFilter(kind)}>{binLabels[kind]}</button>
        ))}
      </div>
      <div aria-live="polite">
        <strong>{label} 기준</strong>
        <p>{outside
          ? "반경 2km 안에 조건에 맞는 수거함 정보가 없어요. 가장 가까운 한 곳을 보여드려요."
          : `반경 2km 안 ${results.length}곳 중 가까운 ${visible.length}곳이에요.`}</p>
      </div>
      <BinPlot center={center} bins={visible.map(item => item.bin)} />
      <p className="sb-key">마름모는 기준점, 네모는 수거함이에요. 위쪽이 북쪽이에요.</p>
      <ol>
        {visible.map(({ bin, distance, minutes }) => (
          <li key={bin.id}>
            <div className="sb-row">
              <strong>{binLabels[bin.kind]}{"dong" in bin && bin.dong ? ` · ${bin.dong}` : ""}</strong>
              <span>{Math.round(distance).toLocaleString("ko-KR")}m · {minutes ? `도보 약 ${minutes}분` : "같은 위치"}</span>
            </div>
            {"name" in bin && <p>{bin.name}</p>}
            <p>{bin.address}</p>
          </li>
        ))}
      </ol>
      <p>직선거리로 도보 시간을 계산해요(분당 75m). 실제 길과 다를 수 있어요.</p>
    </>
  );
}

function binLabelsForSource(label: string) {
  return label.replace(/ *수거함$/, "");
}
