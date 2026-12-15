/* 소스노트 앱 본체. recipes.js 다음에 불러온다. */
"use strict";
{
const TASTES=["전체","고소","매콤","새콤","담백","내 소스"];
const FILTERS=["전체","즐겨찾기",...TASTES.slice(1,5)]; // 내 레시피 분류 칩
/* 앱 정보. 배포할 때 VERSION을 올리고 sw.js의 VERSION도 같이 올린다.
   SCHEMA는 저장 데이터 모양이 바뀔 때만 올리고 migrate()에 변환을 추가한다. */
const APP={id:"sauce-note",name:"소스노트",version:"1.7.4",schema:8};
/* 남 레시피(온라인 공유)용 Supabase 프로젝트. 비어 있으면 남 레시피 탭은 '준비 중'으로 보인다.
   key는 publishable(anon) 키라 공개 저장소에 있어도 된다. 누가 무엇을 할 수 있는지는 supabase.sql의 RLS 규칙이 정한다 */
const CLOUD={url:"https://mrjvwmnjuiixqnhwowdm.supabase.co",key:"sb_publishable_X0Q0-BU_bWass-Bruvz5Jg_3swzCWE3"};
const KEY="sauce-note-v1",MAXR=8,MAXN=12; // KEY는 바꾸면 기존 사용자 데이터가 사라지므로 고정
let sel=null; // 가게 편집에서 고른 소스통 {zi,r,i}
let data={custom:[],stores:[],cur:null,extra:[],rename:{},fav:[],alias:{},nick:"",shareDef:{},hide:[]};
let editing=null; // 소스 설정에서 이름을 고치는 중인 소스
let filter="전체",q="",sq="",checks={}; // sq: 소스 상세의 가게 검색어
let ofilter="전체",oq="",redraw=null; // 남 레시피 분류·검색어, 소스 상세 다시 그리기
const $=id=>document.getElementById(id);
const app=$("app"),top=$("top"),toast=$("toast"),dlg=$("pick"),act=$("act"),scroller=$("scroll");
// 아이폰 홈 화면 앱(상태 막대 투명)에서는 100dvh가 상태 막대 높이만큼 짧게 잡혀 아래 탭이 떠 보인다.
// 홈 화면 앱은 화면 전체를 쓰므로 화면 높이(screen)로 맞춘다.
const fitFrame=()=>{const iph=/iPhone|iPod/.test(navigator.userAgent),solo=navigator.standalone||matchMedia("(display-mode: standalone)").matches;if(!iph||!solo)return;const land=matchMedia("(orientation: landscape)").matches,a=screen.width,b=screen.height;document.body.style.height=(land?Math.min(a,b):Math.max(a,b))+"px"};
fitFrame();addEventListener("resize",fitFrame);addEventListener("orientationchange",()=>setTimeout(fitFrame,300));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const enc=s=>esc(encodeURIComponent(s));
const norm=s=>String(s??"").replace(/\s+/g,"");
/* 기본 레시피 재료 이름은 recipes.js 그대로 두고, 사용자가 바꾼 이름(data.rename)을 덧씌워 쓴다 */
const nm=n=>data.rename[norm(n)]??n;
/* 기본 레시피(recipes.js)는 남 레시피에 '소스노트 기본 레시피'로 보이고, 내 레시피는 data.custom만 보인다.
   all()은 재료 목록(소스 설정·소스통 고르기)용으로 기본 레시피까지 합친 것 */
const defs=()=>DEF.map(s=>({...s,id:"def:"+s.id,remote:true,def:true,author:"소스노트",items:s.items.map(([n,a])=>[nm(n),a])}));
const all=()=>DEF.map(s=>({...s,items:s.items.map(([n,a])=>[nm(n),a])})).concat(data.custom);
/* 같은 소스의 다른 이름(가게마다 부르는 이름)을 하나로 맞추는 키. 소스바 칸과 레시피 재료는 이 키로 맞춘다 */
const aliasMap=()=>{const m=new Map();for(const[k,l]of Object.entries(data.alias))l.forEach(x=>m.set(norm(x),k));return m};
const ak=n=>{const k=norm(n);return aliasMap().get(k)??k};
const aliasesOf=n=>data.alias[norm(n)]||[];
const uid=()=>Math.random().toString(36).slice(2,9);
const POT=`<svg viewBox="0 0 84 64" aria-hidden="true"><ellipse cx="42" cy="52" rx="34" ry="7" fill="#000" opacity=".18"/><path d="M8 26h68c0 18-14 28-34 28S8 44 8 26z" fill="#2a1a16"/><ellipse cx="42" cy="26" rx="34" ry="9" fill="#3a2520"/><path d="M42 17.5c-2 4-2 13 0 17-14 0-28-3-28-8.5s14-8.5 28-8.5z" fill="#e2352b"/><path d="M42 17.5c14 0 28 3 28 8.5s-14 8.5-28 8.5c2-4 2-13 0-17z" fill="#f4e6d6"/><circle cx="26" cy="25" r="2" fill="#f2b705"/><circle cx="32" cy="29" r="1.6" fill="#7a0f0a"/><circle cx="56" cy="24" r="2.2" fill="#9bc06b"/><circle cx="62" cy="28" r="1.6" fill="#c9a77d"/><path d="M30 12c-3-4 3-6 0-10M54 12c-3-4 3-6 0-10" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/></svg>`;

/* 저장된 데이터·백업 파일을 앱이 쓸 수 있는 모양으로 정리 */
const isObj=x=>x&&typeof x==="object"&&!Array.isArray(x);
function cleanZone(z){if(!isObj(z))return null;
  let rows=Array.isArray(z.rows)?z.rows.filter(Array.isArray).slice(0,MAXR).map(r=>r.slice(0,MAXN).map(v=>typeof v==="string"?v.slice(0,30):"")):[];
  if(!rows.length)rows=[[]];
  return{id:String(z.id||uid()),name:String(z.name||"소스대").slice(0,30),rows}}
function cleanStore(x){if(!isObj(x))return null;
  const o={id:String(x.id||uid()),name:String(x.name||"이름 없는 가게").slice(0,40),loc:isObj(x.loc)?x.loc:{},zones:Array.isArray(x.zones)?x.zones.map(cleanZone).filter(Boolean):[]};
  for(const k of["sid","ver","base","at","by"])if(typeof x[k]==="string"&&x[k])o[k]=x[k]; // 공유 소스바: 서버 가게 id, 기준 버전 id, 그때 내용, 날짜, 올린 사람
  return o}
function cleanSauce(s){if(!isObj(s)||!Array.isArray(s.items))return null;
  const o={...s};for(const k of["shared","from","author"])if(typeof o[k]!=="string"||!o[k])delete o[k];
  return{...o,id:String(s.id||"my-"+uid()),custom:true,name:String(s.name||"이름 없는 소스"),taste:Array.isArray(s.taste)?s.taste:[],hot:+s.hot||0,
    items:s.items.filter(Array.isArray).map(i=>[String(i[0]??""),String(i[1]??"")]).filter(i=>i[0])}}
/* 예전 모양의 데이터를 지금 모양으로.
   schema 1(v1.0): 가게에 zones 없음 → cleanStore가 빈 배열로 채움
   schema 2(v1.2): extra(내가 추가한 소스), rename(바꾼 소스 이름) 없음 → clean이 빈 값으로 채움
   schema 3(v1.3): fav(즐겨찾기한 레시피 id) 없음 → clean이 빈 배열로 채움
   schema 4(v1.3.9): alias(소스의 다른 이름) 없음 → clean이 빈 값으로 채움
   schema 5(v1.4): nick(공유할 때 보일 이름) 없음, 내 소스에 shared(올린 id)·from(가져온 id)·author 없음 → 빈 값
   schema 6(v1.5): shareDef(남 레시피에 올린 기본 레시피 {레시피 id: 올린 id}) 없음 → 빈 값
   schema 7(v1.6): hide(목록에서 뺀 공유 가게 id) 없음, 가게에 sid·ver·base·at·by 없음 → 빈 값(다음 동기화 때 올라감) */
function migrate(d){if(!isObj(d))return{};const v=+d.schema||1;if(v>APP.schema)throw new Error("newer");return d}
function clean(d){d=migrate(d);return{schema:APP.schema,custom:Array.isArray(d.custom)?d.custom.map(cleanSauce).filter(Boolean):[],stores:Array.isArray(d.stores)?d.stores.map(cleanStore).filter(Boolean):[],cur:d.cur??null,
  extra:Array.isArray(d.extra)?[...new Map(d.extra.filter(v=>typeof v==="string"&&norm(v)).map(v=>[norm(v),v.slice(0,30)])).values()]:[],
  rename:isObj(d.rename)?Object.fromEntries(Object.entries(d.rename).filter(([k,v])=>typeof v==="string"&&norm(v)).map(([k,v])=>[norm(k),v.slice(0,30)])):{},
  fav:Array.isArray(d.fav)?[...new Set(d.fav.filter(v=>typeof v==="string"&&v).map(v=>v.slice(0,60)))]:[],
  alias:cleanAlias(d.alias),nick:typeof d.nick==="string"?d.nick.trim().slice(0,20):"",
  hide:Array.isArray(d.hide)?[...new Set(d.hide.filter(v=>typeof v==="string"&&v))]:[],
  shareDef:isObj(d.shareDef)?Object.fromEntries(Object.entries(d.shareDef).filter(([k,v])=>typeof v==="string"&&v).map(([k,v])=>[String(k),v.slice(0,60)])):{}}}
/* alias: {소스 키(공백 뺀 이름): ["다른 이름", ...]}. 다른 이름 하나는 한 소스에만 붙는다 */
function cleanAlias(a){const out={},seen=new Set();if(!isObj(a))return out;
  for(const[k0,v]of Object.entries(a)){const k=norm(k0);if(!k||!Array.isArray(v))continue;
    const l=v.filter(x=>typeof x==="string").map(x=>x.trim().slice(0,30)).filter(x=>{const n=norm(x);if(!n||n===k||seen.has(n))return false;seen.add(n);return true});
    if(l.length)out[k]=l}
  for(const k of Object.keys(out))if(seen.has(k))delete out[k];return out}
let readOnly=false; // 더 새 버전 앱이 저장한 데이터면 덮어쓰지 않음
try{const s=localStorage.getItem(KEY);if(s)data=clean(JSON.parse(s))}catch(e){if(e.message==="newer")readOnly=true}
// 저장 공간이 부족할 때 브라우저가 이 앱 데이터를 먼저 지우지 않도록 '계속 보관'을 요청(지원하는 브라우저만)
try{navigator.storage?.persist?.().catch(()=>{})}catch(e){}
function say(t){toast.textContent=t;toast.classList.add("on");clearTimeout(say.t);say.t=setTimeout(()=>toast.classList.remove("on"),1800)}
function save(){if(readOnly)return say("더 새 버전에서 만든 데이터라 저장하지 않았어요. 앱을 업데이트해 주세요");try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){say("저장 공간에 쓸 수 없어요")}}
const store=()=>data.stores.find(s=>s.id===data.cur)||data.stores[0]||null;
const hot=n=>n?"맵기 "+"●".repeat(n)+"○".repeat(3-n):"";
/* 남 레시피에 올린 id. 내 소스는 소스 안(shared)에, 기본 레시피는 data.shareDef에 둔다 */
const sharedId=s=>s.custom?s.shared:data.shareDef[s.id];
const setShared=(s,id)=>{if(s.custom){if(id)s.shared=id;else delete s.shared}else if(id)data.shareDef[s.id]=id;else delete data.shareDef[s.id]};
const tags=s=>(s.taste||[]).map(t=>`<span class="tag">${esc(t)}</span>`).join("")+(s.custom?(s.from?.startsWith("def:")?'<span class="tag">기본 레시피</span>':s.from?`<span class="tag">${esc(s.author||"남")} 님 레시피</span>`:'<span class="tag">직접 만듦</span>')+(s.shared?'<span class="tag">공유 중</span>':""):"");

/* 소스바 자리: 줄은 위에서부터, 소스통은 왼쪽부터. 빈 문자열은 간격용 빈 자리 */
const spot=(z,r,i)=>`${z.name} · ${r+1}줄 ${i+1}번째`;
const widest=z=>Math.max(1,...z.rows.map(r=>r.length));
function spots(st,name){const k=ak(name),out=[];
  st.zones.forEach(z=>z.rows.forEach((row,r)=>row.forEach((v,c)=>{if(v&&ak(v)===k)out.push(spot(z,r,c))})));return out}
function filled(st){return st.zones.reduce((n,z)=>n+z.rows.flat().filter(Boolean).length,0)}
function ingredients(){const m=new Map();
  all().forEach(s=>s.items.forEach(i=>{const k=norm(i[0]);if(k&&!m.has(k))m.set(k,i[0])}));
  data.extra.forEach(v=>{const k=norm(v);if(k&&!m.has(k))m.set(k,v)});
  data.stores.forEach(st=>st.zones.forEach(z=>z.rows.flat().forEach(v=>{const k=norm(v);if(k&&!m.has(k))m.set(k,v)})));
  Object.values(data.alias).flat().forEach(v=>{const k=norm(v);if(k&&!m.has(k))m.set(k,v)});
  return[...m.values()].sort((a,b)=>a.localeCompare(b,"ko"))}
const addExtra=v=>{if(v&&!data.extra.some(x=>norm(x)===norm(v)))data.extra.push(v.slice(0,30))};

function head(o){
  top.className="top"+(o.back?" sub":"");
  top.innerHTML=o.back?`<a class="back" href="${o.back[1]}">‹ ${esc(o.back[0])}</a><h1>${esc(o.title)}</h1>`
    :`<div><h1>${esc(o.title)}</h1><p>${esc(o.sub)}</p></div>${POT}`;
  document.title=o.back?`${o.title} · 소스노트`:"소스노트";
}

/* 아이폰 Safari 안에서 열었을 때만 뜨는 안내. 홈 화면 앱으로 열면 Safari 메뉴가 없어 탭이 바닥에 붙고 오프라인으로 열린다 */
const HINT_KEY="sauce-note-hint-closed";
function hintHTML(){
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent),app=navigator.standalone||matchMedia("(display-mode: standalone)").matches;
  let closed=false;try{closed=localStorage.getItem(HINT_KEY)==="1"}catch(e){}
  if(!ios||app||closed)return"";
  return`<div class="hint" id="hint"><div><b>홈 화면 앱으로 열어 주세요</b><br>지금은 Safari 안이라 아래 메뉴가 Safari 메뉴 위에 떠 있어요. <b>공유 → 홈 화면에 추가</b> 후 그 아이콘으로 열면 탭이 화면 바닥에 붙고, 인터넷 없이도 열려요.</div><button class="btn sm" data-hintx aria-label="안내 닫기">닫기</button></div>`;
}

/* ── 레시피 탭 ── */
function home(){
  head({title:"내 레시피",sub:"훠궈집 소스바에서 꺼내 보는 내 소스 레시피"});
  const fav=new Set(data.fav);
  if(!data.custom.length){app.innerHTML=`${hintHTML()}<p class="empty">내 레시피가 비어 있어요.<br><b>남 레시피</b>에서 마음에 드는 레시피를 골라 <b>+ 내 레시피에 추가</b>하거나,<br>아래 <b>+ 내 소스 추가</b>로 직접 만들어 보세요.<br><a class="btn pri" href="#others" style="margin-top:12px">남 레시피 보러 가기</a></p>`;return}
  const list=data.custom.filter(s=>(filter==="전체"||(filter==="즐겨찾기"?fav.has(s.id):s.taste.includes(filter)))&&(!q||(s.name+s.items.map(i=>[i[0],...aliasesOf(ak(i[0]))].join(" ")).join(" ")).includes(q))).sort((x,y)=>fav.has(y.id)-fav.has(x.id)||x.name.localeCompare(y.name,"ko"));
  app.innerHTML=`${hintHTML()}<input id="q" type="search" placeholder="소스 이름이나 재료로 찾기 (예: 고수)" value="${esc(q)}" aria-label="검색">
  <div class="chips">${FILTERS.map(t=>`<button class="chip" data-f="${t}" aria-pressed="${t===filter}">${t}</button>`).join("")}</div>
  <div class="list">${list.map(s=>`<div class="fc"><button class="star" data-fav="${esc(s.id)}" aria-pressed="${fav.has(s.id)}" aria-label="${esc(s.name)} 즐겨찾기">${fav.has(s.id)?"★":"☆"}</button><a class="card" href="#s-${enc(s.id)}"><div class="row"><b>${esc(s.name)}</b><span class="hot">${hot(s.hot)}</span></div>
   <div class="d">${esc(s.desc||s.items.map(i=>i[0]).join(", "))}</div><div class="row" style="margin-top:6px">${tags(s)}</div></a></div>`).join("")||(filter==="즐겨찾기"&&!q?'<p class="empty">아직 즐겨찾기한 소스가 없어요.<br>소스 이름 왼쪽 ☆을 눌러 보세요.</p>':'<p class="empty">찾는 소스가 없어요.</p>')}</div>
  <p class="small" style="margin-top:18px">양은 매장 소스 스푼 기준이니 맛보며 조절하세요. 내 레시피는 이 폰에 저장돼서 인터넷 없이도 볼 수 있어요.</p>`;
  const qi=$("q");qi.oninput=()=>{q=qi.value.trim();const p=qi.selectionStart;home();const n=$("q");n.focus();n.setSelectionRange(p,p)};
}

function mapOf(st,s,ck){
  const idx=new Map();s.items.forEach((it,i)=>{const k=ak(it[0]);if(!idx.has(k))idx.set(k,i)});
  return st.zones.map(z=>`<div class="zone"><div class="zn">${esc(z.name)}</div><div class="bar"><div class="rows" style="--c:${widest(z)}">${z.rows.map(row=>`<div class="line">${row.map(v=>{
    if(!v)return`<div class="dot gap"></div>`;
    const i=idx.get(ak(v));
    if(i===undefined)return`<div class="dot"><span>${esc(v)}</span></div>`;
    return`<div class="dot hit${ck[i]?" done":""}" data-i="${i}"><i>${esc(s.items[i][1])}</i><span>${esc(v)}</span></div>`}).join("")}</div>`).join("")}</div></div></div>`).join("");
}

function detail(id){
  const s=data.custom.find(x=>x.id===id);if(!s){location.hash="";return}
  // 가져온 레시피의 원본이 서버에서 없어졌으면(올린 사람이 내렸거나 지움) 원래 이름으로 다시 올릴 수 있게 한다
  const c=othersCache(),lost=cloudOn()&&s.from&&!s.from.startsWith("def:")&&!s.shared&&c.at>0&&c.list.length<500&&!c.list.some(r=>r.id===s.from);
  const share=!cloudOn()||(s.from&&!lost&&!s.shared)?"":s.shared?`<button class="btn" data-unshare="${esc(s.id)}">남 레시피에서 내리기</button>`:lost?`<button class="btn pri" data-reshare="${esc(s.id)}">남 레시피에 다시 올리기</button>`:`<button class="btn pri" data-share="${esc(s.id)}">남 레시피에 공유하기</button>`;
  const foot=`<div class="nav" style="margin-top:18px">${share}<button class="btn warn" data-del="${esc(s.id)}">내 레시피에서 삭제</button></div>`
      +(s.shared?'<p class="small" style="margin:8px 0 0">남 레시피에 공유 중이에요. 내 레시피에서 삭제해도 남 레시피에는 그대로 남아요.</p>':"")
      +(lost?`<p class="small" style="margin:8px 0 0">원래 올라온 레시피가 남 레시피에서 없어졌어요. <b>남 레시피에 다시 올리기</b>를 누르면 ${esc(s.author||"원래 올린 사람")} 님 이름으로 다시 올라가요.</p>`:"")
      +(s.from?.startsWith("def:")?'<p class="small" style="margin:8px 0 0">남 레시피의 소스노트 기본 레시피를 가져왔어요.</p>':s.from?`<p class="small" style="margin:8px 0 0">${esc(s.author||"다른 사람")} 님이 남 레시피에 올린 레시피를 가져왔어요.</p>`:"");
  detailView(s,id,["내 레시피","#"],foot);
}
/* 소스 상세 화면(내 레시피·남 레시피 같이 씀). key: 체크 상태를 기억할 이름, foot: 아래 버튼 */
function detailView(s,id,back,foot){
  head({back,title:s.name});
  const ck=checks[id]||(checks[id]={});
  app.innerHTML=`<div class="row">${tags(s)}<span class="hot">${hot(s.hot)}</span></div>
  ${s.desc?`<p style="margin:8px 0 0;color:var(--mut)">${esc(s.desc)}</p>`:""}
  <div class="sec"><h3>레시피 · 담으면서 체크</h3>${s.items.map((it,i)=>`<label class="ing${ck[i]?" done":""}"><input type="checkbox" data-ck="${i}"${ck[i]?" checked":""}><span class="n">${esc(it[0])}</span><span class="a">${esc(it[1])}</span></label>`).join("")}
  ${s.tip?`<div class="tip">${esc(s.tip)}</div>`:""}${s.src?`<p class="small" style="margin:8px 0 0">출처: ${esc(s.src)}</p>`:""}</div>
  <div class="sec"><h3>가게별 소스 위치</h3>${data.stores.length>1?`<input id="sq" type="search" placeholder="가게 이름으로 찾기" value="${esc(sq)}" autocomplete="off" aria-label="가게 찾기" style="margin:2px 0 10px">`:""}<div id="where">${whereHTML(s,ck)}</div></div>
  ${foot}`;
  app.dataset.sid=id;redraw=()=>detailView(s,id,back,foot);
  const si=$("sq");if(si)si.oninput=()=>{sq=si.value.trim();$("where").innerHTML=whereHTML(s,ck)};
}
/* 소스 상세 아래 가게 소스바. 가게 검색어(sq)에 맞는 가게만 칩으로 보이고, 고른 가게가 검색에서 빠지면 첫 번째 가게를 보여 준다 */
function whereHTML(s,ck){
  const k=norm(sq).toLowerCase(),shown=data.stores.filter(x=>!k||norm(x.name).toLowerCase().includes(k));
  let st=store();if(st&&!shown.includes(st))st=shown[0]||null;
  let where;
  if(!data.stores.length)where=`<p class="empty" style="padding:12px 0">아직 등록한 가게가 없어요.<br><a class="btn pri" href="#stores" style="margin-top:10px">가게 추가하기</a></p>`;
  else if(!st)where=`<p class="empty" style="padding:12px 0">“${esc(sq)}”(이)라는 가게가 없어요.</p>`;
  else{
    const chips=data.stores.length>1?`<div class="chips" style="margin-bottom:4px">${shown.map(x=>`<button class="chip" data-st="${esc(x.id)}" aria-pressed="${x.id===st.id}">${esc(x.name)}</button>`).join("")}</div>`:`<p style="margin:0;font-weight:700">${esc(st.name)}</p>`;
    if(!st.zones.length)where=chips+`<p class="empty" style="padding:12px 0">이 가게 소스바를 아직 그리지 않았어요.<br><a class="btn pri" href="#st-${enc(st.id)}" style="margin-top:10px">소스바 그리기</a></p>`;
    else{
      const miss=s.items.map((it,i)=>spots(st,it[0]).length?"":esc(it[0])).filter(Boolean);
      where=chips+mapOf(st,s,ck)+(miss.length?`<p class="small" style="margin:10px 0 0">이 가게 소스바에 없는 재료: ${miss.join(", ")}</p>`:"")
      +`<a class="btn sm" href="#st-${enc(st.id)}" style="margin-top:12px">이 가게 소스바 고치기</a>`;
    }
  }
  return where}

const AMTS=["살짝","조금","반 스푼","1스푼","1.5스푼","2스푼","3스푼","취향껏","많이"];
let draft=[]; // 내 소스 추가 화면에서 고른 재료 [[이름, 양]]
function newSauce(){
  head({back:["내 레시피","#"],title:"내 소스 추가"});
  draft=[];
  app.innerHTML=`<form id="ns"><label for="nn" style="margin-top:0">소스 이름</label><input id="nn" required placeholder="예: 나만의 마늘폭탄">
  <label for="nd">한 줄 설명</label><input id="nd" placeholder="예: 소고기에 찍어 먹기">
  <label>맛</label><div class="chips" id="nt">${TASTES.slice(1,5).map(t=>`<button type="button" class="chip" data-t="${t}" aria-pressed="false">${t}</button>`).join("")}</div>
  <label for="nh">맵기</label><select id="nh"><option value="0">안 매움</option><option value="1">약간</option><option value="2">보통</option><option value="3">아주 매움</option></select>
  <label>재료</label><div class="sec" style="margin-top:0;padding:6px 12px 12px"><div id="nir"></div><button type="button" class="btn" id="niadd" style="width:100%;margin-top:8px">+ 재료 추가 (소스 목록에서 고르기)</button></div>
  <datalist id="amts">${AMTS.map(x=>`<option value="${x}"></option>`).join("")}</datalist>
  <label for="np">팁 (선택)</label><input id="np" placeholder="예: 육수 반 국자로 풀기">
  <button class="btn pri" style="margin-top:16px;width:100%">저장</button></form>`;
  const rows=()=>{$("nir").innerHTML=draft.map(([n,a],i)=>`<div class="irow"><button type="button" class="ipick" data-ipick="${i}" aria-label="${esc(n)} 바꾸기">${esc(n)}</button><input data-iamt="${i}" list="amts" value="${esc(a)}" placeholder="양 (1스푼)" maxlength="20" aria-label="${esc(n)} 양"><button type="button" class="btn sm" data-idel="${i}" aria-label="${esc(n)} 빼기">빼기</button></div>`).join("")
    ||'<p class="small" style="margin:6px 0 0">아래 버튼을 누르면 소스 목록에서 재료를 골라 넣을 수 있어요.</p>'};
  rows();
  const mark=()=>new Map(draft.map(([n])=>[ak(n),"이 소스에 넣음"]));
  $("nt").onclick=e=>{const b=e.target.closest("[data-t]");if(b)b.setAttribute("aria-pressed",b.getAttribute("aria-pressed")!=="true")};
  $("ns").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.id==="niadd")return pickSauce({title:"재료 추가",notes:mark(),onPick:v=>{if(!v)return;
      if(draft.some(([n])=>ak(n)===ak(v)))return say("이미 넣은 재료예요");
      draft.push([v,""]);rows();app.querySelector(`[data-iamt="${draft.length-1}"]`)?.focus()}});
    if(b.dataset.ipick!==undefined){const i=+b.dataset.ipick;return pickSauce({title:"재료 바꾸기",cur:draft[i][0],notes:mark(),onPick:v=>{
      if(!v)return;if(draft.some(([n],j)=>j!==i&&ak(n)===ak(v)))return say("이미 넣은 재료예요");draft[i][0]=v;rows()}})}
    if(b.dataset.idel!==undefined){draft.splice(+b.dataset.idel,1);rows()}
  });
  $("ns").addEventListener("input",e=>{const i=e.target.dataset.iamt;if(i!==undefined)draft[+i][1]=e.target.value});
  $("ns").onsubmit=e=>{e.preventDefault();
    if(!draft.length){say("재료를 한 개 이상 넣어 주세요");return}
    const items=draft.map(([n,a])=>[n.slice(0,30),(a.trim()||"적당히").slice(0,20)]);
    const s={id:"my-"+uid(),custom:true,name:$("nn").value.trim().slice(0,30),desc:$("nd").value.trim().slice(0,60),
      taste:[...document.querySelectorAll("#nt [aria-pressed=true]")].map(b=>b.dataset.t),hot:+$("nh").value,items,tip:$("np").value.trim().slice(0,120)};
    data.custom.push(s);save();say("소스를 저장했어요");location.hash="s-"+encodeURIComponent(s.id)};
}

/* ── 가게별 소스바 탭 ── */
function stores(){syncStores(false);
  head({title:"가게별 소스바",sub:"자주 가는 지점의 소스바 배치를 그려 두세요"});
  const cur=store();
  app.innerHTML=`${hintHTML()}<div class="list">${data.stores.map(x=>`<a class="card" href="#st-${enc(x.id)}"><div class="row"><b>${esc(x.name)}</b>${cur&&x.id===cur.id&&data.stores.length>1?'<span class="tag">레시피에 표시 중</span>':""}<span class="go">›</span></div>
   <div class="d">${x.zones.length?`구역 ${x.zones.length}개 · 재료 ${filled(x)}개 배치`:"아직 소스바를 그리지 않았어요"}</div>${cloudOn()?`<div class="small" style="margin-top:2px">${dirty(x)?"공유 대기 중 (인터넷이 연결되면 올라가요)":x.at?`최신 ${verTime(x.at)}${x.by?" · "+esc(x.by):""}`:""}</div>`:""}</a>`).join("")||'<p class="empty">등록된 가게가 없어요.<br>아래 <b>+ 가게 추가</b>를 눌러 보세요.</p>'}</div>
  ${cloudOn()?`<div class="sec"><h3>소스바 공유</h3><p class="small" style="margin-top:0">가게 소스바는 모두와 공유돼요. 누군가 고치면 최신 버전이 보이고, 가게 화면 아래 <b>버전 기록</b>에서 날짜별로 예전 버전을 볼 수 있어요.</p>
  <div class="row"><span>내 이름: <b>${esc(data.nick||"이름 없음")}</b></span><button class="btn sm" data-nick>바꾸기</button>${data.hide.length?`<button class="btn sm" data-unhide style="margin-inline-start:auto">뺀 가게 ${data.hide.length}곳 다시 보기</button>`:""}</div></div>`:""}
  <div class="sec"><h3>백업</h3><p class="small" style="margin-top:0">폰을 바꾸거나 앱을 지우기 전에 백업 파일을 저장해 두세요. 내 소스와 가게 소스바가 모두 들어 있어요.</p>
  <div class="row"><button class="btn" id="exp">백업 파일 저장</button><label class="btn" style="margin:0">백업 불러오기<input type="file" id="imp" accept=".json,application/json" hidden></label></div></div>
  <p class="small" style="text-align:center;margin-top:18px">${APP.name} <b>v${APP.version}</b> · <button class="linkbtn" data-upd>업데이트 확인</button><br>내 레시피는 이 기기에만 저장돼요. 남 레시피에 공유한 레시피와 가게 소스바는 온라인에도 올라가요.</p>`;
  $("exp").onclick=()=>{const b=new Blob([JSON.stringify({app:APP.id,appVersion:APP.version,savedAt:new Date().toISOString(),...data},null,1)],{type:"application/json"});const a=document.createElement("a");
    a.href=URL.createObjectURL(b);a.download="sauce-note-backup.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
  $("imp").onchange=async e=>{const f=e.target.files[0];if(!f)return;
    let d;try{d=JSON.parse(await f.text())}catch(err){return say("백업 파일을 읽을 수 없어요")}
    if(!isObj(d)||(d.app&&d.app!==APP.id)||!("stores" in d||"custom" in d))return say("소스노트 백업 파일이 아니에요");
    try{data=clean(d)}catch(err){return say("더 새 버전 앱에서 만든 백업이에요. 앱을 업데이트해 주세요")}
    readOnly=false;save();say("백업을 불러왔어요");stores()};

}

function storeEdit(id){
  const st=data.stores.find(x=>x.id===id);if(!st){location.hash="stores";return}
  head({back:["가게 목록","#stores"],title:st.name});
  if(sel&&st.zones[sel.zi]?.rows[sel.r]?.[sel.i]===undefined)sel=null;
  const placed=new Set(st.zones.flatMap(z=>z.rows.flat()).filter(Boolean).map(ak));
  const need=[...new Map(all().flatMap(s=>s.items.map(i=>[ak(i[0]),i[0]]))).entries()].filter(([k])=>!placed.has(k)).map(([,n])=>n);
  const isCur=store()?.id===st.id;
  const isSel=(zi,r,i)=>sel&&sel.zi===zi&&sel.r===r&&sel.i===i;
  app.innerHTML=`<p class="small" style="margin-top:0">실제 소스바를 앞에서 본 모습대로 그려 주세요. 줄 끝의 <b>+</b>로 소스통을 추가하고, 소스통을 누르면 옮기거나 바꿀 수 있어요. 간격이 필요하면 빈 자리를 넣으세요.</p>
  ${st.zones.map((z,zi)=>`<div class="sec">
    <div class="zhead"><input data-zn="${zi}" value="${esc(z.name)}" aria-label="구역 이름 (예: 입구 쪽 소스대)">${zi?`<button class="btn sm" data-op="up" data-z="${zi}" aria-label="구역을 위로 옮기기">↑</button>`:""}<button class="btn sm warn" data-op="del-zone" data-z="${zi}">삭제</button></div>
    <div class="bar wide" style="margin-top:10px"><div class="rows ed" style="--c:${widest(z)+1.4}">${z.rows.map((row,r)=>`<div class="eline"><span class="ln">${r+1}</span><div class="line">${row.length?"":`<button class="btn sm" data-op="rm-row" data-z="${zi}" data-r="${r}">빈 줄 삭제</button>`}${row.map((v,i)=>`<button class="dot${v?"":" gap"}${isSel(zi,r,i)?" sel":""}" data-dot="${zi},${r},${i}" aria-label="${esc(spot(z,r,i))}: ${v?esc(v):"빈 자리"}"><span>${v?esc(v):"빈 자리"}</span></button>`).join("")}</div><button class="add" data-add="${zi},${r}" aria-label="${r+1}줄에 소스통 추가">+</button></div>`).join("")}</div></div>
    <div class="ctl"><button class="btn sm" data-op="add-row" data-z="${zi}">+ 줄 추가</button><span class="small">소스통은 줄마다 가운데 정렬돼요</span></div>
  </div>`).join("")}
  <button class="btn" data-op="add-zone" style="width:100%;margin-top:14px">+ 구역 추가 (다른 소스대·벽쪽 선반 등)</button>
  ${need.length?`<div class="sec"><h3>레시피 재료 중 아직 자리가 없는 것 (${need.length})</h3><div class="chips" style="margin-top:4px">${need.map(n=>`<span class="tag">${esc(n)}</span>`).join("")}</div></div>`:`<p class="small" style="text-align:center;margin-top:14px">레시피에 나오는 재료를 모두 배치했어요.</p>`}
  <div class="sec"><h3>가게 설정</h3><label for="stname" style="margin-top:0">가게 이름</label><input id="stname" value="${esc(st.name)}">
  <div class="row" style="margin-top:12px">${isCur?'<span class="small">레시피 화면에서 이 가게를 보여 주고 있어요.</span>':'<button class="btn sm" data-op="def">레시피에서 이 가게 보기</button>'}<button class="btn sm warn" data-op="del-store" style="margin-inline-start:auto">내 목록에서 빼기</button></div></div>
  ${cloudOn()?`<div class="sec" id="vers"><h3>버전 기록</h3>${versHTML(st)}</div>`:""}
  ${toolOf(st)}`;
  document.body.classList.toggle("tooling",!!sel);
  app.dataset.stid=id;
}

/* 소스통을 고르면 아래에 뜨는 도구: 좌우·위아래로 옮기기, 재료 바꾸기, 삭제 */
function toolOf(st){if(!sel)return"";
  const z=st.zones[sel.zi],row=z.rows[sel.r],v=row[sel.i],dis=c=>c?"":" disabled";
  return`<div class="tool" role="toolbar" aria-label="소스통 옮기기"><div class="tt"><b>${esc(v||"빈 자리")}<small>${esc(spot(z,sel.r,sel.i))}</small></b><button data-mv="del">삭제</button><button class="ok" data-mv="done">완료</button></div>
  <div class="tb"><button class="arr" data-mv="left" aria-label="왼쪽으로"${dis(sel.i>0)}>←</button><button class="arr" data-mv="right" aria-label="오른쪽으로"${dis(sel.i<row.length-1)}>→</button><button class="arr" data-mv="up" aria-label="윗줄로"${dis(sel.r>0)}>↑</button><button class="arr" data-mv="down" aria-label="아랫줄로"${dis(sel.r<z.rows.length-1)}>↓</button>
  <button data-mv="pick" style="margin-inline-start:auto">재료 바꾸기</button></div></div>`}

function move(st,mv){if(!sel)return;
  const z=st.zones[sel.zi],row=z.rows[sel.r],{r,i}=sel;
  if(mv==="done"){sel=null;return storeEdit(st.id)}
  if(mv==="pick")return openPicker(st,sel.zi,r,i);
  if(mv==="del"){row.splice(i,1);sel=null;save();return storeEdit(st.id)}
  if(mv==="left"&&i>0){[row[i-1],row[i]]=[row[i],row[i-1]];sel.i--}
  else if(mv==="right"&&i<row.length-1){[row[i+1],row[i]]=[row[i],row[i+1]];sel.i++}
  else if(mv==="up"||mv==="down"){const to=r+(mv==="up"?-1:1),dest=z.rows[to];if(!dest)return;
    if(dest.length>=MAXN)return say(`한 줄에 소스통은 ${MAXN}개까지예요`);
    const j=Math.min(i,dest.length);dest.splice(j,0,row.splice(i,1)[0]);sel={zi:sel.zi,r:to,i:j}}
  else return;
  save();storeEdit(st.id);
}

function editOp(st,op,zi,t){const z=st.zones[zi],ok=()=>{save();storeEdit(st.id)};
  const sure=msg=>{if(t.dataset.sure)return true;t.dataset.sure=1;t.textContent=msg;return false};
  sel=null;
  switch(op){
  case"add-zone":st.zones.push({id:uid(),name:"소스대 "+(st.zones.length+1),rows:[[],[]]});ok();say("구역을 추가했어요");return;
  case"up":if(zi>0){[st.zones[zi-1],st.zones[zi]]=[st.zones[zi],st.zones[zi-1]];ok()}return;
  case"add-row":if(z.rows.length>=MAXR)return say(`줄은 ${MAXR}개까지 만들 수 있어요`);z.rows.push([]);return ok();
  case"rm-row":{const r=+t.dataset.r;if(z.rows.length<=1)return say("줄이 하나는 있어야 해요");if(z.rows[r]?.length)return;z.rows.splice(r,1);return ok()}
  case"del-zone":if(z.rows.flat().length&&!sure("정말 삭제"))return;st.zones.splice(zi,1);ok();say("구역을 삭제했어요");return;
  case"def":data.cur=st.id;ok();say("레시피 화면에서 이 가게를 보여 줘요");return;
  case"vers":return loadVers(st);
  case"del-store":if(!sure("한 번 더 누르면 빼기"))return;if(st.sid&&!data.hide.includes(st.sid))data.hide.push(st.sid);data.stores=data.stores.filter(x=>x!==st);if(data.cur===st.id)data.cur=null;save();say(st.sid?"내 목록에서 뺐어요. 다른 사람에게는 그대로 보여요":"가게를 삭제했어요");location.hash="stores";return;
  }}

/* 소스 목록에서 하나 고르는 창 (소스바 소스통, 내 소스 추가에서 같이 씀)
   o: {title, cur(지금 이름), notes(Map 이름키→작은 설명), gap(빈 자리 버튼), onPick(이름), onClose(골랐는지)} */
function pickSauce(o){let picked=false;const notes=o.notes||new Map();
  dlg.innerHTML=`<div class="sheet"><div class="sheet-h"><b>${esc(o.title)}</b><button class="btn sm" data-x>닫기</button></div>
  <input id="pq" type="search" placeholder="소스 찾기 · 없으면 새 이름 입력" autocomplete="off" aria-label="소스 찾기">
  <div class="plist" id="pl"></div>${o.gap?`<button class="btn" data-gap>빈 자리로 두기 (간격용)</button>`:""}</div>`;
  const pq=$("pq"),pl=$("pl");
  const draw=()=>{const v=pq.value.trim(),names=ingredients(),k=norm(v),am=aliasMap(),canon=new Map(names.map(n=>[norm(n),n]));
    const note=n=>notes.get(ak(n))??(am.has(norm(n))?`${canon.get(am.get(norm(n)))||""}의 다른 이름`:"");
    const f=names.filter(n=>!k||norm(n).includes(k)).sort((a,b)=>notes.has(ak(a))-notes.has(ak(b)));
    pl.innerHTML=(v&&!names.some(n=>norm(n)===k)?`<button class="pi new" data-pick="${esc(v)}">“${esc(v)}” 새 소스로 추가해서 넣기</button>`:"")
      +f.map(n=>`<button class="pi${o.cur&&norm(n)===norm(o.cur)?" on":""}" data-pick="${esc(n)}"><span>${esc(n)}</span>${note(n)?`<span class="small">${esc(note(n))}</span>`:""}</button>`).join("")};
  pq.oninput=draw;draw();
  const put=v=>{picked=true;v=v.slice(0,30);if(v&&!ingredients().some(n=>norm(n)===norm(v))){addExtra(v);save()}dlg.close();o.onPick(v)};
  dlg.onclose=()=>{dlg.onclose=null;o.onClose&&o.onClose(picked)};
  dlg.onclick=e=>{if(e.target===dlg)return dlg.close();const b=e.target.closest("button");if(!b)return;
    if(b.dataset.x!==undefined)dlg.close();else if(b.dataset.gap!==undefined)put("");else if(b.dataset.pick!==undefined)put(b.dataset.pick)};
  dlg.showModal();
}
/* 소스통에 들어갈 소스 고르기. fresh=방금 + 로 만든 소스통(고르지 않고 닫으면 없앰) */
function openPicker(st,zi,r,i,fresh){
  const z=st.zones[zi],row=z.rows[r],here=new Map();
  st.zones.forEach(zz=>zz.rows.forEach((rw,rr)=>rw.forEach((v,ii)=>{if(v&&!(zz===z&&rr===r&&ii===i)){const k=ak(v);here.set(k,(here.has(k)?here.get(k)+", ":"")+spot(zz,rr,ii))}})));
  pickSauce({title:spot(z,r,i),cur:row[i],notes:here,gap:true,
    onPick:v=>{row[i]=v;sel={zi,r,i};save();storeEdit(st.id);say(v?`${spot(z,r,i)}: ${v}`:"빈 자리를 넣었어요")},
    onClose:p=>{if(fresh&&!p){row.splice(i,1);sel=null;save();storeEdit(st.id)}}});
}

/* ── 소스 설정: 소스바에 놓는 소스(재료) 이름 추가·이름 바꾸기 ── */
function sauceList(){
  const inRec=new Map();all().forEach(s=>new Set(s.items.map(i=>ak(i[0]))).forEach(k=>inRec.set(k,(inRec.get(k)||0)+1)));
  const places=new Map();data.stores.forEach(st=>st.zones.forEach(z=>z.rows.flat().forEach(v=>{if(v){const k=ak(v);places.set(k,(places.get(k)||0)+1)}})));
  const am=aliasMap();
  return ingredients().filter(n=>!am.has(norm(n))).map(n=>{const k=norm(n);return{name:n,key:k,rec:inRec.get(k)||0,at:places.get(k)||0,alias:data.alias[k]||[]}});
}
function sauces(){
  head({back:["가게 목록","#stores"],title:"소스 설정"});
  const list=sauceList(),mine=list.filter(x=>!x.rec),rec=list.filter(x=>x.rec);
  const row=x=>editing===x.key
    ?`<div class="srow"><input id="ren" data-old="${esc(x.name)}" value="${esc(x.name)}" maxlength="30" aria-label="${esc(x.name)} 새 이름"><button class="btn sm pri" data-rensave="${esc(x.name)}">저장</button><button class="btn sm" data-rencancel>취소</button></div>`
    :`<div class="srow"><div class="sn"><b>${esc(x.name)}</b><span class="small">${[x.rec?`레시피 ${x.rec}개`:"",x.at?`소스바 ${x.at}곳`:"소스바에 없음"].filter(Boolean).join(" · ")}</span>
      ${x.alias.length?`<span class="als">${x.alias.map(a=>`<span class="al">${esc(a)}<button data-unal="${esc(a)}" data-of="${esc(x.name)}" aria-label="다른 이름 ${esc(a)} 빼기">×</button></span>`).join("")}</span>`:""}</div>
      <span class="sb"><button class="btn sm" data-ren="${esc(x.name)}">이름 바꾸기</button><button class="btn sm" data-al="${esc(x.name)}">+ 다른 이름</button>${x.rec?"":`<button class="btn sm warn" data-rmsc="${esc(x.name)}">삭제</button>`}</span></div>`;
  app.innerHTML=`<p class="small" style="margin-top:0">소스바의 소스통에 넣을 소스 목록이에요. 여기서 추가한 소스는 소스통을 고를 때 목록에 나와요. 이름을 바꾸면 레시피와 모든 가게 소스바에서 함께 바뀌어요. 가게마다 같은 소스를 다르게 부르면 <b>+ 다른 이름</b>으로 붙여 두세요(예: 다진 고기 = 오향우육). 다른 이름으로 놓은 소스통도 레시피에서 같이 표시돼요.</p>
  <form id="addsc" class="row" style="flex-wrap:nowrap"><input id="scn" placeholder="새 소스 이름 (예: 땅콩소스)" maxlength="30" aria-label="새 소스 이름" style="flex:1"><button class="btn pri" style="flex:none">추가</button></form>
  <div class="sec"><h3>내가 추가한 소스 (${mine.length})</h3>${mine.map(row).join("")||'<p class="small" style="margin:4px 0 6px">아직 없어요. 위에 이름을 적고 추가해 보세요.</p>'}</div>
  <div class="sec"><h3>레시피에 나오는 소스 (${rec.length})</h3>${rec.map(row).join("")}<p class="small" style="margin:8px 0 0">레시피에 쓰이는 소스는 지울 수 없고 이름만 바꿀 수 있어요.</p></div>`;
  $("addsc").onsubmit=e=>{e.preventDefault();const v=$("scn").value.trim().slice(0,30);if(!v)return;
    if(ingredients().some(n=>norm(n)===norm(v)))return say("이미 있는 소스예요");
    addExtra(v);save();sauces();say(`“${v}”를 추가했어요`);$("scn").focus()};
}
function renameSauce(oldN,newN){
  newN=String(newN||"").trim().slice(0,30);const ok=norm(oldN),nk=norm(newN);
  if(!nk)return say("이름을 적어 주세요");
  if(nk!==ok&&ingredients().some(n=>norm(n)===nk))return say("이미 있는 이름이에요");
  DEF.forEach(s=>s.items.forEach(([n])=>{if(norm(nm(n))===ok){if(norm(n)===nk)delete data.rename[norm(n)];else data.rename[norm(n)]=newN}}));
  data.custom.forEach(s=>s.items.forEach(it=>{if(norm(it[0])===ok)it[0]=newN}));
  data.stores.forEach(st=>{st.zones.forEach(z=>z.rows.forEach(r=>r.forEach((v,i)=>{if(v&&norm(v)===ok)r[i]=newN})));
    for(const k of Object.keys(st.loc))if(norm(k)===ok&&k!==newN){st.loc[newN]=st.loc[k];delete st.loc[k]}});
  data.extra=data.extra.map(v=>norm(v)===ok?newN:v);
  if(nk!==ok&&data.alias[ok]){data.alias[nk]=data.alias[ok];delete data.alias[ok]}
  editing=null;save();sauces();say(oldN===newN?"그대로 두었어요":`“${oldN}” → “${newN}”`);
}
function removeSauce(name,t){const k=norm(name);
  const n=data.stores.reduce((c,st)=>c+st.zones.reduce((c2,z)=>c2+z.rows.flat().filter(v=>v&&ak(v)===k).length,0),0);
  if(!t.dataset.sure){t.dataset.sure=1;t.textContent=n?`소스통 ${n}개도 지워져요. 한 번 더`:"한 번 더 누르면 삭제";return}
  data.extra=data.extra.filter(v=>norm(v)!==k);
  data.stores.forEach(st=>st.zones.forEach(z=>z.rows.forEach((r,ri)=>{z.rows[ri]=r.filter(v=>!v||ak(v)!==k)})));
  delete data.alias[k];
  save();sauces();say(`“${name}”를 지웠어요`);
}

/* 다른 이름 붙이기·빼기. 이미 있는 소스 이름을 붙이면 두 소스가 하나로 합쳐진다(그 소스의 다른 이름도 같이 옮김) */
function addAlias(name,a){a=String(a||"").trim().slice(0,30);const k=norm(name),n=norm(a);
  if(!n)return say("이름을 적어 주세요");
  if(ak(a)===k)return say("이미 같은 소스예요");
  const am=aliasMap();if(am.has(n)){const o=sauceList().find(x=>x.key===am.get(n));return say(`이미 “${o?o.name:a}”의 다른 이름이에요`)}
  const l=data.alias[k]||(data.alias[k]=[]);l.push(a);
  if(data.alias[n]){l.push(...data.alias[n]);delete data.alias[n]}
  data.extra=data.extra.filter(v=>norm(v)!==n);
  save();sauces();say(`“${name}” = “${a}”`)}
function removeAlias(name,a){const k=norm(name);data.alias[k]=(data.alias[k]||[]).filter(v=>norm(v)!==norm(a));if(!data.alias[k].length)delete data.alias[k];
  addExtra(a);save();sauces();say(`“${a}”를 따로 떼었어요`)}

/* 탭 첫 화면 아래(탭 바로 위)에 고정되는 버튼 줄. 두 탭이 같은 자리·같은 모양을 쓴다 */
const ACT={
  r:`<a class="btn pri" href="#new">+ 내 소스 추가</a>`,
  o:`<button class="btn pri" data-act="reload">↻ 새로 불러오기</button>`,
  s:`<button class="btn pri" data-act="addstore">+ 가게 추가</button><a class="btn" href="#sauces"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>소스 설정</a>`};
function actions(tab){act.innerHTML=tab?ACT[tab]:"";act.hidden=!tab;document.body.classList.toggle("acting",!!tab)}
act.addEventListener("click",e=>{if(e.target.closest("[data-act=reload]"))return loadOthers(true);if(e.target.closest("[data-act=addstore]"))askName({title:"가게 추가",placeholder:"예: 하이디라오 명동점",ok:"추가",onOk:addStore})});
function addStore(n){
  const same=data.stores.find(x=>norm(x.name).toLowerCase()===norm(n).toLowerCase());if(same){say("이미 있는 가게예요");location.hash="st-"+encodeURIComponent(same.id);return}
  const rem=latest.find(r=>norm(r.name).toLowerCase()===norm(n).toLowerCase());
  if(rem){const st=adopt({id:uid(),loc:{}},rem);data.hide=data.hide.filter(h=>h!==rem.store_id);data.stores.push(st);data.cur=st.id;save();say("다른 사람이 이미 그려 둔 가게라 그 소스바를 불러왔어요");location.hash="st-"+encodeURIComponent(st.id);return}
  const s={id:uid(),name:n.slice(0,40),loc:{},zones:[{id:uid(),name:"소스대 1",rows:[[],[]]}]};
  data.stores.push(s);data.cur=s.id;save();say("가게를 추가했어요");location.hash="st-"+encodeURIComponent(s.id)}
/* 이름 하나 받는 창 */
function askName(o){
  dlg.innerHTML=`<form class="sheet" id="askf"><div class="sheet-h"><b>${esc(o.title)}</b><button type="button" class="btn sm" data-x>닫기</button></div>
  ${o.label?`<p class="small" style="margin:0">${esc(o.label)}</p>`:""}<input id="askv" placeholder="${esc(o.placeholder)}" value="${esc(o.value||"")}" maxlength="${o.max||40}" autocomplete="off" aria-label="${esc(o.title)}"><button class="btn pri">${esc(o.ok)}</button></form>`;
  dlg.onclose=null;dlg.onclick=e=>{if(e.target===dlg||e.target.closest("[data-x]"))dlg.close()};
  $("askf").onsubmit=e=>{e.preventDefault();const v=$("askv").value.trim();if(!v)return say("이름을 적어 주세요");dlg.close();o.onOk(v)};
  dlg.showModal();$("askv").focus();
}

/* ── 남 레시피 탭: Supabase에 모두가 올린 레시피 ──
   - 로그인 화면 없이 '익명 로그인'으로 기기마다 사용자 id를 받는다(sauce-note-cloud). 내가 올린 것만 내릴 수 있다(RLS)
   - 받아 온 목록은 sauce-note-others에 담아 두어 인터넷이 없어도 마지막 목록을 볼 수 있다
   - 이 두 키는 캐시라 백업에 넣지 않는다 */
const CKEY="sauce-note-cloud",OKEY="sauce-note-others";
const cloudOn=()=>!!(CLOUD.url&&CLOUD.key);
let sess=null;try{sess=JSON.parse(localStorage.getItem(CKEY))}catch(e){}
async function api(path,o={}){
  const h={apikey:CLOUD.key,"Content-Type":"application/json",...(o.headers||{})};
  if(o.auth)h.Authorization="Bearer "+await token();else if(CLOUD.key.startsWith("eyJ"))h.Authorization="Bearer "+CLOUD.key;
  const r=await fetch(CLOUD.url.replace(/\/+$/,"")+path,{method:o.method||"GET",headers:h,body:o.body?JSON.stringify(o.body):undefined,cache:"no-store"});
  const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){}
  if(!r.ok){const e=new Error((j&&(j.msg||j.message||j.error_description||j.error))||"HTTP "+r.status);e.status=r.status;throw e}
  return j}
async function token(){
  const now=Date.now()/1000;if(sess?.at&&sess.exp>now+60)return sess.at;
  let j=null;
  if(sess?.rt)try{j=await api("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:{refresh_token:sess.rt}})}catch(e){if(!e.status)throw e}
  if(!j)j=await api("/auth/v1/signup",{method:"POST",body:{}});
  sess={at:j.access_token,rt:j.refresh_token,exp:j.expires_at||now+(j.expires_in||3600),uid:j.user?.id||sess?.uid||""};
  try{localStorage.setItem(CKEY,JSON.stringify(sess))}catch(e){}
  return sess.at}
const cloudErr=e=>!e.status?"인터넷 연결을 확인해 주세요":e.status===401||e.status===403?"권한이 없어요 ("+e.message+")":"서버 오류예요 ("+e.message+")";
const str=(v,n)=>typeof v==="string"?v.slice(0,n):"";
function fromRow(r){if(!isObj(r))return null;
  const items=Array.isArray(r.items)?r.items.filter(i=>Array.isArray(i)&&typeof i[0]==="string"&&i[0].trim()).map(i=>[i[0].slice(0,30),str(i[1],20)]).slice(0,30):[];
  if(!r.id||!items.length)return null;
  return{id:String(r.id),remote:true,owner:str(r.owner,60),author:str(r.author,20),name:str(r.name,30)||"이름 없는 소스",desc:str(r.description,60),
    taste:Array.isArray(r.taste)?r.taste.filter(t=>TASTES.includes(t)).slice(0,4):[],hot:Math.max(0,Math.min(3,+r.hot||0)),items,tip:str(r.tip,120),at:str(r.created_at,40)}}
function othersCache(){try{const c=JSON.parse(localStorage.getItem(OKEY));if(c&&Array.isArray(c.list))return c}catch(e){}return{at:0,list:[]}}
let loading=false;
async function loadOthers(force){
  if(!cloudOn()||loading)return;
  if(!force&&Date.now()-othersCache().at<60000)return;
  loading=true;if(force)say("불러오는 중…");
  try{const rows=await api("/rest/v1/recipes?select=id,owner,author,name,description,taste,hot,items,tip,created_at&order=created_at.desc&limit=500");
    const list=(Array.isArray(rows)?rows:[]).map(fromRow).filter(Boolean);
    // 서버에서 없어진 레시피(올린 사람이 내렸거나 관리자가 지움)는 '공유 중' 표시를 풀어서 다시 공유할 수 있게 한다
    if(Array.isArray(rows)&&rows.length<500){const ids=new Set(list.map(r=>r.id));let fixed=0;
      data.custom.forEach(c=>{if(c.shared&&!ids.has(c.shared)){delete c.shared;fixed++}});
      for(const k of Object.keys(data.shareDef))if(!ids.has(data.shareDef[k])){delete data.shareDef[k];fixed++}
      if(fixed)save()}
    try{localStorage.setItem(OKEY,JSON.stringify({at:Date.now(),list}))}catch(e){}
    if(force)say(`${list.length}개를 불러왔어요`)}
  catch(e){say(cloudErr(e))}
  finally{loading=false;if(location.hash==="#others"){const y=scroller.scrollTop;others();scroller.scrollTop=y}}}
const isMineRemote=r=>(sess?.uid&&r.owner===sess.uid)||data.custom.some(c=>c.shared===r.id)||Object.values(data.shareDef).includes(r.id);
const inMine=r=>data.custom.find(c=>c.from===r.id||c.shared===r.id);
/* 남 레시피 목록 = 올라온 것(최신순) + 소스노트 기본 레시피(가나다순). 기본 레시피는 앱 안에 있어 인터넷 없이도 보인다 */
const olist=()=>[...(cloudOn()?othersCache().list:[]),...defs().sort((a,b)=>a.name.localeCompare(b.name,"ko"))];
const when=t=>{const d=new Date(t);return isNaN(d)?"":`${d.getMonth()+1}월 ${d.getDate()}일`};
const OFILTERS=["전체","기본 레시피","고소","매콤","새콤","담백","내가 올린"];
function others(){
  head({title:"남 레시피",sub:"다른 사람들이 공유한 소스 레시피"});
  const c=othersCache(),k=oq;
  const list=olist().filter(r=>(ofilter==="전체"||(ofilter==="내가 올린"?!r.def&&isMineRemote(r):ofilter==="기본 레시피"?r.def:r.taste.includes(ofilter)))&&(!k||(r.name+r.author+r.items.map(i=>[i[0],...aliasesOf(ak(i[0]))].join(" ")).join(" ")).includes(k)));
  app.innerHTML=`${hintHTML()}<input id="oq" type="search" placeholder="소스 이름·재료·올린 사람으로 찾기" value="${esc(oq)}" aria-label="남 레시피 검색">
  <div class="chips">${OFILTERS.map(t=>`<button class="chip" data-of2="${t}" aria-pressed="${t===ofilter}">${t}</button>`).join("")}</div>
  <div class="list">${list.map(r=>{const have=inMine(r);return`<div class="fc tk">${have?`<a class="take done" href="#s-${enc(have.id)}" aria-label="${esc(r.name)} 내 레시피에서 보기">✓ 추가됨</a>`:`<button class="take" data-take="${esc(r.id)}" aria-label="${esc(r.name)} 내 레시피에 추가">내 레시피로</button>`}<a class="card" href="#o-${enc(r.id)}"><div class="row"><b>${esc(r.name)}</b><span class="hot">${hot(r.hot)}</span></div>
   <div class="d">${esc(r.desc||r.items.map(i=>i[0]).join(", "))}</div>
   <div class="row" style="margin-top:6px">${tags(r)}${isMineRemote(r)?'<span class="tag">내가 올림</span>':""}<span class="by">${r.def?"소스노트 기본 레시피":esc(r.author||"이름 없음")+(r.at?" · "+when(r.at):"")}</span></div></a></div>`}).join("")
    ||`<p class="empty">${ofilter==="내가 올린"&&!k?"아직 올린 레시피가 없어요.<br>내 레시피에서 직접 만든 소스를 열고 <b>남 레시피에 공유하기</b>를 눌러 보세요.":"찾는 레시피가 없어요."}</p>`}</div>
  <p class="small" style="text-align:center;margin-top:18px">기본 레시피는 널리 알려진 조합이에요. 양은 매장 소스 스푼 기준이니 맛보며 조절하세요.<br>${!cloudOn()?"온라인 연결 전이라 기본 레시피만 보여요.":c.at?`올라온 레시피 ${c.list.length}개 · ${new Date(c.at).toLocaleString("ko-KR",{month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"})}에 불러옴`:loading?"올라온 레시피를 불러오는 중…":"올라온 레시피를 아직 불러오지 못했어요. 아래 <b>새로 불러오기</b>를 눌러 보세요."}</p>`;
  const qi=$("oq");qi.oninput=()=>{oq=qi.value.trim();const p=qi.selectionStart;others();const n=$("oq");n.focus();n.setSelectionRange(p,p)};
  loadOthers(false);
}
function otherDetail(id){
  const r=olist().find(x=>x.id===id);if(!r){location.hash="others";return}
  const have=inMine(r),own=!r.def&&isMineRemote(r);
  const foot=`<div class="nav" style="margin-top:18px">${have?`<a class="btn" href="#s-${enc(have.id)}">내 레시피에서 보기</a>`:`<button class="btn pri" data-take="${esc(r.id)}">+ 내 레시피에 추가</button>`}${own?`<button class="btn" data-unr="${esc(r.id)}">남 레시피에서 내리기</button>`:""}</div>
    <p class="small" style="margin:8px 0 0">${r.def?"소스노트에 처음부터 들어 있는 기본 레시피예요.":`${esc(r.author||"이름 없음")} 님이 ${r.at?when(r.at)+"에 ":""}올린 레시피예요.`}</p>`;
  detailView(r,"o-"+id,["남 레시피","#others"],foot);
}
function takeRecipe(r){
  if(inMine(r))return say("이미 내 레시피에 있어요");
  const s={id:"my-"+uid(),custom:true,name:r.name,desc:r.desc,taste:[...r.taste],hot:r.hot,items:r.items.map(i=>[...i]),tip:r.tip,from:r.id,author:r.author,...(r.src?{src:r.src}:{})};
  data.custom.push(s);save();say(`“${r.name}”를 내 레시피에 추가했어요`);
  const y=scroller.scrollTop;if(location.hash==="#others")others();else otherDetail(r.id);scroller.scrollTop=y}
async function share(s,author=data.nick){
  if(sharedId(s))return;say("공유하는 중…");
  try{const rows=await api("/rest/v1/recipes",{method:"POST",auth:true,headers:{Prefer:"return=representation"},
      body:{author:String(author||"").slice(0,20),name:s.name.slice(0,30),description:(s.desc||"").slice(0,60),taste:(s.taste||[]).filter(t=>TASTES.includes(t)).slice(0,4),hot:Math.max(0,Math.min(3,+s.hot||0)),items:s.items.slice(0,30).map(([n,a])=>[n.slice(0,30),String(a||"").slice(0,20)]),tip:(s.tip||"").slice(0,120)}});
    const r=fromRow(Array.isArray(rows)?rows[0]:rows);if(!r)throw new Error("응답이 이상해요");
    setShared(s,r.id);save();
    const c=othersCache();c.list=[r,...c.list.filter(x=>x.id!==r.id)];try{localStorage.setItem(OKEY,JSON.stringify(c))}catch(e){}
    say("남 레시피에 공유했어요");if(location.hash==="#s-"+encodeURIComponent(s.id))detail(s.id)}
  catch(e){say(cloudErr(e))}}
async function unshare(s){return unshareId(sharedId(s))}
/* 남 레시피에서 내리기(올린 기기에서만 된다). 성공하면 이 id를 가리키던 내 소스·기본 레시피 표시도 지운다 */
async function unshareId(sid){
  if(!sid)return true;say("내리는 중…");
  try{const gone=await api(`/rest/v1/recipes?id=eq.${encodeURIComponent(sid)}`,{method:"DELETE",auth:true,headers:{Prefer:"return=representation"}});
    if(!Array.isArray(gone)||!gone.length){const still=await api(`/rest/v1/recipes?select=id&id=eq.${encodeURIComponent(sid)}`);
      if(Array.isArray(still)&&still.length){say("이 기기에서 올린 레시피가 아니라 내릴 수 없어요");return false}}
    const c=othersCache();c.list=c.list.filter(x=>x.id!==sid);try{localStorage.setItem(OKEY,JSON.stringify(c))}catch(e){}
    data.custom.forEach(c=>{if(c.shared===sid)delete c.shared});for(const k of Object.keys(data.shareDef))if(data.shareDef[k]===sid)delete data.shareDef[k];
    save();say("남 레시피에서 내렸어요");return true}
  catch(e){say(cloudErr(e));return false}}

/* ── 가게별 소스바 공유 ──
   서버(store_versions)에는 가게마다 저장한 버전이 쌓인다. store_latest = 가게별 최신 버전.
   기기 안 data.stores가 화면에 쓰는 사본(오프라인용)이고, 가게마다 sid(서버 가게 id), ver(기준 버전 id), base(그 버전 내용)를 둔다.
   동기화(syncStores): 내가 안 고친 가게는 최신 버전으로 바꾸고, 고친 가게(dirty)는 새 버전으로 올린다(나중에 올린 것이 최신).
   가게 편집 화면에서 나갈 때, 앱을 열고 닫을 때, 가게 탭을 열 때 동기화한다. 지금 편집 중인 가게는 건드리지 않는다 */
const snap=st=>JSON.stringify([st.name,st.zones.map(z=>[z.name,z.rows])]);
const dirty=st=>snap(st)!==st.base;
const verTime=t=>{const d=new Date(t);return isNaN(d)?"":`${d.getFullYear()!==new Date().getFullYear()?d.getFullYear()+"년 ":""}${d.getMonth()+1}월 ${d.getDate()}일 ${d.toLocaleTimeString("ko-KR",{hour:"numeric",minute:"2-digit"})}`};
let latest=[],syncing=null,syncedAt=0,again=false;
function remZones(z){return(Array.isArray(z)?z:[]).slice(0,20).map(x=>cleanZone(isObj(x)?{name:x.name,rows:x.rows}:null)).filter(Boolean)}
function adopt(st,r){st.sid=r.store_id;st.ver=r.id;st.name=String(r.name||"이름 없는 가게").slice(0,40);st.zones=remZones(r.zones);st.at=r.created_at||"";st.by=r.author||"";if(!st.by)delete st.by;st.base=snap(st);return st}
const newSid=()=>crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
async function pushStore(st){
  const body={store_id:st.sid||newSid(),author:data.nick||"",name:st.name.slice(0,40),zones:st.zones.slice(0,20).map(z=>({name:z.name,rows:z.rows}))};
  const rows=await api("/rest/v1/store_versions",{method:"POST",auth:true,headers:{Prefer:"return=representation"},body});
  const r=Array.isArray(rows)?rows[0]:rows;if(!r?.id)throw new Error("응답이 이상해요");
  st.sid=r.store_id;st.ver=r.id;st.at=r.created_at||"";st.by=r.author||"";if(!st.by)delete st.by;st.base=snap({name:body.name,zones:st.zones})}
function syncStores(force,quiet){
  if(!cloudOn()||!navigator.onLine)return Promise.resolve();
  if(syncing){if(force)again=true;return syncing}
  if(!force&&Date.now()-syncedAt<30000)return Promise.resolve();
  syncing=(async()=>{
    const open=location.hash.startsWith("#st-")?decodeURIComponent(location.hash.slice(4)):null;
    let changed=false,pushed=0;
    try{
      const L=await api("/rest/v1/store_latest?select=id,store_id,author,name,zones,created_at&order=created_at.desc&limit=1000");
      latest=Array.isArray(L)?L:[];const by=new Map(latest.map(r=>[r.store_id,r]));
      for(const st of data.stores){
        if(st.id===open)continue;
        if(!st.sid){const rem=latest.find(r=>norm(r.name).toLowerCase()===norm(st.name).toLowerCase()&&!data.stores.some(x=>x.sid===r.store_id));
          if(rem){if(!filled(st)||snap(st)===snap(adopt({},rem))){adopt(st,rem);changed=true;continue}st.sid=rem.store_id}
          await pushStore(st);pushed++;changed=true;continue}
        const rem=by.get(st.sid);
        if(dirty(st)||!rem){await pushStore(st);pushed++;changed=true}
        else if(rem.id!==st.ver){adopt(st,rem);changed=true}}
      for(const r of latest)if(!data.hide.includes(r.store_id)&&!data.stores.some(x=>x.sid===r.store_id)){data.stores.push(adopt({id:uid(),loc:{}},r));changed=true}
      syncedAt=Date.now();
      if(pushed&&!quiet)say(`가게 소스바 ${pushed}곳을 공유했어요`);
    }catch(e){if(!quiet&&e.status!==404)say(cloudErr(e))} // 404: 서버에 표가 아직 없음(supabase.sql 실행 전)
    finally{syncing=null;if(again){again=false;setTimeout(()=>syncStores(true,true),0)}if(changed){save();if(location.hash==="#stores"){const y=scroller.scrollTop;stores();scroller.scrollTop=y}}}
  })();
  return syncing}
document.addEventListener("visibilitychange",()=>{syncStores(true,true)});
/* 버전 기록: 가게 편집 화면 아래. 날짜를 누르면 그 버전 소스바를 보여 주고, 예전 버전으로 되돌릴 수 있다(되돌린 것도 새 버전으로 쌓임) */
let vstate={stid:null,list:null,open:-1};
function versHTML(st){
  if(!st.sid)return`<p class="small" style="margin:0">아직 공유되지 않은 가게예요. 이 화면에서 나가면 공유되고 버전 기록이 쌓여요.</p>`;
  if(!vstate.list)return`<p class="small" style="margin-top:0">누가 언제 이 소스바를 고쳤는지 날짜별로 볼 수 있어요.</p><button class="btn" data-op="vers" style="width:100%">날짜별 버전 보기</button>`;
  if(!vstate.list.length)return`<p class="small" style="margin:0">버전 기록이 없어요.</p>`;
  return vstate.list.map((v,i)=>`<button class="vrow${i===vstate.open?" on":""}" data-vi="${i}"><span class="vt"><span>${esc(verTime(v.created_at))}</span><span class="small">${esc(v.author||"이름 없음")}</span></span>${i===0?'<span class="tag">최신</span>':""}${v.id===st.ver?'<span class="tag">지금 보는 버전</span>':""}<span class="go">${i===vstate.open?"⌃":"⌄"}</span></button>`
    +(i===vstate.open?`<div class="vprev">${remZones(v.zones).length?mapOf({zones:remZones(v.zones)},{items:[]},{}):'<p class="small">빈 소스바예요.</p>'}
      ${v.id===st.ver&&!dirty(st)?"":`<button class="btn" data-vrestore="${i}" style="width:100%;margin-top:10px">이 버전으로 되돌리기</button>`}</div>`:"")).join("")
    +(vstate.list.length>=50?'<p class="small">최근 50개까지 보여요.</p>':"")}
async function loadVers(st){
  if(!st.sid)return;const box=$("vers");if(box)box.innerHTML='<h3>버전 기록</h3><p class="small" style="margin:0">불러오는 중…</p>';
  try{const l=await api(`/rest/v1/store_versions?select=id,author,name,zones,created_at&store_id=eq.${encodeURIComponent(st.sid)}&order=created_at.desc&limit=50`);
    vstate={stid:st.id,list:Array.isArray(l)?l:[],open:-1}}
  catch(e){say(cloudErr(e));vstate.list=null}
  const b2=$("vers");if(b2&&location.hash==="#st-"+encodeURIComponent(st.id))b2.innerHTML="<h3>버전 기록</h3>"+versHTML(st)}
async function restoreVer(st,i){const v=vstate.list?.[i];if(!v)return;
  st.name=String(v.name||st.name).slice(0,40);st.zones=remZones(v.zones);sel=null;save();
  try{await pushStore(st);save();say(`${verTime(v.created_at)} 버전으로 되돌렸어요`);await loadVers(st)}
  catch(e){say("되돌렸어요. 인터넷이 연결되면 공유돼요")}
  storeEdit(st.id)}

let lastH="";
function route(){let h=location.hash.slice(1);try{h=decodeURIComponent(h)}catch(e){}
  if(lastH.startsWith("st-")&&lastH!==h)syncStores(true,true); // 가게 편집을 마치고 나가면 고친 내용을 올린다
  if(!h.startsWith("st-")||h.slice(3)!==vstate.stid)vstate={stid:h.slice(3),list:null,open:-1};
  lastH=h;
  dlg.onclose=null;if(dlg.open)dlg.close();
  sel=null;document.body.classList.remove("tooling");
  editing=null;
  const tab=h==="stores"||h==="sauces"||h.startsWith("st-")?"s":h==="others"||h.startsWith("o-")?"o":"r";redraw=null;
  document.querySelectorAll(".tab").forEach(a=>{if(a.dataset.tab===tab)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  actions(h===""?"r":h==="others"?"o":h==="stores"?"s":null);
  if(h==="others")others();else if(h.startsWith("o-"))otherDetail(h.slice(2));else if(h.startsWith("st-"))storeEdit(h.slice(3));else if(h.startsWith("s-"))detail(h.slice(2));else if(h==="stores")stores();else if(h==="sauces")sauces();else if(h==="new")newSauce();else home();
  scroller.scrollTop=0}

app.addEventListener("click",e=>{const t=e.target.closest("button,input");if(!t)return;const d=t.dataset;
  if(d.f){filter=d.f;home();return}
  if(d.fav){const on=!data.fav.includes(d.fav);data.fav=on?[...data.fav,d.fav]:data.fav.filter(x=>x!==d.fav);save();
    if(filter==="즐겨찾기"){const y=scroller.scrollTop;home();scroller.scrollTop=y}else{t.setAttribute("aria-pressed",on);t.textContent=on?"★":"☆"}return}
  if(d.ck!==undefined){const id=app.dataset.sid;(checks[id]||(checks[id]={}))[d.ck]=t.checked;t.closest(".ing").classList.toggle("done",t.checked);
    app.querySelectorAll(`[data-i="${d.ck}"]`).forEach(x=>x.classList.toggle("done",t.checked));return}
  if(d.st){data.cur=d.st;save();const y=scroller.scrollTop;redraw?.();scroller.scrollTop=y;return}
  if(d.del){if(!d.sure){d.sure=1;t.textContent="한 번 더 누르면 삭제";return}
    // 내 레시피에서만 지운다. 남 레시피에 올린 것은 그대로 둔다(내리기는 따로). 실수로 지워 모두에게서 사라지지 않게
    data.custom=data.custom.filter(x=>x.id!==d.del);data.fav=data.fav.filter(x=>x!==d.del);save();location.hash="";return}
  if(d.share){const mine=data.custom.find(x=>x.id===d.share);if(mine)askName({title:"남 레시피에 공유하기",placeholder:"예: 훠궈러버",value:data.nick,label:"다른 사람에게 보일 내 이름(닉네임)",ok:"공유하기",max:20,onOk:n=>{data.nick=n.slice(0,20);save();share(mine)}});return}
  if((d.unr||d.unshare)&&!d.sure){d.sure=1;t.textContent="한 번 더 누르면 모두에게서 내려가요";return}
  if(d.reshare){const mine=data.custom.find(x=>x.id===d.reshare);if(mine){t.disabled=true;share(mine,mine.author).then(()=>{if(!mine.shared)t.disabled=false})}return}
  if(d.unr){t.disabled=true;unshareId(d.unr).then(ok=>{if(ok)location.hash="others";else t.disabled=false});return}
  if(d.unshare){const mine=data.custom.find(x=>x.id===d.unshare);if(mine){t.disabled=true;unshare(mine).then(ok=>{if(ok)detail(mine.id);else t.disabled=false})}return}
  if(d.of2!==undefined){ofilter=d.of2;others();return}
  if(d.nick!==undefined)return askName({title:"공유할 때 보일 내 이름",placeholder:"예: 훠궈러버",value:data.nick,ok:"저장",max:20,onOk:n=>{data.nick=n.slice(0,20);save();stores()}});
  if(d.unhide!==undefined){data.hide=[];save();say("다시 불러오는 중…");return syncStores(true)}
  if(d.take){const r=olist().find(x=>x.id===d.take);if(r)takeRecipe(r);return}
  if(d.upd!==undefined)return checkUpdate();
  if(d.hintx!==undefined){try{localStorage.setItem(HINT_KEY,"1")}catch(e){}$("hint")?.remove();return}
  if(d.ren!==undefined){editing=norm(d.ren);sauces();const r=$("ren");r.focus();r.select();return}
  if(d.rensave!==undefined)return renameSauce(d.rensave,$("ren").value);
  if(d.rencancel!==undefined){editing=null;return sauces()}
  if(d.rmsc!==undefined)return removeSauce(d.rmsc,t);
  if(d.al!==undefined)return askName({title:`“${d.al}”의 다른 이름`,placeholder:"예: 오향우육",ok:"붙이기",onOk:v=>addAlias(d.al,v)});
  if(d.unal!==undefined)return removeAlias(d.of,d.unal);
  const st=data.stores.find(x=>x.id===app.dataset.stid);if(!st||!location.hash.startsWith("#st-"))return;
  if(d.dot){const[zi,r,i]=d.dot.split(",").map(Number);
    if(sel&&sel.zi===zi&&sel.r===r&&sel.i===i)return openPicker(st,zi,r,i);
    sel={zi,r,i};return storeEdit(st.id)}
  if(d.add){const[zi,r]=d.add.split(",").map(Number),row=st.zones[zi].rows[r];
    if(row.length>=MAXN)return say(`한 줄에 소스통은 ${MAXN}개까지예요`);
    row.push("");sel={zi,r,i:row.length-1};storeEdit(st.id);return openPicker(st,zi,r,row.length-1,true)}
  if(d.mv)return move(st,d.mv);
  if(d.vi!==undefined){vstate.open=vstate.open===+d.vi?-1:+d.vi;$("vers").innerHTML="<h3>버전 기록</h3>"+versHTML(st);return}
  if(d.vrestore!==undefined)return restoreVer(st,+d.vrestore);
  if(d.op)editOp(st,d.op,+d.z,t);
});
app.addEventListener("change",e=>{const t=e.target,st=data.stores.find(x=>x.id===app.dataset.stid);if(!st)return;
  if(t.dataset.zn!==undefined){const z=st.zones[+t.dataset.zn];if(!z)return;z.name=t.value.trim().slice(0,30)||"소스대";t.value=z.name;save();say("구역 이름을 바꿨어요")}
  if(t.id==="stname"){const v=t.value.trim().slice(0,40);if(!v){t.value=st.name;return}st.name=v;save();head({back:["가게 목록","#stores"],title:v});say("가게 이름을 바꿨어요")}
});
app.addEventListener("keydown",e=>{
  if(e.key==="Enter"&&(e.target.dataset.zn!==undefined||e.target.id==="stname")){e.preventDefault();e.target.blur()}
  if(e.target.id==="ren"){if(e.key==="Enter"){e.preventDefault();renameSauce(e.target.dataset.old,e.target.value)}else if(e.key==="Escape"){editing=null;sauces()}}});
window.addEventListener("hashchange",route);
route();
syncStores(true,true);

/* 오프라인 캐시와 업데이트.
   - 앱을 열 때와 홈 화면에서 다시 돌아올 때마다 새 버전이 있는지 확인한다(아이폰은 다시 돌아오면 '열기'가 아니라 '이어서 보기'라서 따로 확인해야 함)
   - 새 버전이 깔리면 바로 새로고침해서 적용한다. 다만 입력 중(내 소스 추가, 창이 열림)이면 알림만 띄운다 */
let swReg=null;
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){
  const had=!!navigator.serviceWorker.controller;let reloading=false;
  navigator.serviceWorker.register("sw.js").then(r=>{swReg=r}).catch(()=>{});
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(!had||reloading)return;
    if(dlg.open||location.hash==="#new")return say("새 버전을 받았어요. 앱을 다시 열면 적용돼요");
    reloading=true;location.reload()});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")swReg?.update().catch(()=>{})});
}
function checkUpdate(){
  if(!swReg)return say("홈 화면 앱에서만 확인할 수 있어요");
  say("새 버전을 확인하는 중…");
  swReg.update().then(()=>say(swReg.installing||swReg.waiting?"새 버전을 받는 중이에요. 곧 새로고침돼요":`최신 버전이에요 (v${APP.version})`))
    .catch(()=>say("인터넷 연결을 확인해 주세요"));
}
}
