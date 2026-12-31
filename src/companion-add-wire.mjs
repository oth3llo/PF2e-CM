// Foundry-Anbindung: Gegenstück des Meisters auf den Tiergefährten legen (Logik: companion-add.mjs). Einstellung writeCompanion,
// Besitzer, vor dem Schreiben eine Sicherung; öffnet PF2e einen Dialog oder fehlt etwas, werden die neuen Items wieder entfernt.
import {guardedWrite} from './backup.mjs';
import {withLevelUpPrompts} from './levelup.mjs';
import {ADD_PACK,allowedSlug,MATURE,SPECIALIZED,EVOLUTION_PACK,evolutionSlugOk,evolutionSpecs,evolutionSelections,EVOLUTION_PREREQ} from './companion-add.mjs';
import {companionKind} from './companions.mjs';
import {ANIMAL_SPECIALIZATIONS} from './companion-dev.mjs';
import {withSelections} from './eidolon-choices.mjs';
import {raiseEnabled} from './eidolon-levelup-wire.mjs';

const sourceIdOf=i=>i.sourceId??i._stats?.compendiumSource??null;
async function sourceFor(slug){
 const pack=globalThis.game?.packs?.get(ADD_PACK);if(!pack)throw Error('Companion could not be changed.');
 const idx=await pack.getIndex({fields:['system.slug']});
 const e=Array.from(idx).find(i=>i.system?.slug===slug);if(!e)throw Error('Companion could not be changed.');
 const uuid=`Compendium.${pack.collection}.Item.${e._id}`;const d=await globalThis.fromUuid(uuid);
 if(!d||d.type!=='feat')throw Error('Companion could not be changed.');
 const o=d.toObject();o._stats??={};o._stats.compendiumSource=uuid;o._stats.duplicateSource=null;
 if((o.system.rules??[]).some(r=>r?.key==='ChoiceSet'))throw Error('Companion could not be changed.');
 return {uuid,data:o};
}
export async function addCounterpart(companion,slug,{now=Date.now()}={}){
 if(!raiseEnabled())throw Error('Writing is switched off.');
 if(!companion?.isOwner)throw Error('Character is not editable.');
 if(!allowedSlug(slug))throw Error('Companion could not be changed.');
 const {uuid,data}=await sourceFor(slug);
 if(companion.items.some(i=>sourceIdOf(i)===uuid||(i.system?.slug??i.slug)===slug))throw Error('Companion could not be changed.');
 const before=new Set(companion.items.map(i=>i.id));
 await guardedWrite(companion,{reason:'companion-add',risk:'risky',now},async()=>{
  const id=globalThis.foundry.utils.randomID();
  try{
   const {prompts}=await withLevelUpPrompts(undefined,()=>companion.createEmbeddedDocuments('Item',[{...data,_id:id}],{keepId:true}));
   if(prompts.length)throw Error('The change opened a dialog. Nothing was changed.');
   if(!companion.items.get(id))throw Error('Nothing was written.');
  }catch(e){
   const extra=companion.items.filter(i=>!before.has(i.id)).map(i=>i.id);
   if(extra.length)try{await companion.deleteEmbeddedDocuments('Item',extra);}catch(err){console.warn('companion add rollback',err);}
   throw e;
  }
 });
}

// Spezialisierungen: Talente aus AC-Feats mit bekanntem Slug und ohne eigene Wahl (ChoiceSet).
let specCache=null;
export async function specializationChoices(){
 if(specCache)return specCache;
 const pack=globalThis.game?.packs?.get(ADD_PACK);if(!pack)return [];
 const out=[];
 for(const d of await pack.getDocuments()){
  const slug=d.system?.slug;if(!ANIMAL_SPECIALIZATIONS.includes(slug))continue;
  if((d.system.rules??[]).some(r=>r?.key==='ChoiceSet'))continue;
  out.push({slug,name:d.name,uuid:`Compendium.${pack.collection}.Item.${d.id}`});
 }
 return specCache=out.sort((a,b)=>a.name.localeCompare(b.name));
}
/** mode 'first': "Specialized Animal Companion" mit vorbelegter Wahl (PF2e gewährt die Spezialisierung); 'more': direkt einbetten. */
export async function addSpecialization(companion,slug,mode,{now=Date.now()}={}){
 if(!raiseEnabled())throw Error('Writing is switched off.');
 if(!companion?.isOwner)throw Error('Character is not editable.');
 const spec=(await specializationChoices()).find(c=>c.slug===slug);if(!spec)throw Error('Companion could not be changed.');
 const have=new Set(companion.items.map(i=>String(i.slug??i.system?.slug??'')));
 if(have.has(slug)||!have.has(MATURE)||(mode==='more')!==have.has(SPECIALIZED))throw Error('Companion could not be changed.');
 const load=async uuid=>{const d=await globalThis.fromUuid(uuid);if(!d||d.type!=='feat')throw Error('Companion could not be changed.');const o=d.toObject();o._stats??={};o._stats.compendiumSource=uuid;o._stats.duplicateSource=null;return o;};
 let data;
 if(mode==='first'){const e=Array.from(await globalThis.game.packs.get(ADD_PACK).getIndex({fields:['system.slug']})).find(i=>i.system?.slug===SPECIALIZED);
  if(!e)throw Error('Companion could not be changed.');
  data=withSelections(await load(`Compendium.${ADD_PACK}.Item.${e._id}`),{benefit:spec.uuid});}
 else data=await load(spec.uuid);
 const before=new Set(companion.items.map(i=>i.id));
 await guardedWrite(companion,{reason:'companion-add',risk:'risky',now},async()=>{
  const id=globalThis.foundry.utils.randomID();
  try{
   const {prompts}=await withLevelUpPrompts(undefined,()=>companion.createEmbeddedDocuments('Item',[{...data,_id:id}],{keepId:true}));
   if(prompts.length)throw Error('The change opened a dialog. Nothing was changed.');
   if(!companion.items.get(id)||!companion.items.some(i=>(i.system?.slug??i.slug)===slug))throw Error('Nothing was written.');
  }catch(e){
   const extra=companion.items.filter(i=>!before.has(i.id)).map(i=>i.id);
   if(extra.length)try{await companion.deleteEmbeddedDocuments('Item',extra);}catch(err){console.warn('companion add rollback',err);}
   throw e;
  }
 });
}

// Entwicklungstalent des Eidolons: Gegenstück aus AC-Evolution-Feats. Wahlen vorbelegt, bei Dialog oder Fehlschlag Rückbau.
async function evolutionSource(slug){
 const pack=globalThis.game?.packs?.get(EVOLUTION_PACK);if(!pack||!evolutionSlugOk(slug))throw Error('Companion could not be changed.');
 const e=Array.from(await pack.getIndex({fields:['system.slug']})).find(i=>i.system?.slug===slug);if(!e)throw Error('Companion could not be changed.');
 const uuid=`Compendium.${pack.collection}.Item.${e._id}`;const d=await globalThis.fromUuid(uuid);
 if(!d||d.type!=='feat')throw Error('Companion could not be changed.');
 const o=d.toObject();o._stats??={};o._stats.compendiumSource=uuid;o._stats.duplicateSource=null;
 return {uuid,data:o};
}
const strikesOf=c=>c.items.filter(i=>i.type==='weapon'&&i.system?.category==='unarmed').map(i=>({key:String(i.slug??i.system?.slug??''),label:i.name})).filter(s=>s.key);
/** Für die Oberfläche: {name, specs} (specs leer = keine Wahl nötig). Wirft, wenn die Wahl nicht angeboten werden kann. */
export async function evolutionInfo(companion,slug){
 const {data}=await evolutionSource(slug);
 return {name:data.name,specs:evolutionSpecs(data,strikesOf(companion)),taken:takenDamage(companion)};
}
const takenDamage=c=>{const i=c.items.find(x=>(x.slug??x.system?.slug)==='energy-heart-cc');return i?.flags?.pf2e?.rulesSelections?.damageChoice??i?.system?.rules?.find?.(r=>r?.key==='ChoiceSet'&&r.flag==='damageChoice')?.selection??null;};
export async function addEvolution(companion,slug,picks={},{now=Date.now()}={}){
 if(!raiseEnabled())throw Error('Writing is switched off.');
 if(!companion?.isOwner||companionKind(companion)!=='eidolon')throw Error('Character is not editable.');
 const have=new Set(companion.items.map(i=>String(i.slug??i.system?.slug??'')));
 const pre=EVOLUTION_PREREQ[slug];
 if(have.has(slug)||(pre&&!have.has(pre)))throw Error('Companion could not be changed.');
 const {uuid,data}=await evolutionSource(slug);
 if(companion.items.some(i=>sourceIdOf(i)===uuid))throw Error('Companion could not be changed.');
 const specs=evolutionSpecs(data,strikesOf(companion));
 const r=evolutionSelections(specs,picks,{slug,taken:takenDamage(companion)});if(!r.ok)throw Error('Companion could not be changed.');
 const src=specs.length?withSelections(data,r.selections):data;
 const before=new Set(companion.items.map(i=>i.id));
 await guardedWrite(companion,{reason:'companion-add',risk:'risky',now},async()=>{
  const id=globalThis.foundry.utils.randomID();
  try{
   const {prompts}=await withLevelUpPrompts(undefined,()=>companion.createEmbeddedDocuments('Item',[{...src,_id:id}],{keepId:true}));
   if(prompts.length)throw Error('The change opened a dialog. Nothing was changed.');
   if(!companion.items.get(id))throw Error('Nothing was written.');
  }catch(e){
   const extra=companion.items.filter(i=>!before.has(i.id)).map(i=>i.id);
   if(extra.length)try{await companion.deleteEmbeddedDocuments('Item',extra);}catch(err){console.warn('companion add rollback',err);}
   throw e;
  }
 });
}
