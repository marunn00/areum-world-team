'use strict';
// These are separately reviewed examples, not a live municipal API.
const areas = [
 {id:'gangnam', name:'강남구 · 일반주택', source:'강남구 자원순환 종합포털', url:'https://clean.gangnam.go.kr/use/boar/USEBOAR01020000.do?boardId=39', published:'2025.01.07', checked:'2026.12.17', rules:[
  {name:'투명 페트병·비닐',days:'목요일',time:'20:00 ~ 다음 날 05:00',place:'집 앞',note:'백색 그물망 또는 투명·반투명 봉투에 담아 배출해요.'},
  {name:'그 외 재활용품',days:'일·월·화·수·금',time:'20:00 ~ 다음 날 05:00',place:'집 앞',note:'녹색 그물망에 담아 배출해요.'}]},
 {id:'seocho24', name:'서초구 · 서초2·4동', source:'서초구청 재활용분리배출요령',url:'https://www.seocho.go.kr/site/seocho/04/10408030301002015070706.jsp',published:'페이지 최종 수정 2026.06.30',checked:'2026.12.17',rules:[
  {name:'투명 페트병·비닐',days:'목요일',time:'18:00 ~ 다음 날 01:00',place:'내 집·점포 앞',note:'공휴일 전날과 토요일은 배출하지 않아요. 가로변 건물·점포·상가는 22:00부터 배출해요.'},
  {name:'그 외 재활용품',days:'일·화요일',time:'18:00 ~ 다음 날 01:00',place:'내 집·점포 앞',note:'공휴일 전날과 토요일은 배출하지 않아요. 가로변 건물·점포·상가는 22:00부터 배출해요.'}]},
 {id:'seocho1', name:'서초구 · 서초1동', source:'서초구청 재활용분리배출요령',url:'https://www.seocho.go.kr/site/seocho/04/10408030301002015070706.jsp',published:'페이지 최종 수정 2026.06.30',checked:'2026.12.17',rules:[
  {name:'투명 페트병·비닐',days:'금요일',time:'18:00 ~ 다음 날 01:00',place:'내 집·점포 앞',note:'공휴일 전날과 토요일은 배출하지 않아요. 가로변 건물·점포·상가는 22:00부터 배출해요.'},
  {name:'그 외 재활용품',days:'월·수요일',time:'18:00 ~ 다음 날 01:00',place:'내 집·점포 앞',note:'공휴일 전날과 토요일은 배출하지 않아요. 가로변 건물·점포·상가는 22:00부터 배출해요.'}]},
];
const byId=id=>areas.find(a=>a.id===id); const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const first=document.getElementById('first'), second=document.getElementById('second'), results=document.getElementById('results');
const options='<option value="">지역을 골라 주세요</option>'+areas.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');first.innerHTML=second.innerHTML=options;
function card(area,label){if(!area)return `<div class="box unknown">${label}을 선택해 주세요.</div>`;return `<article class="box region"><span class="type">${label}</span><h3>${esc(area.name)}</h3>${area.rules.map(r=>`<section class="rule"><h4>${esc(r.name)}</h4><p><b>요일</b> ${esc(r.days)}<br><b>시간</b> ${esc(r.time)}<br><b>장소</b> ${esc(r.place)}</p><p>${esc(r.note)}</p></section>`).join('')}<div class="meta"><a href="${esc(area.url)}" target="_blank" rel="noopener noreferrer">${esc(area.source)} 안내 보기</a><p>자료: ${esc(area.published)}<br>확인일: ${esc(area.checked)}</p></div></article>`;}
function render(){results.innerHTML=card(byId(first.value),'기준 지역')+card(byId(second.value),'비교 지역');}
first.addEventListener('change',render);second.addEventListener('change',render);render();
