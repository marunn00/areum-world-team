import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { FeatureModule } from "@/core/featureRegistry";
import { useAppStore } from "@/core/featureRegistry";
import { useAppData } from "@/core/useAppData";
import { appendEvent, saveThumbnailBlob } from "@/core/db";
import {
  analyzePilePhoto,
  createDemoMessyPileFile,
  disposePileSession,
  type PilePhotoSession,
} from "@/core/adapters/localVisionAdapter";
import type { CategoryId } from "@/domain/schemas";
import {
  CATS,
  CAT_LIST,
  HOLD_T,
  RECYCLABLE_DIRTY,
  buildBundleSortingPlan,
  getPartBreakdown,
  guideFor,
  matchKB,
  mergeRegionalRule,
  parseMultiItemQuery,
  type BundleItemInput,
} from "@/domain/kb";
import { checkRuleConflict, shouldAskQuestion, type MaterializedScan } from "@/domain/feedbackLoop";
import { computeVillageGrowth } from "@/domain/villageGrowth";
import { BIN_FRIENDS, BIN_OF, BinSprite, CloudSprite, ItemSprite, type ItemSpriteKey } from "@/shared/pixel/sprites";
import { FEEL_CONSTANTS } from "@/shared/theme/feelConstants";
import { TOSS_SPRING, TossCard, fireGentleConfetti } from "@/shared/motion/toss";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { BlobThumb } from "@/shared/ui/BlobThumb";
import type { BatchSaveItem } from "./PileScannerCard";
import { lazy3D } from "@/shared/components/Lazy3D";
import { ScanDailyLinks, TodayBoardCard } from "@/features/daily/components";

const SortBoard = lazy3D(() => import("./SortBoard").then((m) => m.SortBoard));
const PileScannerCard = React.lazy(() => import("./PileScannerCard").then((m) => ({ default: m.PileScannerCard })));

const SPECIMEN_ART_BY_CAT: Partial<Record<CategoryId, string>> = {
  pet: "art/specimens/pet-crushed.webp",
  can: "art/specimens/can-aluminum.webp",
  carton: "art/specimens/carton-milk.webp",
  glass: "art/specimens/glass-bottle.webp",
  paper: "art/specimens/box-cardboard.webp",
  special: "art/specimens/special-battery.webp",
};

const QUICK_CHIPS: Array<{ label: string; query: string; sprite: ItemSpriteKey }> = [
  { label: "커피 봉지", query: "커피 봉지", sprite: "coffee" },
  { label: "투명 페트병", query: "투명 페트병", sprite: "pet" },
  { label: "배달 용기", query: "배달 용기", sprite: "delivery" },
  { label: "우유팩", query: "우유팩", sprite: "milk" },
  { label: "택배상자", query: "택배상자", sprite: "box" },
  { label: "맥주캔", query: "맥주캔", sprite: "can" },
  { label: "보냉상자", query: "보냉상자", sprite: "icebox" },
  { label: "치킨뼈", query: "치킨뼈", sprite: "bone" },
];

const STAGE_LABEL: Record<1 | 2 | 3 | 4, string> = {
  1: "1단계 · 친절 안내",
  2: "2단계 · 먼저 맞혀보기",
  3: "3단계 · 졸업 준비 완료",
  4: "4단계 · 혼자서도 척척(졸업)",
};

interface PendingScaffold {
  query: string;
  itemName: string;
  targetCat: CategoryId;
  contamination: boolean;
  source: "text" | "chip" | "unboxing";
  options: CategoryId[];
}

const HomeTab: React.FC = () => {
  const { derived, events, prefs, publicRule } = useAppData();
  const flags = useAppStore((s) => s.flags);
  const showToast = useAppStore((s) => s.showToast);
  const setTab = useAppStore((s) => s.setTab);
  const setLearnSeg = useAppStore((s) => s.setLearnSeg);
  const setQuickSetupOpen = useAppStore((s) => s.setQuickSetupOpen);
  const scanCardRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [contamination, setContamination] = useState(false);
  const [selectedBin, setSelectedBin] = useState<CategoryId | null>(null);
  const [gulpingBin, setGulpingBin] = useState<CategoryId | null>(null);
  const [savingScan, setSavingScan] = useState<string | null>(null);
  const submittedScan = useRef<string | null>(null);
  const [ecoPop, setEcoPop] = useState<{ id: number; text: string } | null>(null);
  const [bubbleText, setBubbleText] = useState("안녕! 헷갈리는 물건을 찍거나 물어봐! 맞는 통이랑 우리 동네 규칙까지 알려 줄게.");
  const [typedBubble, setTypedBubble] = useState("");
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [scaffold, setScaffold] = useState<PendingScaffold | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pileSession, setPileSession] = useState<PilePhotoSession | null>(null);
  const [pileSource, setPileSource] = useState<"camera" | "album">("album");
  const [textBundle, setTextBundle] = useState<BundleItemInput[] | null>(null);
  const [correctSheetScan, setCorrectSheetScan] = useState<MaterializedScan | null>(null);
  const [correctMaterial, setCorrectMaterial] = useState<"PP" | "PET" | "other" | "unknown">("PP");
  const [correctDirty, setCorrectDirty] = useState<boolean>(false);
  const [conflictNotice, setConflictNotice] = useState<{ reason: string; officialCat: CategoryId } | null>(null);
  const [gradExpanded, setGradExpanded] = useState(false);

  const village = useMemo(() => computeVillageGrowth(events), [events]);

  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setTypedBubble(bubbleText);
      return;
    }
    let idx = 0;
    setTypedBubble("");
    const id = window.setInterval(() => {
      idx += 1;
      setTypedBubble(bubbleText.slice(0, idx));
      if (idx >= bubbleText.length) window.clearInterval(id);
    }, FEEL_CONSTANTS.TYPEWRITER_STEP_MS);
    return () => window.clearInterval(id);
  }, [bubbleText]);

  const cameraRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);
  const pileSessionRef = useRef<PilePhotoSession | null>(null);
  pileSessionRef.current = pileSession;

  useEffect(() => {
    return () => {
      disposePileSession(pileSessionRef.current);
    };
  }, []);

  const textBundlePlan = useMemo(
    () => (textBundle ? buildBundleSortingPlan(textBundle) : null),
    [textBundle]
  );

  const activeScan = activeScanId
    ? derived.scans.find((s) => s.id === activeScanId) ?? derived.scans[0] ?? null
    : derived.scans[0] ?? null;

  const regionalGuide = mergeRegionalRule(
    activeScan?.finalCategory ?? null,
    flags.regional3Layer ? publicRule : null,
    flags.regional3Layer ? prefs.homeSchedule : null
  );

  // 텍스트/칩/언박싱 분류 실행 (여러 개 묶음 입력 시 수거함별 정리 보드로 바로 분기)
  async function executeScan(
    rawText: string,
    source: "text" | "chip" | "unboxing",
    dirty: boolean,
    skipScaffold = false
  ) {
    const text = rawText.trim();
    if (!text) return;
    setConflictNotice(null);
    setGradExpanded(false);

    if (source === "text") {
      const multiParts = parseMultiItemQuery(text);
      if (multiParts.length >= 2) {
        const items: BundleItemInput[] = multiParts.map((part, idx) => {
          const mm = matchKB(part);
          return {
            id: `tb_${idx}_${Date.now().toString(36)}`,
            label: mm.entry ? mm.entry.item : part,
            category: mm.entry ? mm.entry.cat : null,
            contaminated: dirty,
          };
        });
        setTextBundle(items);
        setScaffold(null);
        setBubbleText(`${items.length}개 묶음을 수거함별로 나눠 정리했어요! 한 번에 확인하고 버려 보세요.`);
        return;
      }
    }
    setTextBundle(null);

    const m = matchKB(text);
    let cat: CategoryId | null = m.entry ? m.entry.cat : null;
    const baseCat = cat;
    let applied = false;
    if (dirty && cat && RECYCLABLE_DIRTY.includes(cat)) {
      cat = "general";
      applied = true;
    }

    if (
      !skipScaffold &&
      flags.scaffolding4Stage &&
      cat &&
      !applied &&
      (derived.mastery[cat].stage === "practicing" || derived.mastery[cat].stage === "mastered")
    ) {
      const distractors = (Object.keys(CATS) as CategoryId[])
        .filter((c) => c !== cat && ["vinyl", "pet", "plastic", "paper", "carton", "can", "general", "food"].includes(c))
        .slice(0, 2);
      const options = [cat, ...distractors].sort();
      setScaffold({
        query: text,
        itemName: m.entry ? m.entry.item : text,
        targetCat: cat,
        contamination: dirty,
        source,
        options,
      });
      setBubbleText(`'${m.entry ? m.entry.item : text}'은(는) 이제 꽤 익숙해요! 먼저 어느 통인지 골라 볼까요?`);
      return;
    }

    const conf = m.entry ? Math.min(0.94, 0.55 + 0.06 * m.len) : 0.2;
    const hold = conf < HOLD_T || !cat;
    const g = cat ? guideFor(cat) : null;
    const ruleLayer = mergeRegionalRule(
      cat,
      flags.regional3Layer ? publicRule : null,
      flags.regional3Layer ? prefs.homeSchedule : null
    ).layer;

    const ev = await appendEvent("SCAN_RECORDED", {
      item: m.entry ? m.entry.item : text,
      inputText: text,
      category: cat,
      baseCategory: baseCat,
      material: cat ? CATS[cat].mat : "확인 필요",
      confidence: Number(conf.toFixed(2)),
      hold,
      contamination: dirty,
      contaminationApplied: applied,
      source,
      via: m.entry ? (source === "chip" || source === "unboxing" ? "chip" : "keyword") : "none",
      blobId: null,
      piiBlurred: false,
      topCandidates: hold
        ? [
            { category: "general", score: 0.42 },
            { category: "vinyl", score: 0.31 },
            { category: "plastic", score: 0.27 },
          ]
        : [],
      ocrMarks: [],
      barcode: null,
      matchedKey: m.key,
      steps: applied
        ? ["헹궈도 지워지지 않는 이물질·기름이 묻었어요", "재활용이 어려워 종량제 봉투에 담아 버려요"]
        : m.entry?.steps || g?.steps || ["재질을 확인한 뒤 아래에서 맞는 통을 골라 알려 주세요."],
      caution:
        applied && baseCat
          ? `깨끗이 헹궈 이물질이 빠지면 '${CATS[baseCat].name}'으로 버릴 수 있어요.`
          : m.entry?.caution || "확신이 부족해 잠시 보류했어요. 맞는 통을 한 번만 골라 주세요.",
      ruleLayer,
    });

    // 확신이 충분한 정상 판정은 매번 '맞아요'를 누르지 않아도 암묵적으로 확정 처리
    if (!hold && cat) {
      await appendEvent("LABEL_CONFIRMED", { scanId: ev.id, category: cat }, ev.ts + 1);
    }

    setActiveScanId(ev.id);
    setScaffold(null);
    if (cat) {
      setSelectedBin(cat);
      const bf = BIN_FRIENDS.find((b) => b.k === cat || (cat === "glass" && b.k === "can"));
      setBubbleText(
        derived.mastery[cat].stage === "graduated"
          ? `${CATS[cat].name}! 이미 졸업한 품목이라 핵심 1줄만 보여 드릴게요.`
          : bf
            ? `${CATS[cat].name} 담당! ${bf.say}`
            : `'${m.entry?.item || text}'은(는) ${CATS[cat].name}로 배출해 주세요.`
      );
    } else {
      setBubbleText("이 물건은 확신이 부족해 보류했어요. 아래에서 맞는 통을 골라 주시면 바로 기록할게요.");
    }
  }

  async function answerScaffold(chosen: CategoryId) {
    if (!scaffold) return;
    const ok = chosen === scaffold.targetCat;
    await appendEvent("ASK_ANSWERED", {
      scanId: "scaffold_" + Date.now().toString(36),
      item: scaffold.itemName,
      chosenCat: chosen,
      ruleCat: scaffold.targetCat,
      withoutHint: true,
      correct: ok,
      userConfidence: "sure",
    });
    showToast(ok ? "정답이에요! 스스로 척척 맞혔어요." : `정답은 '${CATS[scaffold.targetCat].name}'이에요.`);
    await executeScan(scaffold.query, scaffold.source, scaffold.contamination, true);
  }

  async function handlePhotoFile(file: File | undefined, source: "camera" | "album", isDemoSample = false) {
    if (!file) return;
    setPhotoBusy(true);
    setConflictNotice(null);
    setTextBundle(null);
    try {
      const session = await analyzePilePhoto(file, {
        applyPiiBlur: flags.piiAutoBlur,
        isDemoSample,
      });
      setPileSession((prev) => {
        disposePileSession(prev);
        return session;
      });
      setPileSource(source);

      const n = session.regions.length;
      const overlapMsg = session.overlapPairCount > 0 ? ` (겹침 ${session.overlapPairCount}곳)` : "";
      const piiMsg = session.piiZones.length > 0 && flags.piiAutoBlur ? " 송장 의심 영역은 가려 뒀어요." : "";
      setBubbleText(
        n >= 2
          ? `사진에서 ${n}개 물건 영역을 나눠 잡았어요${overlapMsg}.${piiMsg} 번호를 눌러 통을 고르면 수거함별로 정리해 드릴게요!`
          : `사진 분석을 마쳤어요 (${session.quality.summary}).${piiMsg} 빠진 물건이 있으면 사진 위를 눌러 추가할 수 있어요.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "사진 처리 중 문제가 생겼어요.");
    } finally {
      setPhotoBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (albumRef.current) albumRef.current.value = "";
    }
  }

  async function handleDemoMessyPile() {
    setPhotoBusy(true);
    try {
      const demoFile = await createDemoMessyPileFile();
      await handlePhotoFile(demoFile, "album", true);
    } catch {
      setPhotoBusy(false);
      showToast("예시 묶음 사진 생성에 실패했어요.");
    }
  }

  async function handleSavePileBatch(items: BatchSaveItem[]) {
    let lastId: string | null = null;
    const baseTs = Date.now();
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const blobId = await saveThumbnailBlob(it.region.cropBlob);
      const g = guideFor(it.effectiveCategory);
      const ruleLayer = mergeRegionalRule(
        it.effectiveCategory,
        flags.regional3Layer ? publicRule : null,
        flags.regional3Layer ? prefs.homeSchedule : null
      ).layer;
      const ev = await appendEvent(
        "SCAN_RECORDED",
        {
          item: it.assignment.label,
          inputText: it.region.barcode || it.assignment.label,
          category: it.effectiveCategory,
          baseCategory: it.assignment.category,
          material: CATS[it.effectiveCategory].mat,
          confidence: 0,
          hold: false,
          contamination: it.assignment.contaminated,
          contaminationApplied: it.contaminationApplied,
          source: pileSource,
          via: it.region.barcode ? "barcode" : it.assignment.mark ? "ocr" : "vision",
          blobId,
          piiBlurred: flags.piiAutoBlur,
          topCandidates: [],
          ocrMarks: it.assignment.mark ? [it.assignment.mark] : [],
          barcode: it.region.barcode,
          matchedKey: "",
          steps: it.contaminationApplied
            ? ["헹궈도 지워지지 않는 이물질·기름이 묻었어요", "재활용이 어려워 종량제 봉투에 담아 버려요"]
            : g.steps,
          caution: it.assignment.compositeLocked
            ? "여러 재질이 붙어 분리할 수 없어 일반쓰레기(종량제)로 처리했어요."
            : g.caution,
          ruleLayer,
        },
        baseTs + idx * 10
      );
      await appendEvent("LABEL_CONFIRMED", { scanId: ev.id, category: it.effectiveCategory }, baseTs + idx * 10 + 2);
      if (it.region.matchedProductId) {
        await appendEvent(
          "PRODUCT_LINKED",
          { scanId: ev.id, productId: it.region.matchedProductId, barcode: it.region.barcode },
          baseTs + idx * 10 + 3
        );
      }
      lastId = ev.id;
    }

    if (lastId) setActiveScanId(lastId);
    setPileSession((prev) => {
      disposePileSession(prev);
      return null;
    });
    fireGentleConfetti();
    showToast(`묶음 사진 ${items.length}개 품목을 한 번에 기록했어요!`);
    setBubbleText(`${items.length}개 묶음 정리를 마쳤어요! 수거함별 기준을 잘 챙기셨네요.`);
  }

  async function saveTextBundleAll() {
    if (!textBundlePlan) return;
    const assigned = textBundlePlan.groups.flatMap((g) =>
      g.items.map((it) => ({ item: it, category: g.category }))
    );
    if (!assigned.length) return;
    let lastId: string | null = null;
    const baseTs = Date.now();
    for (let idx = 0; idx < assigned.length; idx++) {
      const { item, category } = assigned[idx];
      const g = guideFor(category);
      const ruleLayer = mergeRegionalRule(
        category,
        flags.regional3Layer ? publicRule : null,
        flags.regional3Layer ? prefs.homeSchedule : null
      ).layer;
      const ev = await appendEvent(
        "SCAN_RECORDED",
        {
          item: item.label,
          inputText: item.label,
          category,
          baseCategory: item.category,
          material: CATS[category].mat,
          confidence: 0.85,
          hold: false,
          contamination: Boolean(item.contaminated),
          contaminationApplied: Boolean(item.contaminated && item.category && RECYCLABLE_DIRTY.includes(item.category)),
          source: "text",
          via: "keyword",
          blobId: null,
          piiBlurred: false,
          topCandidates: [],
          ocrMarks: [],
          barcode: null,
          matchedKey: item.label,
          steps: g.steps,
          caution: g.caution,
          ruleLayer,
        },
        baseTs + idx * 10
      );
      await appendEvent("LABEL_CONFIRMED", { scanId: ev.id, category }, baseTs + idx * 10 + 2);
      lastId = ev.id;
    }
    if (lastId) setActiveScanId(lastId);
    setTextBundle(null);
    fireGentleConfetti();
    showToast(`묶음 ${assigned.length}개 품목을 한 번에 기록했어요!`);
  }

  function openCorrectSheet(scan: MaterializedScan) {
    setCorrectSheetScan(scan);
    setCorrectDirty(Boolean(scan.contamination));
    const mat = (scan.material || "").toUpperCase();
    if (mat.includes("PET") || scan.finalCategory === "pet") setCorrectMaterial("PET");
    else if (mat.includes("PP") || scan.finalCategory === "plastic") setCorrectMaterial("PP");
    else if (scan.finalCategory === "general") setCorrectMaterial("other");
    else setCorrectMaterial("unknown");
  }

  function inferCorrectedCategory(
    scan: MaterializedScan,
    material: "PP" | "PET" | "other" | "unknown",
    dirty: boolean,
  ): { cat: CategoryId; reason: string } {
    if (dirty) {
      return { cat: "general", reason: "오염이 남아 재활용이 어려워 종량제 봉투로 배출해요." };
    }
    if (material === "PET") {
      return { cat: "pet", reason: "깨끗한 PET 용기는 라벨을 떼고 투명 페트병 전용함에 버려요." };
    }
    if (material === "PP") {
      return { cat: "plastic", reason: "깨끗한 PP 용기는 플라스틱 수거함에 배출해요." };
    }
    if (material === "other") {
      return { cat: "general", reason: "복합·기타 재질은 종량제 봉투로 배출하는 편이 안전해요." };
    }
    const fallback = scan.finalCategory ?? scan.predictedCategory ?? "general";
    return { cat: fallback, reason: `기존 판정(${CATS[fallback].name}) 기준을 유지해요.` };
  }

  async function completeDisposal(scan: MaterializedScan) {
    if (submittedScan.current === scan.id || scan.status === "confirmed") return;
    submittedScan.current = scan.id;
    setSavingScan(scan.id);
    const cat = scan.finalCategory ?? scan.predictedCategory ?? "general";
    const binKey = BIN_OF[cat] ?? "general";
    try {
      await appendEvent("LABEL_CONFIRMED", { scanId: scan.id, category: cat });
    } catch {
      showToast("기록하지 못했어요. 다시 시도해 주세요.");
      submittedScan.current = null;
      return;
    } finally {
      setSavingScan(null);
    }
    setSelectedBin(binKey);
    const hitstopMs = Math.round((FEEL_CONSTANTS.HITSTOP_FRAMES / 60) * 1000);
    window.setTimeout(() => {
      setGulpingBin(binKey);
      setEcoPop({ id: Date.now(), text: "+10 ECO · 마을 성장!" });
      fireGentleConfetti();
      window.setTimeout(() => setGulpingBin(null), 520);
      window.setTimeout(() => setEcoPop(null), FEEL_CONSTANTS.FLOAT_POPUP_MS);
    }, hitstopMs);
    setBubbleText(`냠! '${scan.item}' 배출 완료! 내 마을이 한 뼘 더 화사해졌어.`);
    showToast("배출 완료! 내 마을 성장과 환경 보호 지표에 반영됐어요.");
  }

  // 예외(다르거나 보류일 때만) 분류 정정 + 공식 지침 충돌 감지
  async function correctScan(scan: MaterializedScan, chosenCat: CategoryId) {
    const conflict = checkRuleConflict(scan.inputText || scan.item, chosenCat, scan.contamination);
    await appendEvent("LABEL_CORRECTED", {
      scanId: scan.id,
      fromCat: scan.predictedCategory,
      toCat: chosenCat,
      conflictWithRule: conflict.conflict,
    });
    if (conflict.conflict && conflict.officialCat) {
      await appendEvent("RULE_CONFLICT_DETECTED", {
        scanId: scan.id,
        item: scan.item,
        userCat: chosenCat,
        officialCat: conflict.officialCat,
        reason: conflict.reason,
      });
      setConflictNotice({ reason: conflict.reason, officialCat: conflict.officialCat });
      showToast("공식 분리배출 지침과 다른 분류예요. 공식 안내를 확인해 보세요.");
    } else {
      setConflictNotice(null);
      if (scan.hold && shouldAskQuestion(derived, chosenCat)) {
        await appendEvent("ASK_ANSWERED", {
          scanId: scan.id,
          item: scan.item,
          chosenCat,
          ruleCat: chosenCat,
          withoutHint: false,
          correct: true,
          userConfidence: "sure",
        });
      }
      showToast(`'${CATS[chosenCat].name}'으로 바꿨어요.`);
    }
    setCorrectSheetScan(null);
  }

  function onBinClick(cat: CategoryId, say: string) {
    setSelectedBin(cat);
    setGulpingBin(cat);
    setEcoPop({ id: Date.now(), text: `${CATS[cat].short}!` });
    window.setTimeout(() => setGulpingBin(null), 460);
    window.setTimeout(() => setEcoPop(null), FEEL_CONSTANTS.FLOAT_POPUP_MS);
    const m = derived.mastery[cat];
    if (m.stage === "graduated") {
      setBubbleText(`${CATS[cat].name} 친구는 이미 졸업해서 마당에서 쉬고 있어요!`);
    } else if (m.stage === "mastered") {
      setBubbleText(`${CATS[cat].name} 친구가 졸업 준비를 마쳤어요. 내 마을 탭에서 졸업식을 열어 주세요.`);
    } else {
      setBubbleText(`${say} (${CATS[cat].mark})`);
    }
  }

  const activeCatMeta = activeScan?.finalCategory ? CATS[activeScan.finalCategory] : null;
  const needsAttention = activeScan ? (activeScan.hold && activeScan.status === "unconfirmed") || activeScan.conflictWithRule : false;

  const hourNow = new Date().getHours();
  const signalLamp: "g" | "y" | "r" = needsAttention
    ? "r"
    : publicRule || prefs.homeSchedule
      ? hourNow >= 18 || hourNow < 6
        ? "g"
        : "y"
      : "y";
  const signalTitle =
    signalLamp === "r"
      ? "확인이 필요한 품목이 있어요! 규칙을 먼저 살펴보세요"
      : signalLamp === "g"
        ? "지금 분리배출할 수 있는 시간대예요!"
        : publicRule || prefs.homeSchedule
          ? "저녁 배출 시간 전에 미리 분류해 두세요"
          : "우리 동네를 고르면 배출 신호등이 켜져요";
  const signalSub = `${regionalGuide.badgeText} · ${regionalGuide.scheduleLine}`;

  const stageProgress = village.nextMilestone
    ? Math.min(100, Math.round((village.completedDisposals / village.nextMilestone) * 100))
    : 100;

  const featureTiles = [
    {
      id: "village3d",
      icon: "01",
      title: "3D 화사한 내 마을",
      desc: "배출할수록 나무·꽃·풍차가 자라는 3D 마을",
      badge: village.stageLabel,
      tone: "ok",
      onClick: () => setTab("room"),
    },
    {
      id: "book3d",
      icon: "02",
      title: "입체 분리배출 도감",
      desc: "책 위에 뜨는 3D 모형 · 부품 분해",
      badge: "3D 도감",
      tone: "info",
      onClick: () => {
        setLearnSeg("book");
        setTab("learn");
      },
    },
    {
      id: "cal3d",
      icon: "03",
      title: "배출 일정 · 수거함",
      desc: "요일표·3D 규칙 지도·주변 수거함",
      badge: publicRule ? publicRule.sigungu : "일정 보기",
      tone: publicRule ? "ok" : "",
      onClick: () => setTab("local"),
    },
    {
      id: "games",
      icon: "04",
      title: "분리배출 미니게임",
      desc: "물건 받기 · OX · 짝 맞추기 3종",
      badge: "3종 플레이",
      tone: "",
      onClick: () => {
        setLearnSeg("quiz");
        setTab("learn");
      },
    },
  ];

  return (
    <div>
      {/* 0. 레트로 신호등 & 마을 성장 HUD (캐릭터·환경 변화 즉시 체감) */}
      <section className="px-signal" aria-live="polite">
        <div className="px-lamps" aria-hidden="true">
          <i className={`lamp-r${signalLamp === "r" ? " on" : ""}`} />
          <i className={`lamp-y${signalLamp === "y" ? " on" : ""}`} />
          <i className={`lamp-g${signalLamp === "g" ? " on" : ""}`} />
        </div>
        <div className="px-sig-txt">
          <b>{signalTitle}</b>
          <span>{signalSub}</span>
        </div>
        <button
          type="button"
          className="btn sm"
          style={{ flexShrink: 0 }}
          onClick={() => setQuickSetupOpen(true)}
        >
          추천 설정
        </button>
      </section>

      <div className="px-xp-bar" role="region" aria-label="마을 성장 진행도">
        <span className="px-lv">Lv.{village.stage}</span>
        <span className="px-lv-name">{village.stageLabel}</span>
        <div className="px-bar-track" aria-hidden="true">
          <i style={{ width: `${Math.max(6, stageProgress)}%` }} />
        </div>
        <button type="button" className="px-xp-link" onClick={() => setTab("room")}>
          마을 {village.completedDisposals}회 ▸
        </button>
      </div>

      {/* 1. 사진 판별 · 앨범 · 이름 검색 */}
      <div ref={scanCardRef}>
      <TossCard>
        <div className="card-h">
          <span>무엇을 버릴까요?</span>
          <span className="pill">{regionalGuide.badgeText}</span>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: "none" }}
          onChange={(e) => handlePhotoFile(e.target.files?.[0], "camera")}
        />
        <input
          ref={albumRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => handlePhotoFile(e.target.files?.[0], "album")}
        />

        <div className="row" style={{ marginBottom: 10 }}>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={TOSS_SPRING}
            className="btn-pixel-cta sp"
            disabled={photoBusy}
            onClick={() => cameraRef.current?.click()}
          >
            {photoBusy ? "사진 처리 중..." : "사진 찍고 판별하기"}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={TOSS_SPRING}
            className="btn"
            style={{ minHeight: 50 }}
            disabled={photoBusy}
            onClick={() => albumRef.current?.click()}
          >
            앨범 선택
          </motion.button>
        </div>

        <form
          className="row nowrap"
          style={{ marginBottom: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            executeScan(query, "text", contamination);
          }}
        >
          <input
            id="scan-text-input"
            className="input-box sp"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="예: 페트병, 커피 봉지, 치킨뼈 (여러 개 묶음 입력 가능)"
            aria-label="버릴 물건 이름 입력"
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            transition={TOSS_SPRING}
            className="btn dark"
            style={{ flexShrink: 0 }}
          >
            질문
          </motion.button>
        </form>

        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <label className="row" style={{ gap: 8, fontSize: 13.5, cursor: "pointer", minHeight: 44 }}>
            <input
              type="checkbox"
              checked={contamination}
              onChange={(e) => setContamination(e.target.checked)}
              style={{ width: 20, height: 20 }}
            />
            <span>기름·양념이 씻어도 안 지워져요</span>
          </label>
          <button
            type="button"
            className="quiet-link"
            disabled={photoBusy}
            onClick={handleDemoMessyPile}
            style={{ color: "var(--accent)" }}
          >
            예시 묶음 사진 체험
          </button>
        </div>

        <div className="slots-grid">
          {QUICK_CHIPS.map((c) => (
            <motion.button
              key={c.label}
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={TOSS_SPRING}
              className="slot-btn"
              onClick={() => {
                setQuery(c.query);
                executeScan(c.query, "chip", contamination);
              }}
            >
              <ItemSprite name={c.sprite} />
              <span>{c.label}</span>
            </motion.button>
          ))}
        </div>
      </TossCard>
      </div>

      {/* 2. 살아 움직이는 도트 캐릭터 마당 (성장 단계별 배경 변화 + RPG 말풍선 + 통 친구 상호작용) */}
      <section
        className={`yard-stage stage-lv-${village.stage}`}
        aria-label="분리배출 도트 마당"
      >
        <CloudSprite className="px-cloud c1" />
        <CloudSprite className="px-cloud c2" />
        <div className="yard-scenery" aria-hidden="true">
          {Array.from({ length: village.trees }).map((_, i) => (
            <span key={`t-${i}`} className="yard-tree" style={{ left: `${10 + i * 19}%` }} />
          ))}
          {Array.from({ length: village.flowers }).map((_, i) => (
            <span key={`f-${i}`} className="yard-flower" style={{ left: `${16 + i * 14}%` }} />
          ))}
        </div>

        <div className="yard-sky-row">
          <div className="bubble" aria-live="polite">
            {typedBubble}
            <span className="px-caret" aria-hidden="true" />
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            transition={TOSS_SPRING}
            className="btn sm"
            onClick={() => setTab("room")}
            style={{ flexShrink: 0 }}
          >
            3D 마을 ▸
          </motion.button>
        </div>

        {ecoPop && (
          <div key={ecoPop.id} className="eco-float-pop" role="status">
            {ecoPop.text}
          </div>
        )}

        <div className="yard-bins">
          {BIN_FRIENDS.map((bf) => {
            const m = derived.mastery[bf.k];
            const isSel = selectedBin === bf.k;
            const isGulp = gulpingBin === bf.k;
            const isGrad = m.stage === "graduated";
            return (
              <motion.button
                key={bf.k}
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={TOSS_SPRING}
                className={`bin-btn${isSel ? " open" : ""}${isGulp ? " gulp" : ""}`}
                onClick={() => onBinClick(bf.k, bf.say)}
                aria-label={`${bf.short} 친구`}
              >
                {isGrad && <span className="grad-crown" title="졸업 도우미">★</span>}
                <BinSprite colors={bf.c} happy={isSel || isGrad || isGulp} />
                <span className="bin-lbl">{bf.short}</span>
                <span className="bin-prog">
                  <i style={{ width: `${Math.min(100, Math.round(m.score * 100))}%` }} />
                </span>
              </motion.button>
            );
          })}
        </div>
        <div className="yard-ground" aria-hidden="true" />
      </section>

      {/* 3. 핵심 기능 4종 빠른 이동 */}
      <section className="card feature-deck" aria-label="핵심 기능 한눈에">
        <div className="card-h">
          <span>바로가기</span>
          <span className="pill ok">핵심 4기능</span>
        </div>
        <div className="feature-grid">
          {featureTiles.map((f) => (
            <motion.button
              key={f.id}
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={TOSS_SPRING}
              className="feature-tile"
              onClick={f.onClick}
            >
              <div className="row nowrap" style={{ justifyContent: "space-between", width: "100%", marginBottom: 4 }}>
                <span className="feature-ico" aria-hidden="true">{f.icon}</span>
                <span className={`pill${f.tone ? ` ${f.tone}` : ""}`} style={{ fontSize: 10.5 }}>{f.badge}</span>
              </div>
              <div className="feature-title">{f.title}</div>
              <div className="feature-desc">{f.desc}</div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* 4. 오늘 판 · 바로 맡기기 */}
      <TodayBoardCard
        onRunDemoPile={handleDemoMessyPile}
        onSortQuery={(q) => {
          setQuery(q);
          executeScan(q, "text", contamination);
        }}
      />

      {/* 2-B. 다중·묶음 사진 정밀 분석 워크스페이스 */}
      {pileSession && (
        <React.Suspense fallback={<div className="card" aria-busy="true">묶음 분석 화면을 여는 중…</div>}>
          <PileScannerCard
            session={pileSession}
            applyPiiBlur={flags.piiAutoBlur}
            onSessionChange={setPileSession}
            onClose={() => {
              disposePileSession(pileSession);
              setPileSession(null);
            }}
            onSaveBatch={handleSavePileBatch}
          />
        </React.Suspense>
      )}

      {/* 2-C. 텍스트 여러 개 묶음 입력 시 수거함별 정리 보드 */}
      {textBundle && textBundlePlan && (
        <TossCard style={{ borderLeft: "5px solid var(--green)" }}>
          <div className="card-h">
            <span>묶음 정리 보드 ({textBundlePlan.totalCount}개 품목)</span>
            <button
              type="button"
              className="btn sm"
              style={{ minHeight: 34, padding: "4px 8px" }}
              onClick={() => setTextBundle(null)}
            >
              닫기
            </button>
          </div>
          {textBundlePlan.exceptions.length > 0 && (
            <div className="caution-box" style={{ marginBottom: 8 }}>
              {textBundlePlan.exceptions.map((ex) => (
                <div key={ex.id} style={{ fontSize: 12.5 }}>
                  • <b>{ex.label}</b>: {ex.reason}
                </div>
              ))}
            </div>
          )}
          {textBundlePlan.prepOrder.length > 0 && (
            <ol className="steps-list" style={{ marginBottom: 10 }}>
              {textBundlePlan.prepOrder.map((p) => (
                <li key={p.step}>
                  <b>{p.step}</b> — {p.detail}
                </li>
              ))}
            </ol>
          )}
          <div className="bundle-groups">
            {textBundlePlan.groups.map((g) => (
              <div
                key={g.category}
                className="bundle-group-card"
                style={{ borderLeft: `4px solid ${g.meta.color}` }}
              >
                <div className="row" style={{ justifyContent: "space-between", marginBottom: 2 }}>
                  <b style={{ fontSize: 13.5 }}>
                    {g.meta.icon} {g.meta.name} ({g.items.length})
                  </b>
                  <span className="tiny" style={{ margin: 0 }}>{g.meta.mark}</span>
                </div>
                <div style={{ fontSize: 12.5, marginBottom: 4 }}>
                  {g.items.map((it) => it.label).join(", ")}
                </div>
                <div className="ref-links" style={{ marginTop: 4 }}>
                  {g.meta.officialRefs.slice(0, 1).map((ref) => (
                    <a
                      key={ref.url}
                      className="ref-link"
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {ref.label} ↗
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {textBundlePlan.unassignedItems.length > 0 && (
            <p className="tiny" style={{ color: "var(--amber)", marginTop: 8 }}>
              자동 매칭되지 않은 품목: {textBundlePlan.unassignedItems.map((u) => u.label).join(", ")}
            </p>
          )}
          <div className="row" style={{ marginTop: 10 }}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={TOSS_SPRING}
              className="btn pri sp"
              disabled={textBundlePlan.assignedCount === 0}
              onClick={saveTextBundleAll}
            >
              분류된 {textBundlePlan.assignedCount}개 한 번에 기록하기
            </motion.button>
          </div>
        </TossCard>
      )}

      {/* 3. 도움 줄이기 2·3단계: 먼저 맞혀보기 (원치 않으면 1탭으로 건너뛰기) */}
      {scaffold && (
        <TossCard style={{ borderLeft: "5px solid var(--green)" }}>
          <div className="card-h">
            <span>먼저 골라 볼까요?</span>
            <span className="pill ok">{STAGE_LABEL[derived.mastery[scaffold.targetCat].stageNum]}</span>
          </div>
          <p className="sub-text">
            <b>{scaffold.itemName}</b>은(는) 어느 통일까요?
          </p>
          <div className="chips" style={{ marginBottom: 10 }}>
            {scaffold.options.map((cat) => (
              <button key={cat} type="button" className="btn pri" onClick={() => answerScaffold(cat)}>
                {CATS[cat].name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="quiet-link"
            onClick={() => executeScan(scaffold.query, scaffold.source, scaffold.contamination, true)}
          >
            바로 안내 보기
          </button>
        </TossCard>
      )}

      {/* 4. 예외 상황(공식 지침 충돌)만 눈에 띄게 강조 */}
      {conflictNotice && (
        <TossCard className="card hold">
          <div className="card-h" role="alert">
            <span>잠깐, 공식 지침과 달라요</span>
            <span className="pill warn">예외 확인</span>
          </div>
          <p style={{ margin: "0 0 8px", fontSize: 13.5 }}>{conflictNotice.reason}</p>
          <div className="ref-links" style={{ marginBottom: 6 }}>
            {CATS[conflictNotice.officialCat].officialRefs.map((ref) => (
              <a
                key={ref.url}
                className="ref-link"
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {ref.label} ↗
              </a>
            ))}
          </div>
          <p className="tiny" style={{ marginBottom: 0 }}>
            실제 배출은 <b>{CATS[conflictNotice.officialCat].name}</b> 기준을 권장해요.
          </p>
        </TossCard>
      )}

      {/* 5. 판정 결과 & 공식 확인 출처 URL (정상 건은 귀찮은 맞아요 버튼 없이 깔끔하게) */}
      {activeScan && (
        <TossCard className={`card ${needsAttention ? "hold" : ""}`}>
          <div className="row" style={{ alignItems: "flex-start", marginBottom: 8 }}>
            {activeScan.blobId ? (
              <BlobThumb blobId={activeScan.blobId} size={64} />
            ) : activeScan.finalCategory && SPECIMEN_ART_BY_CAT[activeScan.finalCategory] ? (
              <button
                type="button"
                className="home-specimen-thumb"
                title="입체 회전 도감에서 자세히 보기"
                onClick={() => {
                  setLearnSeg("book");
                  setTab("learn");
                }}
              >
                <img
                  src={`${(import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/"}${SPECIMEN_ART_BY_CAT[activeScan.finalCategory]}`}
                  alt={`${activeScan.item} 실사 표본`}
                />
              </button>
            ) : (
              <BlobThumb blobId={null} size={64} />
            )}
            <div className="sp">
              <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                <span className={`pill ${needsAttention ? "warn" : "ok"}`}>
                  {activeScan.hold && activeScan.status === "unconfirmed"
                    ? "확신 부족 · 선택 필요"
                    : activeCatMeta
                      ? `${activeCatMeta.icon} ${activeCatMeta.name}`
                      : "미분류"}
                </span>
                {activeScan.conflictWithRule && <span className="pill bad">공식 지침과 다름</span>}
                {activeScan.confidence > 0 && (
                  <span className="pill">확신도 {Math.round(activeScan.confidence * 100)}%</span>
                )}
              </div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{activeScan.item}</div>
              <div className="tiny">
                재질: {activeScan.material || "확인 중"}
                {activeScan.piiBlurred ? " · 썸네일 모자이크 적용" : ""}
                {activeScan.barcode ? ` · 바코드 ${activeScan.barcode}` : ""}
              </div>
            </div>
          </div>

          {activeScan.confidence > 0 && (
            <div className={`meter ${activeScan.confidence < HOLD_T ? "low" : ""}`}>
              <i style={{ width: `${Math.round(activeScan.confidence * 100)}%` }} />
              <u style={{ left: `${Math.round(HOLD_T * 100)}%` }} title="보류 기준 60%" />
            </div>
          )}

          {activeScan.finalCategory && derived.mastery[activeScan.finalCategory].stage === "graduated" && !gradExpanded ? (
            <div style={{ margin: "10px 0" }}>
              <p style={{ margin: "0 0 6px", fontSize: 14 }}>
                <b>졸업 품목 1줄 확인:</b> {activeScan.steps[0] || CATS[activeScan.finalCategory].name}
              </p>
              <button type="button" className="quiet-link" onClick={() => setGradExpanded(true)}>
                자세한 단계 펼치기
              </button>
            </div>
          ) : (
            <>
              <SortBoard item={activeScan.item} category={activeScan.finalCategory} steps={activeScan.steps} />
              <ol className="steps-list">
                {activeScan.steps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ol>
              {(() => {
                const pb = getPartBreakdown(activeScan.item, activeScan.finalCategory);
                if (!pb) return null;
                return (
                  <div className="parts-box" style={{ marginBottom: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 4 }}>{pb.title}</div>
                    <div className="parts-list">
                      {pb.parts.map((pt) => (
                        <div key={pt.part} className="part-row">
                          <span className="pill" style={{ borderColor: CATS[pt.category].color }}>
                            {CATS[pt.category].icon} {pt.part} → {CATS[pt.category].short}
                          </span>
                          <span className="tiny" style={{ margin: 0 }}>{pt.note}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {activeScan.caution && <div className="caution-box">{activeScan.caution}</div>}
            </>
          )}

          {/* 보류 예외 상태일 때만 통 선택을 강조 */}
          {activeScan.hold && activeScan.status === "unconfirmed" && (
            <div style={{ margin: "10px 0", padding: 10, background: "#fff", border: "2px solid var(--ol)" }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                확신이 부족해요. 어느 통인지 한 번만 골라 주세요
              </div>
              <div className="chips">
                {activeScan.topCandidates.map((cand) => (
                  <button
                    key={cand.category}
                    type="button"
                    className="btn sm pri"
                    onClick={() => correctScan(activeScan, cand.category)}
                  >
                    {CATS[cand.category].name}
                  </button>
                ))}
                <button type="button" className="btn sm dark" onClick={() => setCorrectSheetScan(activeScan)}>
                  통 직접 고르기
                </button>
              </div>
            </div>
          )}

          {/* 분류별 공식 확인 정보 & 출처 URL 바로가기 */}
          {activeCatMeta && (
            <div className="ref-box">
              <div style={{ fontWeight: 700, color: "var(--accent)", marginBottom: 3 }}>
                정확한 확인 기준 · {activeCatMeta.mark}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--ink)" }}>{activeCatMeta.checkTip}</div>
              <div className="ref-links">
                {activeCatMeta.officialRefs.map((ref) => (
                  <a
                    key={ref.url}
                    className="ref-link"
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${ref.org} 공식 안내 새 창으로 열기`}
                  >
                    <span>{ref.label}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
                {publicRule?.tel && (
                  <a className="ref-link" href={`tel:${publicRule.tel.replace(/[^0-9-]/g, "")}`}>
                    {publicRule.sigungu} {publicRule.dept || "문의"} ({publicRule.tel})
                  </a>
                )}
              </div>
            </div>
          )}

          {/* 3층 지역 규칙 요약 → 배출 일정 탭 바로가기 (구조도 기능 4 → 탭2 연결) */}
          <button
            type="button"
            onClick={() => setTab("local")}
            style={{
              width: "100%",
              textAlign: "left",
              background: "var(--cream)",
              padding: "10px 12px",
              border: "1px solid var(--line)",
              borderRadius: 10,
              margin: "10px 0",
              fontSize: 12.5,
              cursor: "pointer",
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 2 }}>
              <b>📅 {regionalGuide.scheduleLine}</b>
              <span style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700 }}>배출 일정 보기 ▸</span>
            </div>
            <div className="tiny" style={{ margin: 0 }}>{regionalGuide.badgeText} · {regionalGuide.placeLine}</div>
          </button>

          {/* 구조도 기능 5(판정 확인·수정) · 기능 6(상품 포장 3D 보기) */}
          <div style={{ display: "grid", gap: 6, margin: "10px 0" }}>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: "space-between", width: "100%" }}
              onClick={() => openCorrectSheet(activeScan)}
            >
              <span>판정 확인·수정 (재질·오염 확인)</span>
              <span aria-hidden="true">▸</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ justifyContent: "space-between", width: "100%" }}
              onClick={() => {
                setLearnSeg("book");
                setTab("learn");
              }}
            >
              <span>입체 분리배출 도감 3D 보기</span>
              <span aria-hidden="true">▸</span>
            </button>
          </div>

          {/* 구조도 기능 7: 배출했어요 → 완료 시에만 내 마을 성장 반영 */}
          <div style={{ margin: "10px 0 8px" }}>
            {activeScan.status === "confirmed" ? (
              <div className="row" style={{ gap: 8 }}>
                <span className="pill ok sp" style={{ justifyContent: "center", padding: "10px 12px", fontSize: 13 }}>
                  ✓ 배출 완료 · 내 마을에 반영됐어요
                </span>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => setTab("room")}
                >
                  내 마을 보기 →
                </button>
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                transition={TOSS_SPRING}
                className="btn pri"
                style={{ width: "100%", minHeight: 46, fontSize: 15, fontWeight: 700 }}
                onClick={() => void completeDisposal(activeScan)}
                disabled={savingScan !== null}
              >
                {savingScan === activeScan.id ? "기록하고 있어요…" : "배출했어요 (+마을 성장)"}
              </motion.button>
            )}
          </div>

          <ScanDailyLinks
            inputText={activeScan.inputText}
            category={activeScan.finalCategory}
            scanId={activeScan.id}
            productId={activeScan.productId}
          />
        </TossCard>
      )}

      {/* 구조도 기능 5: 판정 확인·수정 바텀 시트 (재질·오염 선택 + 수거통 직접 바꾸기) */}
      <BottomSheet
        open={!!correctSheetScan}
        title="판정 확인·수정"
        onClose={() => setCorrectSheetScan(null)}
      >
        {correctSheetScan && (() => {
          const preview = inferCorrectedCategory(correctSheetScan, correctMaterial, correctDirty);
          return (
            <div>
              <p className="sub-text" style={{ marginTop: 0 }}>
                <b>{correctSheetScan.item}</b>의 재질과 오염 상태를 고르면 수거통을 다시 판정해 드려요.
              </p>

              <div className="tiny" style={{ fontWeight: 700, marginBottom: 6 }}>용기에 적힌 재질은 무엇인가요?</div>
              <div className="chips" role="group" aria-label="재질 선택" style={{ marginBottom: 12 }}>
                {(
                  [
                    { id: "PP", label: "PP" },
                    { id: "PET", label: "PET" },
                    { id: "other", label: "기타" },
                    { id: "unknown", label: "모름" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip${correctMaterial === opt.id ? " on" : ""}`}
                    aria-pressed={correctMaterial === opt.id}
                    style={{ flex: "1 1 20%", justifyContent: "center" }}
                    onClick={() => setCorrectMaterial(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="tiny" style={{ fontWeight: 700, marginBottom: 6 }}>씻어도 기름이나 양념이 남나요?</div>
              <div className="chips" role="group" aria-label="오염 상태 선택" style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className={`chip${correctDirty ? " on" : ""}`}
                  aria-pressed={correctDirty}
                  style={{ flex: "1 1 45%", justifyContent: "center" }}
                  onClick={() => setCorrectDirty(true)}
                >
                  남아요
                </button>
                <button
                  type="button"
                  className={`chip${!correctDirty ? " on" : ""}`}
                  aria-pressed={!correctDirty}
                  style={{ flex: "1 1 45%", justifyContent: "center" }}
                  onClick={() => setCorrectDirty(false)}
                >
                  깨끗해요
                </button>
              </div>

              <div
                style={{
                  background: "var(--cream)",
                  border: "1px solid var(--line)",
                  borderRadius: 10,
                  padding: "10px 12px",
                  marginBottom: 12,
                }}
              >
                <div className="tiny" style={{ fontWeight: 700, marginBottom: 2 }}>수정한 결과</div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {CATS[preview.cat].icon} {CATS[preview.cat].name}
                </div>
                <div className="tiny" style={{ margin: "2px 0 0" }}>{preview.reason}</div>
              </div>

              <button
                type="button"
                className="btn pri"
                style={{ width: "100%", marginBottom: 14 }}
                onClick={() => void correctScan(correctSheetScan, preview.cat)}
              >
                결과 반영하기
              </button>

              <div className="tiny" style={{ fontWeight: 700, marginBottom: 6 }}>수거통 직접 바꾸기</div>
              <div className="chips">
                {CAT_LIST.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="btn sm"
                    style={{ flex: "1 1 44%" }}
                    onClick={() => void correctScan(correctSheetScan, c.id)}
                  >
                    {c.icon} {c.name}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}
      </BottomSheet>
    </div>
  );
};

export const homeModule: FeatureModule = {
  id: "home",
  name: "분리배출",
  description: "사진 판별, 묶음 분류, 이름 검색, 수거통·배출법, 판정 확인·수정, 배출 완료",
  navItem: { id: "home", label: "분리배출", icon: "scan", order: 1, primary: true },
  Component: HomeTab,
};

