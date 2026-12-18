// 홈에서 쓰는 품목 데이터. 사진 판별·이름 검색·자주 헷갈리는 쓰레기가 모두 이 목록 하나를 쓴다.
//   cat    디자인 가이드 분류 키 (쓰레기통 그림 색)
//   bin    화면에 보여 줄 배출 장소 이름
//   guide  가이드 도감에서 부르는 이름이 다를 때만 적는다
//   source 공식 안내에서 확인한 품목만 적는다. null이면 화면에 '출처 확인 전'으로 표시한다
export const SOURCES = {
  standard: { name: '서울시 분리배출 기준', date: '2025.08.06', url: 'https://news.seoul.go.kr/env/archives/564022' },
  rainy: { name: '서울시 분리배출 안내', date: '2026.12.11', url: 'https://news.seoul.go.kr/env/archives/569879' },
};

const I = (name, material, cat, bin, how, source, more = {}) => ({ name, material, cat, bin, how, source, words: [], ...more });

export const ITEMS = {
  newspaper: I('신문지', '종이', 'paper', '종이류', '물에 젖지 않게 펴서 쌓은 뒤 묶어서 버려요.', 'standard', { spr: 'newspaper', words: ['신문', '종이'] }),
  'hanger-mixed': I('옷걸이', '플라스틱+금속', 'general', '종량제봉투', '금속 고리가 분리되지 않으면 일반쓰레기로 버려요.', 'rainy', { spr: 'hanger', words: ['혼합 재질', '행거'] }),
  'hanger-metal': I('옷걸이', '전체 금속', 'can', '고철', '전체가 금속이면 고철로 모아 버려요.', null, { spr: 'hanger', words: ['철제', '세탁소', '행거'] }),
  umbrella: I('우산', '천+금속', 'bulky', '대형폐기물', '구청에 대형폐기물로 신고한 뒤 버려요.', 'standard', { words: ['양산'] }),
  wire: I('철사', '금속', 'can', '고철', '다치지 않게 말아서 고철로 모아 버려요.', null, { words: ['쇠줄', '와이어'] }),
  milk: I('우유팩', '종이팩', 'carton', '종이팩 수거함', '비우고 헹군 뒤 말려서 종이팩만 따로 모아요.', 'standard', { spr: 'milk', guide: '흰 우유팩', words: ['종이팩', '두유팩', '주스팩'] }),
  toothbrush: I('칫솔', '혼합 재질', 'general', '종량제봉투', '여러 재질이 섞여 있어 일반쓰레기로 버려요.', 'rainy', { spr: 'toothbrush' }),
  coffee: I('커피 봉지', '비닐', 'vinyl', '비닐류', '내용물을 비우고 비닐끼리 투명 봉투에 모아요.', 'standard', { spr: 'coffee', words: ['과자 봉지', '라면 봉지'] }),
  pet: I('투명 페트병', '투명 페트', 'pet', '투명 페트병', '헹구고 라벨을 뗀 뒤 눌러서 뚜껑을 닫아요.', 'standard', { spr: 'pet', words: ['생수병', '음료병', '물병'] }),
  delivery: I('배달 용기', '플라스틱', 'plastic', '플라스틱류', '음식물을 비우고 깨끗이 헹궈서 버려요.', 'standard', { spr: 'delivery', guide: '배달 음식 용기', words: ['플라스틱 용기', '도시락'] }),
  box: I('택배 상자', '골판지', 'paper', '종이류', '테이프를 떼고 납작하게 접어서 버려요.', 'standard', { spr: 'box', words: ['박스', '골판지', '종이 상자'] }),
  can: I('맥주 캔', '금속 캔', 'can', '캔류', '비우고 헹군 뒤 캔끼리 모아요.', 'standard', { spr: 'can', guide: '음료 캔', words: ['음료 캔', '통조림', '참치캔'] }),
  icebox: I('보냉 상자', '종이+은박', 'general', '종량제봉투', '은박 안감이 붙은 상자는 일반쓰레기로 버려요.', 'standard', { spr: 'icebox', words: ['은박 상자', '보냉 박스'] }),
  bone: I('치킨뼈', '뼈', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { spr: 'bone', words: ['닭뼈', '생선뼈', '뼈다귀'] }),
  glass: I('유리병', '유리', 'can', '유리병', '비우고 헹군 뒤 깨지지 않게 버려요.', 'standard', { words: ['소주병', '맥주병', '와인병'] }),
  // 종이
  book: I('책·노트', '종이', 'paper', '종이류', '스프링과 비닐 표지를 떼고 묶어서 버려요.', 'standard', { words: ['잡지', '공책', '전단지', '교재'] }),
  papercup: I('종이컵', '종이', 'paper', '종이류', '비우고 헹군 뒤 눌러서 종이컵끼리 모아요.', 'standard', { words: ['일회용컵'] }),
  'papercup-coated': I('종이컵', '양면 코팅', 'general', '종량제봉투', '안팎이 모두 코팅된 컵은 일반쓰레기로 버려요.', 'standard', { words: ['일회용컵', '코팅컵'] }),
  flyer: I('코팅 광고지', '종이+비닐', 'general', '종량제봉투', '비닐로 코팅된 종이는 일반쓰레기로 버려요.', 'standard', { words: ['전단지', '포스터', '팸플릿'] }),
  receipt: I('영수증', '감열지', 'general', '종량제봉투', '영수증과 택배 송장은 일반쓰레기로 버려요.', 'standard', { words: ['택배 송장', '전표'] }),
  tissue: I('쓴 휴지', '종이', 'general', '종량제봉투', '사용한 휴지는 일반쓰레기로 버려요.', 'standard', { words: ['화장지', '티슈', '물티슈'] }),
  // 캔
  canfood: I('통조림 캔', '금속 캔', 'can', '캔류', '비우고 헹군 뒤 플라스틱 뚜껑은 떼고 버려요.', 'standard', { words: ['참치캔', '햄 캔'] }),
  butane: I('부탄가스', '금속 캔', 'can', '캔류', '바람이 잘 통하는 곳에서 가스를 모두 뺀 뒤 버려요.', 'standard', { words: ['가스통', '살충제', '스프레이'] }),
  foil: I('알루미늄 호일', '알루미늄', 'general', '종량제봉투', '캔류가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['은박지', '쿠킹호일'] }),
  // 유리·도자기
  'glass-broken': I('깨진 유리', '유리', 'general', '종량제봉투', '신문지에 싸서 다치지 않게 종량제봉투에 버려요.', 'standard', { words: ['유리 조각', '깨진 컵'] }),
  ceramic: I('도자기·내열유리', '도자기', 'general', '특수규격마대', '재활용되지 않아요. 특수규격마대에 담아 버려요.', 'standard', { words: ['그릇', '머그컵', '접시', '뚝배기'] }),
  // 플라스틱
  'pet-color': I('색깔 페트병', '플라스틱', 'plastic', '플라스틱류', '비우고 헹군 뒤 라벨을 떼고 버려요.', 'standard', { words: ['간장병', '막걸리병'] }),
  shampoo: I('샴푸통', '플라스틱', 'plastic', '플라스틱류', '비우고 헹군 뒤 펌프는 떼고 버려요.', 'standard', { words: ['세제통', '로션통', '화장품 용기', '린스'] }),
  toothpaste: I('치약 용기', '플라스틱', 'plastic', '플라스틱류', '헹구기 어려우니 내용물을 다 쓴 뒤 버려요.', 'standard', { words: ['튜브'] }),
  toy: I('장난감', '혼합 재질', 'general', '종량제봉투', '여러 재질이 섞인 장난감은 일반쓰레기로 버려요.', 'standard', { words: ['완구', '인형', '문구'] }),
  cd: I('CD·DVD', '혼합 재질', 'general', '종량제봉투', '재활용되지 않아 일반쓰레기로 버려요.', 'standard', { words: ['디스크', '씨디'] }),
  pillpack: I('알약 포장재', '플라스틱+은박', 'general', '종량제봉투', '약을 모두 뺀 빈 포장은 일반쓰레기로 버려요.', 'standard', { words: ['약 껍질', '블리스터'] }),
  // 비닐
  plasticbag: I('비닐봉투', '비닐', 'vinyl', '비닐류', '내용물을 비우고 비닐끼리 투명 봉투에 모아요.', 'standard', { words: ['비닐봉지', '봉다리'] }),
  bubblewrap: I('뽁뽁이', '비닐', 'vinyl', '비닐류', '비닐끼리 투명 봉투에 모아요.', 'standard', { words: ['에어캡', '완충재'] }),
  parcelbag: I('택배 봉투', '비닐', 'vinyl', '비닐류', '송장이 안 떨어져도 비닐류로 버릴 수 있어요.', 'standard', { words: ['비닐 택배'] }),
  onionnet: I('양파망', '비닐', 'vinyl', '비닐류', '비닐끼리 투명 봉투에 모아요.', 'standard', { words: ['그물망'] }),
  wrap: I('랩', '비닐', 'general', '종량제봉투', '비닐류가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['비닐랩', '식품 랩'] }),
  glove: I('고무장갑', '고무', 'general', '종량제봉투', '일반쓰레기로 버려요.', 'standard', { words: ['장갑', '고무호스'] }),
  // 스티로폼
  styrobox: I('스티로폼 상자', '스티로폼', 'styro', '스티로폼', '테이프와 라벨을 떼고 깨끗한 것만 버려요.', 'standard', { words: ['아이스박스', '완충재'] }),
  'styro-dirty': I('더러운 스티로폼', '스티로폼', 'general', '종량제봉투', '음식물이 묻어 있으면 일반쓰레기로 버려요.', 'standard', { words: ['스티로폼 용기'] }),
  fruitnet: I('과일 포장망', '스티로폼', 'general', '종량제봉투', '스티로폼이 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['과일망'] }),
  // 전용 수거함
  battery: I('건전지', '전지', 'special', '전지류 수거함', '제품에서 빼서 전지류 수거함에 넣어요.', 'standard', { words: ['배터리', '보조배터리'] }),
  lamp: I('형광등', '유리', 'special', '형광등 수거함', '깨지지 않게 형광등 수거함에 넣어요.', 'standard', { words: ['전등'] }),
  'lamp-broken': I('깨진 형광등', '유리', 'general', '종량제봉투', '다치지 않게 싸서 종량제봉투에 버려요.', 'standard', { words: ['LED 조명', '전구'] }),
  clothes: I('헌옷·신발', '섬유', 'special', '의류수거함', '젖지 않게 의류수거함에 넣어요.', 'standard', { words: ['옷', '의류', '가방', '운동화'] }),
  'clothes-dirty': I('못 입는 옷', '섬유', 'general', '종량제봉투', '더럽거나 낡아 다시 쓸 수 없으면 일반쓰레기로 버려요.', 'standard', { words: ['옷', '낡은 신발', '속옷', '양말'] }),
  // 음식물처럼 보이지만 일반쓰레기
  shell: I('조개껍데기', '껍데기', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['굴', '게', '새우', '소라'] }),
  eggshell: I('달걀 껍데기', '껍데기', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['계란 껍질', '메추리알'] }),
  seed: I('과일 씨·딱딱한 껍질', '씨앗', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['복숭아', '아보카도', '파인애플', '호두'] }),
  onion: I('양파 껍질·채소 뿌리', '채소', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['마늘', '대파', '파뿌리'] }),
  teabag: I('티백', '혼합 재질', 'general', '종량제봉투', '음식물쓰레기가 아니에요. 일반쓰레기로 버려요.', 'standard', { words: ['녹차', '차'] }),
  // 큰 물건
  duvet: I('솜이불', '섬유', 'bulky', '대형폐기물', '구청에 대형폐기물로 신고한 뒤 버려요.', 'standard', { words: ['이불'] }),
  carrier: I('여행용 캐리어', '혼합 재질', 'bulky', '대형폐기물', '구청에 대형폐기물로 신고한 뒤 버려요.', 'standard', { words: ['여행 가방', '트렁크', '유모차'] }),
  mat: I('돗자리·장판', '비닐', 'bulky', '대형폐기물', '구청에 대형폐기물로 신고한 뒤 버려요.', 'standard', { words: ['매트', '천막'] }),
};

// 목록에 없는 물건을 AI가 찾았을 때 쓰는 분류별 안내
export const CATS = {
  vinyl: ['비닐류', '내용물을 비우고 비닐끼리 투명 봉투에 모아요.'],
  pet: ['투명 페트병', '헹구고 라벨을 뗀 뒤 눌러서 뚜껑을 닫아요.'],
  plastic: ['플라스틱류', '비우고 헹군 뒤 다른 재질은 떼고 버려요.'],
  paper: ['종이류', '젖지 않게 펴서 묶어서 버려요.'],
  carton: ['종이팩 수거함', '비우고 헹군 뒤 말려서 종이팩만 따로 모아요.'],
  can: ['캔·고철', '비우고 헹군 뒤 금속끼리 모아요.'],
  glass: ['유리병', '비우고 헹군 뒤 깨지지 않게 버려요.'],
  styro: ['스티로폼', '테이프와 라벨을 떼고 깨끗한 것만 버려요.'],
  food: ['음식물쓰레기', '물기를 빼고 음식물쓰레기로 버려요.'],
  special: ['전용 수거함', '일반쓰레기와 섞지 말고 전용 수거함에 넣어요.'],
  bulky: ['대형폐기물', '구청에 대형폐기물로 신고한 뒤 버려요.'],
  general: ['종량제봉투', '일반쓰레기로 버려요.'],
};
const binCat = (cat) => (cat === 'glass' ? 'can' : cat); // 유리병은 캔·유리병 통을 쓴다
export function addAiItem({ name, material, cat }) {
  const key = `ai:${cat}:${name}:${material}`;
  ITEMS[key] ??= I(name, material, binCat(cat), ...CATS[cat], null, { ai: true });
  return key;
}

// 홈 '자주 헷갈리는 쓰레기' 8칸
export const FREQUENT = ['coffee', 'pet', 'delivery', 'milk', 'box', 'can', 'icebox', 'bone'];

// 시연용 판별 결과. 실제 판별 API를 붙이면 같은 형식으로 바꿔 넣는다.
//   box         사진 안 위치(%) [왼쪽, 위, 너비, 높이]
//   candidates  [결과 수정]에서 먼저 보여 줄 후보
//   sure        확실하지 않으면 false. 카드에 '확인 필요'가 나온다 (H4)
// 2번은 옷걸이의 재질을 전체 금속으로 잘못 알아본 상황이다 (H5 시연).
export const SAMPLE_PHOTO = {
  src: 'img/sample-four.jpg', alt: '신문지, 옷걸이, 우유팩, 칫솔이 놓인 시연용 사진',
  found: [
    { key: 'newspaper', box: [6, 5, 35, 44], candidates: ['box', 'milk', 'coffee'] },
    { key: 'hanger-metal', sure: false, box: [54, 4, 42.5, 47], candidates: ['hanger-mixed', 'wire', 'umbrella'] },
    { key: 'milk', box: [12, 52, 22, 44], candidates: ['box', 'delivery', 'newspaper'] },
    { key: 'toothbrush', box: [53, 60, 41.5, 31], candidates: ['delivery', 'hanger-mixed', 'wire'] },
  ],
};

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');

// 이름이 맞는 품목을 먼저, 다른 이름(words)·재질이 맞는 품목을 다음에 보여 준다
export function searchItems(query, items = ITEMS) {
  const q = norm(query);
  if (!q) return [];
  const rank = (it) => {
    const name = norm(it.name);
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (name.includes(q)) return 2;
    return [it.material, ...it.words].some((w) => norm(w).includes(q)) ? 3 : -1;
  };
  return Object.keys(items).filter((key) => !items[key].ai).map((key) => [rank(items[key]), key]).filter(([r]) => r >= 0).sort((a, b) => a[0] - b[0]).map(([, key]) => key);
}

// 가이드로 품목 넘기기. 형식은 가이드 PR(#6)이 제안한 ?item=&from=home
// 가이드 G3(수거통과 배출 방법)로 바로 간다. 가이드에 없는 품목은 G3가 bin·how로 간단 카드를 보여 준다 (가이드 PR #10)
export const guideUrl = (key) => {
  const it = ITEMS[key];
  return `../guide/disposal.html?${new URLSearchParams({ item: it.guide ?? it.name, bin: it.bin, how: it.how, from: 'home' })}`;
};
