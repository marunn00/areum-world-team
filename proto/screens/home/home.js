// 홈(AW-01) 화면. 데이터와 규칙은 items.js · schedule.js · records.js에 있고 여기서는 그리기와 이동만 한다.
import { ITEMS, CATS, FREQUENT, SAMPLE_PHOTO, SOURCES, searchItems, guideUrl, addAiItem } from './items.js';
import { REGION_KEY, REGIONS, KINDS, DAY_NAMES, readRegion, searchZones, signalOf, daysOf, offReason, timesOf, restsOf, thisWeek } from './schedule.js';
import { askServer, NoServer } from './detect.js';
import { createRecords, newSession, correct, undoCorrect, needsCheck, confirmItem, rateGood, recordTitle, recordDate } from './records.js';
import { logo, icon, bin, item, cloud, step, part, recycleMark, thumb } from './sprites.js';
import { DETAILS, CAT_STEPS } from './details.js';
import { dotItem, drawCrop } from './dots.js';
import { openCamera, stopStream, grabFrame, readPhoto, cameraProblem } from './camera.js';
import { startAlarm } from '../settings/alarm.js'; // 설정 S2 배출 알림: 홈이 열려 있을 때도 정한 시각에 알린다

const app = document.getElementById('app');
const sheetEl = document.getElementById('sheet');
const toastEl = document.getElementById('toast');
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

const records = createRecords(localStorage);
const SESSION_KEY = 'aw.home.session'; // 가이드에 다녀와도 판별 결과를 이어서 보여 주기 위한 값
const PHOTO_KEY = 'aw.home.photo'; // 내가 찍거나 고른 사진. 탭을 닫으면 사라진다
let session = null;
let photo = null; // 내 사진 { src, w, h }. 없으면 시연용 사진을 쓴다
let screen = 'home';
let query = '';
let scanTurn = 0;
let toastTimer = 0;
let opened = false;

const keep = (s) => { session = s; sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); };
const region = () => readRegion(localStorage.getItem(REGION_KEY));

/* ---------- 화면 이동 ---------- */
// 휴대폰의 뒤로 가기로도 앞 화면에 갈 수 있게 주소 기록을 쓴다
function go(name, { replace = false } = {}) {
  toastEl.hidden = true;
  history[replace ? 'replaceState' : 'pushState']({ screen: name }, '');
  show(name);
}
function show(name) {
  scanTurn++;
  stopScan?.abort(); // 화면을 떠나면 판별 요청도 멈춘다
  closeSheet(false);
  document.querySelectorAll('.fly').forEach((f) => f.remove());
  if (name === 'scan' || (name === 'fail' && !failure) || (['result', 'card', 'done'].includes(name) && !session)) name = 'home';
  if (name === 'done' && !records.has(session.id)) name = session.kind === 'photo' ? 'result' : 'card';
  draw(name);
}
function draw(name) {
  screen = name;
  closeCamera();
  if (name === 'camera') cam = 'starting';
  app.innerHTML = VIEWS[name]();
  scrollTo(0, 0);
  if (name === 'result') slideTo(session.index);
  if (name === 'home') speak();
  if (opened) $('h1', app)?.focus({ preventScroll: true }); // 처음 열 때는 제목을 선택하지 않는다
  if (name === 'camera') startCamera();
}
addEventListener('popstate', (e) => show(e.state?.screen ?? 'home'));

// 아직 합쳐지지 않은 화면은 안내만 띄우고, 합쳐지면 그대로 이동한다
async function leave(url) {
  const ok = await fetch(new URL('index.html', new URL(url, location.href)), { method: 'HEAD' }).then((r) => r.ok, () => false);
  if (ok) location.href = url; else toast('아직 준비 중인 화면이에요.');
}
function toast(text) {
  clearTimeout(toastTimer);
  toastEl.textContent = text; toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

// 화면 낭독기에만 들리는 알림. 영역은 index.html에 늘 있고 글자만 바꾼다
const say = (text) => { $('#live').textContent = text; };

/* ---------- 쓰레기통 친구 무대 ---------- */
// 이름과 대사는 디자인 가이드 '통마다 하는 말' 그대로
const FRIENDS = {
  vinyl: ['비닐류', '나는 비닐 친구! 과자·커피 봉지도 내 담당이야.'],
  pet: ['투명 페트병', '투명 페트병만 와! 라벨 떼고 꾹 눌러서~'],
  plastic: ['플라스틱류', '깨끗이 헹군 플라스틱 용기는 나한테 줘!'],
  paper: ['종이류', '종이는 테이프·송장 떼고 납작하게 펴 줘.'],
  carton: ['종이팩', '우유팩은 일반 종이랑 섞지 말고 나한테만!'],
  can: ['캔·유리병', '캔이랑 유리병은 헹궈서 이리 와~'],
  general: ['일반쓰레기', '재활용이 안 되는 건 종량제 봉투로… 내가 받아 줄게.'],
};
const ASK = '<div class="ask"><h2>무엇을 버리나요?</h2><p>사진을 찍으면 어느 통인지 바로 알려 드려요.</p></div>';
// 큰 통 하나가 말풍선으로 말하고, 품목에 맞는 통으로 변신한다. 비교용으로 ?hero=all 이면 7명이 모두 나온다
const ONE = params.get('hero') !== 'all';
const HOST = 'carton';
const ASK_ONE = '<div class="bubble"><p>안녕! 버릴 쓰레기를 보여 줘. 어느 통인지 알려줄게.</p></div>';
// 동네를 안 골랐거나 일정을 모르는 동네면 말풍선이 먼저 알려 준다. 누르면 동네 선택이 열린다
const askRegion = (text) => `<button class="bubble" data-act="region" aria-haspopup="dialog"><b>${text}</b></button>`;
const ask = () => {
  const { state } = region();
  if (state !== 'ok') return askRegion(state === 'unset' ? '동네를 고르면 배출 시간을 알려드려요' : '이 동네 일정을 확인할 수 없어요');
  return ONE ? ASK_ONE : ASK;
};
const friendsHTML = () => (ONE ? [HOST] : Object.keys(FRIENDS)).map((cat) => `<button class="friend" data-friend="${cat}" aria-label="${FRIENDS[cat][0]} 통">${bin(cat)}</button>`).join('');
function become(cat) {
  const f = $('.friend');
  if (!ONE || f.dataset.friend === cat) return;
  f.dataset.friend = cat; f.setAttribute('aria-label', `${FRIENDS[cat][0]} 통`); f.innerHTML = bin(cat);
}
const shootHTML = () => `<button class="btn-big shoot" data-act="camera">${icon('cam')}사진으로 판별하기</button>`;
const heroHTML = () => `<section class="hero pbox${ONE ? ' one' : ''}" id="hero" aria-label="무엇을 버리나요?">${cloud()}${cloud()}
  <div class="talk" id="talk" aria-live="polite">${ask()}</div>
  <div class="friends">${friendsHTML()}</div></section>`;
// key가 있으면(품목 안내) 말풍선을 눌러 자세한 창을 열 수 있다
function talk(cat, title, text, key = '') {
  become(cat);
  document.querySelectorAll('.friend').forEach((f) => f.classList.toggle('pick', f.dataset.friend === cat));
  if (ONE) { $('#talk').innerHTML = key
    ? `<button class="bubble" data-more="${key}" aria-haspopup="dialog"><b>${title}${icon('next')}</b><span>${text}</span></button>`
    : `<div class="bubble"><b>${title}</b><span>${text}</span></div>`; speak(); return; }
  const link = key && `<button class="link" data-more="${key}" aria-haspopup="dialog">자세히</button>`;
  const i = Object.keys(FRIENDS).indexOf(cat);
  $('#talk').innerHTML = `<div class="bubble" style="--at:${((i + 0.5) / 7) * 100}%"><div class="txt"><b>${title}</b><p>${text}</p></div><div class="side"><button class="iconbtn" data-act="talk-close" aria-label="안내 닫기">${icon('close')}</button>${link}</div></div>`;
}
function talkClose() {
  $('#talk').innerHTML = ask(); speak();
  become(HOST);
  document.querySelectorAll('.friend').forEach((f) => { f.classList.remove('pick'); $('.bin', f).classList.remove('happy', 'open', 'gulp'); });
}
// 통을 누르면 한마디 한다. 통이 하나일 때는 누를 때마다 다음 친구로 바뀐다
function greet(cat) {
  const cats = Object.keys(FRIENDS);
  const next = ONE && $('.friend.pick') ? cats[(cats.indexOf(cat) + 1) % cats.length] : cat;
  talkClose(); talk(next, ...FRIENDS[next]);
  $(`.friend[data-friend="${next}"] .bin`).classList.add('happy', 'gulp');
}
// 기다리는 동안 친구들이 차례로 뚜껑을 열어 본다
let peek = 0;
setInterval(() => {
  if (ONE || calm || screen !== 'home' || document.hidden || $('.friend.pick') || $('.fly')) return;
  const all = document.querySelectorAll('.friend .bin');
  const b = all[[3, 0, 5, 2, 6, 1, 4][peek++ % 7] % all.length];
  b?.classList.add('open');
  setTimeout(() => { if (!$('.fly')) b?.classList.remove('open'); }, 720);
}, 1800);

// 처음 열 때 한 번만: 물건이 촬영 버튼에서 나와 통으로 들어간다 (찍으면 통을 알려 준다는 뜻)
function intro() {
  if (!ONE || calm || sessionStorage.getItem('aw.home.intro')) return;
  sessionStorage.setItem('aw.home.intro', '1');
  const b = $('.friend .bin');
  fly('milk', $('.find .btn-big'), b, 600).then(() => setTimeout(() => { if (!$('.friend.pick')) b.classList.remove('happy', 'gulp'); }, 1200));
}

/* ---------- 카메라와 앨범 ---------- */
let cam = 'starting'; // starting · live · denied · none · busy · unsupported
let stream = null;
let camTurn = 0; // 허락을 기다리는 사이 화면을 떠났으면 늦게 온 카메라를 바로 끈다
const PROBLEMS = {
  denied: ['카메라를 사용할 수 없어요', '브라우저 설정에서 카메라를 허용하거나 다른 방법으로 찾아 주세요.'],
  none: ['카메라를 찾지 못했어요', '앨범에서 사진을 고르거나 이름으로 찾아 주세요.'],
  busy: ['카메라가 켜지지 않아요', '다른 앱이 카메라를 쓰고 있다면 닫고 다시 켜 주세요.'],
  unsupported: ['여기에서는 카메라를 켤 수 없어요', '앨범에서 사진을 고르거나 이름으로 찾아 주세요.'],
};
const sampleLink = '<button class="link" data-act="sample">예시 사진으로 보기</button>';
function cameraHTML() {
  if (PROBLEMS[cam]) {
    const [title, text] = PROBLEMS[cam];
    return `<div class="notice"><span class="notice-ico">${icon('cam')}</span><div role="alert"><h2>${title}</h2><p>${text}</p></div>
      <button class="btn-big" data-act="album">앨범에서 고르기</button><button class="btn" data-act="search">이름으로 검색</button>
      <div>${cam === 'unsupported' ? '' : '<button class="link" data-act="camera-retry">카메라 다시 켜기</button>'}${sampleLink}</div></div>`;
  }
  return `<div class="view live"><video id="video" autoplay playsinline muted aria-label="카메라 화면"></video><p class="wait" id="wait">카메라를 켜고 있어요…</p><i class="corner"></i><i class="corner"></i><i class="corner"></i><i class="corner"></i></div>
    <p class="hint">물건 전체가 보이게 맞춰 주세요.<br><span class="small">판별할 때 사진을 Google AI로 보내요.</span></p>
    <div class="ctl"><button class="btn" data-act="album">앨범</button><button class="shutter" id="shutter" data-act="shoot" aria-label="촬영" disabled>${icon('cam')}</button><button class="btn" data-act="search">이름 검색</button></div>
    ${sampleLink}`;
}
function closeCamera() { camTurn++; stopStream(stream); stream = null; }
async function startCamera() {
  closeCamera();
  const turn = camTurn;
  if (cam !== 'starting') { cam = 'starting'; $('#cam').innerHTML = cameraHTML(); }
  try {
    const s = await openCamera();
    if (turn !== camTurn) { stopStream(s); return; }
    stream = s;
    const v = $('#video');
    v.srcObject = s;
    await v.play();
    if (turn !== camTurn) return;
    cam = 'live'; $('#wait').hidden = true; $('#shutter').disabled = false;
    s.getVideoTracks()[0].addEventListener('ended', () => { if (stream === s) problem('busy'); });
  } catch (e) { if (turn === camTurn) problem(cameraProblem(e)); }
}
function problem(kind) { closeCamera(); cam = kind; $('#cam').innerHTML = cameraHTML(); }
// 다른 앱에 다녀오는 동안에는 카메라를 끈다
document.addEventListener('visibilitychange', () => {
  if (screen !== 'camera' || PROBLEMS[cam]) return;
  if (document.hidden) { if (cam === 'live') closeCamera(); } else if (!stream && cam === 'live') startCamera();
});

const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true, id: 'picker' });
document.body.append(picker);
picker.addEventListener('change', async () => {
  const file = picker.files[0];
  picker.value = '';
  if (!file) return;
  try { scan(await readPhoto(file)); } catch { toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.'); }
});

const photoImg = () => (photo ? `<img src="${photo.src}" alt="판별할 내 사진" width="${photo.w}" height="${photo.h}">` : `<img src="${SAMPLE_PHOTO.src}" alt="${SAMPLE_PHOTO.alt}" width="1062" height="624">`);
// 판별 서버에 물어본다. 서버 없이 열었거나 예시 사진이면 시연용 결과를 쓰고 '시연용 예시'로 표시한다.
//   찾은 물건 목록을 돌려준다. 하나도 없으면 [], 연결 문제면 오류를 던진다
//   실패 화면을 볼 때: 주소 끝에 ?detect=none 또는 ?detect=error
async function detect(signal) {
  if (params.get('detect') === 'none') return { found: [] };
  if (params.get('detect') === 'error') throw new Error('연결 문제');
  if (photo) {
    try { return { found: await askServer(photo, signal) }; } catch (e) { if (!(e instanceof NoServer)) throw e; }
  }
  // 시연용 결과의 위치는 내 사진과 맞지 않으므로 비운다 (번호만 보여 준다)
  return { demo: true, found: SAMPLE_PHOTO.found.map((f) => (photo ? { ...f, box: null } : f)) };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DETECT_LIMIT = 30000; // 이보다 오래 걸리면 연결 문제로 본다
let stopScan = null;
let failure = null; // none 물건을 못 찾음 · error 연결 문제
async function scan(next) {
  closeSheet(false);
  photo = next;
  try { if (photo) sessionStorage.setItem(PHOTO_KEY, JSON.stringify(photo)); else sessionStorage.removeItem(PHOTO_KEY); } catch { sessionStorage.removeItem(PHOTO_KEY); }
  // 앞 사진의 결과가 새 사진에 붙지 않게 비우고 시작한다
  session = null; sessionStorage.removeItem(SESSION_KEY); failure = null;
  history[screen === 'home' ? 'pushState' : 'replaceState']({ screen: 'scan' }, '');
  draw('scan');
  say('품목과 재질을 살펴보고 있어요…');
  const turn = ++scanTurn;
  playScan(turn);
  stopScan = new AbortController();
  const timer = setTimeout(() => stopScan.abort(), DETECT_LIMIT);
  const [res] = await Promise.all([detect(stopScan.signal).catch(() => null), wait(1200)]);
  clearTimeout(timer);
  if (turn !== scanTurn) return; // 기다리는 사이 화면을 떠났다
  const found = res?.found;
  if (found?.length) {
    await showFound(turn, found);
    if (turn !== scanTurn) return;
    keep({ ...newSession('photo', found), mine: !!photo, demo: !!res.demo }); go('result', { replace: true });
  }
  else { failure = found ? 'none' : 'error'; go('fail', { replace: true }); }
}
// 기다리는 동안: 사진에 스캔줄이 지나가고 아래 도감 칸은 비어 있다
async function playScan(turn) {
  document.querySelectorAll('.fly').forEach((f) => f.remove());
  const stage = $('.scan'), img = $('img', stage);
  await img.decode().catch(() => {});
  const lines = ['분리배출 판별 중…', '재질을 살펴보는 중…', '조금만 기다려 줘'];
  for (let i = 0; turn === scanTurn && !stage.classList.contains('found'); i++) { $('.dex-say', stage).textContent = lines[Math.min(2, Math.floor(i / 3))]; await wait(1400); }
}
const DEX = Object.keys(ITEMS);
// 찾은 물건을 사진 위 상자에서 아래 도감으로 하나씩 모은다. 칸에서 64 → 48 → 32 도트로 바뀐다
async function showFound(turn, found) {
  const stage = $('.scan'), img = $('img', stage), list = $('.slots2', stage), seen = new Set(records.list().flatMap((r) => r.items.map((x) => x.name)));
  stage.classList.add('found');
  list.innerHTML = found.map((f, k) => `<li class="empty"><span class="cell">?</span><span class="t"><b>???</b><span class="small">&nbsp;</span></span></li>`).join('');
  found.forEach((f, k) => f.box && $('.frame', stage).insertAdjacentHTML('beforeend', `<span class="spot" style="left:${f.box[0]}%;top:${f.box[1]}%;width:${f.box[2]}%;height:${f.box[3]}%"><span class="num">${k + 1}</span></span>`));
  for (const [k, f] of found.entries()) {
    if (turn !== scanTurn) return;
    const it = ITEMS[f.key], row = list.children[k], cell = $('.cell', row), spot = $$spot(k);
    $('.dex-say', stage).textContent = `${nameOf(f)} 수집!`; $('.count', stage).textContent = `${k + 1}/${found.length}`;
    spot?.classList.add('on');
    row.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
    const c = document.createElement('canvas'); cell.replaceChildren(c);
    if (f.box && img.naturalWidth) {
      drawCrop(c, img, f.box);
      if (spot && !calm) await flyCrop(c, spot, cell);
      for (const n of [64, 48]) { drawCrop(c, img, f.box, n); await wait(150); }
      cell.replaceChildren(dotItem(img, f.box));
    } else cell.innerHTML = item(it.spr) || bin(it.cat);
    row.className = 'got';
    $('.t', row).innerHTML = `<b>${esc(nameOf(f))}</b><span class="small">No.${String(DEX.indexOf(f.key) + 1).padStart(2, '0')} · ${it.bin}</span>`;
    row.insertAdjacentHTML('beforeend', seen.has(it.name) ? bin(it.cat) : `<span class="new">새로 수집</span>${bin(it.cat)}`);
    spot?.classList.remove('on');
    await wait(220);
  }
  $('.dex-say', stage).textContent = `${found.length}개 모두 수집했어!`; $('.bin', stage).classList.add('happy');
  await wait(1000);
}
const $$spot = (k) => document.querySelectorAll('.scan .spot')[k];
function flyCrop(c, from, to) {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), el = document.createElement('div');
  el.className = 'fly crop'; const copy = document.createElement('canvas'); copy.width = copy.height = 96; copy.getContext('2d').drawImage(c, 0, 0); el.append(copy);
  el.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; document.body.append(el);
  const N = 8, frames = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return { transform: `translate(${(b.left - a.left) * t}px, ${(b.top - a.top) * t}px) scale(${1 + (b.width / a.width - 1) * t}, ${1 + (b.height / a.height - 1) * t})`, easing: 'steps(1, end)' }; });
  el.style.transformOrigin = '0 0';
  return el.animate(frames, { duration: 380, fill: 'both' }).finished.then(() => el.remove());
}
const FAILS = {
  none: ['어떤 물건인지 찾지 못했어요', '밝은 곳에서 물건이 크게 나오게 다시 찍어 주세요.', 'retake', '다시 찍기', 'album', '앨범에서 고르기'],
  error: ['판별을 마치지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.', 'rescan', '다시 판별하기', 'retake', '다시 찍기'],
};

/* ---------- 그리기 ---------- */
const head = (title, act = 'back', badge = '') => `<header class="top"><button class="iconbtn" data-act="${act === 'close' ? 'home' : 'back'}" aria-label="${act === 'close' ? '닫기' : '뒤로'}">${icon(act)}</button><h1 tabindex="-1">${title}</h1>${badge ? `<span class="badge">${badge}</span>` : ''}</header>`;
const nameOf = (f) => (f.called && !f.before ? f.called : ITEMS[f.key].name);
const label = (key) => `${ITEMS[key].name} <span class="small">· ${ITEMS[key].material}</span>`;
const rows = (keys) => keys.map((k) => `<li><button data-pick="${k}"><b>${label(k)}</b>${icon('next')}</button></li>`).join('');
const sourceLine = (it) => {
  const s = SOURCES[it.source];
  return `<p class="small src">${s ? `<a href="${s.url}" target="_blank" rel="noopener">${s.name}</a> · ${s.date}` : it.ai ? 'AI가 찾은 품목 · 공식 출처 확인 전' : '공식 출처 확인 전'}</p>`;
};

// 통이 한 글자씩 말한다. 화면 낭독기에는 전체 문장이 한 번에 들린다
let typing = 0;
function speak() {
  clearInterval(typing);
  const p = $('#talk .bubble :is(p, b + span)');
  if (!p || calm) return;
  const text = p.textContent;
  let i = 0;
  p.innerHTML = `<span class="sr-only">${esc(text)}</span><span class="typed" aria-hidden="true"></span>`;
  const typed = $('.typed', p);
  const put = () => { typed.innerHTML = `${esc(text.slice(0, i))}<i class="caret"></i><span class="rest">${esc(text.slice(i))}</span>`; };
  put();
  typing = setInterval(() => {
    i++;
    if (p.isConnected && i <= text.length) put();
    else { clearInterval(typing); p.textContent = text; }
  }, 30);
}

function signalHTML() {
  const r = region();
  const s = r.state === 'ok' && signalOf(r.zone, new Date());
  if (!s) return ''; // 동네를 고르라는 말은 쓰레기통 말풍선이 한다
  return `<button class="signal pbox" data-act="week"><span class="lamps" aria-hidden="true">${['r', 'y', 'g'].map((c) => `<i class="${c}${c === s.light ? ' on' : ''}"></i>`).join('')}</span><span class="txt"><b>${s.title}</b><span class="small">${s.sub}</span></span><span class="more">요일표${icon('next')}</span></button>`;
}
function recordsHTML() {
  const list = records.list();
  if (!list.length) return '<p class="empty">아직 배출 기록이 없어요. 결과 화면에서 [배출 완료]를 누르면 여기에 모여요.</p>';
  return `<ul class="records">${list.slice(0, 3).map((r) => `<li><button data-rec="${esc(r.id)}" aria-haspopup="dialog"><span class="thumb">${item(r.items[0].spr) || bin(r.items[0].cat)}</span><span class="name"><b>${esc(recordTitle(r))}</b><span class="small">${recordDate(r)}</span></span><span class="done-mark">${icon('check')}완료</span>${icon('next')}</button></li>`).join('')}</ul>`;
}

// 버리는 순서 그림과 주의점: 결과 카드와 홈 말풍선 창이 함께 쓴다
const stepsHTML = (steps) => `<ol class="steps">${steps.map(([pic, text], i) => `<li><span class="num" aria-hidden="true">${i + 1}</span>${step(pic)}${text}</li>`).join('')}</ol>`;
const cautionHTML = (text) => (text ? `<p class="caution"><span class="num" aria-hidden="true">!</span><span>${text}</span></p>` : '');

// 품목 카드: 사진 판별과 이름 검색이 함께 쓴다. 버릴 통과 순서를 바로 보여 준다
function cardHTML(found, no) {
  const it = ITEMS[found.key], d = DETAILS[found.key] ?? { steps: CAT_STEPS[found.custom?.cat ?? it.cat] };
  const open = no && !records.has(session.id);
  const check = open && needsCheck(found);
  // 재질은 이름이 같은 품목이 있을 때만 붙인다 (옷걸이·종이컵)
  const twin = Object.values(ITEMS).some((x) => x !== it && x.name === it.name);
  // 맨 아래에서 굿/배드로 묻는다. 확실하지 않은 물건은 무엇이 헷갈리는지 묻고 노란색으로 눈에 띄게 한다. 배드는 수정 창을 연다
  const ask = !check ? '결과가 맞나요?' : twin ? '재질이 맞나요?' : `${esc(it.name)}${josa(it.name, '이', '가')} 맞나요?`;
  const to = twin ? it.material : it.name;
  const rate = !open ? '' : found.before
    ? `<div class="rate"><b>${esc(to)}${josa(to, '으로', '로')} 바꿨어요</b><button class="link" data-act="unfix">되돌리기</button></div>`
    : `<div class="rate"><b>${ask}</b><button data-act="${check ? 'confirm' : 'good'}" aria-pressed="${!!found.good}">${thumb(true)}맞아요</button><button data-act="fix" aria-haspopup="dialog">${thumb(false)}틀려요</button></div>`;
  return `<section class="card pbox${check ? ' check' : ''}" aria-label="${no ? `${no}번 ` : ''}${esc(nameOf(found))}${check ? ', 확인 필요' : ''}">
    <div class="to">${bin(it.cat)}<div><h2>${no ? `<span class="num">${no}${check ? '?' : ''}</span>` : ''}<span>${esc(nameOf(found))}${twin ? ` <span class="small">${it.material}</span>` : ''}</span></h2><h3>${it.bin}</h3></div></div>
    ${stepsHTML(d.steps)}${cautionHTML(d.caution)}
    <div class="tail">${sourceLine(it)}<a href="${esc(guideUrl(found.key))}" data-guide aria-label="가이드에서 자세히 보기">가이드${icon('next')}</a></div>
    ${rate}
  </section>`;
}
const doneButton = (text) => (records.has(session.id) ? '<button class="btn-big" disabled>배출 완료했어요</button>' : `<button class="btn-big" data-act="complete">${text}</button>`);

const VIEWS = {
  home() {
    const r = region();
    return `<header class="top home"><span class="logo spr" aria-hidden="true">${logo()}</span><h1 tabindex="-1" translate="no">아름다운 세상</h1><button class="region" data-act="region" aria-label="우리 동네 ${r.label ?? '선택'}, 바꾸기">${icon('pin')}<span>${r.label ?? '동네 선택'}</span></button></header>
    <main>
      <div id="signal">${signalHTML()}</div>
      ${heroHTML()}
      <div class="find">
        ${shootHTML()}
        <form class="askbar" id="ask" role="search"><label><span class="sr-only">품목 이름</span><input name="item" type="search" autocomplete="off" enterkeyhint="search" placeholder="예: 페트병"></label><button>검색</button></form>
      </div>
      <section><div class="h"><h2>자주 헷갈리는 쓰레기</h2></div>
        <div class="slots">${FREQUENT.map((k) => `<button class="slot" data-tip="${k}">${item(ITEMS[k].spr)}${ITEMS[k].name}</button>`).join('')}</div></section>
      <section class="recent"><div class="h"><h2>최근 배출기록</h2>${records.list().length ? `<a class="all" href="../town/dist/" data-nav aria-label="배출기록 전체보기, 우리 동네로 이동">전체보기${icon('next')}</a>` : ''}</div>${recordsHTML()}</section>
    </main>
    <nav aria-label="메뉴"><span aria-current="page">${icon('cam')}홈</span><a href="../guide/" data-nav>${icon('book')}가이드</a><a href="../town/dist/" data-nav>${icon('house')}우리 동네</a><a href="../settings/" data-nav>${icon('gear')}설정</a></nav>`;
  },
  camera: () => `${head('사진 촬영', 'close')}<main class="cam" id="cam">${cameraHTML()}</main>`,
  scan: () => `${head('판별 중', 'close', photo ? '' : '시연용 예시')}<main class="scan">
    <div class="frame pbox">${photoImg()}<canvas hidden></canvas><span class="scanline"></span></div>
    <section class="dex" aria-hidden="true"><div class="dex-h">${bin('carton')}<b class="dex-say">분리배출 판별 중…</b><span class="count"></span></div><ol class="slots2">${'<li class="empty"><span class="cell">?</span><span class="t"><b>???</b><span class="small">찾는 중</span></span></li>'.repeat(3)}</ol></section></main>`,
  fail() {
    const [title, text, act, label, act2, label2] = FAILS[failure];
    return `${head('판별 결과')}<main class="cam"><div class="notice">
      <div class="shot">${photoImg()}</div><div role="alert"><h2>${title}</h2><p>${text}</p></div>
      <button class="btn-big" data-act="${act}">${label}</button><button class="btn" data-act="search">이름으로 검색</button>
      <div><button class="link" data-act="${act2}">${label2}</button></div></div></main>`;
  },
  result() {
    const n = session.found.length, i = session.index;
    // 위치를 아는 물건은 사진 위에, 모르는 물건은 사진 아래 줄에 번호를 둔다
    const hits = (boxed) => session.found.map((f, k) => (!!f.box !== boxed ? '' : `<button class="hit${f.box ? '' : ' loose'}${needsCheck(f) ? ' check' : ''}" data-index="${k}" aria-pressed="${k === i}" aria-label="${k + 1}번 ${esc(nameOf(f))}${needsCheck(f) ? ', 확인 필요' : ''}" style="${f.box ? `left:${f.box[0]}%;top:${f.box[1]}%;width:${f.box[2]}%;height:${f.box[3]}%` : ''}"><span class="num">${k + 1}${needsCheck(f) ? '?' : ''}</span></button>`)).join('');
    return `${head('판별 결과', 'back', session.demo ? '시연용 예시' : 'AI 판별')}<main class="result">
      <div class="photo${photo ? ' mine' : ''}"><div class="frame">${photoImg()}${hits(true)}</div><div class="loose-row">${hits(false)}</div></div>
      <div class="cards${n === 1 ? ' one-card' : ''}" id="cards">${session.found.map((f, k) => cardHTML(f, k + 1)).join('')}</div>
      <div class="foot"><button class="btn" data-act="retake">다시 찍기</button>${doneButton(`${n}개 배출 완료`)}</div></main>`;
  },
  search: () => `${head('품목 검색')}<main>
    <label class="field">${icon('search')}<span class="sr-only">품목 이름</span><input id="q" name="item" type="search" autocomplete="off" enterkeyhint="search" placeholder="예: 옷걸이…" value="${esc(query)}"></label>
    <div id="found">${foundHTML(query, FREQUENT)}</div></main>`,
  card: () => `${head('검색 결과')}<main>${cardHTML(session.found[0], 0)}
    <div class="foot"><button class="btn" data-act="research">다시 검색</button>${doneButton('배출 완료')}</div></main>`,
  done() {
    const its = session.found.map((f) => ITEMS[f.key]);
    const cats = [...new Set(its.map((i) => i.cat))];
    const kinds = new Set(its.map((i) => i.name)).size;
    return `${head('배출 완료')}<main class="finish">
      <div class="stage" aria-hidden="true">${cats.map(bin).join('')}</div>
      <div role="status"><h2>배출을 기록했어요!</h2><p>${its.length > 1 ? `물건 ${its.length}개를` : `${its[0].name}${josa(its[0].name, '을', '를')}`} 버렸어요.</p></div>
      <dl class="sum pbox"><div><dt>우리 동네</dt><dd>배출 1회 추가</dd></div><div><dt>배출도감</dt><dd>${kinds}개 품목 등록</dd></div></dl>
      <button class="link" data-act="undo">되돌리기</button>
      <div class="foot"><button class="btn-big" data-act="home">홈으로 돌아가기</button></div></main>`;
  },
};

function foundHTML(q, fallback) {
  if (!q.trim()) return `<ul class="list">${rows(fallback)}</ul>`;
  const keys = searchItems(q);
  return keys.length ? `<p class="small">검색 결과 ${keys.length}개</p><ul class="list">${rows(keys)}</ul>`
    : '<p class="empty">찾는 품목이 없어요. 다른 이름으로 검색해 보세요.</p>';
}

function sayFound(q) {
  const n = q.trim() ? searchItems(q).length : 0;
  say(!q.trim() ? '' : n ? `검색 결과 ${n}개` : '찾는 품목이 없어요.');
}

/* ---------- 아래에서 올라오는 창 ---------- */
let sheetOpener = null;
function openSheet(title, body) {
  if (sheetEl.hidden) sheetOpener = document.activeElement; // 창에서 다른 창으로 바뀌어도 처음 누른 곳으로 돌아간다
  sheetEl.innerHTML = `<div class="scrim" data-act="sheet-close"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="st"><div class="h"><h2 id="st" tabindex="-1">${title}</h2><button class="iconbtn" data-act="sheet-close" aria-label="닫기">${icon('close')}</button></div>${body}</section></div>`;
  sheetEl.hidden = false; app.inert = true; document.body.style.overflow = 'hidden';
  $('#st').focus();
}
function closeSheet(refocus = true) {
  if (sheetEl.hidden) return;
  sheetEl.hidden = true; sheetEl.innerHTML = ''; app.inert = false; document.body.style.overflow = '';
  if (refocus && sheetOpener?.isConnected) sheetOpener.focus();
}
function fixSheet() {
  const f = session.found[session.index];
  const [x, y, w, h] = f.box ?? [0, 0, 100, 100];
  // 사진에서 고른 물건만 잘라 보여 준다
  const pos = (a, size) => (size < 100 ? (a / (100 - size)) * 100 : 50);
  const size = f.box ? `${10000 / w}% ${10000 / h}%` : 'cover';
  openSheet('어떤 물건인가요?', `<div class="now"><span class="crop" aria-hidden="true" style="background-image:url(${photo?.src ?? SAMPLE_PHOTO.src});background-size:${size};background-position:${pos(x, w)}% ${pos(y, h)}%"></span><p>${session.index + 1}번 물건<br><b>지금 결과: ${label(f.key)}</b></p></div>
    <div id="cands">${foundHTML('', candidates(f))}</div>
    <label class="field">${icon('search')}<span class="sr-only">품목 이름</span><input id="fixq" name="item" type="search" autocomplete="off" enterkeyhint="search" placeholder="찾는 품목이 없으면 이름으로 검색…"></label>`);
}
const candidates = (f) => f.candidates.filter((k) => k !== f.key);
function weekSheet() {
  const { gu, zone, label } = region();
  const now = new Date(), today = now.getDay(), days = [1, 2, 3, 4, 5, 6, 0];
  const cell = (rule, d) => (!rule ? '<td>?</td>' : daysOf(rule).includes(d) ? (offReason(rule, thisWeek(now, d)) ? '<td class="off">쉼</td>' : '<td class="on">배출</td>') : '<td><span aria-hidden="true">–</span><span class="sr-only">쉼</span></td>');
  openSheet(`${label} 배출 요일`, `<div class="when">${timesOf(zone, now).map((t) => `<p><b>${t.text}</b>${t.kinds ? ` <span class="small">${t.kinds}</span>` : ''}</p>`).join('')}</div><table class="week"><thead><tr><th scope="col">구분</th>${days.map((d) => `<th scope="col" class="${d === today ? 'today' : ''}">${DAY_NAMES[d]}${d === today ? '<span class="sr-only"> 오늘</span>' : ''}</th>`).join('')}</tr></thead>
    <tbody>${KINDS.map((k) => `<tr><th scope="row">${k.name}</th>${days.map((d) => cell(zone.rules[k.id], d)).join('')}</tr>`).join('')}</tbody></table>
    ${restsOf(zone).map((t) => `<p class="rest">${t}</p>`).join('')}<p class="small"><a href="${gu.source.url}" target="_blank" rel="noopener">${gu.source.name}</a> · ${gu.asOf.replaceAll('-', '.')} 확인</p>`);
}

// [S1과 같은 값] 우리 동네 고르기: 동 이름으로 찾거나 구 → 동 순서로 고른다
function regionSheet() {
  openSheet('우리 동네 선택', `<label class="field">${icon('search')}<span class="sr-only">동 이름</span><input id="rq" name="region" type="search" autocomplete="off" enterkeyhint="search" placeholder="동 이름으로 찾기 (예: 장안1동)"></label><div id="rlist">${guHTML()}</div>`);
}
const guHTML = () => `<div class="gus">${REGIONS.map((g) => `<button class="btn" data-gu="${g.id}">${g.name}</button>`).join('')}</div>`;
const zoneRows = (list) => `<ul class="list">${list.map(({ gu, zone, full }) => `<li><button data-zone="${esc(zone.id)}"><b>${full ? `${gu.name} ` : ''}${zone.name}</b>${icon('next')}</button></li>`).join('')}</ul>`;
function pickGu(id) {
  const gu = REGIONS.find((g) => g.id === id);
  if (gu.zones.length === 1) { pickZone(gu.zones[0].id); return; }
  $('#rlist').innerHTML = `<button class="link back-gu" data-act="gus">${icon('back')}${gu.name}</button>${zoneRows(gu.zones.map((zone) => ({ gu, zone })))}`;
  $('.sheet').scrollTo(0, 0);
  $('#rlist [data-zone]').focus({ preventScroll: true });
}
function findRegion(q) {
  const list = searchZones(q);
  $('#rlist').innerHTML = !q.trim() ? guHTML() : list.length ? zoneRows(list.slice(0, 30).map((x) => ({ ...x, full: true }))) : '<p class="empty">찾는 동네가 없어요. 구를 골라 주세요.</p>' + guHTML();
  say(!q.trim() ? '' : list.length ? `동네 ${list.length}곳` : '찾는 동네가 없어요.');
}
function pickZone(id) {
  localStorage.setItem(REGION_KEY, id);
  closeSheet(false);
  if (screen === 'home') { const y = scrollY; draw('home'); scrollTo(0, y); }
  toast(`우리 동네를 ${region().label}${josa(region().label, '으로', '로')} 바꿨어요.`);
}

// 말풍선 창: 순서 → 떼어서 버릴 부분 → 주의점 → 출처
const MARKS = { pet: '페트', plastic: '플라스틱', vinyl: '비닐류', can: '캔류', paper: '종이', carton: '종이팩' };
function moreSheet(key) {
  const it = ITEMS[key], d = DETAILS[key];
  const sec = (title, body) => `<section><h3>${title}</h3>${body}</section>`;
  openSheet(it.name, `<div class="detail">
    <div class="lead"><span class="slot">${item(it.spr)}</span><div><span class="tag" data-cat="${it.cat}">${bin(it.cat)}${it.bin}</span><p>${it.how}</p></div>${MARKS[it.cat] ? `<div class="mark" role="img" aria-label="분리배출 표시 ${MARKS[it.cat]}">${recycleMark()}<b>${MARKS[it.cat]}</b></div>` : ''}</div>
    ${sec('이렇게 버려요', stepsHTML(d.steps))}
    ${d.parts ? sec('분리해서 버려요', `<ul class="parts">${d.parts.map(([pic, name, cat, to]) => `<li>${part(pic)}<b>${name}</b>${icon('next')}${bin(cat)}<span>${to}</span></li>`).join('')}</ul>`) : ''}
    ${cautionHTML(d.caution)}
    ${sourceLine(it)}
    <a class="rowlink" href="${esc(guideUrl(key))}" data-guide>${icon('book')}가이드에서 자세히 보기${icon('next')}</a></div>`);
}
// 배출기록 한 건: 그때 버린 물건과 버린 곳
function recordSheet(id) {
  const r = records.list().find((x) => x.id === id);
  if (!r) return;
  const binOf = (x) => Object.values(ITEMS).find((it) => it.name === x.name && it.material === x.material)?.bin ?? x.bin ?? CATS[x.cat]?.[0] ?? '';
  openSheet(esc(recordTitle(r)), `<p class="small">${recordDate(r)} 배출 완료</p>
    <ul class="parts">${r.items.map((x) => `<li><span class="thumb">${item(x.spr) || bin(x.cat)}</span><b>${esc(x.name)}<span class="small">${esc(x.material)}</span></b>${icon('next')}${bin(x.cat)}<span>${binOf(x)}</span></li>`).join('')}</ul>`);
}

/* ---------- 물건이 수거통으로 날아가는 동작 ---------- */
// 포물선을 12칸으로 끊어 움직인다 (디자인 가이드: steps)
function fly(sprite, from, binEl, delay = 0) {
  if (calm || !sprite || !binEl) { binEl?.classList.add('happy'); return Promise.resolve(); }
  const a = from.getBoundingClientRect(), b = binEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'fly'; el.innerHTML = item(sprite);
  const sx = a.left + a.width / 2 - 24, sy = a.top + a.height / 2 - 24;
  const dx = b.left + b.width / 2 - 24 - sx, dy = b.top - 6 - sy;
  el.style.left = `${sx}px`; el.style.top = `${sy}px`;
  document.body.append(el);
  const N = 12, lift = 66;
  const frames = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return { transform: `translate(${dx * t}px, ${dy * t - 4 * lift * t * (1 - t)}px)`, easing: 'steps(1, end)' }; });
  setTimeout(() => binEl.classList.add('open'), delay);
  const end = () => {
    const live = el.isConnected; // 도중에 다른 물건을 눌렀다면 표정을 바꾸지 않는다
    el.remove(); binEl.classList.remove('open');
    if (live) binEl.classList.add('happy', 'gulp');
  };
  return el.animate(frames, { duration: 720, delay, fill: 'both' }).finished.then(end, end);
}
function tip(key, slot) {
  const it = ITEMS[key];
  document.querySelectorAll('.fly').forEach((f) => f.remove());
  document.querySelectorAll('.slot.away').forEach((s) => s.classList.remove('away'));
  talkClose();
  if ($('#hero').getBoundingClientRect().top < 60) scrollTo(0, 0);
  talk(it.cat, `${it.name}${josa(it.name, '은', '는')} ${it.bin}${josa(it.bin, '으로', '로')}!`, it.how, key);
  slot.classList.add('away');
  fly(it.spr, slot, $(`.friend[data-friend="${it.cat}"] .bin`)).then(() => slot.classList.remove('away'));
}
function celebrate() {
  session.found.forEach((f, i) => {
    const it = ITEMS[f.key];
    fly(it.spr, $('.sum'), $(`.stage .bin[data-cat="${it.cat}"]`), i * 180);
  });
}

/* ---------- 누르기 ---------- */
// 카드를 옆으로 밀면 사진 속 번호가, 번호를 누르면 카드가 따라온다
const cardsEl = () => $('#cards');
const cardLeft = (box, c) => c.offsetLeft - (box.clientWidth - c.offsetWidth) / 2;
function slideTo(i, smooth) {
  const box = cardsEl();
  box?.scrollTo({ left: cardLeft(box, box.children[i]), behavior: smooth && !calm ? 'smooth' : 'instant' });
}
function markIndex(i) {
  if (i === session.index) return;
  keep({ ...session, index: i });
  document.querySelectorAll('.hit').forEach((h) => h.setAttribute('aria-pressed', String(Number(h.dataset.index) === i)));
  const f = session.found[i], it = ITEMS[f.key];
  say(`${session.found.length}개 중 ${i + 1}번, ${nameOf(f)}, ${needsCheck(f) ? '확인 필요' : it.bin}`);
}
function setIndex(i) { markIndex(i); slideTo(i, true); }
let settle = 0;
document.addEventListener('scroll', (e) => {
  if (e.target.id !== 'cards') return;
  clearTimeout(settle);
  settle = setTimeout(() => {
    const box = cardsEl();
    if (!box) return;
    const gaps = [...box.children].map((c) => Math.abs(cardLeft(box, c) - box.scrollLeft));
    markIndex(gaps.indexOf(Math.min(...gaps)));
  }, 90);
}, { capture: true, passive: true });
addEventListener('resize', () => { if (screen === 'result') slideTo(session.index); });
// 다시 그려도 보던 카드와 키보드로 누르던 자리에 그대로 머문다
function redraw() {
  const y = scrollY, d = app.contains(document.activeElement) ? document.activeElement.dataset : null;
  app.innerHTML = VIEWS[screen](); scrollTo(0, y);
  slideTo(session.index);
  if (d) (d.index ? $(`.hit[data-index="${d.index}"]`) : cardButton(d.act))?.focus({ preventScroll: true });
}
const cardButton = (act) => { const c = cardsEl()?.children[session.index]; return c && ((act && $(`[data-act="${act}"]`, c)) || $('[data-act]', c)); };
const ACTS = {
  home: () => go('home', { replace: true }),
  back: () => (history.state?.screen && history.length > 1 ? history.back() : go('home', { replace: true })),
  camera: () => go('camera'),
  album: () => picker.click(),
  shoot: () => { if (cam === 'live' && $('#video').videoWidth) scan(grabFrame($('#video'))); },
  sample: () => scan(null),
  rescan: () => scan(photo),
  'camera-retry': startCamera,
  search: () => { query = ''; go('search'); $('#q').focus(); },
  research: () => { go('search', { replace: true }); $('#q').focus(); },
  retake: () => go('camera', { replace: true }),
  week: weekSheet,
  region: regionSheet,
  gus: () => { $('#rq').value = ''; $('#rlist').innerHTML = guHTML(); },
  fix: fixSheet,
  good: () => { keep(rateGood(session, session.index)); redraw(); say(session.found[session.index].good ? '맞아요를 골랐어요.' : '선택을 취소했어요.'); },
  confirm: () => { keep(confirmItem(session, session.index)); redraw(); say('확인했어요.'); },
  unfix: () => { keep(undoCorrect(session, session.index)); redraw(); },
  complete() {
    if (records.complete(session, ITEMS)) { go('done'); celebrate(); }
  },
  undo() { records.undo(session.id); history.back(); toast('배출 기록을 되돌렸어요.'); },
  'talk-close': talkClose,
  'sheet-close': () => closeSheet(),
};

document.addEventListener('click', (e) => {
  const t = e.target.closest('button, a, .scrim, .cards > .card');
  if (!t || (t.classList.contains('scrim') && e.target !== t)) return;
  if (t.matches('a') && (e.metaKey || e.ctrlKey || e.shiftKey)) return; // 새 탭으로 열기는 브라우저에 맡긴다
  const d = t.dataset;
  // 옆에 살짝 보이는 카드를 누르면 그 카드로 넘기기만 한다
  const at = [...(cardsEl()?.children ?? [])].indexOf(t.closest('.card'));
  if (at >= 0 && at !== session.index) { setIndex(at); return; }
  if ('nav' in d || 'guide' in d) { e.preventDefault(); leave(t.getAttribute('href')); }
  else if (d.index) setIndex(Number(d.index));
  else if (d.tip) tip(d.tip, t);
  else if (d.more) moreSheet(d.more);
  else if (d.rec) recordSheet(d.rec);
  else if (d.gu) pickGu(d.gu);
  else if (d.zone) pickZone(d.zone);
  else if (d.friend) greet(d.friend);
  else if (d.pick) pick(d.pick);
  else if (d.act) ACTS[d.act]?.();
});
function pick(key) {
  if (screen === 'result') {
    closeSheet(false);
    // 같은 품목을 다시 고르면 굿과 같다
    keep(session.found[session.index].key === key ? confirmItem(session, session.index) : correct(session, session.index, key));
    redraw();
    cardButton()?.focus({ preventScroll: true });
  } else { keep(newSession('search', [{ key, candidates: [] }])); go('card'); }
}
// 홈에서 바로 이름을 적고 [검색]을 누른다. 비어 있으면 자주 찾는 품목이 있는 검색 화면을 연다
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'ask') return;
  e.preventDefault();
  query = $('input', e.target).value;
  go('search'); sayFound(query);
  if (!query.trim()) $('#q').focus();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { query = e.target.value; $('#found').innerHTML = foundHTML(query, FREQUENT); sayFound(query); }
  if (e.target.id === 'rq') findRegion(e.target.value);
  if (e.target.id === 'fixq') { $('#cands').innerHTML = foundHTML(e.target.value, candidates(session.found[session.index])); sayFound(e.target.value); }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

/* ---------- 시작 ---------- */
// 가이드에서 [홈으로 돌아가기]로 오거나 새로 고치면 보던 결과를 이어서 보여 준다
const saved = (() => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; } })();
photo = saved?.mine ? (() => { try { return JSON.parse(sessionStorage.getItem(PHOTO_KEY)); } catch { return null; } })() : null;
saved?.found?.forEach((f) => { if (f.custom) addAiItem(f.custom); }); // AI가 찾은 품목을 다시 등록한다
const valid = saved?.found?.length && saved.found.every((f) => ITEMS[f.key]) && (!saved.mine || photo);
if (valid) session = saved;
const fromGuide = valid && /\/guide\//.test(document.referrer) && !records.has(saved.id);
const start = history.state?.screen ?? (fromGuide ? (saved.kind === 'photo' ? 'result' : 'card') : 'home');
if (!history.state?.screen && start !== 'home') { history.replaceState({ screen: 'home' }, ''); history.pushState({ screen: start }, ''); }
else history.replaceState({ screen: start }, '');
show(start);
opened = true;
if (start === 'home') intro();
// 배출 시간이 바뀌면 신호등도 바뀐다
setInterval(() => { if (screen === 'home' && sheetEl.hidden) { const old = $('#signal > .signal'); if (old && document.activeElement !== old) old.outerHTML = signalHTML(); } }, 60000);
startAlarm();
