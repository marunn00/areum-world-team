// 가이드 PR #9(정해랑 님 PR #6 자료 + 서초구 수정)의 seoul-data.js를 그대로 복사했다. 관리구역 id가 같아서 가이드와 기본 지역을 함께 쓴다.
// 두 PR이 합쳐지면 공용 파일 하나로 모은다.
// [G4] 서울 25개 자치구의 실제 배출 요일·시간 (구청 누리집 공식 안내를 2026-12-17에 확인해 옮김).
// - 각 구의 source 필드에 공식 안내 링크가 있다.
// - 정해랑 님의 PR #6 (9c5e1e5) 지역 자료를 바탕으로 복사했다.
// - 구청 안내에 나오지 않는 종류는 null로 둔다(화면에 "구청 안내에서 확인하지 못했어요"). 짐작해서 채우지 않는다.
// - 아파트·연면적 1,000㎡ 이상 건물은 단지·계약 업체 일정이 따로 있어 여기 규칙과 다를 수 있다.
// - 아직 확인하지 못한 구는 zones: [] (화면에 구청 안내 링크와 함께 "아직 확인 중" 안내).
// 형식은 rules-data.js의 R(place, days, time, exceptions)과 같다. days는 '월·수·금'처럼 요일을 모두 적는다.

const CHECKED = '2026-12-17';
const R = (place, days, time, exceptions = []) => ({ place, days, time, exceptions });

const MWF = '월·수·금';
const TTS = '화·목·일';
const SUN_FRI = '일·월·화·수·목·금';
const HOME = '내 집·점포 앞';
// 구청 안내가 '일몰 후'일 때 덧붙이는 서울 기준 참고 시각
const SUNSET = '해 지는 시각은 서울 기준 겨울 오후 5시쯤, 여름 저녁 8시쯤';

// 같은 규칙을 쓰는 동들을 관리구역(동) 하나씩으로 펼친다
const dongs = (regionId, names, rules) => names.map((name) => ({ id: `${regionId}:${name}`, name, rules }));
const whole = (regionId, rules) => [{ id: `${regionId}:all`, name: '구 전체 (모든 동 같음)', rules }];
// 재활용·투명 페트병·비닐을 같은 날 내놓는 구
const sameRecycle = (r) => ({ recycle: r, pet: r, vinyl: r });

// ── 중구: 모든 종류 같은 날, 동마다 배출 금지 요일만 다르다
const jungguRules = (days, ban) => {
  const r = R(HOME, days, '저녁 7시 ~ 자정', [ban ? `${ban}요일은 배출 금지` : '배출 금지 요일 없음', '큰길가(2차로 이상)·관광특구는 밤 10시 ~ 새벽 1시']);
  return { ...sameRecycle(r), general: r, food: r };
};

// ── 성동구: 일반·음식물만 동별 요일 안내
const seongdong = (days) => {
  const r = R(HOME, days, '저녁 8시 ~ 자정', ['정해진 요일·시간을 어기면 과태료 10만 원']);
  const pv = R('대문 앞 (투명 페트병·비닐을 각각 따로)', '목', '저녁 8시 ~ 자정', ['목요일엔 다른 재활용품을 섞어 내면 수거하지 않아요']);
  return { recycle: R('대문 앞 (품목별로)', '일·월·화·수·금', '저녁 8시 ~ 자정', ['목요일·토요일은 배출하지 않아요']), pet: pv, vinyl: pv, general: r, food: r };
};

// ── 동대문구: 일반·음식물 3일, 재활용 2일 + 비닐·투명 페트 1일
const ddm = (gen, rec, petVinyl) => {
  const t = '저녁 6시 ~ 9시';
  const g = R(HOME, gen, t, ['수거는 그날 밤 9시 ~ 다음 날 아침 6시']);
  const pv = R('재활용품과 같은 곳, 비닐과 투명 페트병은 각각 다른 봉투에', petVinyl, t);
  return { recycle: R('집 앞 (투명·반투명 봉투에 넣거나 끈으로 묶어)', rec, t), pet: pv, vinyl: pv, general: g, food: g };
};

// ── 서대문구: 생활쓰레기·재활용·음식물 모두 같은 동별 요일 (동 주민센터 안내)
//    페트·비닐은 월·수·금 지역 수요일, 화·목·일 지역 목요일 (구청 보도자료)
const sdm = (days) => {
  const t = '저녁 6시 ~ 밤 11시';
  const pv = R('내 집·점포 앞 (투명 페트병·비닐을 각각 따로)', days === MWF ? '수' : '목', t, ['2022년 구청 보도자료 기준이에요']);
  return { recycle: R('내 집·점포 앞 (투명 봉투에 담아 묶어)', days, t, ['검정 봉투는 안 돼요']), pet: pv, vinyl: pv,
    general: R(HOME, days, t, ['요일·시간·장소를 어기면 과태료 10만 원']),
    food: R('내 집 앞 (노란색 음식물 전용 봉투)', days, t) };
};

// ── 성북구: 동마다 일반·음식물 요일과 재활용 요일이 따로
const seongbuk = (gen, rec) => {
  const ex = ['토요일 저녁·공휴일 전날 저녁은 배출 자제'];
  const g = R(HOME, gen, '저녁 6시 ~ 8시', ex);
  const r = R('집 앞 (투명 봉투에 담거나 끈으로 묶어)', rec, '저녁 6시 ~ 8시', ex);
  return { ...sameRecycle(r), general: g, food: g };
};

// ── 송파구: 두 그룹
const songpa = (gen, rec, petVinyl) => {
  const t = '저녁 6시 ~ 10시';
  const g = R('내 집 대문 앞', gen, t, ['아파트는 단지 자체 일정']);
  const pv = R('재활용품과 같은 곳, 비닐·페트병은 따로 담아', petVinyl, t);
  return { recycle: R('내 집 대문 앞', rec, t), pet: pv, vinyl: pv, general: g, food: g };
};

// ── 서초구: 생활쓰레기·재활용 같은 요일, 음식물은 토요일만 빼고 매일
const seocho = (days) => {
  const t = '저녁 6시 ~ 다음 날 새벽 1시';
  const ex = ['공휴일 전날과 토요일은 배출 금지', '큰길가 건물·점포·상가는 밤 10시부터'];
  const petVinyl = R('집 앞 (품목별로)', days === TTS ? '목' : '금', t, ex);
  const other = R('집 앞 (품목별로)', days === TTS ? '일·화' : '월·수', t, ex);
  return { recycle: other, pet: petVinyl, vinyl: petVinyl, general: R(HOME, days, t, ex),
    food: R('음식물 수거통', SUN_FRI, t, ['토요일·공휴일 전날은 배출 금지']) };
};

const src = (name, url) => ({ name, url });
const todo = (id, name, url) => ({ id, name, source: src(`${name}청 누리집 (아직 확인 중)`, url), asOf: null, zones: [] });

export const SEOUL = [
  {
    id: 'jongno', name: '종로구', source: src('종로구 생활폐기물 분리배출 안내지 (PDF)', 'https://www.jongno.go.kr/cmm/fms/FileDown.do?atchFileId=FILE_000000000222196&fileSn=1'), asOf: CHECKED,
    // 한 동 안에서도 골목마다 요일이 달라 동이 아니라 수거구역도의 색 구역으로 고른다
    zones: (() => {
      const MAP = '내 구역은 종로구 수거구역도(구청 블로그 「종로통」)에서 확인';
      const zone = (id, name, days, time, petDay) => {
        const ex = ['토요일은 배출하지 않아요', MAP];
        const r = R(HOME, days, time, ex);
        return { id: `jongno:${id}`, name, rules: { recycle: r, vinyl: r, general: r, food: r,
          pet: R(HOME, petDay, time, ['투명 페트병은 다른 플라스틱과 따로', MAP]) } };
      };
      return [
        zone('mwf', '월·수·금 구역 (수거구역도 분홍색, 주택가)', MWF, '저녁 7시 ~ 9시', '금'),
        zone('tts', '일·화·목 구역 (수거구역도 노란색, 주택가)', TTS, '저녁 7시 ~ 9시', '목'),
        zone('daily', '매일 수거 구역 (수거구역도 하늘색, 큰길가 상가)', SUN_FRI, '밤 10시 ~ 새벽 1시', '목'),
      ];
    })(),
  },
  {
    id: 'jung', name: '중구', source: src('중구청 쓰레기 배출안내', 'https://www.junggu.seoul.kr/content.do?cmsid=16513'), asOf: CHECKED,
    zones: [
      ...dongs('jung', ['소공동', '회현동', '을지로동'], jungguRules('월·화·수·목·금·토', '일')),
      ...dongs('jung', ['중림동', '필동', '장충동', '광희동', '다산동', '신당동', '약수동', '청구동', '신당5동', '동화동', '황학동'], jungguRules(SUN_FRI, '토')),
      ...dongs('jung', ['명동'], jungguRules('매일', null)),
    ],
  },
  {
    id: 'yongsan', name: '용산구', source: src('용산구청 생활쓰레기·재활용 배출 안내', 'https://www.yongsan.go.kr/portal/main/contents.do?menuNo=200680'), asOf: CHECKED,
    zones: whole('yongsan', (() => {
      const t = '저녁 6시 ~ 자정';
      const ex = ['큰길가(도로변)는 밤 10시 ~ 새벽 1시', '토요일·공휴일 전날은 배출 금지'];
      const r = R(HOME, SUN_FRI, t, ex);
      const pv = R('집 앞 (단독·연립·상가만)', '목', t, ex);
      return { recycle: R('집 앞 (투명 비닐봉투에)', SUN_FRI, t, ex), pet: pv, vinyl: pv, general: r, food: r };
    })()),
  },
  {
    id: 'seongdong', name: '성동구', source: src('성동구청 일반생활쓰레기 배출방법', 'https://www.sd.go.kr/main/contents.do?key=1674'), asOf: CHECKED,
    zones: [
      ...dongs('seongdong', ['사근동', '행당1동', '행당2동', '응봉동', '금호1가동', '금호2·3가동 (옛 금호2가동)', '금호4가동', '성수1가1동', '성수1가2동', '성수2가3동', '옥수동 (옥수리버젠·옥수파크힐스 제외)'], seongdong(MWF)),
      ...dongs('seongdong', ['왕십리2동', '왕십리도선동', '마장동', '금호2·3가동 (옛 금호3가동)', '성수2가1동', '송정동', '용답동', '옥수동 (옥수리버젠·옥수파크힐스)'], seongdong(TTS)),
    ],
  },
  {
    id: 'gwangjin', name: '광진구', source: src('광진구청 쓰레기 배출요령', 'https://www.gwangjin.go.kr/portal/main/contents.do?menuNo=200838'), asOf: CHECKED,
    zones: whole('gwangjin', (() => {
      const r = R(HOME, SUN_FRI, '저녁 6시 ~ 자정', ['토요일과 공휴일 전날은 배출하지 않아요']);
      return { ...sameRecycle(R('집 앞 (품목별로 투명 봉투에)', SUN_FRI, '저녁 6시 ~ 자정', ['토요일과 공휴일 전날은 배출하지 않아요'])), general: r, food: r };
    })()),
  },
  {
    id: 'dongdaemun', name: '동대문구', source: src('동대문구청 쓰레기 배출 및 수거', 'https://www.ddm.go.kr/www/contents.do?key=858'), asOf: CHECKED,
    zones: [
      ...dongs('dongdaemun', ['용신동 (용두·신설)', '전농2동', '답십리1동', '장안2동', '회기동', '휘경1동', '휘경2동'], ddm(MWF, '월·수', '금')),
      ...dongs('dongdaemun', ['제기동', '전농1동', '청량리동', '답십리2동', '장안1동', '이문1동', '이문2동'], ddm(TTS, '화·일', '목')),
    ],
  },
  {
    id: 'jungnang', name: '중랑구', source: src('중랑구청 일반주택 지역 쓰레기 배출 요일', 'https://www.jungnang.go.kr/portal/main/contents.do?menuNo=200051'), asOf: CHECKED,
    zones: (() => {
      const all = (days) => { const r = R(HOME, days, '저녁 6시 ~ 8시', ['큰길가 점포는 밤 10시 ~ 새벽 1시']); return { ...sameRecycle(r), general: r, food: r }; };
      return [
        ...dongs('jungnang', ['망우본동', '면목3·8동', '면목5동', '면목7동', '상봉2동', '묵1동', '묵2동', '신내1동', '신내2동'], all(MWF)),
        ...dongs('jungnang', ['면목본동', '망우3동', '면목2동', '면목4동', '상봉1동', '중화1동', '중화2동'], all(TTS)),
      ];
    })(),
  },
  {
    id: 'seongbuk', name: '성북구', source: src('성북구청 동별 쓰레기 배출 및 수거시간 일정표', 'https://www.sb.go.kr/www/selectBbsNttView.do?key=5927&bbsNo=91&nttNo=9502164'), asOf: CHECKED,
    zones: [
      ['성북동', MWF, MWF], ['성북동1가', TTS, TTS], ['삼선동', TTS, TTS], ['동선동', TTS, SUN_FRI],
      ['동선동4·5가, 동소문동6·7가', MWF, SUN_FRI], ['돈암1동', MWF, SUN_FRI], ['돈암2동', MWF, SUN_FRI],
      ['안암동', TTS, TTS], ['보문동', MWF, MWF], ['정릉1동', MWF, SUN_FRI], ['정릉2동', TTS, MWF],
      ['정릉3동', TTS, SUN_FRI], ['정릉4동', MWF, TTS], ['길음1동', TTS, MWF], ['길음2동', MWF, MWF],
      ['월곡1동', MWF, TTS], ['월곡2동', MWF, MWF], ['종암동', MWF, SUN_FRI], ['장위1동', MWF, SUN_FRI],
      ['장위2동', TTS, MWF], ['장위3동', TTS, TTS], ['석관동', TTS, TTS],
    ].flatMap(([name, gen, rec]) => dongs('seongbuk', [name], seongbuk(gen, rec))),
  },
  {
    id: 'gangbuk', name: '강북구', source: src('강북구청 일반쓰레기·재활용품 배출안내', 'https://www.gangbuk.go.kr:18000/portal/main/contents.do?menuNo=200843'), asOf: CHECKED,
    zones: whole('gangbuk', (() => {
      const ex = ['토요일 저녁·공휴일 전날 저녁은 배출 금지'];
      const g = R('내 대문·점포·건물 앞', SUN_FRI, '저녁 6시 ~ 자정', ex);
      const pv = R('재활용품과 같은 곳, 투명 비닐봉투에', '목', '저녁 6시 ~ 자정', ex);
      return { recycle: R('내 대문·점포·건물 앞 (품목별로 투명 봉투에)', '일·월·화·수·금', '저녁 6시 ~ 자정', ex), pet: pv, vinyl: pv, general: g, food: g };
    })()),
  },
  {
    id: 'dobong', name: '도봉구', source: src('도봉구 생활폐기물 배출안내', 'https://www.dobong.go.kr/subsite/waste/Contents.asp?code=10007358'), asOf: CHECKED,
    zones: whole('dobong', (() => {
      const ex = ['토요일·공휴일 전날은 배출 금지'];
      const r = R(HOME, SUN_FRI, '저녁 6시 ~ 자정', ex);
      return { ...sameRecycle(R('집 앞 (투명 비닐봉투에 담아 묶어)', SUN_FRI, '저녁 6시 ~ 자정', ex)), general: r, food: r };
    })()),
  },
  {
    id: 'nowon', name: '노원구', source: src('노원구청 생활폐기물·재활용품 배출안내', 'https://www.nowon.kr/www/info/info5/minwon4_03/minwon4_03_04.jsp'), asOf: CHECKED,
    zones: whole('nowon', (() => {
      const t = '저녁 6시 ~ 자정';
      const ex = ['토요일·공휴일 전날은 배출 금지'];
      const pv = R('집 앞 (투명·반투명 비닐봉투에)', '목', t);
      return { recycle: R('집 앞 (품목별로 투명·반투명 봉투에)', '일·월·화·수·금', t, ['목요일·토요일은 배출 금지']), pet: pv, vinyl: pv,
        general: R(HOME, SUN_FRI, t, ex),
        food: R('내 집 앞 (음식물 수거용기에 담아)', SUN_FRI, t, ['토요일·공휴일 전날은 배출 금지', '구청 블로그 명절 안내에서 종량제와 같은 일정으로 안내해요']) };
    })()),
  },
  {
    id: 'eunpyeong', name: '은평구', source: src('은평구청 쓰레기 분리수거·배출 안내', 'https://www.ep.go.kr/www/contents.do?key=1239'), asOf: CHECKED,
    zones: (() => {
      const all = (days) => { const r = R(HOME, days, '저녁 6시 ~ 자정', ['11~2월 기준이에요. 3~10월은 저녁 7시부터', '집중 배출 시간은 저녁 6시 ~ 8시']); return { ...sameRecycle(r), general: r, food: r }; };
      return [
        ...dongs('eunpyeong', ['불광2동', '응암1동', '응암2동', '응암3동', '역촌동', '신사1동', '진관동'], all(MWF)),
        ...dongs('eunpyeong', ['녹번동', '불광1동', '갈현1동', '갈현2동', '구산동', '대조동', '신사2동', '증산동', '수색동'], all(TTS)),
      ];
    })(),
  },
  {
    id: 'seodaemun', name: '서대문구', source: src('서대문구청 생활쓰레기 배출', 'https://www.sdm.go.kr/civil/type/household.do'), asOf: CHECKED,
    zones: [
      ...dongs('seodaemun', ['충현동 (옛 북아현3동)', '천연동', '신촌동 (대신·대현·봉원)', '홍제1동', '홍제2동', '홍제3동', '홍은2동', '남가좌1동', '남가좌2동', '북가좌1동'], sdm(MWF)),
      ...dongs('seodaemun', ['충현동 (충정로·합동·미근동)', '북아현동', '신촌동 (창천동)', '연희동', '홍은1동', '북가좌2동'], sdm(TTS)),
    ],
  },
  {
    id: 'mapo', name: '마포구', source: src('마포구청 쓰레기 배출안내', 'https://www.mapo.go.kr/site/main/content/mapo05060501'), asOf: CHECKED,
    zones: whole('mapo', (() => {
      const t = '저녁 6시 ~ 자정';
      const ex = ['금·토요일은 배출 금지', '4~10월은 저녁 7시부터'];
      const g = R(HOME, '일·월·화·수·목', t, ex);
      const pv = R('내 집·점포 앞, 투명 비닐봉투에', '수', t, ex);
      return { recycle: R(HOME, '일·월·화·목', t, ex), pet: pv, vinyl: pv, general: g, food: R('문전 수거통 (단독주택)', '일·월·화·수·목', t, ex) };
    })()),
  },
  {
    id: 'yangcheon', name: '양천구', source: src('양천구청 올바른 쓰레기 배출 방법 (안내문 PDF)', 'https://www.yangcheon.go.kr/common/files/Download.do?cfIdx=CF00006644&cfGroup=COMMON&cfRename=ac393933-d336-4c14-83a7-bc226ad9def3.pdf'), asOf: CHECKED,
    zones: (() => {
      const all = (days) => { const r = R('내 집·점포 앞 (인도·도로 말고 대지 경계선 안쪽)', days, '해 진 뒤 ~ 밤 11시', [SUNSET]); return { ...sameRecycle(r), general: r, food: r }; };
      return [
        ...dongs('yangcheon', ['목1동', '목2동', '목4동', '신월3동', '신월5동', '신월6동', '신정2동', '신정3동', '신정7동'], all(MWF)),
        ...dongs('yangcheon', ['목3동', '목5동', '신월1동', '신월2동', '신월4동', '신월7동', '신정1동', '신정4동', '신정6동'], all(TTS)),
      ];
    })(),
  },
  {
    id: 'gangseo', name: '강서구', source: src('강서구청 쓰레기 배출안내', 'https://www.gangseo.seoul.kr/env/env010401'), asOf: CHECKED,
    zones: whole('gangseo', (() => {
      const D = '일·월·화·수·목';
      const ex = ['금요일·토요일은 배출하지 않아요'];
      return { ...sameRecycle(R('집 앞 (품목별로)', D, '해 진 뒤 ~ 자정', [...ex, SUNSET])),
        general: R(HOME, D, '저녁 7시 ~ 자정', ex), food: R(HOME, D, '저녁 6시 ~ 자정', ex) };
    })()),
  },
  {
    id: 'guro', name: '구로구', source: src('구로구청 청소 행정 서비스', 'https://www.guro.go.kr/www/contents.do?key=1649'), asOf: CHECKED,
    // 같은 동 안에서도 주소마다 요일이 달라 요일 구역으로 고른다
    zones: (() => {
      const FIND = '내 구역은 구로구청 누리집 「쓰레기 배출요일 자동안내」에 주소를 넣어 확인';
      const zone = (id, name, days) => {
        const r = R(HOME, days, '저녁 8시 ~ 자정', [FIND]);
        return { id: `guro:${id}`, name, rules: { ...sameRecycle(r), general: r,
          food: R(HOME, days, '저녁 7시 ~ 자정', ['겨울 기준이에요. 여름에는 저녁 8시부터', FIND]) } };
      };
      return [zone('mwf', '월·수·금 배출 구역', MWF), zone('tts', '일·화·목 배출 구역', TTS)];
    })(),
  },
  {
    id: 'geumcheon', name: '금천구', source: src('금천구청 생활폐기물 배출은 이렇게', 'https://www.geumcheon.go.kr/portal/contents.do?key=812'), asOf: CHECKED,
    zones: whole('geumcheon', (() => {
      const r = R('내 집(대문)·상가 앞', SUN_FRI, '저녁 6시 ~ 자정', ['시흥대로 등 큰길가 상가는 밤 10시 ~ 새벽 1시', '공휴일 전날·매월 마지막 금요일은 배출 금지']);
      const pv = R('내 집(대문)·상가 앞 (투명 페트병·비닐을 각각 따로)', '목', '저녁 6시 ~ 자정');
      return { recycle: R('내 집(대문)·상가 앞 (품목별로)', '일·월·화·수·금', '저녁 6시 ~ 자정', ['목요일·토요일은 배출하지 않아요']), pet: pv, vinyl: pv, general: r, food: r };
    })()),
  },
  {
    id: 'yeongdeungpo', name: '영등포구', source: src('영등포구청 생활쓰레기·재활용 배출요령', 'https://www.ydp.go.kr/www/contents.do?key=2735&'), asOf: CHECKED,
    zones: whole('yeongdeungpo', (() => {
      const t = '저녁 8시 ~ 자정';
      return { ...sameRecycle(R('집 앞 (품목별로)', SUN_FRI, t, ['토요일·공휴일은 배출 금지'])),
        general: R(HOME, SUN_FRI, t, ['토요일·명절 연휴는 배출 금지']),
        food: R('집 근처 지정된 음식물 전용 수거 용기', SUN_FRI, t, ['토요일·공휴일 전날은 배출 금지', 'RFID 계량기가 있는 곳은 계량기에']) };
    })()),
  },
  {
    id: 'dongjak', name: '동작구', source: src('동작구청 생활쓰레기 배출', 'https://www.dongjak.go.kr/portal/main/contents.do?menuNo=200589'), asOf: CHECKED,
    zones: whole('dongjak', (() => {
      const t = '오후 5시 ~ 밤 10시';
      const ex = ['토요일·공휴일 전날은 배출 금지'];
      const r = R(HOME, SUN_FRI, t, ex);
      const pv = R(HOME, '목·일', t, ['소형가전·배터리도 이날']);
      return { recycle: R('집 앞 (비닐봉투에 담거나 끈으로 묶어)', SUN_FRI, t, ex), pet: pv, vinyl: pv, general: r, food: r };
    })()),
  },
  {
    id: 'gwanak', name: '관악구', source: src('관악구청 생활쓰레기 배출', 'https://www.gwanak.go.kr/site/gwanak/07/10703010100002016051206.jsp'), asOf: CHECKED,
    zones: whole('gwanak', (() => {
      const ex = ['토요일은 배출하지 않아요', '큰길가(가로지역)는 밤 10시 ~ 새벽 1시'];
      const pv = R('내 집·점포 앞 (투명 페트병·비닐을 각각 따로)', '목', '저녁 6시 ~ 자정', ['큰길가(가로지역)는 밤 10시 ~ 새벽 1시']);
      return { recycle: R('내 집·점포 앞 (품목별로)', SUN_FRI, '저녁 6시 ~ 자정', ex), pet: pv, vinyl: pv,
        general: R(HOME, SUN_FRI, '저녁 6시 ~ 자정', ex),
        food: R(HOME, SUN_FRI, '저녁 6시 ~ 자정', ['토요일은 배출하지 않아요', '구청 소식지 「관악소리」 2026년 10월호 안내']) };
    })()),
  },
  {
    id: 'seocho', name: '서초구', source: src('서초구청 쓰레기 배출안내', 'https://www.seocho.go.kr/site/seocho/04/10411010600002018030711.jsp'), asOf: CHECKED,
    zones: [
      ...dongs('seocho', ['방배본동', '방배1동', '방배2동', '반포2동', '반포3동', '서초2동', '서초3동 (반포대로 동편)', '서초4동', '양재1동 (우면동)', '내곡동'], seocho(TTS)),
      ...dongs('seocho', ['방배3동', '방배4동', '반포본동', '반포1동', '반포4동', '잠원동', '서초1동', '서초3동 (반포대로 서편)', '양재2동'], seocho(MWF)),
    ],
  },
  {
    id: 'gangnam', name: '강남구', source: src('강남구 자원순환 종합포털 생활쓰레기 처리절차', 'https://clean.gangnam.go.kr/use/guid/USEGUID01000000.do?contentId=con2411150004'), asOf: CHECKED,
    zones: whole('gangnam', (() => {
      const t = '저녁 8시 ~ 다음 날 새벽 5시';
      const place = '내 집·사업장 앞';
      const ex = ['연면적 1,000㎡ 이상 건물은 계약 업체 일정'];
      const pv = R(place, '목', t, ex);
      return { recycle: R(place, '일·월·화·수·금', t, ex), pet: pv, vinyl: pv, general: R(place, SUN_FRI, t, ex), food: R(place, SUN_FRI, t, ex) };
    })()),
  },
  {
    id: 'songpa', name: '송파구', source: src('송파구청 쓰레기 배출', 'https://www.songpa.go.kr/www/contents.do?key=3153'), asOf: CHECKED,
    zones: [
      ...dongs('songpa', ['마천2동', '오금동', '송파1동', '송파2동', '위례동', '가락2동', '풍납1동', '풍납2동', '삼전동'], songpa(MWF, '월·수', '금')),
      ...dongs('songpa', ['거여1동', '거여2동', '마천1동', '오륜동', '방이1동', '방이2동', '석촌동', '가락본동', '문정1동', '장지동 (일부)', '잠실본동'], songpa(TTS, '화·일', '목')),
    ],
  },
  {
    id: 'gangdong', name: '강동구', source: src('강동구청 쓰레기 배출안내', 'https://www.gangdong.go.kr/web/newportal/contents/gdp_005_004_010_001'), asOf: CHECKED,
    zones: whole('gangdong', (() => {
      const t = '밤 8시 ~ 다음 날 새벽 4시';
      const ex = ['토요일·공휴일 전날은 배출 금지'];
      const r = R('내 집·점포 앞 또는 지정 장소', SUN_FRI, t, ex);
      const pv = R('내 집·점포 앞 또는 지정 장소', '목', t, ['이날은 다른 재활용품은 배출 금지']);
      return { recycle: R('내 집·점포 앞 또는 지정 장소', '일·월·화·수·금', t, ex), pet: pv, vinyl: pv, general: r, food: r };
    })()),
  },
];
