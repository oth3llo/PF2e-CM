// Persistent copy of the slim, translated compendium rows (IndexedDB). Fetching them from Foundry takes
// seconds on a phone, so they are read once and kept until the system, a module, the language or the
// pack size changes. Every failure falls back to reading the pack as before.
const DB='pf2e-mobile-player',STORE='pack-rows',FORMAT=1;
let opened;
function db(idb=globalThis.indexedDB){
 if(!idb)return Promise.resolve(null);
 if(!opened)opened=new Promise(resolve=>{try{const r=idb.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);r.onblocked=()=>resolve(null);}catch{resolve(null);}});
 return opened;
}
function request(mode,run){return db().then(d=>d?new Promise(resolve=>{try{const tx=d.transaction(STORE,mode);const r=run(tx.objectStore(STORE));tx.oncomplete=()=>resolve(r?.result??true);tx.onerror=tx.onabort=()=>resolve(null);}catch{resolve(null);}}):null);}
// The key must not depend on translated content: it is formed before Babele finishes.
export function cacheStamp(pack,game=globalThis.game){
 const version=id=>game?.modules?.get?.(id)?.version??'';const owner=pack?.metadata?.packageName;
 return JSON.stringify([FORMAT,game?.system?.version??'',game?.version??'',game?.i18n?.lang??'',version('pf2e-mobile-player'),version('babele'),version('lang-de-pf2e'),owner&&owner!==game?.system?.id?version(owner):'',pack?.index?.size??-1]);
}
export async function readRows(pack,stamp){const v=await request('readonly',s=>s.get(pack.collection));return v&&v.stamp===stamp&&Array.isArray(v.rows)?v.rows:null;}
export function writeRows(pack,stamp,rows){return request('readwrite',s=>s.put({stamp,rows},pack.collection));}
export function clearRows(){return request('readwrite',s=>s.clear());}
