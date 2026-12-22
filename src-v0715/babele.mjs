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
