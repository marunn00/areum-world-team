import React, { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { appendEvent, updatePrefs } from "@/core/db";
import { CATS } from "@/domain/kb";
import type { CategoryId } from "@/domain/schemas";
import { HARD_LIMITS } from "@/domain/feedbackLoop";
import { extractScheduleFromPublicRule } from "@/domain/agent";
import { MoveDiffNote, OutingBasketCard, OutingScheduleCard } from "@/features/daily/components";
import { RecycleCalendarCard } from "./RecycleCalendarCard";

const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const STALE_LIMIT = "2020-10";
const MAX_LIST = 10;

const dash = (v: string | undefined | null) => (v && v.trim() ? v : "정보 없음");
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;
const formatHouseholds = (n: number | null | undefined, ratio: number | null | undefined) => {
  if (typeof n !== "number") return null;
  const man = n >= 10000 ? `${(n / 10000).toFixed(1)}만` : `${n.toLocaleString("ko-KR")}`;
  return typeof ratio === "number" ? `1인가구 ${man} · ${ratio.toFixed(1)}%` : `1인가구 ${man}`;
};

const DayToggles: React.FC<{ label: string; value: string[]; onChange: (v: string[]) => void }> = ({ label, value, onChange }) => (
  <div style={{ marginBottom: 12 }}>
    <div className="tiny" style={{ fontWeight: 700 }}>{label}</div>
    <div className="chips" role="group" aria-label={label}>
      {DAYS.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            className={`chip${on ? " on" : ""}`}
            style={{ minHeight: 44, minWidth: 44, justifyContent: "center" }}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : DAYS.filter((x) => x === d || value.includes(x)))}
          >
            {d}
          </button>
        );
      })}
    </div>
  </div>
);

const LocalTab: React.FC = () => {
  const { prefs, derived, regionalBundle, publicRule } = useAppData();
  const showToast = useAppStore((s) => s.showToast);
  const setTab = useAppStore((s) => s.setTab);
  const setRoomSeg = useAppStore((s) => s.setRoomSeg);

  const [query, setQuery] = useState("");
  const [sido, setSido] = useState("전체");
  const [recycleDays, setRecycleDays] = useState<string[]>(prefs.homeSchedule?.recycleDays ?? []);
  const [generalDays, setGeneralDays] = useState<string[]>(prefs.homeSchedule?.generalDays ?? []);
  const [recycleTime, setRecycleTime] = useState(prefs.homeSchedule?.recycleTime ?? "20:00");
  const [buildingNote, setBuildingNote] = useState(prefs.homeSchedule?.buildingNote ?? "");

  useEffect(() => {
    if (!prefs.homeSchedule) return;
    setRecycleDays(prefs.homeSchedule.recycleDays);
    setGeneralDays(prefs.homeSchedule.generalDays);
    setRecycleTime(prefs.homeSchedule.recycleTime);
    setBuildingNote(prefs.homeSchedule.buildingNote);
  }, [prefs.homeSchedule?.confirmedAt]);

  const regions = regionalBundle?.regions ?? [];
  const sidoList = useMemo(() => Array.from(new Set(regions.map((r) => r.sido))).sort((a, b) => a.localeCompare(b, "ko")), [regions]);
  const filtered = useMemo(() => {
    const q = query.trim().replace(/\s+/g, "");
    return regions
      .filter((r) => {
        if (sido !== "전체" && r.sido !== sido) return false;
        return !q || `${r.sido}${r.sigungu}`.replace(/\s+/g, "").includes(q);
      })
      .sort((a, b) => (b.singleHouseholds ?? -1) - (a.singleHouseholds ?? -1) || a.id.localeCompare(b.id, "ko"));
  }, [regions, query, sido]);

  const stale = !!publicRule && (publicRule.refDate || "").slice(0, 7) <= STALE_LIMIT;

  const selectRegion = async (id: string) => {
    if (id === prefs.regionId) return;
    const prev = prefs.regionId;
    const gradCats = (Object.keys(derived.mastery) as CategoryId[]).filter((c) => derived.mastery[c].stage === "graduated");
    const patch: Parameters<typeof updatePrefs>[0] = { regionId: id };
    let archived = 0;
    if (prev && gradCats.length > 0) {
      const now = Date.now();
      patch.movingBoxes = [
        ...prefs.movingBoxes,
        { id: `box_${now.toString(36)}`, regionId: prev, archivedAt: now, graduatedCats: gradCats, note: "지역을 옮기며 졸업한 통 친구를 상자에 보관했어요." },
      ];
      archived = gradCats.length;
    }
    await updatePrefs(patch);
    await appendEvent("REGION_CHANGED", { prevRegionId: prev, nextRegionId: id, archivedItems: archived });
    showToast(archived > 0 ? `지역을 바꿨어요. 졸업 친구 ${archived}명은 이사 상자에 보관했어요.` : "지역을 바꿨어요.");
  };

  const saveSchedule = async () => {
    if (!prefs.regionId) {
      showToast("먼저 우리 동네를 선택해 주세요.");
      return;
    }
    const note = buildingNote.trim();
    await updatePrefs({
      homeSchedule: { regionId: prefs.regionId, recycleDays, recycleTime, generalDays, buildingNote: note, confirmedAt: Date.now() },
    });
    await appendEvent("HOME_SCHEDULE_CONFIRMED", { regionId: prefs.regionId, recycleDays, recycleTime, generalDays, buildingNote: note });
    showToast("우리 집 배출 일정을 저장했어요.");
  };

  const autoFillFromPublic = async () => {
    if (!publicRule) {
      showToast("먼저 우리 동네를 선택해 주세요.");
      return;
    }
    const extracted = extractScheduleFromPublicRule(publicRule);
    setRecycleDays(extracted.recycleDays);
    setGeneralDays(extracted.generalDays);
    setRecycleTime(extracted.recycleTime);
    setBuildingNote(extracted.buildingNote);
    await updatePrefs({
      homeSchedule: { ...extracted, confirmedAt: Date.now() },
    });
    await appendEvent("HOME_SCHEDULE_CONFIRMED", extracted);
    showToast(`${publicRule.sigungu} 공공 규칙에서 배출 일정을 자동으로 채웠어요.`);
  };

  const current = regions.find((r) => r.id === prefs.regionId) ?? null;

  // 주간 배출표(구조도 기능 8·9·10·11)용 요일 파싱
  const parseDaySet = (raw?: string | null, fallback?: string[]): Set<string> => {
    const out = new Set<string>();
    if (fallback && fallback.length > 0) {
      fallback.forEach((d) => out.add(d));
      return out;
    }
    const text = (raw ?? "").trim();
    if (!text) return out;
    if (text.includes("매일") || text.includes("상시")) {
      DAYS.forEach((d) => out.add(d));
      return out;
    }
    DAYS.forEach((d) => {
      if (text.includes(d)) out.add(d);
    });
    return out;
  };

  const weeklyRows = [
    {
      label: "일반",
      days: parseDaySet(publicRule?.lifeDay, prefs.homeSchedule?.generalDays),
    },
    {
      label: "음식물",
      days: parseDaySet(publicRule?.foodDay),
    },
    {
      label: "재활용",
      days: parseDaySet(publicRule?.recycleDay, prefs.homeSchedule?.recycleDays),
    },
  ];

  const recycleSummary = prefs.homeSchedule?.recycleDays?.length
    ? `${prefs.homeSchedule.recycleDays.join("·")} ${prefs.homeSchedule.recycleTime || "18:00"}부터`
    : publicRule?.recycleDay
      ? `${publicRule.recycleDay} ${publicRule.recycleStart || ""}`.trim()
      : "지역을 선택하면 배출 요일이 표시돼요";

  const placeSummary =
    prefs.homeSchedule?.buildingNote?.trim() ||
    publicRule?.exhaustPlace ||
    "건물 내 분리수거장 / 문전 배출";

  return (
    <div>
      {/* 구조도 탭 2 핵심 요약: 주간 배출표(8·9) · 공식 규칙 기준일(10) · 배출 알림(11) */}
      <section className="card" aria-label="주간 배출표 요약">
        <div className="card-h">
          <span>주간 배출표</span>
          <span className="pill info">
            {publicRule ? `${publicRule.sido} ${publicRule.sigungu}` : "지역 미선택"}
          </span>
        </div>

        <div className="table-scroll" style={{ marginBottom: 10 }}>
          <table className="data-tbl" style={{ textAlign: "center" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>종류</th>
                {DAYS.map((d) => (
                  <th key={d}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeklyRows.map((row) => (
                <tr key={row.label}>
                  <th style={{ textAlign: "left" }}>{row.label}</th>
                  {DAYS.map((d) => (
                    <td key={d} aria-label={`${row.label} ${d}요일 ${row.days.has(d) ? "배출 가능" : "배출 없음"}`}>
                      {row.days.has(d) ? "●" : "–"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: "grid", gap: 4, fontSize: 13.5, marginBottom: 10 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="tiny" style={{ fontWeight: 700, margin: 0 }}>재활용</span>
            <b>{recycleSummary}</b>
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="tiny" style={{ fontWeight: 700, margin: 0 }}>배출 장소</span>
            <b>{placeSummary}</b>
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="tiny" style={{ fontWeight: 700, margin: 0 }}>공식 기준일</span>
            <span className={`pill${stale ? " warn" : ""}`}>
              {publicRule ? `${dash(publicRule.refDate)} · ${publicRule.sigungu}` : "전국 공통 기준"}
            </span>
          </div>
        </div>

        <div className="row nowrap" style={{ paddingTop: 8, borderTop: "1px solid var(--line)", alignItems: "center" }}>
          <div className="sp">
            <b style={{ fontSize: 13.5 }}>배출 알림</b>
            <div className="tiny" style={{ margin: 0 }}>
              방해 금지 {hourLabel(prefs.quietStartHour)} – {hourLabel(prefs.quietEndHour)}
            </div>
          </div>
          <button
            type="button"
            className={`btn sm${prefs.notify ? " pri" : ""}`}
            role="switch"
            aria-checked={prefs.notify}
            onClick={() => void updatePrefs({ notify: !prefs.notify })}
          >
            {prefs.notify ? "켜짐" : "꺼짐"}
          </button>
        </div>
      </section>

      <div className="card" aria-label="주변 수거함 지도 바로가기">
        <div className="row nowrap" style={{ alignItems: "center", gap: 10 }}>
          <div className="sp">
            <b style={{ fontSize: 14 }}>주변 수거함 지도 (역 검색 · 물건 모형)</b>
            <div className="tiny" style={{ margin: "3px 0 0" }}>
              내 마을 탭에서 서울대입구역 등 지하철역 검색과 물건 모형 지도를 바로 볼 수 있어요.
            </div>
          </div>
          <button
            type="button"
            className="btn sm pri"
            onClick={() => {
              setRoomSeg("map");
              setTab("room");
            }}
          >
            지도 열기 →
          </button>
        </div>
      </div>

      <RecycleCalendarCard
        regionLabel={publicRule ? `${publicRule.sido} ${publicRule.sigungu}` : null}
        homeRecycleDays={prefs.homeSchedule?.recycleDays}
        publicRecycleDay={publicRule?.recycleDay}
      />

      <div className="card">
        <h2 className="card-h">
          <span>우리 동네 찾기</span>
          <span className="pill info">1인가구 많은 순 TOP {MAX_LIST}</span>
        </h2>
        {!regionalBundle ? (
          <p className="sub-text">시군구 규칙 데이터를 불러오는 중이에요…</p>
        ) : (
          <>
            <p className="tiny">
              전국 {regionalBundle.count}개 시군구 · {regionalBundle.singleHouseholdRefDate ? `1인가구 기준 ${regionalBundle.singleHouseholdRefDate}` : `수집일 ${regionalBundle.collectedAt}`}
            </p>
            <div className="row" style={{ marginBottom: 8 }}>
              <input
                className="input-box"
                style={{ flex: "1 1 160px", minWidth: 0 }}
                type="search"
                placeholder="시군구 이름 검색 (예: 관악, 수원)"
                aria-label="시군구 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                className="input-box"
                style={{ flex: "1 1 120px", minWidth: 0 }}
                aria-label="시도 선택"
                value={sido}
                onChange={(e) => setSido(e.target.value)}
              >
                <option value="전체">전체 시도</option>
                {sidoList.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <p className="tiny">
              검색 결과 {filtered.length}곳{filtered.length > MAX_LIST ? ` · 앞의 ${MAX_LIST}곳 표시` : ""}
            </p>
            <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
              {filtered.slice(0, MAX_LIST).map((r, idx) => {
                const on = r.id === prefs.regionId;
                const hh = formatHouseholds(r.singleHouseholds, r.singleHouseholdRatio);
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`chip region-row-btn${on ? " on" : ""}`}
                    aria-pressed={on}
                    onClick={() => void selectRegion(r.id)}
                  >
                    <span className="row nowrap" style={{ gap: 8, minWidth: 0 }}>
                      <span className="rank-dot">{idx + 1}</span>
                      <span style={{ fontWeight: 700 }}>{r.sido} {r.sigungu}</span>
                    </span>
                    <span className="row nowrap" style={{ gap: 6, flexShrink: 0 }}>
                      {hh && <span className="tiny region-hh">{hh}</span>}
                      <span className={`pill${on ? " ok" : ""}`} style={{ fontSize: 11 }}>{on ? "선택됨" : "선택"}</span>
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && <p className="sub-text">검색 결과가 없어요. 다른 이름으로 찾아보세요.</p>}
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2 className="card-h">
          <span>우리 시군구 공공 규칙</span>
          {publicRule && <span className="pill info">2층</span>}
        </h2>
        {!publicRule ? (
          <p className="sub-text">{current ? "이 지역의 공공데이터를 찾지 못했어요." : "동네를 선택하면 배출 요일과 장소가 보여요."}</p>
        ) : (
          <>
            {stale && (
              <div className="caution-box" role="alert">
                ⚠️ 공공데이터 기준일이 {dash(publicRule.refDate)}로 오래됐어요. 실제 배출 일정과 다를 수 있으니 아래 담당 부서에 꼭 확인해 주세요.
              </div>
            )}
            <b>{publicRule.sido} {publicRule.sigungu}</b>
            <div className="table-scroll">
              <table className="data-tbl">
                <tbody>
                  <tr><th>배출 장소</th><td>{dash(publicRule.exhaustPlace)} ({dash(publicRule.placeType)})</td></tr>
                  <tr><th>일반(종량제)</th><td>{dash(publicRule.lifeDay)} {publicRule.lifeStart}~{publicRule.lifeEnd}</td></tr>
                  <tr><th>재활용</th><td>{dash(publicRule.recycleDay)} {publicRule.recycleStart}~{publicRule.recycleEnd}</td></tr>
                  <tr><th>음식물</th><td>{dash(publicRule.foodDay)}</td></tr>
                  <tr><th>배출 금지일</th><td>{dash(publicRule.noCollectDay)}</td></tr>
                  <tr><th>기준일</th><td>{dash(publicRule.refDate)}</td></tr>
                  <tr><th>담당 부서</th><td>{dash(publicRule.dept)}</td></tr>
                  <tr>
                    <th>전화</th>
                    <td>{publicRule.tel ? <a href={`tel:${publicRule.tel.replace(/[^0-9+]/g, "")}`}>{publicRule.tel}</a> : "정보 없음"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="tiny">{regionalBundle?.freshnessNote}</p>
          </>
        )}
        {prefs.movingBoxes.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <b style={{ fontSize: 14 }}>📦 이사 상자 {prefs.movingBoxes.length}개</b>
            {prefs.movingBoxes.map((b) => {
              const from = regions.find((r) => r.id === b.regionId);
              return (
                <p key={b.id} className="tiny">
                  {new Date(b.archivedAt).toLocaleDateString("ko-KR")} · {from ? `${from.sido} ${from.sigungu}` : b.regionId} ·{" "}
                  {b.graduatedCats.map((c) => CATS[c]?.short ?? c).join(", ") || "보관한 친구 없음"}
                </p>
              );
            })}
            <MoveDiffNote />
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-h">
          <span>우리 집 실제 일정 확인·저장</span>
          {prefs.homeSchedule && <span className="pill ok">확인함</span>}
        </h2>
        <p className="sub-text">공공데이터보다 우리 아파트·건물의 실제 일정이 가장 정확해요. 직접 확인한 내용을 저장해 주세요.</p>
        <DayToggles label="재활용 배출 요일" value={recycleDays} onChange={setRecycleDays} />
        <DayToggles label="종량제(일반쓰레기) 배출 요일" value={generalDays} onChange={setGeneralDays} />
        <label className="tiny" htmlFor="recycle-time" style={{ fontWeight: 700 }}>재활용 배출 시간</label>
        <input id="recycle-time" className="input-box" type="time" value={recycleTime} onChange={(e) => setRecycleTime(e.target.value)} style={{ marginBottom: 12 }} />
        <label className="tiny" htmlFor="building-note" style={{ fontWeight: 700 }}>건물 안내 메모</label>
        <input
          id="building-note"
          className="input-box"
          type="text"
          maxLength={80}
          placeholder="예: 1층 분리수거장, 수요일 저녁만 운영"
          value={buildingNote}
          onChange={(e) => setBuildingNote(e.target.value)}
          style={{ marginBottom: 12 }}
        />
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn pri sp" onClick={() => void saveSchedule()}>
            우리 집 일정 저장하기
          </button>
          {publicRule && (
            <button type="button" className="btn" onClick={() => void autoFillFromPublic()}>
              공공 규칙 자동 채우기
            </button>
          )}
        </div>
        {prefs.homeSchedule && (
          <p className="tiny">마지막 확인: {new Date(prefs.homeSchedule.confirmedAt).toLocaleDateString("ko-KR")}</p>
        )}
      </div>

      <OutingScheduleCard />
      <OutingBasketCard />

      <div className="card">
        <h2 className="card-h">알림 예산 · 방해 금지 시간</h2>
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="sp">
            <b style={{ fontSize: 14 }}>배출일 알림 받기</b>
            <div className="tiny">하루 최대 {HARD_LIMITS.N_DAY_NOTIF}번만 알려 드려요.</div>
          </div>
          <button
            type="button"
            className={`btn${prefs.notify ? " pri" : ""}`}
            role="switch"
            aria-checked={prefs.notify}
            onClick={() => void updatePrefs({ notify: !prefs.notify })}
          >
            {prefs.notify ? "켜짐" : "꺼짐"}
          </button>
        </div>
        <div className="row nowrap" style={{ marginBottom: 10 }}>
          <label className="sp tiny" style={{ fontWeight: 700 }}>
            방해 금지 시작
            <select className="input-box" value={prefs.quietStartHour} onChange={(e) => void updatePrefs({ quietStartHour: Number(e.target.value) })}>
              {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </label>
          <label className="sp tiny" style={{ fontWeight: 700 }}>
            방해 금지 종료
            <select className="input-box" value={prefs.quietEndHour} onChange={(e) => void updatePrefs({ quietEndHour: Number(e.target.value) })}>
              {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </label>
        </div>
        <p style={{ margin: "0 0 8px" }}>
          오늘 받은 알림 <b>{derived.todayNotifs} / {HARD_LIMITS.N_DAY_NOTIF}</b>
        </p>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `calc(${Math.min(1, derived.todayNotifs / HARD_LIMITS.N_DAY_NOTIF) * 100}% - 4px)` }} />
        </div>
      </div>
    </div>
  );
};

export default LocalTab;
