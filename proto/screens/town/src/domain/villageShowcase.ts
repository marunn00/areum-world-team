import { evolutionFormFor, TOWN_8_STAGES } from "./jiguPetAgent";

export const SHOWCASE_ORDER_DESC = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export type TownLevel8 = (typeof SHOWCASE_ORDER_DESC)[number];

export interface VillageLevelStory {
  level: TownLevel8;
  name: string;
  minDisposals: number;
  dioramaStage5: 1 | 2 | 3 | 4 | 5;
  panoramaArt: "art/village/stage-1.webp" | "art/village/stage-3.webp" | "art/village/stage-5.webp";
  badge: string;
  headline: string;
  explain: string;
  highlights: string[];
  petFormTitle: string;
  litterCount: number;
}

const STORY_DETAILS: Record<
  TownLevel8,
  {
    dioramaStage5: 1 | 2 | 3 | 4 | 5;
    panoramaArt: "art/village/stage-1.webp" | "art/village/stage-3.webp" | "art/village/stage-5.webp";
    badge: string;
    headline: string;
    explain: string;
    highlights: string[];
    litterCount: number;
  }
> = {
  8: {
    dioramaStage5: 5,
    panoramaArt: "art/village/stage-5.webp",
    badge: "최종 완성 · 초록 낙원",
    headline: "무지개와 별빛 지구이가 완성한 에코 낙원",
    explain:
      "분리배출 25회를 달성한 최고 단계예요. 2.5D 파노라마 하늘 아래 무지개 아치, 회전 풍차, 온실, 별빛 왕관을 쓴 지구이까지 마을 전체가 생명으로 가득 찼어요.",
    highlights: ["무지개 아치 & 황금 반짝임", "별빛 수호 지구이(왕관)", "쓰레기 0개 · 완벽 회복"],
    litterCount: 0,
  },
  7: {
    dioramaStage5: 4,
    panoramaArt: "art/village/stage-5.webp",
    badge: "생태 에너지 마을",
    headline: "친환경 풍차와 가로등이 켜지는 작은 숲",
    explain:
      "18회 배출로 재활용 에너지가 모였어요. 풍차 날개가 돌아가고 저녁이면 따뜻한 가로등과 숲속 새·나비가 마을을 채워요.",
    highlights: ["회전 친환경 풍차", "저녁 감성 가로등 · 새 비행", "별빛 수호 지구이 진화"],
    litterCount: 0,
  },
  6: {
    dioramaStage5: 4,
    panoramaArt: "art/village/stage-5.webp",
    badge: "쉼터와 유리 온실",
    headline: "유리 온실과 큰 나무가 그늘을 만드는 쉼터",
    explain:
      "12회 배출 단계예요. 햇살이 비치는 유리 온실과 큰 가로수가 생겨 주민과 지구이가 쉬어 갈 수 있는 공원 같은 동네가 됐어요.",
    highlights: ["태양광 유리 온실", "큰 쉼터 나무 · 벚꽃 숲", "꽃바람 지구이 오라"],
    litterCount: 0,
  },
  5: {
    dioramaStage5: 3,
    panoramaArt: "art/village/stage-3.webp",
    badge: "깨끗한 물가 거리",
    headline: "길 위 쓰레기가 모두 사라지고 연못이 맑아졌어요",
    explain:
      "8회 배출로 바닥 쓰레기가 완전히 사라졌어요! 중앙 분수대와 동네 상점 오두막이 들어서고 맑은 물가와 반짝임이 살아나요.",
    highlights: ["쓰레기 완전 소멸(0개)", "광장 분수대 · 상점 오두막", "꽃바람 지구이(꽃잎 오라)"],
    litterCount: 0,
  },
  4: {
    dioramaStage5: 2,
    panoramaArt: "art/village/stage-3.webp",
    badge: "초록 골목의 시작",
    headline: "들꽃과 나비가 찾아오는 생기 넘치는 골목",
    explain:
      "5회 배출이 쌓여 쓰레기는 단 1개만 남았어요. 색색의 들꽃 화단이 피어나고 나비가 마을을 날아다니기 시작해요.",
    highlights: ["들꽃 화단 · 나비 비행", "남은 쓰레기 1개", "생기 돌아온 초록 잔디"],
    litterCount: 1,
  },
  3: {
    dioramaStage5: 2,
    panoramaArt: "art/village/stage-3.webp",
    badge: "새싹과 첫 나무",
    headline: "첫 나무가 자라고 나무 다리가 놓였어요",
    explain:
      "3회 배출부터 공기가 확 달라져요. 아기 지구이 머리에 초록 새싹이 돋아나고, 시냇물 위 나무 다리와 푸른 나무들이 자라요.",
    highlights: ["새싹 지구이 진화", "아치형 나무 다리 · 첫 숲", "남은 쓰레기 3개"],
    litterCount: 3,
  },
  2: {
    dioramaStage5: 1,
    panoramaArt: "art/village/stage-1.webp",
    badge: "첫 정리의 변화",
    headline: "단 1번의 분리배출로 동네 색이 돌아오기 시작해요",
    explain:
      "첫 배출을 완료한 직후예요. 잿빛이던 하늘과 잔디의 채도가 살아나고, 길가의 쓰레기가 하나씩 줄어들기 시작해요.",
    highlights: ["잿빛 대기 완화", "첫 쓰레기 정리(5→4개)", "따뜻한 오두막 굴뚝 연기"],
    litterCount: 4,
  },
  1: {
    dioramaStage5: 1,
    panoramaArt: "art/village/stage-1.webp",
    badge: "출발점 · 회색 동네",
    headline: "분리배출을 시작하기 전, 잿빛으로 가라앉은 마을",
    explain:
      "아직 분리배출 기록이 없는 시작 상태예요. 길에 캔 쓰레기 5개가 흩어져 있고 하늘도 뿌옇지만, 지금 첫 품목을 버리면 바로 Lv.2로 바뀌어요.",
    highlights: ["길 위 쓰레기 5개", "잿빛 흐린 색감", "아기 지구이의 도움 요청"],
    litterCount: 5,
  },
};

export function clampTownLevel(level: number): TownLevel8 {
  const n = Math.max(1, Math.min(8, Math.round(level)));
  return n as TownLevel8;
}

export function getLevelStory(level: number): VillageLevelStory {
  const lv = clampTownLevel(level);
  const base = TOWN_8_STAGES[lv - 1];
  const detail = STORY_DETAILS[lv];
  const evo = evolutionFormFor(lv);
  return {
    level: lv,
    name: base.name,
    minDisposals: base.min,
    petFormTitle: evo.title,
    ...detail,
  };
}

export function stage5FromLevel8(level: number): 1 | 2 | 3 | 4 | 5 {
  return STORY_DETAILS[clampTownLevel(level)].dioramaStage5;
}

export function panoramaArtForLevel(level: number): "art/village/stage-1.webp" | "art/village/stage-3.webp" | "art/village/stage-5.webp" {
  return STORY_DETAILS[clampTownLevel(level)].panoramaArt;
}

/** Lv.8 → Lv.7 → ... → Lv.1 → Lv.8 순환(화려한 완성 모습부터 거꾸로 설명) */
export function nextShowcaseLevelDesc(current: number): TownLevel8 {
  const lv = clampTownLevel(current);
  return (lv > 1 ? lv - 1 : 8) as TownLevel8;
}

/** 이전(상위) 단계로 이동: Lv.1 → Lv.2 → ... → Lv.8 */
export function prevShowcaseLevelDesc(current: number): TownLevel8 {
  const lv = clampTownLevel(current);
  return (lv < 8 ? lv + 1 : 1) as TownLevel8;
}
