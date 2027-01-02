// Babele translates pack indexes asynchronously. Foundry keeps an index that was read before that finished,
// so index reads wait for Babele. Some Babele builds do not expose game.babele.initialized, hence the hook is remembered.
let waiting=null;let readySeen=false;
try{globalThis.Hooks?.once?.('babele.ready',()=>{readySeen=true;});}catch{}
export function babelePending(game=globalThis.game){
 return Boolean(game?.modules?.get?.('babele')?.active)&&game?.babele?.initialized!==true&&!readySeen;
}
export function whenBabeleReady({game=globalThis.game,hooks=globalThis.Hooks,timeoutMs=30000}={}){
 if(!babelePending(game))return Promise.resolve(true);
 if(waiting)return waiting;
 waiting=new Promise(resolve=>{
  let done=false;
  const finish=value=>{if(done)return;done=true;waiting=null;clearTimeout(timer);resolve(value);};
  const timer=setTimeout(()=>finish(false),timeoutMs);
  try{hooks?.once?.('babele.ready',()=>finish(true));}catch{finish(false);}
 });
 return waiting;
}

// Players without the "browse files" permission make Babele fail to find its translation files, so the
// pack indexes stay English. The files themselves are plain static files, so they are read directly and
// applied to the index entries as "Deutsch / English" (what Babele's dual-language names look like).
const translationFiles=new Map();
function germanActive(game){return String(game?.i18n?.lang??'').startsWith('de')&&Boolean(game?.modules?.get?.('lang-de-pf2e')?.active);}
function loadTranslation(pack){
 const key=pack?.collection;if(!key)return Promise.resolve(null);
 if(!translationFiles.has(key)){
  translationFiles.set(key,(async()=>{
   try{const r=await fetch(`/modules/lang-de-pf2e/translation/de/compendium/${key}.json`);if(!r.ok)return null;const j=await r.json();return j?.entries??null;}catch{return null;}
  })());
 }
 return translationFiles.get(key);
}
export async function translatePackIndex(pack,index,game=globalThis.game){
 try{
  if(!germanActive(game)||!index)return index;
  const list=Array.from(index.contents??index.values?.()??index);
  if(!list.length)return index;
  const entries=await loadTranslation(pack);if(!entries)return index;
  for(const i of list){
   // Entries Babele (or an earlier call) already translated have originalName and a different name. Foundry reloads
   // index entries in place and resets the name while originalName stays, so only name !== originalName counts as done.
   const known=i?.flags?.babele?.originalName??i?.originalName;if(known&&i.name!==known)continue;
   const t=entries[i.name]?.name;if(!t||t===i.name)continue;
   const en=i.name;i.originalName=en;i.flags={...(i.flags??{}),babele:{...(i.flags?.babele??{}),originalName:en,translated:true}};i.name=`${t} / ${en}`;
  }
 }catch{}
 return index;
}

// German entry (name, description, ...) of a compendium document by its English name. Used for actor items that were
// written from the English compendium (no Babele on the writing client): their stored text stays English.
export async function translationEntry(pack,englishName,game=globalThis.game){
 try{if(!germanActive(game)||!englishName)return null;const entries=await loadTranslation(pack);return entries?.[englishName]??null;}catch{return null;}
}

// Items without a compendium source (for example a feat the system granted by name) cannot be matched by id.
// Their stored name is the English compendium name, so the translation file is asked for that name directly.
const NAMELESS_PACKS={feat:['pf2e.feats-srd','pf2e.classfeatures','pf2e.ancestryfeatures'],spell:['pf2e.spells-srd'],action:['pf2e.actionspf2e'],
 weapon:['pf2e.equipment-srd'],armor:['pf2e.equipment-srd'],equipment:['pf2e.equipment-srd'],consumable:['pf2e.equipment-srd'],shield:['pf2e.equipment-srd'],treasure:['pf2e.equipment-srd'],backpack:['pf2e.equipment-srd']};
const loaded=new Map();
export async function primeNameTables(items,game=globalThis.game){
 if(!germanActive(game))return false;
 const need=new Set();for(const i of items??[])for(const c of NAMELESS_PACKS[i?.type]??[])if(!loaded.has(c))need.add(c);
 if(!need.size)return false;
 await Promise.all([...need].map(async c=>{loaded.set(c,null);loaded.set(c,await loadTranslation({collection:c}))}));
 return true;
}
export function germanNameByEnglish(type,name,game=globalThis.game){
 if(!germanActive(game)||!name)return '';
 for(const c of NAMELESS_PACKS[type]??[]){const t=loaded.get(c)?.[name]?.name;if(t&&t!==name)return t;}
 return '';
}
