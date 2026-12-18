// 분석 결과의 기본 모양(shape) 안에서 품목에 맞는 세부 모양을 고른다.
// AI가 이미 주는 정보(분류·재질·품목 이름)만 쓰므로 분석 형식은 바꾸지 않는다.
const BASE = ['bottle', 'can', 'cup', 'box', 'container', 'pouch'];

export function shapeKind(analysis) {
  const shape = BASE.includes(analysis.shape) ? analysis.shape : 'container';
  const body = analysis.parts?.find((p) => p.role === 'body');
  const mat = `${body?.material ?? ''} ${body?.name ?? ''}`.toLowerCase();
  const item = analysis.item ?? '';
  if (shape === 'box' && body?.category === '종이팩') return 'carton';
  if (shape === 'box' && /골판지|박스|상자|택배/.test(`${mat} ${item}`)) return 'parcel';
  if (shape === 'bottle' && /유리|glass/.test(mat)) return 'glass';
  if (shape === 'cup' && /라면|컵밥|국수|우동/.test(item)) return 'ramen';
  return shape;
}
