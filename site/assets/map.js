'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),fmt=n=>n.toLocaleString('en-US');
const button=(txt,attrs='')=>'<button type="button" '+attrs+'>'+txt+'</button>',option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
const small=()=>matchMedia('(max-width:720px)').matches;
let nt;function notice(msg,ms=4200){clearTimeout(nt);$('notice').textContent=msg;$('notice').hidden=false;nt=setTimeout(()=>$('notice').hidden=true,ms)}
function expand(v){document.body.classList.toggle('expand',v);$('sheet').textContent=v?'﹀ 收合清單':'︿ 展開清單'}
$('sheet').onclick=()=>expand(!document.body.classList.contains('expand'));
const fetchJSON=async p=>{const r=await fetch(p);if(!r.ok)throw Error(p);return r.json()};
if(location.protocol==='file:'){
 document.body.textContent='請透過網站網址開啟。';
}else init().catch(e=>{console.error(e);notice('地圖載入失敗，請重新整理或重新啟動案讀。',60000)});
async function init(){
let [geo,crime,traffic,courts,recent,status,youth,news,decisions]=await Promise.all(['assets/towns.json','data/crime.json','data/traffic.json','assets/courts.json','data/recent.json','data/status.json','data/youth.json','data/headlines.json','data/decisions.json'].map(fetchJSON));
const [features,chains]=await Promise.all([fetchJSON('assets/cases.json').catch(()=>[]),fetchJSON('data/chains.json').catch(()=>({items:[]}))]);
const tracked=connectCases(features,chains,courts,{});
const linkedDocs=new Map();
for(const g of chains.items){
 for(const code of g.codes){
  const [prefix,year,word,no,d]=code.split(',');
  const link='https://judgment.judicial.gov.tw/FJUD/data.aspx?ty=JD&id='+encodeURIComponent(code);
  const name=courts[prefix.slice(0,3)]+' '+year+' 年度 '+word+' 字第 '+no+' 號刑事判決';
  const date=String(+d.slice(0,4)-1911)+'.'+d.slice(4,6)+'.'+d.slice(6);
  linkedDocs.set(link,{link,name,date,title:g.title,tags:[],caseId:g.id});
 }
}
const towns=geo.map(f=>f.properties.name),cities=[...new Set(towns.map(t=>t.slice(0,3)))],allNames=cities.concat(towns);
const at=Object.fromEntries(geo.map(f=>[f.properties.name,f.properties.pt]));
const centers={'臺北市':[25.06,121.54],'新北市':[24.94,121.59],'基隆市':[25.13,121.74],'桃園市':[24.94,121.21],'新竹縣':[24.68,121.17],'新竹市':[24.8,120.96],'宜蘭縣':[24.65,121.69],'苗栗縣':[24.51,120.91],'臺中市':[24.22,120.86],'彰化縣':[23.99,120.46],'南投縣':[23.85,120.98],'雲林縣':[23.69,120.41],'嘉義市':[23.48,120.45],'嘉義縣':[23.45,120.62],'臺南市':[23.15,120.3],'高雄市':[22.82,120.48],'屏東縣':[22.47,120.58],'臺東縣':[22.95,121.16],'花蓮縣':[23.72,121.43],'澎湖縣':[23.57,119.58],'金門縣':[24.45,118.36],'連江縣':[26.16,119.94]};
const district=['TPD','PCD','KLD','TYD','SCD','SCD','ILD','MLD','TCD','CHD','NTD','ULD','CYD','CYD','TND','KSD','PTD','TTD','HLD','PHD','KMD','LCD'];
const cityCourt=Object.fromEntries(Object.keys(centers).map((k,i)=>[k,district[i]]));
const map=L.map('map',{zoomControl:false,minZoom:6,maxZoom:18,zoomSnap:.25,zoomDelta:1,preferCanvas:true,maxBounds:[[16,110],[32,131]],maxBoundsViscosity:.8});
map.attributionControl.setPrefix('<a target="_blank" href="https://leafletjs.com/">Leaflet</a>');
let tileErrors=0;
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',maxZoom:19,noWrap:true}).on('tileerror',()=>{if(++tileErrors===5)notice('街道底圖暫時無法載入，仍可使用行政區界和清單。')}).addTo(map);
const marks=L.layerGroup().addTo(map),bounds={},shapes={};
let mode='crime',area='',counts={},maximum=1,roads=[],page=1,lawPage=recent,lawParams=recent.params,serial=0,me,zoomTown=false;
const palette=['#deeee9','#9ed5c7','#51b3a0','#148178','#00524e'];
const polygons=L.geoJSON(geo,{style:{weight:.65,color:'#47756e',fillOpacity:.42},onEachFeature(f,l){
 let n=f.properties.name,c=n.slice(0,3);shapes[n]=l;
 (bounds[c]??=L.latLngBounds([])).extend(l.getBounds());
 l.on('click',()=>{if(mode==='court')chooseCourt(c);else focus(zoomTown?n:c)});
 l.bindTooltip(()=>{let a=zoomTown&&mode!=='court'?n:c;return mode==='court'?esc(c)+' · 查詢地院':esc(a)+'　'+fmt(counts[a]||0)+(youthMode()?' 人':newsMode()?' 篇':' 件')},{sticky:true})
}}).addTo(map);
const padding=()=>({paddingTopLeft:[small()?22:$('filters').offsetWidth+58,small()?36:38],paddingBottomRight:[small()?38:68,small()?26:56],animate:false});
function full(){map.invalidateSize();map.fitBounds([[21.83,119.38],[25.38,122.12]],padding())}
function fit(n){
 let b=shapes[n]?.getBounds()||bounds[n];
 if(b)map.fitBounds(b,{...padding(),maxZoom:n.length>3?14:11.75});
}
function centerPoint(pt,z){
 const off=small()?0:($('filters').offsetWidth+22)/2;
 map.setView(map.unproject(map.project(pt,z).subtract([off,0]),z),z,{animate:false});
}
function bubble(pt,w,h,txt,cls,fn,label){
 const m=L.marker(pt,{icon:L.divIcon({className:'label',iconSize:[w,h],html:'<div class="bubble '+cls+'">'+txt+'</div>'}),title:label,alt:label,keyboard:true,riseOnHover:true}).addTo(marks);
 m.getElement()?.setAttribute('aria-label',label);
 m.on('click',fn);return m
}
function labels(){
 marks.clearLayers();
 const size=map.getSize(),left=small()?0:$('filters').offsetWidth+22;
 const used=[];
 const visible=p=>p.x>=left-10&&p.x<size.x+10&&p.y>=0&&p.y<size.y;
 if(mode==='traffic'){
  const groups=new Map(),gap=map.getZoom()<13?51:32;
  for(let r of roads){
   const p=map.latLngToContainerPoint([r[1],r[2]]);
   if(!visible(p))continue;
   let id=Math.floor(p.x/gap)+':'+Math.floor(p.y/gap);
   if(!groups.has(id))groups.set(id,[]);
   groups.get(id).push(r)
  }
  for(let rs of groups.values()){
   const n=rs.length,pt=[1,2].map(i=>rs.reduce((a,r)=>a+r[i],0)/n);
   const w=n===1?16:n<10?29:n<100?36:43;
   bubble(pt,w,w,n===1?'':fmt(n),'pin '+(rs.every(r=>r[4].includes('酒'))?'alcohol':'road'),()=>{
    if(n===1)showRoad(rs[0],false);
    else if(map.getZoom()<18)centerPoint(pt,Math.min(18,map.getZoom()+2));
    else popup(pt,rs.map(r=>roadText(r)).join('<hr>'))
   },n===1?rs[0][3]+' '+rs[0][0]:n+' 件事故')
  }
  return
 }
 const court=mode==='court',town=zoomTown&&!court;
 let names=town?towns:cities;
 if(!court)names=names.filter(n=>counts[n]&&n.startsWith(area)).sort((a,b)=>counts[b]-counts[a]);
 const seen=new Set();
 for(let n of names){
  const key=cityCourt[n],pt=town?at[n]:centers[n],p=map.latLngToContainerPoint(pt);
  if(!visible(p)||court&&seen.has(key))continue;
  seen.add(key);
  const w=court?72:town?48:57,h=court?28:town?25:36;
  let found;
  const offsets=town?[[0,0]]:[[0,0],[-35,-15],[35,15],[0,36],[0,-36],[-55,16],[55,-16],[-60,-32],[60,32],[0,65],[0,-65],[-84,0],[84,0]];
  for(let d of offsets){
   let x=p.x+d[0],y=p.y+d[1];
   if((x>size.x-65-w/2&&y<235)||(small()&&y<48&&x<215)||x<left+w/2||x>size.x-w/2-2||y<h/2+4||y>size.y-h/2-22||used.some(q=>Math.abs(q.x-x)<w+3&&Math.abs(q.y-y)<h+3))continue;
   found={x,y};break
  }
  if(!found)continue;
  used.push(found);
  const dest=map.containerPointToLatLng([found.x,found.y]);
  if(found.x!==p.x||found.y!==p.y)L.polyline([pt,dest],{color:'#254d50',weight:1.3,interactive:false}).addTo(marks);
  const txt=court?courts[key].replace(/^臺灣|^福建/,'').replace('地方法院','地院'):town?fmt(counts[n]):'<span>'+n+'</span><strong>'+fmt(counts[n])+'</strong>';
  bubble(dest,w,h,txt,court?'court':town?'':'county',()=>court?chooseCourt(n):focus(n),court?courts[key]:n+' '+counts[n]+' 件')
 }
}
function paint(){
 zoomTown=!regional()&&(map.getZoom()>=10||!!area);
 let town=mode==='crime'&&zoomTown;
 maximum=Math.max(1,...(town?towns:cities).filter(n=>n.startsWith(area)).map(n=>counts[n]||0));
 polygons.setStyle(f=>{
  const n=f.properties.name,c=n.slice(0,3),k=town?n:c,v=counts[k]||0,yes=mode==='crime'&&k.startsWith(area)&&v>0;
  return {color:mode==='crime'?'#316663':'#4f6d76',weight:n===area?2.4:town?.85:.45,opacity:town?.7:.27,fillColor:yes?palette[Math.min(4,Math.floor(Math.sqrt(v/maximum)*5))]:'#f3f7f7',fillOpacity:yes?.65:mode==='traffic'?.04:.14}
 });
 $('legend').innerHTML=mode==='court'?'點選地區查地院 · 非案發地':mode==='traffic'?'<span class="dot"></span>死亡事故 <span class="dot red"></span>酒駕　數字為群組件數':(youthMode()?'查獲機關人數':newsMode()?'標題提及篇數':town?'鄉鎮市區件數':'縣市件數')+'　少 '+palette.map(c=>'<i class="swatch" style="background:'+c+'"></i>').join('')+' 多';
 labels()
}
map.on('moveend',paint);
function focus(n){
 if(regional())n=n.slice(0,3);area=n;$('place').blur();$('place').value=newsMode()&&term?term:n;$('suggest').replaceChildren();map.closePopup();expand(false);render();
 if(n)fit(n);else full();
 paint()
}
function popup(pt,content){L.popup({autoPanPaddingTopLeft:[small()?16:$('filters').offsetWidth+40,45],maxHeight:210}).setLatLng(pt).setContent(content).openOn(map)}
const day=d=>d.slice(0,4)+'.'+d.slice(4,6)+'.'+d.slice(6);
function roadText(r){return '<strong>'+esc(r[3])+'</strong><br>'+day(r[0])+' · '+esc(r[5])+'<br>'+esc(r[6]).replace(';',' / ')+'<br>主要肇因研判<br>'+esc(r[4]||'無資料')}
function showRoad(r,zoom=true){
 const pt=[r[1],r[2]];expand(false);if(zoom)centerPoint(pt,16);popup(pt,roadText(r))
}
const youthMode=()=>mode==='crime'&&$('kind').value==='youth', newsMode=()=>mode==='crime'&&$('kind').value==='news', regional=()=>youthMode()||newsMode();
let term='',matches=[],live=null,newsSeq=0,newsPage=1;
function pickPlace(){
 const q=$('place').value.trim().replaceAll('台','臺');
 return q?allNames.filter(t=>t.includes(q)).sort((a,b)=>Number(b===q)-Number(a===q)):[]
}
function openResults(){
 const key=term;
 if(!key)return;
 const res=live?.key===key?live.result:null;
 tab('court');$('field').value='kw';$('keyword').value=key;
 if(res)lawResults(res,{kw:key});else $('law').requestSubmit();
 expand(true)
}
function searchPlace(force=false){
 const raw=$('place').value.trim();
 $('suggest').replaceChildren();$('place').blur();
 if(!raw){if(newsMode())term='';focus('');return}
 let found=pickPlace();
 if(!force&&found.length){if(newsMode())term='';focus(found[0]);return}
 if(raw==='未成年'||raw==='少年'){if(mode!=='crime')tab('crime');$('kind').value='youth';term='';updateYears();focus('');return}
 if(mode!=='crime')tab('crime');
 term=raw;$('kind').value='news';updateYears();area='';$('place').value=term;
 const seq=++newsSeq;live={key:term};render();full();expand(true);
 live={key:raw,result:lookup({kw:raw},1)};updateLawCount()

}
function updateLawCount(){
 const b=$('seeLaw');if(!b||!term)return;
 b.textContent=live?.result?'裁判索引 '+fmt(live.result.total)+' 份 →':live?.error?'重新查詢裁判 →':'查詢裁判中…'
}
$('place').oninput=()=>{
 let found=pickPlace(),q=$('place').value.trim();
 $('suggest').innerHTML=q?(found.slice(0,10).map(t=>button(t,'data-loc="'+t+'"')).join('')+button('搜尋「'+esc(q)+'」的專題、新聞與裁判索引','data-search="yes"')):''
};
$('place').onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();searchPlace()}if(e.key==='Escape')$('suggest').replaceChildren()};
$('suggest').onclick=e=>{if(e.target.dataset.loc){if(newsMode())term='';focus(e.target.dataset.loc)}else if(e.target.dataset.search)searchPlace(true)};
$('doSearch').onclick=()=>searchPlace();
document.addEventListener('click',e=>{if(!e.target.closest('#area'))$('suggest').replaceChildren()});
$('clear').onclick=()=>{term='';newsSeq++;if(newsMode())$('kind').value='';updateYears();focus('')};
function showYouth(y,q){
 const keys=Object.keys(youth.months).sort().filter(k=>(!y||k.startsWith(y))&&(!q||Math.ceil(+k.slice(5)/3)===+q));
 let total=0,other=0;
 for(const k of keys){
  const v=youth.months[k];
  for(const c of cities)counts[c]=(counts[c]||0)+(v[c]||0);
  total+=v['機關別總計'];other+=v['署所屬機關']||0
 }
 let dateRange=keys.length?(keys[0]+' 至 '+keys.at(-1)+(q&&!y?' · 僅第 '+q+' 季':'')):'所選期間尚未發布';
 sum((area||'全台')+' · 未成年',area?counts[area]||0:total,dateRange+'<br>12–17 歲嫌疑犯，按查獲機關統計。'+(!area?'含署屬機關 '+fmt(other)+' 人。':''),area?button('← 全台','id="backArea"'):button('少年事件流程 →','id="teenFlow"'));
 if($('teenFlow'))$('teenFlow').onclick=()=>location.href='process.html?type=youth';
 if(!keys.length)$('rows').innerHTML='<p class="pad">這段期間尚無資料，請改選年份或季度。</p>';
 else if(!area)ranking(cities.map(c=>[c,counts[c]||0]),'查獲機關所在縣市');
 else $('rows').innerHTML='<div class="notehead">各月查獲人數 · 非定罪人數<a href="process.html?type=youth">少年事件流程 →</a></div>'+keys.reverse().map(k=>'<div class="rank">'+k+'<strong>'+fmt(youth.months[k][area]||0)+' 人</strong></div>').join('')
}
function listNews(n){
 newsPage=n;
 $('rows').innerHTML=matches.slice((n-1)*20,n*20).map(([d,c,t,source,url,meta])=>'<div class="newsItem"><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"><small>'+esc(d)+' · '+esc(c||'未定位')+' · '+esc(source)+'</small>'+esc(t)+'</a>'+(meta?.case?'<a class="phase" href="./#'+esc(meta.case)+'">可能相關案件</a>':'<span class="phase">進度待核對</span>')+'</div>').join('')||'<p class="pad">新聞標籤找不到符合項目。可改查裁判索引，或取消地區與日期條件。</p>';
 if(n===1&&!$('quarter').value){
  const norm=x=>x.replaceAll('台','臺').toLowerCase();
  const linked=tracked.filter(r=>(!area||area===r.area)&&(!$('year').value||r.date.startsWith($('year').value))&&norm(term).split(/\s+/).every(q=>norm([r.title,r.tags,r.area,r.brief,r.stage].join(' ')).includes(q))).sort((a,b)=>b.date.localeCompare(a.date));
  if(linked.length)$('rows').insertAdjacentHTML('afterbegin','<div class="notehead">已追蹤案件 · 依最新進度</div>'+linked.slice(0,4).map(r=>'<div class="newsItem"><a href="./#'+esc(r.id)+'"><small>'+esc(r.date)+'</small>'+esc(r.title)+'</a><a href="./#'+esc(r.id)+'" class="phase">'+esc(r.stage)+'</a></div>').join('')+'<div class="notehead">新聞索引 · 依報導日期</div>');
 }
 pages(n,Math.ceil(matches.length/20));$('rows').scrollTop=0
}
function showNews(y,q){
 const norm=s=>s.toLowerCase().replaceAll('台','臺');
 const terms=norm(term).split(/\s+/);
 matches=news.items.filter(([d,c,t])=>(!y||d.startsWith(y))&&(!q||Math.ceil(+d.slice(5,7)/3)===+q)&&(!area||c===area)&&terms.every(k=>norm(t).includes(k)));
 let located=0;
 for(const [,c] of matches)if(c){counts[c]=(counts[c]||0)+1;located++}
 let controls=area?button('← 全台','id="backArea"'):'';
 sum((area||'全台')+' · '+(term?'「'+term+'」新聞標籤':'案件新聞'),matches.length,'依標題提及的縣市分組，非案發地。'+(area?'':'未定位 '+fmt(matches.length-located)+' 篇。')+(term?'<br>'+button('查詢中','id="seeLaw"')+' <small>本站收錄</small>':''),controls);
 if($('seeLaw')){$('seeLaw').onclick=openResults;updateLawCount()}
 listNews(1)
}
$('plus').onclick=()=>map.zoomIn();$('minus').onclick=()=>map.zoomOut();
$('home').onclick=()=>{if(mode==='court'){expand(false);full()}else focus('')};
$('loc').onclick=()=>{
 if(!navigator.geolocation)return notice('瀏覽器不支援定位。');
 navigator.geolocation.getCurrentPosition(p=>{
 let pt=[p.coords.latitude,p.coords.longitude];
 if(pt[0]<21||pt[0]>27||pt[1]<118||pt[1]>123)return notice('目前位置在資料涵蓋範圍外。');
 if(me)me.remove();me=L.circleMarker(pt,{radius:8,color:'white',fillColor:'#286ce1',fillOpacity:1}).addTo(map).bindTooltip('我的位置');centerPoint(pt,14)
 },()=>notice('未取得定位權限，仍可輸入行政區名稱。'),{timeout:9000})
};
function updateYears(){
 const prev=$('year').value;
 let vals=mode==='traffic'?traffic.items.map(r=>r[0].slice(0,4)):newsMode()?news.items.map(r=>r[0].slice(0,4)):youthMode()?Object.keys(youth.months).map(k=>k.slice(0,4)):Object.keys(crime.quarters).map(k=>String(+k.slice(0,3)+1911));
 const years=[...new Set(vals)].sort().reverse();
 $('year').innerHTML=option('','歷年')+years.map(y=>option(y,y+' 年')).join('');
 if(years.includes(prev))$('year').value=prev
}
function options(){
 const road=mode==='traffic';
 $('kind').innerHTML=option('',road?'全部事故':'全部案類')+(road?option('酒','酒駕致死事故'):option('youth','未成年')+option('news','案件新聞')+crime.types.map((t,i)=>option(i,t==='強制性交'?'強制性交（性侵）':t)).join(''));

 updateYears();$('year').value='';
 $('quarter').innerHTML=option('','全季')+[1,2,3,4].map(i=>option(i,'第 '+i+' 季')).join('');
 $('hints').innerHTML=(road?['酒駕','毒駕裁判','過失致死裁判']:['未成年','案件新聞','割喉','酒駕','毒駕裁判']).map(t=>button(t,'data-hint="'+t+'"')).join('')
}
function sum(label,total,note,action=''){
 $('summary').innerHTML='<div class="meta"><span>'+esc(label)+'</span>'+action+'</div><span class="big">'+fmt(total)+'</span><span class="unit">'+(mode==='court'?'份裁判書':mode==='traffic'?'件事故':youthMode()?'人次':newsMode()?'篇新聞':'筆紀錄')+'</span><div class="muted">'+note+'</div>'
}
function ranking(list,title,kind=false){
 let high=Math.max(1,...list.map(r=>r[1]));
 $('rows').innerHTML='<div class="notehead"><span>'+title+'</span><span>'+(youthMode()?'依人數排序':'依件數排序')+'</span></div>'+list.sort((a,b)=>b[1]-a[1]).map(([n,v],i)=>button('<small>'+String(i+1).padStart(2,'0')+'</small><b>'+esc(n)+'</b><div class="track"><div style="width:'+v*100/high+'%"></div></div><strong>'+fmt(v)+'</strong><span>›</span>', 'class="rank" '+(kind?'data-type="'+crime.types.indexOf(n)+'"':'data-loc="'+esc(n)+'"'))).join('')
}
function pages(p,n){
 $('pager').innerHTML=n<=1?'':button('上一頁','data-page="'+(p-1)+'"'+(p<=1?' disabled':''))+'<input aria-label="跳至頁碼，按 Enter" type="number" min="1" max="'+n+'" value="'+p+'"> / '+fmt(n)+' 頁 '+button('下一頁','data-page="'+(p+1)+'"'+(p>=n?' disabled':''))
}
function roadList(){
 const start=(page-1)*20;
 $('rows').innerHTML=roads.slice(start,start+20).map((r,i)=>button('<div class="lawline"><b>'+esc(r[3])+'</b><small>'+day(r[0])+'</small></div><div>'+esc(r[5])+' · '+esc(r[4])+'</div>','class="event" data-road="'+(start+i)+'"')).join('')||'<div class="pad">此範圍無可定位事故。</div>';
 pages(page,Math.ceil(roads.length/20));$('rows').scrollTop=0
}
function render(){
 if(mode==='court')return;
 $('pager').replaceChildren();counts={};page=1;
 const y=$('year').value,q=$('quarter').value,kind=$('kind').value;
 $('trackLink').href='./'+(newsMode()&&term?'?q='+encodeURIComponent(term):'');
 $('trackLink').textContent=newsMode()&&term?'搜尋「'+term+'」的案件進度':'查看案件追蹤與歷次判決';
 const searching=newsMode()&&!!term&&!area&&!q;
 document.body.classList.toggle('national',searching||(mode==='crime'&&!area&&!kind&&!y&&!q));
 $('feature').dispatchEvent(new CustomEvent('filter-reports',{detail:{term:searching?term:'',year:searching?y:''}}));
 const match=(yr,m)=>(!y||+y===+yr)&&(!q||+q===Math.ceil(+m/3));
 let total=0,unknown=0,cityOnly=0;
 function add(n,v){
  counts[n]=(counts[n]||0)+v;
  if(n.length>3&&n!=='位置不明')counts[n.slice(0,3)]=(counts[n.slice(0,3)]||0)+v;
  if(n==='位置不明')unknown+=v;else if(n.length===3)cityOnly+=v;
  total+=v
 }
 const back=area?button(area.length>3?'← 回縣市':'← 全台','id="backArea"'):'';
 if(youthMode())showYouth(y,q);else if(newsMode())showNews(y,q);else if(mode==='traffic'){
  roads=traffic.items.filter(r=>match(r[0].slice(0,4),r[0].slice(4,6))&&r[3].startsWith(area)&&(!kind||r[4].includes(kind)));
  for(let r of roads)add(r[3],1);
  sum((area||'全台')+' · '+(kind?'酒駕':'A1 死亡事故'),total,'資料至 '+day(traffic.items[0][0])+' · 警方研判，非定罪紀錄',back);
  roadList()
 }else{
  const list=crime.types.map(t=>[t,0]);
  const periods=Object.keys(crime.quarters).sort().filter(k=>match(+k.slice(0,3)+1911,k.slice(3)));
  for(const k of periods){
   for(const [idx,cat,v] of crime.quarters[k]){
    const n=crime.names[idx];
    if(!n.startsWith(area)||kind!==''&&+kind!==cat)continue;
    add(n,v);list[cat][1]+=v
   }
  }
  const when=k=>(+k.slice(0,3)+1911)+' Q'+Math.ceil(+k.slice(3)/3);
  let range=periods.length===0?'本季尚無資料':periods.length===1?when(periods[0]):q?(y||'歷年')+' 第 '+q+' 季 · 共 '+periods.length+' 季':when(periods[0])+' – '+when(periods.at(-1));
  const note=area.length>3?'按行政區統計，非精確案址':area?'含 '+fmt(cityOnly)+' 筆僅知縣市':'含 '+fmt(cityOnly)+' 筆僅知縣市、'+fmt(unknown)+' 筆位置不明';
  sum((area||'全台')+' · '+(crime.types[kind]||'八類犯罪'),total,range+'<br>'+note,back);
  if(area.length>3)ranking(list.filter((_,i)=>kind===''||+kind===i),'案類分布',true);
  else ranking((area?towns:cities).filter(n=>n.startsWith(area)).map(n=>[n,counts[n]||0]),area?'鄉鎮市區':'縣市分布');
  if(periods.length&&crime.types[kind]==='組織犯罪防制條例'&&periods.at(-1)<'10710')$('rows').innerHTML='<div class="pad">組織犯罪自 2018 年第 4 季才開始提供，這段期間沒有統計。</div>';
  if(!periods.length)$('rows').innerHTML='<div class="pad">警政署尚未發布所選季度。請改選已公布的期間。</div>'
 }
 if($('backArea'))$('backArea').onclick=()=>focus(area.length>3?area.slice(0,3):'');
 $('rows').scrollTop=0;paint()
}
for(let id of ['year','quarter','kind'])$(id).onchange=()=>{map.closePopup();if(id==='kind'){term='';newsSeq++;updateYears();focus(regional()?area.slice(0,3):area)}else render()};
$('rows').onclick=e=>{
 const a=e.target.closest('button')?.dataset;if(!a)return;
 if(a.loc)focus(a.loc);
 else if(a.type!==undefined){$('kind').value=$('kind').value===a.type?'':a.type;render()}
 else if(a.road!==undefined)showRoad(roads[+a.road])
};
function jump(n){
 if(!Number.isInteger(n)||n<1||n>(mode==='court'?lawPage.pages:Math.ceil((newsMode()?matches:roads).length/20)))return notice('請輸入有效的頁碼。');
 if(mode==='court')query(lawParams,n);else if(newsMode())listNews(n);else{page=n;roadList()}
}
$('pager').onclick=e=>{if(e.target.dataset.page)jump(+e.target.dataset.page)};
$('pager').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')jump(+e.target.value)};
$('court').innerHTML+=Object.entries(courts).map(([k,v])=>option(k,v)).join('');
const quick={'殺人':['title','殺人'],'性侵':['title','妨害性自主'],'撞死人':['title','過失致死'],'酒駕':['kw','酒後駕車'],'毒駕':['kw','毒駕'],'詐騙':['title','詐欺']};
$('quick').innerHTML=Object.keys(quick).map(k=>button(k,'data-law="'+k+'"')).join('');
function fillLaw(k){
 const [f,v]=quick[k];$('field').value=f;$('keyword').value=v;$('law').requestSubmit()
}
$('quick').onclick=e=>{if(e.target.dataset.law)fillLaw(e.target.dataset.law)};
$('hints').onclick=e=>{
 let h=e.target.dataset.hint;if(!h)return;
 if(h==='未成年'||h==='案件新聞'){$('kind').value=h==='未成年'?'youth':'news';$('kind').onchange();return}
 if(h==='割喉'){$('place').value=h;searchPlace();return}
 if(h.endsWith('裁判')){tab('court');fillLaw(h==='過失致死裁判'?'撞死人':h.slice(0,-2))}
 else if(h==='酒駕'){if(mode!=='traffic')tab('traffic');$('kind').value='酒';render()}
 else{$('kind').value=h==='性侵'?'4':'2';render()}
};
function lawResults(r,params,isRecent=false){
 if(isRecent){params={};r=lookup(params,1)}lawPage=r;lawParams=params;
 let desc=[courts[params.court]||'全台',params.title||params.kw||params.main||'刑事',params.year||'',params.word||'',params.num||''].filter(Boolean).join(' · ');
 let interval=(params.start||params.end)?(params.start||'最早')+' 至 '+(params.end||'今日'):'不限日期';
 sum(isRecent?'刑事裁判 · 收錄索引':desc,r.total,esc(interval)+' · '+'僅收錄部分公開裁判'+'<br>含判決與裁定，同案可能有多份文書。');
 $('rows').innerHTML=r.items.map(i=>{
  let t='<div class="lawline"><b>'+esc(i.title||'未列案由')+'</b><small>民國 '+esc(i.date)+'</small></div><div>'+esc(i.name)+(i.link?' ↗':' · 未提供全文')+'</div>';
  const guide=i.caseId?'<a class="stepLink" href="./#'+esc(i.caseId)+'">查看本案歷審進度</a>':'<a class="stepLink" href="process.html?doc='+encodeURIComponent(i.name)+'">案件審理流程 →</a>';
  return i.link?'<a class="lawcard" target="_blank" rel="noopener noreferrer" href="'+esc(i.link)+'">'+t+'</a>'+guide:'<div class="lawcard">'+t+'</div>'+guide
 }).join('')||'<div class="pad">本站索引無相符文書。請點選上方司法院連結查詢完整資料。</div>';
 $('rows').scrollTop=0;pages(r.page,r.pages)
}
function lookup(p,num){
 const all=new Map(linkedDocs);
 for(const [tag,set] of Object.entries({'':recent,...decisions})){
  for(const it of set.items){
   const k=it.link||it.name+it.date;
   const prior=all.get(k);
   all.set(k,{...it,caseId:prior?.caseId,tags:[...(prior?.tags||[]),tag]})
  }
 }
 const normalize=t=>String(t||'').replaceAll('台','臺').replace(/\s/g,'');
 const rows=[...all.values()].filter(i=>{
  const [y,m,d]=i.date.split('.');
  const date=(+y+1911)+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
  const txt=normalize(i.name);
  return (!p.court||txt.includes(normalize(courts[p.court])))&&(!p.start||p.start<=date)&&(!p.end||p.end>=date)&&(!p.word||txt.includes('年度'+normalize(p.word)+'字'))&&(!p.num||txt.includes('第'+p.num+'號'))&&(!p.year||txt.includes(p.year+'年度'))&&normalize(i.title).includes(normalize(p.title))&&normalize([i.name,i.title,...i.tags].join(' ')).includes(normalize(p.kw));
 }).sort((a,b)=>a.date.localeCompare(b.date,'zh-TW',{numeric:true})*(p.order==='old'?1:-1));
 return {page:num,total:rows.length,pages:Math.ceil(rows.length/20),items:rows.slice(20*num-20,20*num)}
}
function query(params,p=1){lawResults(lookup(params,p),params);expand(true)}
$('law').onsubmit=e=>{
 e.preventDefault();
 const p={court:$('court').value,start:$('start').value,end:$('end').value,order:$('order').value,year:$('cy').value,word:$('word').value,num:$('num').value,[$('field').value]:$('keyword').value.trim()};
 if(!Object.keys(p).some(k=>k!=='order'&&p[k]))return notice('請輸入關鍵字、日期、案號或選擇法院。');
 if(p.start&&p.end&&p.start>p.end)return notice('請確認日期先後順序。');
 query(p)
};
function chooseCourt(c){$('court').value=cityCourt[c];$('law').requestSubmit()}
$('resetLaw').onclick=()=>{serial++;$('law').reset();$('adv').open=false;lawResults(recent,recent.params,true)};
$('adv').ontoggle=()=>{if($('adv').open)expand(true)};
function tab(m){
 newsSeq++;term='';serial++;mode=m;area='';$('place').value='';$('suggest').replaceChildren();map.closePopup();expand(false);
 document.body.classList.toggle('judge',mode==='court');
 if(mode==='court')document.body.classList.remove('national');
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('on',b.dataset.tab===m);b.setAttribute('aria-pressed',b.dataset.tab===m)});
 $('area').hidden=m==='court';$('law').hidden=m!=='court';
 if(m==='court')$('resetLaw').click();else{options();render()}
 full();paint()
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
function state(){
 let keys=['crime','traffic','court','news','youth','archive','photos','watch','social','tracking'];
 const a=news.archive;
 $('archive-info').textContent=' 目前共 '+fmt(news.items.length)+' 篇。'+(a?'最近補查 '+a.year+' 年的'+a.region.split(' OR ').join('、')+'。':'');
 const bad=keys.some(k=>!status[k]?.ok||status[k].error);
 $('state').textContent=bad?'查核狀態':'來源與更新';$('info').querySelector('i').style.background=bad?'#e07834':'#18a478';
 $('status').innerHTML=keys.map((k,i)=>'<div class="meta"><span>'+['警政署犯罪','A1 死亡車禍','司法院首頁','近期新聞','未成年統計','歷年新聞','照片來源','案件後續報導','社群公開索引','法院歷審索引'][i]+'</span><small>'+(status[k]?.error?(k==='social'?'部分未更新 · 上次完整查詢 ':'更新失敗 · 上次成功 '):'')+esc(status[k]?.ok||'等待更新')+'</small></div>').join('')
}
$('info').onclick=()=>$('about').showModal();$('close').onclick=()=>$('about').close();
let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>{map.invalidateSize();area?fit(area):full();paint()},160)});
new ResizeObserver(()=>{map.invalidateSize({pan:false});if(!area)full();paint()}).observe($('map'));
state();full();tab(['#traffic','#court'].includes(location.hash)?location.hash.slice(1):'crime');document.querySelectorAll('[data-tab]').forEach(b=>b.disabled=false);
setInterval(async()=>{
 try{
  const next=await fetchJSON('data/status.json');
  if(JSON.stringify(status)===JSON.stringify(next))return;
  const isHome=lawPage===recent;
  [crime,traffic,recent,news,youth,decisions]=await Promise.all(['crime','traffic','recent','headlines','youth','decisions'].map(k=>fetchJSON('data/'+k+'.json')));
  status=next;state();
  if(mode!=='court'){
   const vals=['kind','year','quarter'].map(k=>$(k).value);options();$('kind').value=vals[0];updateYears();
   ['kind','year','quarter'].forEach((k,i)=>$(k).value=vals[i]);render()
  }else if(isHome)lawResults(recent,recent.params,true)
 }catch{}
},300000)
}
