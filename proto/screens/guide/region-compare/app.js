import { SEOUL } from '../seoul-data.js';
import { ICONS, paintIcons } from '../icons.js';

// gear가 공용 아이콘에 추가되기 전에는 house를 임시로 쓴다.
document.getElementById('settings-icon').dataset.ico = ICONS.gear ? 'gear' : 'house';
paintIcons();

// PR #6의 정적 지역 자료를 사용한다. 개인 설정에는 쓰지 않는다.
const areas = [...SEOUL].sort((a,b)=>a.name.localeCompare(b.name,'ko'));
const kinds = [['recycle','재활용품'],['pet','투명 페트병'],['vinyl','비닐류'],['general','일반쓰레기'],['food','음식물']];
const $ = id => document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const selectOptions = '<option value="">지역을 골라 주세요</option>'+areas.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
$('first').innerHTML=$('second').innerHTML=selectOptions;
function chosen(side){const region=areas.find(a=>a.id===$(side).value);if(!region)return null;const zone=region.zones.length===1?region.zones[0]:region.zones.find(z=>z.id===$(side+'-zone').value);return {region,zone};}
function zoneOptions(side){const region=areas.find(a=>a.id===$(side).value);const wrap=$(side+'-zone-wrap');wrap.hidden=!region || region.zones.length<2;$(side+'-zone').innerHTML='<option value="">관리구역을 골라 주세요</option>'+(region?.zones??[]).map(z=>`<option value="${esc(z.id)}">${esc(z.name)}</option>`).join('');}
function card(selection,label){
 if(!selection)return `<div class="pbox unknown">${label}을 선택해 주세요.</div>`;
 const {region,zone}=selection;
 if(!zone)return `<div class="pbox unknown">${esc(region.name)} ${region.zones.length?'관리구역을 골라 주세요.':'자료가 없어요. 구청 안내를 확인해 주세요.'}</div>`;
 const rules=kinds.map(([id,name])=>{const r=zone.rules[id];return `<section class="rule"><h4>${esc(name)}</h4>${r?`<p><b>요일</b> ${esc(r.days)}<br><b>시간</b> ${esc(r.time)}<br><b>장소</b> ${esc(r.place)}</p><p>${r.exceptions.length?esc(r.exceptions.join(' · ')):'별도 예외 안내 없음'}</p>`:'<p>확인된 안내가 없어요.</p>'}</section>`}).join('');
 const name=region.name+(region.zones.length>1?' · '+zone.name:'');
 return `<article class="pbox region"><span class="type">${label}</span><h3>${esc(name)}</h3>${rules}<div class="meta"><a href="${esc(region.source.url)}" target="_blank" rel="noopener noreferrer">${esc(region.source.name)} 보기</a><p>확인일: ${esc(region.asOf||'확인되지 않음')}</p></div></article>`;
}
function render(){$('results').innerHTML=card(chosen('first'),'기준 지역')+card(chosen('second'),'비교 지역');}
for(const side of ['first','second']){$(side).addEventListener('change',()=>{zoneOptions(side);render();});$(side+'-zone').addEventListener('change',render);}
render();
