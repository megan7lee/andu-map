'use strict';
(()=>{
 const block=document.querySelector('.visits');
 if(!block||location.pathname.endsWith('/andu-map/')&&['#traffic','#court'].includes(location.hash))return;
 const url='https://andu-views-tw.syrupy-crown-7602.chatgpt.site/views';
 const online=location.origin==='https://megan7lee.github.io';
 const fmt=n=>n.toLocaleString('zh-TW');
 async function display(count=false){
  try{
   const res=await fetch(url,{method:count&&online?'POST':'GET',mode:'cors',referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(11000)});
   if(!res.ok)throw Error();
   const {since,today,total}=await res.json();
   if(!Number.isSafeInteger(today)||!Number.isSafeInteger(total)||total<today)throw Error();
   block.querySelector('[data-today]').textContent=fmt(today);
   block.querySelector('[data-total]').textContent=fmt(total);
   block.title=(since?'自 '+since+' 起統計。':'')+'每次開啟或重新整理頁面計一次，台灣時間午夜換日。';
  }catch{
   block.title='瀏覽統計暫時無法讀取。';
   if(count)setTimeout(()=>display(),6000);
  }
 }
 const start=()=>{display(true);setInterval(()=>{if(!document.hidden)display()},120000)};
 if(document.prerendering)document.addEventListener('prerenderingchange',start,{once:true});
 else start();
 window.addEventListener('pageshow',e=>{if(e.persisted)display()});
})();
