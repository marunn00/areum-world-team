// [G3] 수거통과 배출 방법: 품목(또는 부품)을 고르면 알맞은 수거통을 먼저, 이어서 분리 순서와 주의점.
// 주의점은 전국 공통 분리배출 요령 수준의 일반 안내다. 지역별 요일·장소는 G4(rules.html)에서 본다.
export const CAUTIONS = {
  플라스틱: ['내용물을 비우고 물로 헹궈요.', '다른 재질의 라벨·스티커는 떼요.', '음식물이 지워지지 않을 만큼 더러우면 일반쓰레기로.'],
  비닐류: ['흩날리지 않게 투명 봉투에 모아요.', '음식물·이물질이 묻었으면 씻어서, 안 지워지면 일반쓰레기로.'],
  캔류: ['내용물을 비우고 헹궈요.', '담배꽁초 같은 이물질은 넣지 마요.', '부탄가스·스프레이 캔은 구멍을 뚫어 가스를 뺀 뒤 배출해요.'],
  고철: ['다른 재질이 붙어 있으면 떼어 내요.', '날카로운 부분은 감싸서 내놓아요.'],
  종이: ['테이프·택배 송장·스프링을 떼요.', '물에 젖거나 음식물이 묻은 종이는 일반쓰레기로.', '상자는 펼쳐서 납작하게 묶어요.'],
  종이팩: ['헹궈서 펼친 뒤 말려요.', '일반 종이와 섞지 말고 종이팩 전용함이나 따로 묶어서.'],
  유리병: ['뚜껑을 빼고 내용물을 비워요.', '깨진 유리는 신문지에 싸서 일반쓰레기(또는 불연성 마대)로.'],
  스티로폼: ['테이프·스티커를 떼요.', '음식물이 밴 스티로폼은 일반쓰레기로.'],
  일반쓰레기: ['종량제 봉투에 담아요.', '재활용이 되는 부품은 먼저 떼어 내요.'],
  음식물: ['물기를 빼고 음식물 전용 용기·봉투에.', '뼈·껍데기·씨앗 같은 딱딱한 것은 일반쓰레기로.'],
};

const uniq = (xs) => [...new Set(xs)];

export function binGuide(item, partId = null) {
  const part = item.parts.find((p) => p.id === partId) ?? null;
  const body = item.parts.find((p) => p.role === 'body');
  // 몸통은 맨 마지막에 버린다 (G2 분리 연습과 같은 순서)
  const ordered = part ? [part] : [...item.parts.filter((p) => p !== body), ...(body ? [body] : [])];
  // 수거통은 몸통이 가는 통을 먼저 (품목 대부분이 가는 곳)
  const bins = part ? [part.category] : uniq([body?.category, ...item.parts.map((p) => p.category)].filter(Boolean));
  return {
    part,
    bins,
    steps: ordered.map((p, i) => ({ no: i + 1, id: p.id, name: p.name, category: p.category, howTo: p.howTo, quip: p.quip })),
    cautions: bins.map((category) => ({ category, items: CAUTIONS[category] ?? [] })),
  };
}
