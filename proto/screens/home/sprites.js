// 디자인 가이드 v1.0의 도트 그림을 문자 격자로 그린다 (기존 시연 index.html의 격자를 그대로 옮김).
// 홈에서 새로 그린 것: 아이콘 search·pin·gear·back·close·next·check, 아이템 newspaper·hanger·toothbrush
const OL = "#2b2b3a";
function rects(rows, pal, dy = 0){
  let out = "";
  rows.forEach((r, y) => {
    for(let x = 0; x < r.length; x++){
      const c = r[x], col = pal[c];
      if(c === "." || !col) continue;
      let run = 1; while(r[x + run] === c) run++;
      out += `<rect x="${x}" y="${y + dy}" width="${run}" height="1.02" fill="${col}"/>`;
      x += run - 1;
    }
  });
  return out;
}
function svg(rows, pal){
  const w = Math.max(...rows.map(r => r.length)), h = rows.length;
  return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rects(rows, pal)}</svg>`;
}

/* 쓰레기통 친구 (뚜껑 + 몸통 + 표정 2종) */
const BIN_LID = [
  "......oooo......",
  "......o..o......",
  ".oooooooooooooo.",
  "oLllllllllllllLo",
  "oLLLLLLLLLLLLLLo",
  "oooooooooooooooo",
];
const BIN_BODY = [
  ".oBBBBBBBBBBBBo.",
  ".obBBBBBBBBBBBo.",
  ".obBBBBBBBBBBBo.",
  ".obBBBBBBBBBBBo.",
  ".obBBBBBBBBBBBo.",
  ".obBBBBBBBBBBBo.",
  ".obDDDDDDDDDDDo.",
  ".obBBBBBBBBBBBo.",
  "..obBBBBBBBBBo..",
  "..obBBBBBBBBBo..",
  "..oooooooooooo..",
  "...oo......oo...",
];
const FACE_N = [
  "................",
  "................",
  "....wk....wk....",
  "....kk....kk....",
  "...pp..oo..pp...",
];
const FACE_H = [
  "................",
  "................",
  "....k......k....",
  "...k.k....k.k...",
  "...p..kkkk..p...",
  ".......pp.......",
];
function binSVG(c){
  const pal = {o:OL, k:OL, w:"#fff", p:"#ff9fb0", L:c.L, l:c.l, B:c.B, b:c.b, D:c.D};
  return `<svg viewBox="0 0 16 18" shape-rendering="crispEdges" aria-hidden="true">
    <g class="lid">${rects(BIN_LID, pal)}</g>
    <g>${rects(BIN_BODY, pal, 6)}</g>
    <g class="face-n">${rects(FACE_N, pal, 6)}</g>
    <g class="face-h">${rects(FACE_H, pal, 6)}</g>
  </svg>`;
}

/* 지구 마스코트 */
const EARTH = [
  "....oooo....",
  "..ooUGGUoo..",
  ".oUwGGUUUUo.",
  ".oUGGUUUGGo.",
  "oUUUUUUGGGGo",
  "oUUkUUUUkUGo",
  "oGUkUUUUkUUo",
  "oGGpUooUpUUo",
  ".oGGUUUUUUo.",
  ".oUUUUUGGUo.",
  "..ooUUGGoo..",
  "....oooo....",
];
/* 라인 아이콘 (currentColor) */
const ICONS = {
  cam:  ["...oooo...","oooo..oooo","o........o","o...oo...o","o..o..o..o","o...oo...o","o........o","oooooooooo"],
  book: ["ooo....ooo","o..oooo..o","o...oo...o","o...oo...o","o...oo...o","o...oo...o","o..oooo..o","oooo..oooo"],
  clock:["...oooo...","..o....o..",".o...o..o.","o....o...o","o....o...o","o....ooo.o","o........o",".o......o.","..o....o..","...oooo..."],
  house:["....oo....","...oooo...","..oo..oo..",".oo....oo.","oo......oo",".o......o.",".o..oo..o.",".o..oo..o.",".oooooooo."],
  search:["..oooo....",".o....o...","o......o..","o......o..","o......o..",".o....o...","..oooooo..",".......oo.","........oo"],
  pin:   ["..oooo..",".oooooo.","ooo..ooo","ooo..ooo",".oooooo.","..oooo..","...oo...","...oo..."],
  gear:  ["....oo....",".oo.oo.oo.",".oooooooo.","..oo..oo..","ooo....ooo","ooo....ooo","..oo..oo..",".oooooooo.",".oo.oo.oo.","....oo...."],
  back:  ["....oo","...oo.","..oo..",".oo...","..oo..","...oo.","....oo"],
  next:  ["oo....",".oo...","..oo..","...oo.","..oo..",".oo...","oo...."],
  close: ["oo....oo",".oo..oo.","..oooo..","...oo...","..oooo..",".oo..oo.","oo....oo"],
  check: [".......oo","......oo.","oo...oo..",".oo.oo...","..ooo....","...o....."],
};

/* 쓰레기 아이템 스프라이트 (12×12) */
const ITEM_SPR = {
  coffee:{rows:[
    "..oooooooo..","..oSSSSSSo..","..oooooooo..","..oSwSSSSo..",".oSSwSSSSSo.",".oSSNNNNSSo.",
    ".oSNNkkNNSo.",".oSNNNNNNSo.",".oSSNNNNSSo.",".oSSSSSSSso.",".oSSSSSSSso.",".oooooooooo."],
    pal:{o:OL,S:"#c9d2de",s:"#9aa6b8",w:"#fff",N:"#a5683a",k:"#5a3418"}},
  pet:{rows:[
    "....oooo....","....oCCo....","....oooo....","...oTTTTo...","..oTwTTTTo..","..oTwTTTTo..",
    "..oRRRRRRo..","..oRRRRRRo..","..oTwTTTTo..","..oTTTTTTo..","..oTTTTTTo..","...oooooo..."],
    pal:{o:OL,C:"#2f86cc",T:"#bfe6ff",w:"#fff",R:"#5ee58a"}},
  delivery:{rows:[
    "............","............",".oooooooooo.","oTTTTTTTTTTo","oTwwTTTTTTTo","oooooooooooo",
    ".oKRRKKRRKo.",".oKKRRRKKKo.",".oKKKKKKKKo.","..oKKKKKKo..","...oooooo...","............"],
    pal:{o:OL,T:"#e6f3fb",w:"#fff",K:"#4a4a5c",R:"#ef5a4a"}},
  milk:{rows:[
    "....oooo....","...oWWWWo...","..oWWWWWWo..",".oooooooooo.",".oWWWWWWWWo.",".oUUUUUUUUo.",
    ".oUWWUUUUUo.",".oUWWUUUUUo.",".oUUUUUUUUo.",".oWWWWWWWWo.",".oWWWWWWWWo.",".oooooooooo."],
    pal:{o:OL,W:"#fff",U:"#5aa9ff"}},
  box:{rows:[
    "............","............","oooooooooooo","oNNNNYYNNNNo","onnnnYYnnnno","oooooooooooo",
    "oNNNNNNNNNNo","oNNNNNNNNNNo","oNwwwNNNNNNo","oNwwwNNNNNNo","oNNNNNNNNNNo","oooooooooooo"],
    pal:{o:OL,N:"#e0a868",n:"#c98a4b",Y:"#f6dd9a",w:"#fff"}},
  can:{rows:[
    "...oooooo...","..oSSSSSSo..","..oooooooo..","..oGwGGGGo..","..oGwGGGGo..","..oGwYYYGo..",
    "..oGwYYYGo..","..oGwGGGGo..","..oGwGGGGo..","..oooooooo..","..oSSSSSSo..","...oooooo..."],
    pal:{o:OL,S:"#c9d2de",G:"#3cbc6c",w:"#a8efc2",Y:"#ffd25e"}},
  icebox:{rows:[
    "............","oooooooooooo","oSSSSSSSSSSo","oSsSsSsSsSSo","oooooooooooo","oNNNNNNNNNNo",
    "oNNNNNNNNNNo","oNNUUUUUUNNo","oNNUWUUWUNNo","oNNUUUUUUNNo","oNNNNNNNNNNo","oooooooooooo"],
    pal:{o:OL,S:"#e6ecf2",s:"#aab5c4",N:"#e0a868",U:"#5aa9ff",W:"#fff"}},
  bone:{rows:[
    "............","........oo..",".......oWWo.","......oWWWWo",".....oWWWoo.","....oWWWo...",
    "...oWWWo....",".ooWWWo.....","oWWWWo......","oWWWo.......",".oWWo.......","..oo........"],
    pal:{o:OL,W:"#fff4dc"}},
  newspaper:{rows:[
    "............",".oooooooooo.",".oWKKKKKKWo.",".oWWWWWWWWo.",".oWUUUWkkWo.",".oWUUUWWWWo.",
    ".oWUUUWkkWo.",".oWWWWWWWWo.",".oWkkkkkkWo.",".oWWWWWWWWo.",".oooooooooo.","............"],
    pal:{o:OL,W:"#fffdf7",K:OL,k:"#aab5c4",U:"#9edcff"}},
  hanger:{rows:[
    ".....ooo....","....o...o...","........o...","......oo....","......o.....",".....GGG....",
    "...GGG.GGG..",".GGG.....GGG","GG........GG","GGGGGGGGGGGG","............","............"],
    pal:{o:OL,G:"#23854a"}},
  toothbrush:{rows:[
    "............","..........oo",".........oRo","........oRo.",".......oRo..","......oRo...",
    ".o...oWo....","oUo.oWo.....","oUUoWo......",".oUWo.......","..oo........","............"],
    pal:{o:OL,R:"#f26b6b",W:"#fffdf7",U:"#9edcff"}},
};

/* 버리는 순서 그림과 분리한 부품 (12×12). 팀 통합앱 시제품(recycleapp_project)의 격자를 옮김 */
const STEP_PAL = {o:"#2b2b3a", w:"#ffffff", b:"#5aa9ff", l:"#bfe6ff", y:"#ffd25e", g:"#3cbc6c", G:"#a8ecb8", r:"#ef5a4a", k:"#c58a4b", s:"#9aa6b8", p:"#ff9fb0"};
const STEP_ICON = {
  empty:["...oooooo...","...ollllo...","..ooollooo..",".olllllllo..",".olllllllo..",".olllllllo..",".oooooooooo.","............","....b..b....",".....bb.....","....b..b....","....bbbb...."],
  rinse:["ooooooo.....","osssssoo....","ooooosso....","....ooso....",".....bb.....",".....bb.....","....b..b....","..........b.",".obbbbbbbbo.",".olllllllo..","..olllllo...","...ooooo...."],
  label:["....oooo....","....ollo....","...ollllo...","..ollllllo..","..orrrrrrooo","..orwwwwrr.o","..orrrrrro..","..ollllllo..","..ollllllo..","..ollllllo..","..ollllllo..","..oooooooo.."],
  flatten:[".....oo.....","....oooo....","...oyyyyo...",".....yy.....","..oooooooo..","..osssssso..","..osssssso..","..oooooooo..","............",".oooooooooo.",".osssssssso.",".oooooooooo."],
  dry:["...y....y...","....y..y....","..y.yyyy.y..","....yyyy....","...yyyyyy...","yy.yyyyyy.yy","...yyyyyy...","....yyyy....","..y.yyyy.y..","....y..y....","...y....y...","............"],
  tie:["....oyyo....","...oyooyo...",".oooooyooooo",".okkkkykkkko",".okkkkykkkko",".oyyyyyyyyyo",".okkkkykkkko",".okkkkykkkko",".okkkkykkkko",".okkkkykkkko",".oooooooooo.","............"],
  bag:["....o..o....","...o.oo.o...","....oooo....","...owwwwo...","..owwwwwwo..",".owwyyyywwo.",".owwyggywwo.",".owwyyyywwo.",".owwwwwwwwo.",".owwwwwwwwo.","..owwwwwwo..","...oooooo..."],
  dropbox:[".....rr.....",".....rr.....","...rrrrrr...","....rrrr....",".....rr.....",".oooooooooo.",".osssooosso.",".osssssssso.",".osgggggsso.",".osgwwwgsso.",".osssssssso.",".oooooooooo."],
  no:["...oooooo...","..orrrrrro..",".orrrrrrrro.","orrwrrrrwrro","orrrwrrwrrro","orrrrwwrrrro","orrrrwwrrrro","orrrwrrwrrro","orrwrrrrwrro",".orrrrrrrro.","..orrrrrro..","...oooooo..."],
  call:["............","..oooooooo..","..ossssoso..","..ollllllo..","..olyyyylo..","..ollllllo..","..olgggglo..","..ollllllo..","..osssssso..","..osswwsso..","..oooooooo..","............"],
  out:["......rr....",".......rr...","..rrrrrrrr..",".......rr...","......rr....","............",".oooooooooo.",".okkkyykkko.",".okkkyykkko.",".okkkkkkkko.",".oooooooooo.","............"],
  wrap:["............","...o....o...","...oo..oo...","....oooo....","...owswso...","..owswswso..",".owswswswso.",".oswwwwwwso.",".owsssswwso.",".oswwwwwwso.","..oooooooo..","............"],
};
const PART_SPR = {
  label:{rows:["............","............","............","............","oooooooooooo","oRRRRRRRRRRo","oRwwRRRRRRRo","oRRRRRRRRRRo","oooooooooooo","............","............","............"],
    pal:{o:OL,R:"#5ee58a",w:"#fff"}},
  petBody:{rows:["............","............","....oooo....","....oCCo....","...oooooo...","..oTwTTTTo..",".oTwTTTTTTo.","..oTTTTTTo..",".oTTTTTTTTo.","..oTTTTTTo..","...oooooo...","............"],
    pal:{o:OL,C:"#2f86cc",T:"#bfe6ff",w:"#fff"}},
  tape:{rows:["............","............","ooooooooooo.","oYYYYYYYYYo.","oooooooooooo","..oWWWWWWWo.","..oWkkkkWWo.","..oWWWWWWWo.","..oWkkkWWWo.","..oWWWWWWWo.","..ooooooooo.","............"],
    pal:{o:OL,Y:"#d9b77a",W:"#fff",k:OL}},
  boxFlat:{rows:["............","............","............","............","oooooooooooo","oNNNNNNNNNNo","onnnnnnnnnno","oNNNNNNNNNNo","oooooooooooo","............","............","............"],
    pal:{o:OL,N:"#e0a868",n:"#c98a4b"}},
  film:{rows:["............","............","............",".oooooooooo.","oVVVVVVVVVVo","oVwwVVVVVVVo","oVVVVVVVVwVo",".oooooooooo.","............","............","............","............"],
    pal:{o:OL,V:"#e2d4f7",w:"#fff"}},
  lid:{rows:["............","............","............","............",".oooooooooo.","oTTTTTTTTTTo","oTwwTTTTTTTo","oooooooooooo","............","............","............","............"],
    pal:{o:OL,T:"#e6f3fb",w:"#fff"}},
  tray:{rows:["............","............","............","............","oooooooooooo",".oKKKKKKKKo.",".oKKKKKKKKo.",".oKKKKKKKKo.","..oKKKKKKo..","...oooooo...","............","............"],
    pal:{o:OL,K:"#4a4a5c"}},
};

/* 분류 색: 쓰레기통 그림과 태그에만 쓴다 */
const CATS = {
  vinyl:  { L:"#9b6bd6",l:"#c7a6f0",B:"#b58ae6",b:"#9b6bd6",D:"#7e4fc0"},
  pet:    { L:"#3e98e0",l:"#9fd4ff",B:"#7cc2f5",b:"#4aa3e8",D:"#2f86cc"},
  plastic:{ L:"#eaa91f",l:"#ffe08a",B:"#ffd25e",b:"#f2b632",D:"#d9961a"},
  paper:  { L:"#c07f40",l:"#ecc193",B:"#e0a868",b:"#c98a4b",D:"#a86d33"},
  carton: { L:"#3fae66",l:"#a3e8b7",B:"#77d695",b:"#4cbf72",D:"#2f9e55"},
  can:    { L:"#7d899c",l:"#c9d2de",B:"#aab5c4",b:"#8a96a8",D:"#6b778a"},
  general:{ L:"#e0525d",l:"#ffb0b5",B:"#f58890",b:"#e8616b",D:"#c9434e"},
  styro:  { L:"#b9c4ce",l:"#fff",B:"#eef3f7",b:"#cfd8e0",D:"#aab5c4"},
  food:   { L:"#e5772b",l:"#ffc08a",B:"#f7a05a",b:"#f08a3c",D:"#c9621c"},
  special:{ L:"#1f9e9e",l:"#8fe3e3",B:"#4cc7c7",b:"#2fb0b0",D:"#178585"},
  bulky:  { L:"#8a6a4f",l:"#c9a888",B:"#a8876a",b:"#8a6a4f",D:"#6b4f38"},
};

// 엄지: 결과가 맞는지 묻는 굿/배드 버튼. 칸 색은 CSS의 --fill
const THUMB = ["....oo...","...ofo...","...ofo...","ooofoooo.","ofoffffo.","ofofffoo.","ofoffffo.","ofofffo..","oooooo..."];
export const thumb = (up) => svg(up ? THUMB : [...THUMB].reverse(), { o: OL, f: "var(--fill)" });
export const logo = () => svg(EARTH, { o: OL, U: "#5aa9ff", G: "#5ee58a", k: OL, w: "#fff", p: "#ff9fb0" });
const CLOUD = [
  ".....WWWW.......",
  "...WWWWWWWW.WW..",
  ".WWWWWWWWWWWWWW.",
  "WWWWWWWWWWWWWWWW",
  ".SSSSSSSSSSSSSS.",
];
export const cloud = () => `<span class="cloud">${svg(CLOUD, { W: "#fffdf7", S: "#dff4ff" })}</span>`;
export const icon = (name) => `<span class="ico ico-${name}">${svg(ICONS[name], { o: "currentColor" })}</span>`;
export const bin = (cat) => `<span class="spr bin" data-cat="${cat}">${binSVG(CATS[cat])}</span>`;
export const item = (name) => (ITEM_SPR[name] ? `<span class="spr item">${svg(ITEM_SPR[name].rows, ITEM_SPR[name].pal)}</span>` : "");
export const step = (name) => `<span class="spr">${STEP_ICON[name] ? svg(STEP_ICON[name], STEP_PAL) : svg(PART_SPR[name].rows, PART_SPR[name].pal)}</span>`;
export const part = (name) => `<span class="spr item">${svg(PART_SPR[name].rows, PART_SPR[name].pal)}</span>`;
// 분리배출 표시: 화살표 세 개가 도는 삼각형
export const recycleMark = () => {
  const P = [[17, 2], [32, 28], [2, 28]];
  const f = (n) => n.toFixed(1);
  return `<svg viewBox="0 0 34 31" shape-rendering="crispEdges" aria-hidden="true">${P.map(([x1, y1], i) => {
    const [x2, y2] = P[(i + 1) % 3], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const ex = x1 + dx * .72, ey = y1 + dy * .72;
    return `<path d="M${f(x1 + dx * .14)} ${f(y1 + dy * .14)}L${f(ex)} ${f(ey)}" stroke="${OL}" stroke-width="3"/><path d="M${f(ex + ux * 4.5)} ${f(ey + uy * 4.5)}L${f(ex - uy * 3.6)} ${f(ey + ux * 3.6)}L${f(ex + uy * 3.6)} ${f(ey - ux * 3.6)}Z" fill="${OL}"/>`;
  }).join('')}</svg>`;
};
