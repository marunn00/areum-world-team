import { useMemo, useState } from "react";
import {
  DEFAULT_KIND, defaultDistrict, filterDirectory, officialMarker,
  type DirectoryFilter, type OfficialDirectory as Directory, type OfficialMarker,
} from "@/domain/bins";
import { BinBadge } from "./BinBadge";

// Keep long district lists responsive on phones.
const PAGE_SIZE = 30;
const filters = [["all", "전체"], ["recycle", "재활용"], ["cigarette", "담배꽁초"]] as const;

export function OfficialDirectory({ address, onShow, data, load }: {
  address?: string; onShow: (marker: OfficialMarker) => void; data: Directory | null | undefined; load: () => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState<DirectoryFilter>(DEFAULT_KIND);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const districts = useMemo(() => [...new Set(data?.rows.map(row => row[0]))].sort(), [data]);
  const district = selected ?? defaultDistrict(districts, address);
  const rows = useMemo(() => data ? filterDirectory(data.rows, district, filter, query) : [], [data, district, filter, query]);
  return <details onToggle={event => { if (event.currentTarget.open && !data) load(); }}>
    <summary><b>서울 전체 목록 · 공식 자료{data && ` ${districts.length}개 구 ${data.rowsKept.toLocaleString("ko-KR")}곳`}</b></summary>
    {!data ? data === null ? <div role="status">전체 목록을 못 불러왔어요. <button type="button" className="btn" onClick={load}>다시 받기</button></div>
      : <p role="status">서울 전체 목록을 불러오고 있어요.</p>
      : <div className="bin-directory">
        <select className="input-box" aria-label="자치구" value={district}
          onChange={event => { setSelected(event.target.value); setLimit(PAGE_SIZE); }}>
          {districts.map(gu => <option key={gu}>{gu}</option>)}
        </select>
        <div className="chips" role="group" aria-label="수거함 종류">
          {filters.map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key}
            className={`chip${filter === key ? " on" : ""}`} onClick={() => { setFilter(key); setLimit(PAGE_SIZE); }}>{label}</button>)}
        </div>
        <input className="input-box" type="search" aria-label="도로명이나 세부 위치 검색" placeholder="도로명이나 세부 위치를 입력해 주세요"
          value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
        <span role="status">{district}에서 {rows.length}곳을 찾았어요.</span>
        {rows.slice(0, limit).map((row, index) => {
          const [gu, road, detail, place, kind] = row;
          const marker = officialMarker(row);
          return <div key={index} className="bin-entry">
            <div><BinBadge kind={kind} precision={row[7]} /> {place}</div>
            <div>{road} {detail}</div>
            {marker ? <button type="button" className="btn" onClick={() => onShow(marker)}>지도에서 보기</button>
              : <a href={`https://map.naver.com/p/search/${encodeURIComponent(`서울 ${gu} ${road}`)}`}
                target="_blank" rel="noopener noreferrer">지도에 안 나와요 · 네이버 지도에서 찾기</a>}
          </div>;
        })}
        {limit < rows.length && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE_SIZE)}>더 보기</button>}
        <small>출처: {data.source} · {data.file} · {data.baseDate} · 좌표가 있는 곳 {(data.rowsExact + data.rowsStation + (data.rowsRoad ?? 0)).toLocaleString("ko-KR")}곳이에요. 실측 {data.rowsExact}곳, 역 근처 {data.rowsStation}곳, 같은 도로 중심 {data.rowsRoad ?? 0}곳이에요. 역 근처와 도로 중심은 대략 위치예요.</small>
      </div>}
  </details>;
}
