'use strict';
if(['#court','#traffic'].includes(location.hash))location.replace('map.html'+location.hash);
const $=id=>document.getElementById(id);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=async file=>{const r=await fetch(file,{cache:'no-cache'});if(!r.ok)throw Error(file);return r.json()};
const norm=x=>x.toLowerCase().replaceAll('台','臺').replace(/[，、\s｜·]+/g,'');
const match=(s,q)=>q.split(/\s+/).every(w=>{
 const text=norm(s),word=norm(w);
 if(text.includes(word))return true;
 // Support short location + incident searches with intervening district names.
 return word.length>=4&&text.includes(word.slice(0,2))&&text.includes(word.slice(2));
});
const views=[...$('views').children];
for(const btn of views)btn.disabled=true;
const savedKey='andu.saved.v1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(savedKey)||'{}')||{}}catch{}
let view='cases',limit=20,records=[],index=[],proof={},photos={},opened=new Set(),newsTime='',newsDown=false;
const hash=()=>location.hash.slice(1);
const external=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>';
const host=url=>({'www.judicial.gov.tw':'法院新聞稿','judgment.judicial.gov.tw':'裁判原文','www.cna.com.tw':'中央社','news.pts.org.tw':'公視新聞','www.taisounds.com':'太報'}[new URL(url).hostname]||'來源');
const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z" stroke-linejoin="round"/></svg>';
function remember(){
 try{localStorage.setItem(savedKey,JSON.stringify(saved))}catch{$('hint').textContent='瀏覽器停用了儲存，關注紀錄僅在本次瀏覽有效。'}
}
function starButton(r){
 const on=Object.hasOwn(saved,r.id),label=(on?'取消關注':'加入關注')+'「'+r.title+'」';
 return '<button class="star" title="'+esc(label)+'" aria-label="'+esc(label)+'" data-star="'+r.id+'" aria-pressed="'+on+'">'+star+'</button>';
}
const elapsed=r=>Math.floor((Date.now()-Date.parse(r.date+'T00:00:00+08:00'))/86400000);
const overdue=r=>r.state!=='final'&&elapsed(r)>30;
function dateLabel(r){
 const days=elapsed(r);
 const stale=overdue(r);
 const age=days===0?'今天':days===1?'昨天':days>1?days+' 天前':'';
 return '<div class="date"><time>'+esc(r.date)+'</time><small class="'+(stale?'stale':'')+'">'+(stale?days+' 天無新進度':r.state==='final'&&days>90?'':age)+'</small></div>';
}
function historyPanel(r){
 const file=photos[r.photo];
 const photo=file?'<a href="reports.html#'+r.photo+'">照片出處與授權</a>':'';
 const events=[...r.events].reverse().map(([date,stage,text,url])=>'<li><time>'+date+'</time><strong>'+esc(stage)+'</strong><p>'+esc(text)+'</p>'+external(url,host(url))+'</li>').join('');
 const leads=index.filter(x=>x[5]?.case===r.id&&x[0]>r.date);
 return '<div class="history" id="log-'+r.id+'" '+(opened.has(r.id)?'':'hidden')+'><h2>歷次進度</h2><ol>'+events+'</ol>'+
 (leads.length?'<p class="flag">可能相關的新報導，尚待核對</p>'+leads.slice(0,4).map(x=>external(x[4],x[0]+' '+x[3])).join('　'):'')+
 '<div class="actions"><button data-share="'+r.id+'">複製此案連結</button>'+photo+'<a href="process.html'+(r.id==='school'?'?type=youth':'')+'">審理流程說明</a></div></div>';
}
function caseRow(r){
 const file=photos[r.photo],ok=file&&proof.versions?.[r.id]===file.sha1&&Date.now()-Date.parse(proof.checked.replace(' ','T')+':00+08:00')<604800000;
 const show=opened.has(r.id);
 const label={open:'尚未定讞',final:'裁判已確定',check:'後續待確認'}[r.state];
 const fresh=saved[r.id]&&saved[r.id]<r.date;
 const leads=index.some(x=>x[5]?.case===r.id&&x[0]>r.date);
 return '<article id="'+r.id+'" class="entry '+r.state+(show?' expanded':'')+'"><div class="row">'+
 '<button class="title" aria-controls="log-'+r.id+'" aria-expanded="'+show+'" data-open="'+r.id+'"><i class="chev"></i>'+
 (ok?'<img alt="'+esc(file.name)+'資料照" src="'+esc(file.photo)+'" referrerpolicy="no-referrer">':'')+
 '<span>'+esc(r.title)+(ok?'<small class="credit">圖／'+esc(file.credit)+' · '+esc(file.license)+'</small>':'')+
 (leads?'<small class="flag">新報導待核對</small>':fresh?'<small class="flag">有新進度</small>':'')+'</span></button>'+
 '<div class="phase"><span class="stage">'+esc(r.stage)+'</span><small>'+label+'</small></div>'+
 '<p class="brief">'+esc(r.brief)+'</p>'+dateLabel(r)+starButton(r)+'</div>'+historyPanel(r)+'</article>';
}
function newsRow([date,city,tags,source,url,meta]){
 if(meta?.confirmed){
  const r=records.find(item=>item.id===meta.confirmed);
  return '<article class="entry news '+r.state+' linked"><div class="row"><div class="title"><span>'+external(url,r.title)+'<small>'+esc(source)+' · '+esc(meta.event)+'</small></span></div>'+
   '<div class="phase"><a class="stage" href="#'+r.id+'">'+esc(r.stage)+'</a><small>'+(r.state==='final'?'裁判已確定':r.state==='open'?'尚未定讞':'後續待確認')+'</small></div>'+
   '<div class="brief">'+esc(r.brief)+'<small><a href="#'+r.id+'">查看歷次進度</a></small></div><time class="date">'+date+'</time><span></span></div></article>';
 }
 const possible=records.find(r=>r.id===meta?.case);
 const clue=meta?.reported||tags.split(' · ').find(t=>['一審','二審','三審','起訴','定讞','上訴','判刑','無罪','宣判'].includes(t));
 return '<article class="entry news"><div class="row"><div class="title"><span>'+external(url,(city||'地區未明')+' · '+tags)+'<small>'+esc(source)+'</small></span></div>'+
 '<div class="phase"><span class="stage">進度待核對</span></div><div class="brief">'+
 (clue?'報導提及「'+esc(clue)+'」':'暫無可確認的審理資料')+
 (possible?'<small>可能相關　<a href="#'+possible.id+'">'+esc(possible.title)+'</a></small>':'')+
 '</div><time class="date">'+date+'</time><span></span></div></article>';
}
function render(){
 const q=$('q').value.trim(),isNews=view==='news',state=$('state').value;
 let list=isNews?index.filter(x=>match(x.slice(0,4).join(' '),q)&&(!$('linkage').value||($('linkage').value==='linked')===!!x[5]?.confirmed)):records.filter(r=>
   (view!=='saved'||Object.hasOwn(saved,r.id))&&(!state||state===r.state||(state==='stale'&&overdue(r)))&&match([r.title,r.tags,r.stage,r.brief,...r.events.map(x=>x.slice(0,3).join(' '))].join(' '),q));
 list.sort((a,b)=>(isNews?b[0].localeCompare(a[0]):b.date.localeCompare(a.date))*($('sort').value==='old'?-1:1));
 const nums={cases:records.length,news:index.length,saved:records.filter(r=>Object.hasOwn(saved,r.id)).length};
 for(const btn of $('views').children){btn.setAttribute('aria-pressed',view===btn.dataset.view);btn.querySelector('span').textContent=nums[btn.dataset.view]}
 $('state').hidden=isNews;$('linkage').hidden=!isNews;
 $('heading').textContent=isNews?'新聞標籤與媒體':'案件';
 $('last').textContent=isNews?'最近進展或報導線索':'最近進展';
 document.querySelector('.labels span:last-child').textContent=isNews?'':'關注';
 const summary=isNews?list.length+' 筆來源 · '+list.filter(x=>x[5]?.confirmed).length+' 筆已對應案件':list.length+' 案  ·  '+list.filter(r=>r.state==='open').length+' 案審理中  ·  '+list.filter(r=>r.state==='check').length+' 案後續待確認';
 $('stats').innerHTML='<span>'+summary+'</span><span>'+(q||state&&!isNews||isNews&&$('linkage').value?'<button data-reset>清除篩選</button>　':'')+(view==='saved'?'關注清單僅儲存在本機瀏覽器':newsDown?'新聞索引暫時無法載入':'新聞檢查時間　'+esc(newsTime))+'</span>';
 $('items').innerHTML=list.slice(0,limit).map(isNews?newsRow:caseRow).join('')||
  '<div class="empty">'+(view==='saved'&&!nums.saved?'點選案件旁的書籤，就能在這裡查看後續消息。':isNews?'沒有符合的新聞標籤。':'沒有符合的追蹤案件。')+
  '<button data-alternate>'+(view==='cases'?'搜尋新聞索引':'回到追蹤案件')+'</button></div>';
 $('more').innerHTML=list.length>limit?'<button data-more>再顯示 '+Math.min(20,list.length-limit)+' 筆</button>':'';
}
function switchTo(next){
 view=next;limit=20;opened.clear();$('state').value='';$('sort').value='recent';
 history.replaceState(null,'',location.pathname+(next==='cases'?'':'#'+next));
 render();
}
function route(){
 const id=hash();
 if(!id){view='cases';opened.clear();render();return}
 if(id==='news'||id==='saved'){view=id;render();return}
 const r=records.find(r=>r.id===id);
 if(!r)return;
 view='cases';$('state').value='';$('q').value='';limit=Math.max(20,records.length);opened=new Set([id]);
 if(saved[id]){saved[id]=r.date;remember()}
 render();$(id).scrollIntoView({block:'start'});
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');
 const a=e.target.closest('article');
 if(!b&&(!a||a.classList.contains('news')||!e.target.closest('.row')||window.getSelection().toString()))return;
 const d=b?.dataset||{};
 if(d.view){switchTo(d.view);return}
 if('alternate' in d){switchTo(view==='cases'?'news':'cases');return}
 if('reset' in d){$('linkage').value='';$('q').value='';$('state').value='';render();return}
 if('more' in d){limit+=20;render();return}
 if(!a)return;
 const id=a.id,r=records.find(x=>x.id===id);
 if(d.star){
  if(saved[id])delete saved[id];else saved[id]=r.date;
  remember();render();$(id)?.querySelector('.star').focus({preventScroll:true});return
 }
 if(d.share){
  const u=new URL(location.href);u.search='';u.hash=id;
  try{await navigator.clipboard.writeText(u.href);b.textContent='已複製連結'}catch{window.prompt('此案連結',u.href)}
  return
 }
 const on=!opened.has(id);
 if(on){opened.add(id);if(saved[id]){saved[id]=r.date;remember()}}else opened.delete(id);
 a.classList.toggle('expanded',on);a.querySelector('.title').setAttribute('aria-expanded',on);$('log-'+id).hidden=!on;
 if(on&&saved[id]&&a.querySelector('.flag')?.textContent==='有新進度')a.querySelector('.flag').remove();
});
$('items').addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true},true);
$('q').oninput=$('linkage').onchange=$('state').onchange=$('sort').onchange=()=>{limit=20;render()};
window.addEventListener('hashchange',route);
async function load(){
 const [cases,news,stories,verification]=await Promise.all([read('assets/cases.json'),read('data/headlines.json').catch(()=>null),read('assets/stories.json').catch(()=>[]),read('data/verification.json').catch(()=>({}))]);
 records=cases;
 const sources=new Map();
 for(const r of cases)for(const [when,stage,desc,url] of r.events){
   const date=url.match(/cna.com.tw\/news\/\w+\/(\d{4})(\d{2})(\d{2})/);
   const key=date?date.slice(1).join('-'):when;
   sources.set(url,[key,r.tags,r.title,host(url),url,{confirmed:r.id,event:stage}]);
 }
 index=[...sources.values(),...(news?.items||[])];newsTime=news?.checked||'';newsDown=!news;
 photos=Object.fromEntries(stories.map(s=>[s.id,s]));proof=verification;
 const keyword=new URLSearchParams(location.search).get('q');
 if(keyword)$('q').value=keyword.slice(0,120);
 for(const btn of views)btn.disabled=false;
 if(['news','saved'].includes(hash())||records.some(r=>r.id===hash()))route();else render();
}
load().catch(()=>{$('items').textContent='資料暫時無法載入，請稍後重新整理。'});
