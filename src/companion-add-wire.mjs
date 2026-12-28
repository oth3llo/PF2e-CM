// Foundry-Anbindung: Gegenstück des Meisters auf den Tiergefährten legen (Logik: companion-add.mjs). Einstellung writeCompanion,
// Besitzer, vor dem Schreiben eine Sicherung; öffnet PF2e einen Dialog oder fehlt etwas, werden die neuen Items wieder entfernt.
import {guardedWrite} from './backup.mjs';
import {withPromptGuard} from './levelup.mjs';
import {ADD_PACK,allowedSlug} from './companion-add.mjs';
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
   const {prompts}=await withPromptGuard(()=>companion.createEmbeddedDocuments('Item',[{...data,_id:id}],{keepId:true}));
   if(prompts.length)throw Error('The change opened a dialog. Nothing was changed.');
   if(!companion.items.get(id))throw Error('Nothing was written.');
  }catch(e){
   const extra=companion.items.filter(i=>!before.has(i.id)).map(i=>i.id);
   if(extra.length)try{await companion.deleteEmbeddedDocuments('Item',extra);}catch(err){console.warn('companion add rollback',err);}
   throw e;
  }
 });
}
