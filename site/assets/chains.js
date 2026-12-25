'use strict';
window.connectCases=(manual,db,courts,saved)=>{
 const built=new Map(manual.map(c=>[c.id,c]));
 const source='https://judgment.judicial.gov.tw/FJUD/data.aspx?ty=JD&id=';
 const briefCourt=name=>name.replace('臺灣','').replace('地方法院','地院').replace(/高等法院\s*(.+)分院/,'$1高分院').replace('高等法院','高院');
 const compactDay=c=>c.slice(0,4)+'-'+c.slice(4,6)+'-'+c.slice(6);
 for(const g of db.items){
   const editor=built.get(g.id);
   const base=editor||{id:g.id,events:[],tags:'',title:'',date:''};
   for(const old of g.aliases){
     if(saved[old]&&!saved[g.id])saved[g.id]=saved[old];
     delete saved[old];
   }
   base.aliases=g.aliases;
   const docs=g.codes.map(code=>{
     const [prefix,y,word,n,d]=code.split(',');
     const court=briefCourt(courts[prefix.slice(0,3)]||prefix);
     const label=prefix==='TPSM'?'最高法院':word.includes('更')?'更審':word.includes('上')?'二審':prefix[2]==='D'?'一審':'法院';
     const number=y+'年度'+word+'字第'+n+'號';
     base.tags+=' '+court+' '+number+' '+y+word+n+' '+(courts[prefix.slice(0,3)]||'');
     const result=code===g.codes.at(-1)&&g.outcome?'，'+g.outcome:'';
     return [compactDay(d),label,court+' '+number+'刑事判決'+result+'。',source+encodeURIComponent(code)];
   });
   base.docCount=docs.length;
   base.checked=g.checked;
   base.grouped=true;
   const known=new Set(base.events.map(e=>e[3]));
   const latest=docs.at(-1);
   const newer=!editor||latest[0]>base.date;
   const pending=g.state==='open'&&g.checked.slice(0,10)>base.date;
   const note=latest[2].replace(/刑事判決.*/,'');
   if(!editor){
     base.title=g.title;
     base.subtitle=note;
   }
   if(newer||pending){
     base.state=g.state;
     base.stage=g.stage;
     base.date=pending?g.checked.slice(0,10):latest[0];
     base.brief=g.state==='final'?'最高法院判決駁回上訴，僅指這次上訴範圍。':g.state==='open'?'司法院歷審欄標示已上訴至最高法院。':g.outcome==='發回更審'?'原判決遭撤銷發回，後續更審結果待確認。':g.outcome?g.outcome+'。其他部分及是否確定請查原文。':'已收錄'+latest[1]+'判決，後續上訴或確定情形尚待核對。';
     if(pending)base.events.push([base.date,'上訴中','查詢時，歷審欄標示最高法院審理中。',latest[3]]);
   }
   const releases=g.press.map(([when,url])=>[when,'法院新聞稿','依發布法院與正式案號連結，請查閱原文。',url]);
   for(const e of [...docs,...releases]){
     if(known.has(e[3]))continue;
     if(e[3].includes('judgment.judicial.gov.tw')&&base.events.some(r=>new URL(r[3]).searchParams.get('id')===new URL(e[3]).searchParams.get('id')))continue;
     known.add(e[3]);base.events.push(e);
   }
   base.events.sort((a,b)=>a[0].localeCompare(b[0]));
   base.hasNews=!!editor||g.press.length>0;
   if(g.title.includes('妨害性自主'))base.tags+=' 性侵';
   if(!editor&&g.codes.length>1&&base.state==='check'&&!g.outcome){
     const sequence=[...new Set(docs.map(e=>e[1]))].join('、');
     base.brief='已連結 '+g.codes.length+' 份判決（'+sequence+'）。後續結果待確認。';
   }
   built.set(base.id,base);
 }
 for(const r of manual)r.hasNews=true;
 return [...built.values()];
};
// One ordered list drives both the graphic and its supporting sources.
window.trialSteps=r=>{
 const steps=[];
 const icons={'案發':'search','偵查':'search','起訴':'paper','撤銷發回':'back','更一審':'back','更審':'back','判決確定':'done','執行':'done','保護管束':'done','上訴中':'appeal','最高法院':'law','三審':'law','二審':'appeal','法院新聞稿':'paper','延押消息':'paper'};
 for(const [day,stage,text,url] of [...r.events].sort((a,b)=>a[0].localeCompare(b[0]))){
   const label=stage==='最高法院'&&text.includes('發回更審')?'撤銷發回':stage;
   let step=steps.find(item=>item.day===day&&item.label===label);
   if(!step){
     step={label,day,icon:icons[label]||(/上訴/.test(label)?'appeal':/辯論終結|判決/.test(label)?'law':'court'),sources:[]};
     steps.push(step);
   }
   if(!step.sources.some(x=>x.url===url))step.sources.push({text,url});
 }
 if(r.state==='check'&&r.stage!=='撤銷發回')steps.push({label:'後續待確認',day:'',icon:'wait',sources:[],note:'目前尚無可確認的下一筆進度。'});
 if(r.state==='final'&&!steps.some(x=>x.label.includes('確定')))steps.push({label:r.stage,day:'',icon:'done',sources:[],note:r.brief});
 return steps;
};
