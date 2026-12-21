// Suppress only the minimum screen/viewport warning on mobile player clients.
export function resolutionWarning(text){
 const s=String(text??'').replace(/\s+/g,' ').toLowerCase();
 if (/^foundry virtual tabletop requires a usable window (?:dimension|deimension)s? of 1024\s*px by 768\s*px or greater\b/.test(s)) return true;
 const subject=/(screen|display|viewport|window|bildschirm|fenster|anzeige|auflösung|aufloesung)/.test(s);
 const minimum=/(minimum|at least|too small|below|smaller than|requires|mindestens|mindest|zu klein|unterschreit|benötigt|erfordert)/.test(s);
 const specific=/(resolution|viewport|screen size|window size|auflösung|aufloesung|bildschirmgröße|fenstergröße|sichtbereich)/.test(s);
 return subject&&minimum&&specific&&(/foundry|virtual tabletop|\d{3,4}\s*(?:px|pixel|x|×)|mindestauflösung|minimum screen resolution|minimum viewport/.test(s));
}
export function mobileDevice(nav=globalThis.navigator,screen=globalThis.screen){return /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent??'')||((nav?.maxTouchPoints??0)>1 && /Mac/i.test(nav?.platform??'') && Math.min(screen?.width??Infinity,screen?.height??Infinity)<=1200);}
const allowed=()=>mobileDevice()&&globalThis.game?.system?.id==='pf2e'&&globalThis.game?.user?.isGM===false;
let observer;
const patched=new WeakSet();
export function installResolutionFilter(){
 if(!mobileDevice())return;
 const notifications=globalThis.ui?.notifications;
 if(notifications&&typeof notifications.notify==='function'&&!patched.has(notifications)){
  const original=notifications.notify;
  try{notifications.notify=function(message,type,options){
   const i18n=globalThis.game?.i18n;let localized=message;
   if(typeof message==='string'){try{localized=options?.format?i18n?.format?.(message,options.format)??message:i18n?.localize?.(message)??message;}catch{}}
   const result=original.call(this,message,type,options);
   if(allowed()&&['warning','warn','error'].includes(result?.type??type)&&resolutionWarning(result?.message??localized)){
    result?.element?.style?.setProperty('display','none','important');
    if(typeof this.remove==='function'&&result!=null){try{this.remove(result);}catch{}}
   }
   return result;
  };patched.add(notifications);}catch{/* DOM fallback below */}
 }
 if(typeof document==='undefined'||!document.documentElement)return;
 const scan=()=>{if(!allowed())return;for(const n of document.querySelectorAll('#notifications .notification, #notifications li, .notifications .notification, .notifications li, [role="alert"].notification, #notifications [role="alert"]')){if(resolutionWarning(n.textContent))n.style.setProperty('display','none','important');}};
 scan();if(!observer&&typeof MutationObserver!=='undefined'){observer=new MutationObserver(scan);observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});}
}
