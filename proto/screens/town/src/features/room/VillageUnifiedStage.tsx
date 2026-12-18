import React, { useEffect, useMemo, useRef, useState } from "react";
import { updatePrefs } from "@/core/db";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { DECOR, isDecorUnlocked, type DecorItem } from "@/domain/achievements";
import {
  askJiguAgent,
  computeTown8Stage,
  evolutionFormFor,
  JIGU_KB,
  proactiveJiguLine,
} from "@/domain/jiguPetAgent";
import {
  estimateSunTimes,
  fetchLiveCommunityDropoffs,
  formatDistanceKo,
  searchAddress,
  sunStateAt,
  TIME_LABELS,
  timeForPeriod,
  useLiveWorldStore,
  WEATHER_LABELS,
  type LiveDropoffSite,
  type TimeMode,
  type WeatherCondition,
  type WeatherData,
  type WeatherMode,
} from "@/domain/liveWorld";
import { DEMO_TOWN_LEVEL, type AwSummary } from "@/domain/awData";
import type { CategoryId, UserPrefs } from "@/domain/schemas";
import type { VillageGrowthState } from "@/domain/villageGrowth";
import { clampTownLevel, type TownLevel8 } from "@/domain/villageShowcase";
import { lazy3D } from "@/shared/components/Lazy3D";
import { CharSprite, hasItemSprite, ItemSprite } from "@/shared/pixel/sprites";
import { BottomSheet } from "@/shared/ui/BottomSheet";

const Village3DDioramaStage = lazy3D(
  () => import("./Village3DDioramaStage").then((m) => m.Village3DDioramaStage),
  440,
);
const VillagePixelGameStage = lazy3D(
  () => import("./VillagePixelGameStage").then((m) => m.VillagePixelGameStage),
  420,
);

type StageMode = "3d" | "pixel";
type ActiveSheet = "location" | "jigu" | "decor" | "agent" | "bins" | "book" | "quiz" | null;

const DECOR_GROUPS: Array<{ type: DecorItem["type"]; label: string }> = [
  { type: "skin", label: "통 친구 색깔" },
  { type: "hat", label: "모자" },
  { type: "room", label: "방 가구" },
  { type: "theme", label: "앱 테마" },
];

interface TownQuizQuestion {
  id: string;
  type: "ox" | "bin";
  prompt: string;
  options: string[];
  answer: string;
  reason: string;
}

const BOOK_8_ITEMS: Array<{ id: string; name: string; category: CategoryId; tip: string }> = [
  { id: "pet-clear", name: "투명 페트병", category: "pet", tip: "비우고 헹군 뒤 라벨 떼고 찌그러뜨려 뚜껑 닫기" },
  { id: "can-drink", name: "음료 캔", category: "can", tip: "내용물 비우고 헹궈 캔·고철류로 배출" },
  { id: "milk-carton", name: "우유팩·종이팩", category: "carton", tip: "물로 헹군 뒤 펼쳐 말려 종이팩 전용함에 넣기" },
  { id: "box-paper", name: "택배 상자", category: "paper", tip: "테이프·운송장 스티커를 모두 제거하고 접기" },
  { id: "glass-jar", name: "유리병", category: "glass", tip: "뚜껑 분리 후 깨지지 않게 유리병 수거함에 넣기" },
  { id: "delivery-pp", name: "배달 용기", category: "plastic", tip: "기름기 씻기 · 안 지워지는 얼룩은 종량제" },
  { id: "vinyl-pack", name: "비닐 포장재", category: "vinyl", tip: "이물질 털어내고 날리지 않게 모아 비닐류로" },
  { id: "styro-tray", name: "스티로폼", category: "styro", tip: "테이프 떼고 깨끗한 흰색만 스티로폼으로" },
];

const BIN_OPTION_KO: Record<string, string> = {
  paper: "종이류",
  general: "일반쓰레기(종량제)",
  vinyl: "비닐류",
  carton: "종이팩",
  plastic: "플라스틱류",
  pet: "투명 페트병",
  can: "캔·유리병",
};

const TIME_ORDER: TimeMode[] = ["auto", "morning", "day", "sunset", "night"];
const WEATHER_ORDER: WeatherMode[] = ["auto", "clear", "cloudy", "rain", "snow"];

export interface VillageUnifiedStageProps {
  aw: AwSummary;
  villageGrowth: VillageGrowthState;
}

export const VillageUnifiedStage: React.FC<VillageUnifiedStageProps> = ({ aw, villageGrowth }) => {
  const completedDisposals = aw.disposals;
  const { prefs, unlocked } = useAppData();
  const showToast = useAppStore((s) => s.showToast);
  const setRoomSeg = useAppStore((s) => s.setRoomSeg);
  const [decorHover, setDecorHover] = useState(false);

  const location = useLiveWorldStore((s) => s.location);
  const locating = useLiveWorldStore((s) => s.locating);
  const locError = useLiveWorldStore((s) => s.locError);
  const timeMode = useLiveWorldStore((s) => s.timeMode);
  const weatherMode = useLiveWorldStore((s) => s.weatherMode);
  const liveWeather = useLiveWorldStore((s) => s.liveWeather);
  const setTimeMode = useLiveWorldStore((s) => s.setTimeMode);
  const setWeatherMode = useLiveWorldStore((s) => s.setWeatherMode);
  const setLocation = useLiveWorldStore((s) => s.setLocation);
  const detectLocation = useLiveWorldStore((s) => s.detectLocation);
  const refreshWeather = useLiveWorldStore((s) => s.refreshWeather);

  const [mode, setMode] = useState<StageMode>("3d");
  // aw.records가 비어 있는 동안만 Lv.8 완성 마을을 시연용 예시로 보여준다. 상위에서 isDemo가 바뀌면 이 화면을 새로 만든다.
  const [previewLevel, setPreviewLevel] = useState<TownLevel8 | null>(() => (aw.isDemo ? DEMO_TOWN_LEVEL : null));
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [agentJumpLocal, setAgentJumpLocal] = useState(false);
  const [agentInput, setAgentInput] = useState("");
  const [addrQuery, setAddrQuery] = useState("");
  const [addrResults, setAddrResults] = useState<Array<{ name: string; label: string; full: string; lat: number; lon: number }>>([]);
  const [addrBusy, setAddrBusy] = useState(false);

  const [binKind, setBinKind] = useState<"center" | "lamp_battery" | "clothing">("center");
  const [binsLoading, setBinsLoading] = useState(false);
  const [binSites, setBinSites] = useState<LiveDropoffSite[]>([]);
  const [binSources, setBinSources] = useState<string[]>([]);

  const [quizList, setQuizList] = useState<TownQuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizRetry, setQuizRetry] = useState(false);
  const [quizFailed, setQuizFailed] = useState(false);

  const autoAttemptedRef = useRef(false);

  useEffect(() => {
    if (autoAttemptedRef.current) return;
    autoAttemptedRef.current = true;
    void refreshWeather();
    if (!location && typeof navigator !== "undefined" && navigator.permissions?.query) {
      void navigator.permissions
        .query({ name: "geolocation" })
        .then((p) => {
          if (p.state === "granted") void detectLocation();
        })
        .catch(() => {});
    }
  }, [location, detectLocation, refreshWeather]);

  const town8 = useMemo(() => computeTown8Stage(completedDisposals), [completedDisposals]);
  const actualLevel = clampTownLevel(town8.level);
  const activeLevel = clampTownLevel(previewLevel ?? actualLevel);
  const evo = useMemo(() => evolutionFormFor(activeLevel), [activeLevel]);
  const catCounts = aw.categoryCounts;

  const lat = location?.lat ?? 37.5665;
  const lon = location?.lon ?? 126.978;

  const effectiveWeather: WeatherData = useMemo(() => {
    if (weatherMode === "auto") return liveWeather;
    return {
      ...liveWeather,
      condition: weatherMode as WeatherCondition,
      intensity: weatherMode === "rain" ? 0.72 : weatherMode === "snow" ? 0.65 : weatherMode === "cloudy" ? 0.75 : 0.15,
      source: "시뮬레이션",
    };
  }, [weatherMode, liveWeather]);

  const sun = useMemo(() => {
    const now = timeMode === "auto" ? new Date() : timeForPeriod(timeMode);
    const { sunrise, sunset } = estimateSunTimes(now, lat, lon);
    return sunStateAt(now, sunrise, sunset);
  }, [timeMode, lat, lon]);

  const proactiveText = useMemo(
    () =>
      proactiveJiguLine({
        level: activeLevel,
        locationName: location?.label ?? null,
        weather: effectiveWeather,
        sunPeriod: sun.period,
      }),
    [activeLevel, location?.label, effectiveWeather, sun.period],
  );

  const displayedSpeech = agentReply ?? proactiveText;

  const handleAskJigu = (question: string) => {
    const res = askJiguAgent(question, {
      locationName: location?.label ?? null,
      weather: effectiveWeather,
    });
    setAgentReply(res.reply);
    setAgentJumpLocal(res.jumpToLocal);
  };

  const handleDetectGps = async () => {
    const found = await detectLocation();
    if (found) {
      showToast(`현재 위치를 '${found.label}'(으)로 맞췄어요.`);
    }
  };

  const handleSearchAddr = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = addrQuery.trim();
    if (!q) return;
    setAddrBusy(true);
    try {
      const list = await searchAddress(q);
      setAddrResults(list);
      if (list.length === 0) showToast("검색 결과가 없어요. 동 이름이나 역 이름으로 찾아보세요.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "주소 검색에 실패했어요.");
    } finally {
      setAddrBusy(false);
    }
  };

  const loadBinsFor = async (kind: "center" | "lamp_battery" | "clothing") => {
    setBinKind(kind);
    setBinsLoading(true);
    try {
      let origin = location;
      if (!origin) {
        const detected = await detectLocation();
        if (detected) origin = detected;
      }
      const target = origin ?? { lat: 37.5665, lon: 126.978, label: "서울 중심(임시)", full: "", source: "기본" };
      const res = await fetchLiveCommunityDropoffs({ lat: target.lat, lon: target.lon }, kind);
      setBinSites(res.sites);
      setBinSources(res.sourcesUsed);
    } finally {
      setBinsLoading(false);
    }
  };

  const openBinsSheet = () => {
    setSheet("bins");
    void loadBinsFor(binKind);
  };

  const openQuizSheet = async () => {
    setSheet("quiz");
    if (quizList.length > 0) return;
    setQuizFailed(false);
    try {
      const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
      const res = await fetch(`${base.replace(/\/?$/, "/")}data/town/quiz.json`);
      const j = res.ok ? ((await res.json()) as { questions?: TownQuizQuestion[] }) : null;
      if (j && Array.isArray(j.questions) && j.questions.length > 0) setQuizList(j.questions);
      else setQuizFailed(true);
    } catch {
      setQuizFailed(true);
    }
  };

  const cycleTime = () => {
    const idx = TIME_ORDER.indexOf(timeMode);
    setTimeMode(TIME_ORDER[(idx + 1) % TIME_ORDER.length]);
  };

  const cycleWeather = () => {
    const idx = WEATHER_ORDER.indexOf(weatherMode);
    setWeatherMode(WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length]);
  };

  const weatherBadge =
    weatherMode === "auto"
      ? `${WEATHER_LABELS[effectiveWeather.condition] ?? "맑음"}${
          typeof effectiveWeather.temperatureC === "number" ? ` ${effectiveWeather.temperatureC}°` : ""
        }`
      : `시연·${WEATHER_LABELS[weatherMode]}`;

  const curQuiz = quizList[quizIdx % Math.max(1, quizList.length)];
  const bookCats = new Set<CategoryId>(BOOK_8_ITEMS.map((b) => b.category));
  const otherItems = [...new Set(aw.items.filter((i) => !bookCats.has(i.cat)).map((i) => i.name))];
  const filledBookCount = BOOK_8_ITEMS.filter((it) => (catCounts.get(it.category) ?? 0) > 0).length;

  const selectDecor = (d: DecorItem) => {
    if (!isDecorUnlocked(d, unlocked)) return;
    if (d.type === "skin") void updatePrefs({ skin: d.id });
    else if (d.type === "hat") void updatePrefs({ hat: d.id });
    else if (d.type === "theme") void updatePrefs({ theme: d.id as UserPrefs["theme"] });
    else void updatePrefs({ room: prefs.room.includes(d.id) ? prefs.room.filter((x) => x !== d.id) : [...prefs.room, d.id] });
  };

  const isDecorOn = (d: DecorItem) =>
    d.type === "skin"
      ? prefs.skin === d.id
      : d.type === "hat"
        ? prefs.hat === d.id
        : d.type === "theme"
          ? prefs.theme === d.id
          : prefs.room.includes(d.id);

  const stageProgress = villageGrowth.nextMilestone
    ? Math.min(100, Math.round((villageGrowth.completedDisposals / villageGrowth.nextMilestone) * 100))
    : 100;

  const stageOverlay = (
    <div className="stage-overlay-dock" aria-label="마을 빠른 도구">
      {/* 화면 위 아기 지구이 모달박스 트리거 */}
      <button
        type="button"
        className="stage-jigu-trigger"
        onClick={() => setSheet("jigu")}
        aria-haspopup="dialog"
        aria-expanded={sheet === "jigu"}
        title="지구이 대화 모달 열기"
      >
        <span className="stage-jigu-label">{evo.title}</span>
      </button>

      {/* 화면 위 작은 꾸미기 모달박스: 호버 시 빠른 조작 확장, 클릭 시 전체 모달 */}
      <div
        className={`stage-decor-mini${decorHover ? " expanded" : ""}`}
        onMouseEnter={() => setDecorHover(true)}
        onMouseLeave={() => setDecorHover(false)}
      >
        <button
          type="button"
          className="stage-decor-head"
          onClick={() => setSheet("decor")}
          aria-haspopup="dialog"
          aria-expanded={sheet === "decor"}
          title="통 친구 꾸미기 열기"
        >
          <CharSprite skin={prefs.skin} hat={prefs.hat} size={28} />
          <span className="stage-decor-title">꾸미기</span>
        </button>

        {decorHover && (
          <div className="stage-decor-quick" role="region" aria-label="통 친구 빠른 꾸미기">
            <div className="stage-decor-row">
              {DECOR.filter((d) => d.type === "skin").map((d) => {
                const open = isDecorUnlocked(d, unlocked);
                const on = isDecorOn(d);
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`stage-swatch-btn${on ? " on" : ""}`}
                    style={{ background: d.color, opacity: open ? 1 : 0.4 }}
                    disabled={!open}
                    aria-label={`통 색깔 ${d.name}`}
                    aria-pressed={on}
                    title={open ? d.name : `${d.name} (잠김)`}
                    onClick={() => selectDecor(d)}
                  />
                );
              })}
            </div>
            <div className="stage-decor-row">
              {DECOR.filter((d) => d.type === "hat").map((d) => {
                const open = isDecorUnlocked(d, unlocked);
                const on = isDecorOn(d);
                return (
                  <button
                    key={d.id}
                    type="button"
                    className={`stage-hat-chip${on ? " on" : ""}`}
                    disabled={!open}
                    aria-pressed={on}
                    title={open ? d.name : `${d.name} (잠김)`}
                    onClick={() => selectDecor(d)}
                  >
                    {open ? d.name : "잠김"}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn sm pri"
              style={{ width: "100%", fontSize: 12 }}
              onClick={() => {
                setDecorHover(false);
                setSheet("decor");
              }}
            >
              전체 꾸미기 열기
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const attachedGrowthBar = (
    <div className="stage-growth-strip" aria-label="내 마을 성장 게이지">
      <div className="stage-growth-head">
        <span className="stage-growth-title">
          <span className="pill ok" style={{ fontSize: 12 }}>{villageGrowth.stageLabel}</span>
          <b>{villageGrowth.headline}</b>
        </span>
        <span className="tiny" style={{ margin: 0, whiteSpace: "nowrap" }}>
          배출 {villageGrowth.completedDisposals}회 · 나무 {villageGrowth.trees} · 꽃 {villageGrowth.flowers}
          {villageGrowth.nextMilestone ? ` · 다음까지 ${villageGrowth.remainingForNext}회` : " · 최고 단계"}
        </span>
      </div>
      <div
        className="meter stage-growth-meter"
        role="progressbar"
        aria-label="마을 성장 진행률"
        aria-valuenow={stageProgress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ width: `${Math.max(4, stageProgress)}%` }} />
      </div>
    </div>
  );

  return (
    <div className="unified-world-card card">
      {/* 상단 감각적 HUD 바: 실시간 휴대폰 GPS + 날씨 + 태양 시간대 + 단계 */}
      <div className="unified-hud-strip">
        <div className="unified-hud-left">
          <span className="pill ok" style={{ fontWeight: 700 }}>
            {previewLevel !== null ? `시연 Lv.${activeLevel}` : `내 마을 Lv.${actualLevel}`}
          </span>
          {aw.isDemo && <span className="pill">시연용 예시</span>}
          <span className="tiny" style={{ margin: 0, fontWeight: 700 }}>
            {evo.title}
          </span>
          {previewLevel === null && (
            <button
              type="button"
              className="chip"
              style={{ minHeight: 44, fontSize: 12 }}
              onClick={() => setPreviewLevel(8)}
            >
              Lv.8→1 시연
            </button>
          )}
        </div>
        <div className="unified-hud-pills">
          <button
            type="button"
            className="chip"
            style={{ minHeight: 44, fontSize: 12 }}
            onClick={() => setSheet("location")}
            title="휴대폰 GPS 또는 동네 검색으로 현재 위치 바꾸기"
          >
            {locating ? "위치 확인 중…" : location ? location.label : "내 위치 찾기"}
          </button>
          <button
            type="button"
            className="chip"
            style={{ minHeight: 44, fontSize: 12 }}
            onClick={cycleTime}
            title="시간대 전환 (실시간 / 아침 / 낮 / 노을 / 밤)"
          >
            {TIME_LABELS[timeMode]}
          </button>
          <button
            type="button"
            className="chip"
            style={{ minHeight: 44, fontSize: 12 }}
            onClick={cycleWeather}
            title="날씨 전환 (실시간 / 맑음 / 흐림 / 비 / 눈)"
          >
            {weatherBadge}
          </button>
        </div>
      </div>

      {/* (1) 3D 입체 디오라마 + 2.5D 파노라마 + 픽셀 기능 동일 또는 (2) 60fps 픽셀 게임 + 2.5D 파노라마 */}
      <div className="unified-mode-bar two-col" role="tablist" aria-label="마을 시각화 모드 선택">
        {(
          [
            { id: "3d", label: "3D 입체 디오라마 · 2.5D" },
            { id: "pixel", label: "60fps 픽셀 게임 · 2.5D" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            className={`unified-mode-tab${mode === tab.id ? " on" : ""}`}
            onClick={() => setMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 선택된 시각화 스테이지 */}
      {mode === "3d" && (
        <Village3DDioramaStage
          actualLevel={actualLevel}
          previewLevel={previewLevel}
          onSelectPreviewLevel={setPreviewLevel}
          completedDisposals={completedDisposals}
          timeMode={timeMode}
          weather={effectiveWeather}
          lat={lat}
          lon={lon}
          binSkin={prefs.skin}
          binHat={prefs.hat}
          onPetTap={() => setAgentReply("기분 좋아! 오늘도 깨끗하게 분리배출해 줘서 고마워.")}
          onBinTap={() => showToast("통 친구: 꾸미기에서 내 색깔과 모자를 바꿔 봐!")}
          stageOverlay={stageOverlay}
          growthBar={attachedGrowthBar}
        />
      )}
      {mode === "pixel" && (
        <VillagePixelGameStage
          actualLevel={actualLevel}
          previewLevel={previewLevel}
          onSelectPreviewLevel={setPreviewLevel}
          completedDisposals={completedDisposals}
          timeMode={timeMode}
          weather={effectiveWeather}
          lat={lat}
          lon={lon}
          binSkin={prefs.skin}
          binHat={prefs.hat}
          onPetTap={() => setAgentReply("콩콩! 동네가 더 맑아지고 있어. 궁금한 쓰레기가 있으면 물어봐!")}
          onBinTap={() => showToast("통 친구: 꾸미기에서 내 색깔과 모자를 바꿔 봐!")}
          stageOverlay={stageOverlay}
          growthBar={attachedGrowthBar}
        />
      )}

      {/* 게임 페이지 핵심 4액션 바 (지구이 백과 · 동네 수거함 · 도감 8종 · 1분 퀴즈) */}
      <div className="unified-action-grid" role="group" aria-label="우리 동네 게임 메뉴">
        <button type="button" className="unified-act-btn" onClick={() => setSheet("agent")}>
          <b>지구이 백과</b>
          <span>품목별 요령 {JIGU_KB.length}종</span>
        </button>
        <button type="button" className="unified-act-btn" onClick={openBinsSheet}>
          <b>동네 수거함</b>
          <span>{location ? `${location.label} 주변` : "GPS·동사무소 조회"}</span>
        </button>
        <button type="button" className="unified-act-btn" onClick={() => setSheet("book")}>
          <b>배출 도감</b>
          <span>{filledBookCount}/8 수집</span>
        </button>
        <button type="button" className="unified-act-btn" onClick={() => void openQuizSheet()}>
          <b>1분 퀴즈</b>
          <span>공식 지침 O·X</span>
        </button>
      </div>

      {/* 시트 0-A: 아기 지구이 분리수거 에이전트 모달박스 */}
      <BottomSheet open={sheet === "jigu"} title={`${evo.title} · 분리수거 도우미`} onClose={() => setSheet(null)}>
        <div className="jigu-modal-body">
          <div className="jigu-speech-row" style={{ marginBottom: 10 }}>
            <div className="jigu-speech-body">
              <div className="jigu-speech-head">
                <b>{evo.title}</b>
                <span className="tiny" style={{ margin: 0 }}>
                  {location ? `${location.label} 연동` : "위치 미설정"}
                </span>
              </div>
              <p className="jigu-speech-text">{displayedSpeech}</p>
              {agentJumpLocal && (
                <div className="row" style={{ gap: 6, marginTop: 8 }}>
                  <button type="button" className="btn sm pri" onClick={openBinsSheet}>
                    가까운 수거함 바로 보기 →
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setSheet(null);
                      setRoomSeg("map");
                    }}
                  >
                    수거함 지도 열기
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="chips" style={{ margin: "8px 0 12px" }}>
            {["치킨 뼈", "우유팩", "아이스팩", "가까운 수거함", "오늘 날씨"].map((q) => (
              <button key={q} type="button" className="chip" onClick={() => handleAskJigu(q)}>
                {q}
              </button>
            ))}
          </div>

          <form
            className="row"
            style={{ gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              handleAskJigu(agentInput);
              setAgentInput("");
            }}
          >
            <input
              type="text"
              className="inp sp"
              value={agentInput}
              maxLength={60}
              placeholder="예: 영수증, 보조배터리 물어보기"
              onChange={(e) => setAgentInput(e.target.value)}
            />
            <button type="submit" className="btn sm pri" style={{ minHeight: 44 }}>
              물어보기
            </button>
          </form>
        </div>
      </BottomSheet>

      {/* 시트 0-B: 통 친구 꾸미기 확장 모달박스 */}
      <BottomSheet open={sheet === "decor"} title="통 친구 꾸미기" onClose={() => setSheet(null)}>
        <div className="decor-modal-preview">
          <CharSprite skin={prefs.skin} hat={prefs.hat} size={56} />
          <div>
            <b>내 통 친구 캐릭터</b>
            <p className="tiny" style={{ margin: "3px 0 0" }}>
              색깔과 모자를 바꾸면 3D 디오라마와 2.5D 픽셀 마을의 통 친구에게 바로 적용돼요.
            </p>
          </div>
        </div>
        {DECOR_GROUPS.map((g) => (
          <div key={g.type} style={{ marginBottom: 12 }}>
            <div className="tiny" style={{ fontWeight: 700 }}>{g.label}</div>
            <div className="chips">
              {DECOR.filter((d) => d.type === g.type).map((d) => {
                const open = isDecorUnlocked(d, unlocked);
                const on = isDecorOn(d);
                return (
                  <button
                    key={`${d.type}-${d.id}`}
                    type="button"
                    className={`chip${on ? " on" : ""}`}
                    style={{ minHeight: 44, flexDirection: "column", alignItems: "flex-start", opacity: open ? 1 : 0.55 }}
                    disabled={!open}
                    aria-pressed={on}
                    onClick={() => selectDecor(d)}
                  >
                    <span>{d.name}</span>
                    {!open && <span className="tiny" style={{ margin: 0, fontWeight: 400 }}>잠김</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </BottomSheet>

      {/* 시트 1: 휴대폰 GPS 위치 / 동네 검색 */}
      <BottomSheet open={sheet === "location"} title="우리 동네 위치 · 실시간 연동" onClose={() => setSheet(null)}>
        <p className="sub-text" style={{ marginTop: 0 }}>
          특정 동네로 고정하지 않고, 지금 계신 휴대폰 GPS 또는 직접 검색한 동네의 실시간 날씨·태양·주민센터 수거함을 불러와요.
        </p>
        <button
          type="button"
          className="btn pri"
          style={{ width: "100%", minHeight: 46, marginBottom: 10 }}
          disabled={locating}
          onClick={() => void handleDetectGps()}
        >
          {locating ? "휴대폰 GPS 확인 중…" : "내 휴대폰 현재 위치 가져오기"}
        </button>
        {locError && (
          <div className="caution-box" style={{ marginBottom: 10 }}>{locError}</div>
        )}
        {location && (
          <div className="caution-box" style={{ marginBottom: 12, background: "var(--cream)" }}>
            <b>현재 연결된 위치:</b> {location.full || location.label}
            <div className="tiny" style={{ margin: "4px 0 0" }}>출처: {location.source}</div>
          </div>
        )}

        <form onSubmit={(e) => void handleSearchAddr(e)} className="row" style={{ gap: 6, marginBottom: 10 }}>
          <input
            type="text"
            className="inp sp"
            value={addrQuery}
            placeholder="또는 동·구·역 이름으로 검색 (예: 역삼동, 종로구)"
            onChange={(e) => setAddrQuery(e.target.value)}
          />
          <button type="submit" className="btn sm" style={{ minHeight: 44 }} disabled={addrBusy}>
            {addrBusy ? "검색 중" : "찾기"}
          </button>
        </form>

        {addrResults.length > 0 && (
          <div style={{ display: "grid", gap: 6 }}>
            {addrResults.map((r, i) => (
              <button
                key={`${r.lat}-${r.lon}-${i}`}
                type="button"
                className="btn"
                style={{ justifyContent: "space-between", width: "100%", textAlign: "left", minHeight: 44 }}
                onClick={async () => {
                  await setLocation({
                    lat: r.lat,
                    lon: r.lon,
                    label: r.label,
                    full: r.full,
                    source: "OpenStreetMap 직접 검색",
                  });
                  showToast(`'${r.label}' 기준으로 날씨와 수거함을 연동했어요.`);
                  setSheet(null);
                }}
              >
                <span>{r.label}</span>
                <span className="tiny" style={{ margin: 0 }}>{r.full}</span>
              </button>
            ))}
          </div>
        )}
      </BottomSheet>

      {/* 시트 2: 지구이 분리배출 백과 */}
      <BottomSheet open={sheet === "agent"} title="지구이 분리배출 백과" onClose={() => setSheet(null)}>
        <div style={{ display: "grid", gap: 8 }}>
          {JIGU_KB.map((it) => (
            <div key={it.id} className="caution-box" style={{ background: "var(--cream)", margin: 0 }}>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
                <b>{it.name}</b>
                <span className="pill">{BIN_OPTION_KO[it.category] ?? it.category}</span>
              </div>
              <div className="tiny" style={{ margin: "0 0 4px" }}>{it.steps.join(" → ")}</div>
              <div className="tiny" style={{ margin: 0, color: "var(--sub)" }}>주의: {it.caution}</div>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* 시트 3: 동네 주민센터 · 폐건전지/의류 수거함 실시간 조회 */}
      <BottomSheet open={sheet === "bins"} title="가까운 주민센터 · 수거함 찾기" onClose={() => setSheet(null)}>
        <div className="chips" style={{ marginBottom: 10 }}>
          {(
            [
              { id: "center", label: "주민센터·동사무소" },
              { id: "lamp_battery", label: "폐건전지·형광등" },
              { id: "clothing", label: "의류수거함" },
            ] as const
          ).map((k) => (
            <button
              key={k.id}
              type="button"
              className={`chip${binKind === k.id ? " on" : ""}`}
              style={{ minHeight: 44 }}
              onClick={() => void loadBinsFor(k.id)}
            >
              {k.label}
            </button>
          ))}
        </div>

        <p className="tiny" style={{ marginTop: 0 }}>
          기준 위치: <b>{location?.label ?? "서울 중심(내 위치를 설정하면 현재 GPS 기준)"}</b>
          {binSources.length > 0 ? ` · ${binSources.join(", ")}` : ""}
        </p>

        {binsLoading ? (
          <div className="stage-loading" style={{ minHeight: 140 }}>주변 주민센터와 수거함을 찾고 있어요…</div>
        ) : binSites.length === 0 ? (
          <div className="caution-box">
            주변 수거함 응답을 가져오지 못했어요. <b>내 위치 찾기</b>로 GPS를 다시 맞추거나 <b>수거함 지도</b> 탭을 열어 주세요.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {binSites.map((s) => (
              <div key={s.id} className="caution-box" style={{ background: "var(--cream)", margin: 0 }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <b>{s.label}. {s.name}</b>
                  <span className="pill ok">{formatDistanceKo(s.distance)}</span>
                </div>
                <div className="tiny" style={{ margin: "4px 0 2px" }}>{s.address}</div>
                <div className="tiny" style={{ margin: 0, color: "var(--sub)" }}>
                  {s.spots[0]} · {s.source}
                </div>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          className="btn pri"
          style={{ width: "100%", minHeight: 44, marginTop: 12 }}
          onClick={() => {
            setSheet(null);
            setRoomSeg("map");
          }}
        >
          수거함 지도에서 자세히 보기 →
        </button>
      </BottomSheet>

      {/* 시트 4: 배출 도감 8종 */}
      <BottomSheet open={sheet === "book"} title={`우리 동네 배출 도감 (${filledBookCount}/8)`} onClose={() => setSheet(null)}>
        <p className="sub-text" style={{ marginTop: 0 }}>
          실제로 분리배출을 완료한 품목이 도감에 기록돼요.
        </p>
        <div style={{ display: "grid", gap: 8 }}>
          {BOOK_8_ITEMS.map((it) => {
            const cnt = catCounts.get(it.category) ?? 0;
            return (
              <div
                key={it.id}
                className="caution-box"
                style={{ background: cnt > 0 ? "var(--cream)" : "var(--paper)", margin: 0, opacity: cnt > 0 ? 1 : 0.72 }}
              >
                <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
                  <b>{it.name}</b>
                  <span className={`pill${cnt > 0 ? " ok" : ""}`}>{cnt > 0 ? `${cnt}회 완료` : "미수집"}</span>
                </div>
                <div className="tiny" style={{ margin: 0 }}>{it.tip}</div>
                {cnt > 0 && (
                  <div className="row" style={{ gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                    {(aw.itemNames.get(it.category) ?? []).map((name) => {
                      const spr = aw.items.find((i) => i.cat === it.category && i.name === name)?.spr;
                      return (
                        <span key={name} className="row" style={{ gap: 4 }}>
                          {spr && hasItemSprite(spr) && (
                            <span style={{ width: 24, height: 24, display: "inline-block" }}>
                              <ItemSprite name={spr} />
                            </span>
                          )}
                          <b>{name}</b>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {otherItems.length > 0 && (
          <div className="caution-box" style={{ marginTop: 10 }}>
            <b>그 밖에 배출한 품목</b>
            <div className="tiny" style={{ margin: "4px 0 0" }}>{otherItems.join(" · ")}</div>
          </div>
        )}
      </BottomSheet>

      {/* 시트 5: 1분 퀴즈 */}
      <BottomSheet open={sheet === "quiz"} title="1분 분리배출 퀴즈" onClose={() => setSheet(null)}>
        {!curQuiz ? (
          quizFailed ? (
            <div className="caution-box">
              퀴즈를 불러오지 못했어요.
              <button type="button" className="btn pri" style={{ width: "100%", marginTop: 10 }} onClick={() => void openQuizSheet()}>
                다시 불러오기
              </button>
            </div>
          ) : (
            <div className="stage-loading" style={{ minHeight: 120 }}>퀴즈를 불러오고 있어요…</div>
          )
        ) : (
          <div>
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
              <span className="pill">문제 {quizIdx + 1} / {quizList.length}</span>
              <span className="pill ok">정답 {quizScore}개</span>
            </div>
            <p style={{ fontWeight: 700, fontSize: 15, margin: "0 0 12px" }}>{curQuiz.prompt}</p>
            <div style={{ display: "grid", gap: 8 }}>
              {curQuiz.options.map((opt) => {
                const picked = quizPicked === opt;
                const correct = opt === curQuiz.answer;
                const cls = quizPicked
                  ? correct
                    ? "btn pri"
                    : picked
                      ? "btn bad"
                      : "btn"
                  : "btn";
                return (
                  <button
                    key={opt}
                    type="button"
                    className={cls}
                    style={{ minHeight: 46, justifyContent: "flex-start" }}
                    disabled={quizPicked !== null}
                    onClick={() => {
                      setQuizPicked(opt);
                      if (opt === curQuiz.answer && !quizRetry) setQuizScore((s) => s + 1);
                    }}
                  >
                    {BIN_OPTION_KO[opt] ?? opt}
                  </button>
                );
              })}
            </div>
            {quizPicked && (
              <div className="caution-box" style={{ marginTop: 12 }}>
                <b>{quizPicked === curQuiz.answer ? "정답이에요!" : "조금 아쉽네요!"}</b> {curQuiz.reason}
              </div>
            )}
            {quizPicked && quizPicked !== curQuiz.answer && (
              <button
                type="button"
                className="btn"
                style={{ width: "100%", minHeight: 44, marginTop: 10 }}
                onClick={() => {
                  setQuizPicked(null);
                  setQuizRetry(true);
                }}
              >
                다시 풀기
              </button>
            )}
            {quizPicked && (
              <button
                type="button"
                className="btn pri"
                style={{ width: "100%", minHeight: 44, marginTop: 10 }}
                onClick={() => {
                  setQuizPicked(null);
                  setQuizRetry(false);
                  setQuizIdx((i) => (i + 1) % quizList.length);
                }}
              >
                다음 문제 →
              </button>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
