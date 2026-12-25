'use strict';
const paths=[
[
 ['偵查','檢察官與司法警察','警方調查、蒐集證據後可移送檢察官。檢察官也可因告訴、告發或自行發現犯罪嫌疑而開始偵查。','報案或移送只是啟動調查，尚未認定有罪。',[[1,'檢察官偵查終結']]],
 ['起訴或其他處分','檢察署','檢察官依調查結果決定是否起訴。符合法定條件時，也可能聲請簡易判決處刑，或作成不起訴、緩起訴處分。','不起訴與緩起訴可能在此分流，不會一律進入法院審判。',[[2,'提起公訴'],[4,'聲請簡易判決處刑']]],
 ['準備程序','第一審法院','法院可以在審判前整理爭點，確認當事人對起訴事實的意見、要調查的證據與審理方式。','依案件情形，可能進入通常審判、簡式審判或其他程序。',[[3,'通常審判']]],
 ['開庭審理','審判庭','法院告知權利、聽取陳述，調查證據與訊問證人，讓檢辯雙方辯論，並給被告最後陳述的機會。','這是通常程序的概略順序。一案可能開庭多次。',[[4,'作成裁判']]],
 ['判決','第一審法院','法院可能判有罪、無罪，或作成免訴、不受理等判決。判決書的主文列出裁判結果，理由則說明判斷依據。','簡易程序可能不經通常審判直接判決。第一審判決仍可能變動。',[[5,'依法提起上訴'],[6,'無上訴且判決確定']]],
 ['上訴審','第二審及依法可上訴的第三審','第二審可審查事實及法律。第三審有法定限制，原則上以違背法令為上訴理由。法院可能駁回、撤銷改判或發回。','並非每案都能上訴到第三審。發回後須看裁判指定的法院與程序。',[[3,'發回後重新審理'],[6,'裁判確定']]],
 ['確定與執行','法院與檢察署','判決不得再以通常上訴爭執時即告確定。有罪判決如有刑罰須執行，原則上由檢察官指揮執行。','無罪確定沒有該項刑罰要執行。再審等非常救濟另有法定條件。',[]]
],[
 ['法院調查','少年法院或少年法庭','少年事件的少年指滿 12 歲、未滿 18 歲者。法院受理後可由少年調查官了解事件經過、家庭、就學及生活環境，提出調查報告。','此處介紹少年保護事件的常見流程，和一般成人刑事程序不同。',[[1,'調查後的決定']]],
 ['程序分流','少年法院或少年法庭','依調查結果，法院可裁定開始審理或不付審理。符合法定條件的案件，可能移送檢察官。','移送檢察官後會進入另一條處理路徑，並不表示少年已被定罪。',[[2,'開始保護事件審理'],[0,'移送檢察官，參考刑事偵查',0]]],
 ['保護事件審理','少年法庭','法官聽取少年、法定代理人等參與者的意見，調查事件與輔導需要，決定是否給予保護處分。','少年保護事件原則上不公開審理，不能用公開裁判搜尋結果推斷特定少年身分。',[[3,'作成裁定']]],
 ['裁定與救濟','少年法院或少年法庭','法院可視情況裁定不付保護處分，或選擇訓誡、保護管束、安置輔導、感化教育等保護處分。','保護處分與刑罰不同。對裁定不服時，應查看裁定末尾的救濟教示。',[[4,'保護處分確定']]],
 ['執行與輔導','法官、少年保護官或相關機構','依保護處分種類，由法官、少年保護官或受託機構等執行，提供相應的生活輔導、安置或教育。','執行的方式與期間視個案裁定及後續情形而定。',[]]
]];
const el=id=>document.getElementById(id),params=new URLSearchParams(location.search);
let which=params.get('type')==='youth'?1:0;
const doc=params.get('doc');
if(doc){el('context').hidden=false;el('context').textContent='所選文書　'+doc.slice(0,130)+'。下方是通用流程，不代表本案進度。'}
el('back').onclick=()=>{if(document.referrer.startsWith(location.origin+'/'))history.back();else location.href='map.html'};
function show(){
 const list=paths[which];
 el('regular').setAttribute('aria-pressed',which===0);
 el('teen').setAttribute('aria-pressed',which===1);
 const icons=which?['search','branch','court','law','done']:['search','paper','list','court','law','appeal','done'];
 el('steps').innerHTML=list.map(([name,who,description,note,choices],i)=>{
   const links=choices.length?choices:[[0,'回到第一步']];
   const routes=links.map(([to,label,kind=which])=>'<button data-flow="'+kind+'" data-to="'+to+'">'+label+' '+(kind!==which?'↗':to>i?'↓':'↑')+'</button>').join('');
   return '<li tabindex="-1" aria-labelledby="step-'+i+'"><i>'+stepIcon(icons[i])+'</i>'+
    '<div class="label"><small>階段 '+String(i+1).padStart(2,'0')+'</small><h2 id="step-'+i+'">'+name+'</h2><span>'+who+'</span></div>'+
    '<div class="detail"><p>'+description+'</p><p class="note">'+note+'</p><div class="routes" aria-label="可能的下一步">'+routes+'</div></div></li>';
 }).join('');
}
function change(kind){
 which=kind;
 const url=new URL(location.href);
 if(which)url.searchParams.set('type','youth');
 else url.searchParams.delete('type');
 history.replaceState(null,'',url);
 show();
}
el('steps').onclick=event=>{
 const target=event.target.closest('button[data-to]');
 if(!target)return;
 const {flow,to}=target.dataset;
 if(+flow!==which)change(+flow);
 const next=el('steps').children[+to];
 next.focus({preventScroll:true});
 next.scrollIntoView({block:'start'});
};
el('teen').onclick=()=>change(1);
el('regular').onclick=()=>change(0);
show();
