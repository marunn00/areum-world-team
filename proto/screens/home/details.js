// 버리는 순서와 주의점. 결과 카드와 홈 말풍선 창이 함께 쓴다.
// items.js의 방법(how)과 같은 안내를 그림 순서로 나눈 것이다. 새로운 규칙을 여기서 더하지 않는다.
//   steps    [순서 그림, 할 일] 3개까지
//   parts    떼어서 따로 버리는 부분 [그림, 이름, 분류 키, 버릴 곳] (홈 말풍선 창에서만 보여 준다)
const BAG = ['bag', '종량제봉투에 담아요'];
const VINYL = ['bag', '비닐끼리 투명 봉투에 모아요'];
const trash = (why, caution) => ({ steps: [['no', why], BAG], caution });
const bulky = { steps: [['call', '구청에 신고해요'], ['out', '신고한 뒤 내놓아요']] };
const notFood = trash('음식물쓰레기가 아니에요');

export const DETAILS = {
  coffee: {
    steps: [['empty', '남은 내용물을 비워요'], ['bag', '비닐끼리 투명 봉투에 모아요']],
    caution: '물이나 기름이 조금 묻어도 비닐류로 버릴 수 있어요. 플라스틱과는 섞지 마세요.',
  },
  pet: {
    steps: [['rinse', '비우고 헹궈요'], ['label', '라벨을 떼요'], ['flatten', '눌러서 뚜껑을 닫아요']],
    parts: [['label', '라벨', 'vinyl', '비닐류'], ['petBody', '병과 뚜껑', 'pet', '투명 페트병']],
    caution: '색깔이 있는 페트병은 플라스틱류로 버려요.',
  },
  delivery: {
    steps: [['empty', '남은 음식을 비워요'], ['rinse', '기름기를 헹궈요'], ['dry', '말려서 버려요']],
    parts: [['film', '비닐 덮개', 'vinyl', '비닐류'], ['lid', '뚜껑', 'plastic', '플라스틱류'], ['tray', '용기', 'plastic', '플라스틱류']],
    caution: '음식이 묻은 랩은 비닐류가 아니에요. 종량제봉투에 버려요.',
  },
  milk: {
    steps: [['rinse', '비우고 헹궈요'], ['dry', '펼쳐서 말려요'], ['dropbox', '종이팩만 따로 모아요']],
    caution: '전용 수거함이 없으면 종이류와 구분되게 따로 묶어서 내놓아요.',
  },
  box: {
    steps: [['tape', '테이프와 송장을 떼요'], ['flatten', '납작하게 접어요'], ['tie', '묶어서 버려요']],
    parts: [['tape', '테이프·송장', 'general', '종량제봉투'], ['boxFlat', '상자', 'paper', '종이류']],
    caution: '비에 젖지 않게 내놓아요.',
  },
  can: {
    steps: [['empty', '내용물을 비워요'], ['rinse', '물로 헹궈요'], ['bag', '캔끼리 모아요']],
    caution: '부탄가스 같은 가스 용기는 바람이 잘 통하는 곳에서 가스를 모두 뺀 뒤 버려요.',
  },
  icebox: {
    steps: [['no', '은박 안감이 붙어 재활용이 안 돼요'], ['bag', '종량제봉투에 담아요']],
    caution: '안감이 없는 일반 골판지 상자는 종이류로 버려요.',
  },
  bone: {
    steps: [['no', '음식물쓰레기가 아니에요'], ['bag', '종량제봉투에 담아요']],
    caution: '생선뼈와 조개껍데기도 종량제봉투에 버려요.',
  },

  // 종이
  newspaper: { steps: [['dry', '젖지 않게 펴요'], ['tie', '쌓아서 묶어요']], caution: '비닐로 코팅된 광고지는 종량제봉투에 버려요.' },
  book: { steps: [['label', '스프링과 비닐 표지를 떼요'], ['tie', '묶어서 버려요']] },
  papercup: { steps: [['rinse', '비우고 헹궈요'], ['flatten', '눌러요'], ['bag', '종이컵끼리 모아요']], caution: '안팎이 모두 코팅된 컵은 종량제봉투에 버려요.' },
  'papercup-coated': trash('안팎이 모두 코팅돼 있어요'),
  flyer: trash('비닐로 코팅돼 있어요'),
  receipt: trash('종이류가 아니에요', '택배 송장도 종량제봉투에 버려요.'),
  tissue: trash('종이류가 아니에요'),
  // 캔·고철·유리
  canfood: { steps: [['rinse', '비우고 헹궈요'], ['lid', '플라스틱 뚜껑을 떼요'], ['bag', '캔끼리 모아요']] },
  butane: { steps: [['dry', '바람이 잘 통하는 곳으로 가요'], ['empty', '가스를 모두 빼요'], ['bag', '캔끼리 모아요']] },
  foil: trash('캔류가 아니에요'),
  'hanger-metal': { steps: [['bag', '고철끼리 모아요']], caution: '플라스틱이 섞여 분리되지 않으면 종량제봉투에 버려요.' },
  wire: { steps: [['tie', '다치지 않게 말아요'], ['bag', '고철끼리 모아요']] },
  glass: { steps: [['rinse', '비우고 헹궈요'], ['bag', '깨지지 않게 모아요']], caution: '깨진 유리는 신문지에 싸서 종량제봉투에 버려요.' },
  'glass-broken': { steps: [['wrap', '신문지에 싸요'], BAG] },
  ceramic: { steps: [['no', '재활용되지 않아요'], ['bag', '특수규격마대에 담아요']] },
  // 플라스틱
  'pet-color': { steps: [['rinse', '비우고 헹궈요'], ['label', '라벨을 떼요'], ['bag', '플라스틱끼리 모아요']] },
  shampoo: { steps: [['rinse', '비우고 헹궈요'], ['lid', '펌프를 떼요'], ['bag', '플라스틱끼리 모아요']] },
  toothpaste: { steps: [['empty', '내용물을 다 써요'], ['bag', '플라스틱끼리 모아요']] },
  toothbrush: trash('여러 재질이 섞여 있어요'),
  toy: trash('여러 재질이 섞여 있어요'),
  'hanger-mixed': trash('금속 고리가 분리되지 않아요', '전체가 금속이면 고철로 모아 버려요.'),
  cd: trash('재활용되지 않아요'),
  pillpack: { steps: [['empty', '약을 모두 빼요'], BAG] },
  // 비닐
  plasticbag: { steps: [['empty', '내용물을 비워요'], VINYL] },
  bubblewrap: { steps: [VINYL] },
  parcelbag: { steps: [VINYL], caution: '송장이 안 떨어져도 비닐류로 버릴 수 있어요.' },
  onionnet: { steps: [VINYL] },
  wrap: trash('비닐류가 아니에요'),
  glove: trash('재활용되지 않아요'),
  // 스티로폼
  styrobox: { steps: [['tape', '테이프와 라벨을 떼요'], ['bag', '깨끗한 것만 모아요']], caution: '음식물이 묻어 있으면 종량제봉투에 버려요.' },
  'styro-dirty': trash('음식물이 묻어 있어요'),
  fruitnet: trash('스티로폼이 아니에요'),
  // 전용 수거함
  battery: { steps: [['empty', '제품에서 빼요'], ['dropbox', '전지류 수거함에 넣어요']] },
  lamp: { steps: [['wrap', '깨지지 않게 옮겨요'], ['dropbox', '형광등 수거함에 넣어요']], caution: '깨진 형광등은 싸서 종량제봉투에 버려요.' },
  'lamp-broken': { steps: [['wrap', '다치지 않게 싸요'], BAG] },
  clothes: { steps: [['dry', '젖지 않게 준비해요'], ['dropbox', '의류수거함에 넣어요']], caution: '더럽거나 낡은 옷은 종량제봉투에 버려요.' },
  'clothes-dirty': trash('다시 쓸 수 없어요'),
  // 음식물처럼 보이지만 일반쓰레기
  shell: notFood, eggshell: notFood, seed: notFood, onion: notFood, teabag: notFood,
  // 큰 물건
  umbrella: bulky, duvet: bulky, carrier: bulky, mat: bulky,
};

// 목록에 없는 물건을 AI가 찾았을 때: 분류별 기본 순서 (items.js의 CATS와 같은 안내)
export const CAT_STEPS = {
  vinyl: DETAILS.plasticbag.steps,
  pet: DETAILS.pet.steps,
  plastic: [['rinse', '비우고 헹궈요'], ['label', '다른 재질을 떼요'], ['bag', '플라스틱끼리 모아요']],
  paper: DETAILS.newspaper.steps,
  carton: DETAILS.milk.steps,
  can: [['rinse', '비우고 헹궈요'], ['bag', '금속끼리 모아요']],
  glass: DETAILS.glass.steps,
  styro: DETAILS.styrobox.steps,
  food: [['empty', '물기를 빼요'], ['bag', '음식물쓰레기로 버려요']],
  special: [['no', '일반쓰레기와 섞지 않아요'], ['dropbox', '전용 수거함에 넣어요']],
  bulky: bulky.steps,
  general: [BAG],
};
