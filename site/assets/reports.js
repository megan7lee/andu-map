'use strict';
(() => {
 const byId = id => document.getElementById(id);
 const gallery = byId('stories');
 const normalize = s => s.toLowerCase().replaceAll('台','臺').trim();
 function match(r,query) {
   const text=normalize([r.name,r.title,r.text,r.year,...r.keywords||[]].join(' '));
   return normalize(query).split(/\s+/).every(w=>text.includes(w));
 }
 const card = byId('feature');
 const make = (tag, text, cls) => {
   const el = document.createElement(tag);
   if (text) el.textContent = text;
   if (cls) el.className = cls;
   return el;
 };
 function link(url, title) {
   const a = make('a', title);
   a.href = url;
   if (url.startsWith('https://')) {
     a.target = '_blank';
     a.rel = 'noopener noreferrer';
   }
   return a;
 }
 function picture(r) {
   const box = make('figure');
   if (!r.ok) {
     box.append(make('small','資料照待複核'));
     return box;
   }
   const img = make('img');
   img.alt = r.name + '，' + r.caption;
   img.referrerPolicy = 'no-referrer';
   img.addEventListener('error',()=>box.replaceChildren(make('small','照片暫時無法載入')));
   img.src = r.photo;
   box.append(img);
   return box;
 }
 function credit(r, compact) {
   const foot = make('footer');
   if (!compact) foot.append(r.caption,make('br'));
   foot.append('圖／',link(r.commons,r.credit),' · ',link(r.licenseUrl,compact?'授權':r.license));
   return foot;
 }
 function showGallery(list, checked) {
   const filter = byId('filter');
   const cards = list.map(r=>{
     const item = make('article');
     item.id = r.id;
     const copy = make('div',null,'copy');
     const source = make('div',null,'source');
     source.append(link('./#'+(r.caseId||r.id),'查看案件進度'),'　',link(r.url, r.publisher+'報導'));
     copy.append(make('span',r.year+' 年 · '+r.stage,'year'),make('h2',r.name+(r.title.startsWith('涉')?'':'｜')+r.title),make('p',r.text),source,credit(r,false));
     item.append(picture(r),copy);
     gallery.append(item);
     return item;
   });
   byId('verification').textContent = checked ? '照片來源上次比對於 '+checked+'（台灣時間），'+list.filter(r=>r.ok).length+' 張通過。' : '暫時無法核對照片來源。';
   function apply() {
     let total = 0;
     for (const [i,item] of cards.entries()) {
       item.hidden = !match(list[i],filter.value);
       if (!item.hidden) total++;
     }
     byId('found').textContent=total+' 則報導';
     byId('none').hidden=total!==0;
   }
   filter.oninput = apply;
   byId('reset').onclick = ()=>{filter.value='';apply();filter.focus()};
   apply();
   function reveal() {
     gallery.querySelector('.selected')?.classList.remove('selected');
     if (!/^#case-\d+$/.test(location.hash)) return;
     const target=byId(location.hash.slice(1));
     if (target) {
       target.classList.add('selected');
       target.scrollIntoView({block:'center'});
     }
   }
   window.addEventListener('hashchange',reveal);
   reveal();
 }
 let rows = [],list = [], index = 0, query='', year='';
 function choose() {
   list=rows.filter(r=>r.ok && match(r,query) && (!year||r.year===year));
   if (!list.length) {card.hidden=true;return}
   index %= list.length;
   showFeature();
 }
 function showFeature() {
   if (!card || !list.length) return;
   const r = list[index];
   const head = make('div',null,'feature-head');
   head.append(link('reports.html','公眾人物專題 · '+(query?'符合 ':'全部 ')+list.length+' 則'),make('span','資料照與地點無關'));
   const copy = make('div',null,'feature-copy');
   const name = link('./#'+(r.caseId||r.id),r.name+(r.title.startsWith('涉')?'':'｜')+r.title);
   copy.append(name,make('div',r.year+' · '+r.stage),credit(r,true));
   byId('feature-item').replaceChildren(head,picture(r),copy);
   byId('feature-position').textContent = (index+1)+' / '+list.length;
   byId('prev-feature').parentElement.hidden=list.length===1;
   byId('feature-position').hidden=list.length===1;
   card.hidden=false;
 }
 const json = async path=>{
   const res = await fetch(path,{cache:'no-cache'});
   if (!res.ok) throw Error('Unavailable');
   return res.json();
 };
 async function load() {
   const [stories,proof,cases,db,courts] = await Promise.all([json('assets/stories.json'),json('data/verification.json').catch(()=>({})),json('assets/cases.json'),json('data/chains.json').catch(()=>null),json('assets/courts.json').catch(()=>({}))]);
   const progress=new Map((db?connectCases(cases,db,courts,{}):cases).map(c=>[c.id,c]));
   const age = Date.now()-Date.parse(proof.checked?.replace(' ','T')+':00+08:00');
   rows = stories.flatMap(r=>{
     const c=progress.get(r.caseId||r.id);
     if(!c?.events.length||c.photo!==r.id)return [];
     const stage=c.stage+(c.state==='open'?'，尚未定讞':c.state==='check'?'，後續待確認':'');
     return [{...r,stage,ok:age<7*86400000 && proof.versions?.[r.id]===r.sha1}];
   });
   if (gallery) showGallery(rows,proof.checked);
   else choose();
 }
 if (card) {
   card.addEventListener('filter-reports',e=>{
     query=e.detail.term;
     year=e.detail.year;
     index=0;
     choose();
   });
   byId('prev-feature').onclick=()=>{index=(index+list.length-1)%list.length;showFeature()};
   byId('next-feature').onclick=()=>{index=(index+1)%list.length;showFeature()};
   setInterval(()=>load().catch(()=>{card.hidden=true}), 30*60000);
 }
 load().catch(()=>{if (gallery) gallery.textContent='專題資料暫時無法載入，請稍後再試。'});
})();
