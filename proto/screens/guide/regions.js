// [G4] 지역 규칙 보기·비교.
// 기본 지역(HOME_KEY)과 배출 알림(ALARM_KEY)은 설정(S1·S2)이 저장하는 값이다. 가이드는 읽기만 하고 절대 쓰지 않는다.
// 가이드가 쓰는 값은 비교 지역과(기본 지역이 없을 때) 직접 고른 볼 지역뿐이다.
import { KINDS } from './rules-data.js';

export const HOME_KEY = 'aw.region';       // 설정 S1: 기본 지역(관리구역 id)
export const ALARM_KEY = 'aw.alarm';       // 설정 S2: 배출 알림 (가이드는 읽지도 쓰지도 않음)
const VIEW_KEY = 'aw.guide.view';          // 가이드: 기본 지역이 없을 때 직접 고른 지역
const COMPARE_KEY = 'aw.guide.compare';    // 가이드: 비교 지역

const FIELDS = ['place', 'days', 'time', 'exceptions'];
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

export function findZone(regions, zoneId) {
  for (const region of regions) {
    const zone = region.zones.find((z) => z.id === zoneId);
    if (zone) return { region, zone };
  }
  return null;
}

// 배출 종류마다 { kind, fields: { place: { a, b, differs }, ... } }
export function compareZones(a, b) {
  return KINDS.map((kind) => {
    const ra = a.rules[kind.id], rb = b?.rules[kind.id];
    const fields = {};
    for (const f of FIELDS) fields[f] = { a: ra[f], b: rb?.[f], differs: !!rb && !same(ra[f], rb[f]) };
    return { kind, fields };
  });
}

export function createGuideRegion(store, regions) {
  const valid = (id) => (id && findZone(regions, id) ? id : null);
  const home = () => valid(store.getItem(HOME_KEY));
  const base = () => home() ?? valid(store.getItem(VIEW_KEY));
  return {
    home,
    base,
    compare: () => { const c = valid(store.getItem(COMPARE_KEY)); return c && c !== base() ? c : null; },
    setView(id) { if (valid(id)) store.setItem(VIEW_KEY, id); else store.removeItem(VIEW_KEY); },
    setCompare(id) { if (valid(id) && id !== base()) store.setItem(COMPARE_KEY, id); else store.removeItem(COMPARE_KEY); },
  };
}
