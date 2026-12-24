const cards=[...document.querySelectorAll('article')], filter=document.querySelector('#filter');
function apply(){
 const words=filter.value.trim().replaceAll('台','臺').split(/\s+/);
 let total=0;
 for(const card of cards){
   const s=card.querySelector('.copy').textContent.replaceAll('台','臺');
   card.hidden=!words.every(w=>s.includes(w));if(!card.hidden)total++;
 }
 document.querySelector('#found').textContent=total+' 則報導';
 document.querySelector('#none').hidden=total!==0
}
for(const img of document.images){
 const fail=()=>{img.hidden=true;img.nextElementSibling.hidden=false};
 img.addEventListener('error',fail);
 if(img.complete&&!img.naturalWidth)fail()
}
filter.oninput=apply;
document.querySelector('#reset').onclick=()=>{filter.value='';apply();filter.focus()};
apply();
