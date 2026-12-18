// [G4] 지자체별 분리수거 규칙 데이터.
// 화면에 보이는 지역(REGIONS)은 서울 25개 자치구의 실제 구청 안내다 (seoul-data.js).
// SAMPLE_REGIONS는 가상의 지역으로 만든 **시연용 예시**라 테스트에서만 쓴다 (sample: true).
// 규칙 형식: rules[종류] = { place, days, time, exceptions }. 구청 안내에 없는 종류는 null.
// 구 안에 배출 규칙이 여러 개면 zones에 관리구역(동)을 나눠 넣는다. 자료가 없는 지역은 zones: [].
import { SEOUL } from './seoul-data.js';

export const KINDS = [
  { id: 'recycle', name: '재활용품', note: '플라스틱·캔·유리병·종이 등' },
  { id: 'pet', name: '투명 페트병', note: '라벨 뗀 무색 페트병' },
  { id: 'vinyl', name: '비닐류', note: '' },
  { id: 'general', name: '일반쓰레기', note: '종량제 봉투' },
  { id: 'food', name: '음식물', note: '' },
];

const R = (place, days, time, exceptions = []) => ({ place, days, time, exceptions });
const SAMPLE_SRC = { name: '시연용 예시 — 실제 지자체 공지가 아님', url: null };

export const SAMPLE_REGIONS = [
  {
    id: 'garam', name: '가람구', sample: true, source: SAMPLE_SRC, asOf: '2026-12-01',
    zones: [
      {
        id: 'garam-1', name: '1권역 (가람1·2동)',
        rules: {
          recycle: R('집 앞 (단독·빌라) / 단지 내 수거장 (아파트)', '월·수·금', '전날 저녁 6시 ~ 당일 새벽 4시', ['공휴일 다음 날은 수거 없음']),
          pet: R('재활용품과 같은 곳, 투명 봉투에 따로', '수', '전날 저녁 6시 ~ 당일 새벽 4시'),
          vinyl: R('재활용품과 같은 곳, 투명 봉투에', '월·수·금', '전날 저녁 6시 ~ 당일 새벽 4시'),
          general: R('집 앞 (종량제 봉투)', '일·화·목', '저녁 6시 ~ 자정', ['설·추석 당일은 수거 없음']),
          food: R('음식물 전용 수거 용기', '매일', '저녁 6시 ~ 자정', ['칩(스티커)을 붙인 용기만 수거']),
        },
      },
      {
        id: 'garam-2', name: '2권역 (가람3·4동)',
        rules: {
          recycle: R('집 앞 (단독·빌라) / 단지 내 수거장 (아파트)', '화·목·토', '전날 저녁 6시 ~ 당일 새벽 4시', ['공휴일 다음 날은 수거 없음']),
          pet: R('재활용품과 같은 곳, 투명 봉투에 따로', '목', '전날 저녁 6시 ~ 당일 새벽 4시'),
          vinyl: R('재활용품과 같은 곳, 투명 봉투에', '화·목·토', '전날 저녁 6시 ~ 당일 새벽 4시'),
          general: R('집 앞 (종량제 봉투)', '월·수·금', '저녁 6시 ~ 자정', ['설·추석 당일은 수거 없음']),
          food: R('음식물 전용 수거 용기', '매일', '저녁 6시 ~ 자정', ['칩(스티커)을 붙인 용기만 수거']),
        },
      },
    ],
  },
  {
    id: 'narae', name: '나래구', sample: true, source: SAMPLE_SRC, asOf: '2026-11-15',
    zones: [{
      id: 'narae-all', name: '구 전체',
      rules: {
        recycle: R('집 앞 (단독·빌라) / 단지 내 수거장 (아파트)', '화·목·토', '저녁 8시 ~ 자정', ['폭설·태풍 때는 다음 수거일로 미룸']),
        pet: R('재활용품과 같은 곳, 투명 봉투에 따로', '목', '저녁 8시 ~ 자정'),
        vinyl: R('재활용품과 같은 곳, 투명 봉투에', '화·목·토', '저녁 8시 ~ 자정'),
        general: R('집 앞 (종량제 봉투)', '월·수·금', '저녁 8시 ~ 자정'),
        food: R('음식물 종량제 봉투 (집 앞)', '월·수·금', '저녁 8시 ~ 자정', ['뼈·조개껍데기는 일반쓰레기']),
      },
    }],
  },
  {
    id: 'dasom', name: '다솜시', sample: true, source: SAMPLE_SRC, asOf: '2026-10-20',
    zones: [{
      id: 'dasom-all', name: '시 전체',
      rules: {
        recycle: R('동네 거점 수거함 (요일제 없음)', '매일', '언제든', ['거점 수거함이 가득 차면 다음 날 배출']),
        pet: R('거점 수거함의 투명 페트병 칸', '매일', '언제든'),
        vinyl: R('거점 수거함의 비닐 칸', '매일', '언제든'),
        general: R('집 앞 (종량제 봉투)', '일·화·목', '저녁 7시 ~ 새벽 3시', ['대형 폐기물은 따로 신고']),
        food: R('음식물 전용 수거 용기', '매일', '저녁 7시 ~ 새벽 3시'),
      },
    }],
  },
  // 자료 누락 시연용: 고르면 "이 지역의 분리수거 정보를 확인할 수 없어요" 안내
  { id: 'raon', name: '라온구', sample: true, source: SAMPLE_SRC, asOf: null, zones: [] },
];

// 지역 고르기 목록은 가나다순
export const REGIONS = [...SEOUL].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
