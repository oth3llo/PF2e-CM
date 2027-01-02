// Foundry-Anbindung für Vertraute (Logik und Prüfungen: familiar.mjs). Schreiben nur mit Einstellung writeCompanion
// (Welt, Standard aus), nur als Besitzer, vor Fähigkeiten-Änderungen eine Sicherung des Vertrauten.
import {ID,isBackupCopy} from './adapter.mjs';
import {visibleRows} from './source-filter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {guardedWrite} from './backup.mjs';
import {withLevelUpPrompts} from './levelup.mjs';
import {ABILITY_PACK,abilityState,checkAbilityDraft,checkAssign,checkMasterAbility,familiarsOf,freeFamiliars,masterIdOf,abilityItems,allowedAbilityUuid} from './familiar.mjs';

export const writeEnabled=()=>{try{return setupComplete()&&globalThis.game?.settings?.get?.(ID,'writeCompanion')===true;}catch{return false;}};
const sourceIdOf=i=>i.sourceId??i._stats?.compendiumSource??null;
const worldActors=()=>Array.from(globalThis.game?.actors?.contents??[]).filter(a=>!isBackupCopy(a));

/** Familiare des Charakters und freie Familiare, die der Spieler ihm zuordnen könnte. */
export function familiarsFor(master){
 const all=worldActors();
 return {mine:familiarsOf(all,master),free:freeFamiliars(all).filter(f=>f.isOwner)};
}
/** Von PF2e berechnete Zahl erlaubter Fähigkeiten (0, wenn der Charakter keinen Vertrauten hat). */
export const allowedCount=master=>Number(master?.system?.attributes?.familiarAbilities?.value??0);
export const stateFor=(familiar,master)=>abilityState(familiar,allowedCount(master));

/** Auswahlliste aus dem PF2e-Compendium: [{uuid, name}]. */
export async function abilityChoices(){
 const pack=globalThis.game?.packs?.get(ABILITY_PACK);if(!pack)return [];
 const index=await pack.getIndex({fields:['system.publication.title','system.source.value']});
 return visibleRows(Array.from(index)).map(i=>({uuid:`Compendium.${pack.collection}.Item.${i._id}`,name:i.name})).sort((a,b)=>a.name.localeCompare(b.name));
}
export const existingUuids=familiar=>new Set(abilityItems(familiar).map(sourceIdOf).filter(Boolean));

async function load(uuid){
 const d=await globalThis.fromUuid(uuid);if(!d||d.type!=='action')throw Error('Familiar ability could not be changed.');
 const o=d.toObject();delete o._id;o._stats??={};o._stats.compendiumSource=uuid;o._stats.duplicateSource=null;return o;
}
function mustWrite(f){
 if(!writeEnabled())throw Error('Writing is switched off.');
 if(!f?.isOwner)throw Error('Character is not editable.');
}

/** Fähigkeiten hinzufügen und entfernen, gesammelt in einem Schritt mit einer Sicherung. Bei Fehler oder Dialog werden neu angelegte Items wieder gelöscht. */
export async function applyAbilities(familiar,master,draft,{now=Date.now()}={}){
 mustWrite(familiar);
 if(masterIdOf(familiar)!==master?.id)throw Error('Familiar ability could not be changed.');
 const chk=checkAbilityDraft(stateFor(familiar,master),draft,{existingUuids:existingUuids(familiar)});
 if(!chk.ok)throw Error('Familiar ability could not be changed.');
 const sources=[];for(const u of chk.add)sources.push(await load(u));
 await guardedWrite(familiar,{reason:'familiar-abilities',risk:'risky',now},async()=>{
  let created=[];
  try{
   if(sources.length){
    const docs=sources.map(s=>({...s,_id:globalThis.foundry.utils.randomID()}));created=docs.map(d=>d._id);
    const {prompts}=await withLevelUpPrompts(undefined,()=>familiar.createEmbeddedDocuments('Item',docs,{keepId:true}));
    if(prompts.length)throw Error('The change opened a dialog. Nothing was changed.');
    if(created.some(id=>!familiar.items.get(id)))throw Error('Nothing was written.');
   }
   if(chk.remove.length)await familiar.deleteEmbeddedDocuments('Item',chk.remove);
  }catch(e){
   const left=created.filter(id=>familiar.items.get(id));
   if(left.length)try{await familiar.deleteEmbeddedDocuments('Item',left);}catch(err){console.warn(ID,'familiar rollback',err);}
   throw e;
  }
 });
 return {added:chk.add.length,removed:chk.remove.length};
}

export async function setMasterAbility(familiar,value){
 mustWrite(familiar);
 const c=checkMasterAbility(value);if(!c.ok)throw Error('Familiar ability could not be changed.');
 await familiar.update({'system.master.ability':c.value});
}

/** Einen freien Vertrauten dem Charakter zuordnen. Ein Vertrauter, dessen Meister noch existiert, wird nicht umgehängt. */
export async function assignFamiliar(familiar,master){
 if(!writeEnabled())throw Error('Writing is switched off.');
 const c=checkAssign(familiar,master,{actors:worldActors(),owns:a=>Boolean(a?.isOwner)});
 if(!c.ok)throw Error('Familiar could not be assigned.');
 await guardedWrite(familiar,{reason:'familiar-assign',risk:'routine'},()=>familiar.update({'system.master.id':master.id}));
 if(masterIdOf(familiar)!==master.id)throw Error('Familiar could not be assigned.');
}
/** Zuordnung lösen (Besitzer von Vertrautem und Meister). */
export async function releaseFamiliar(familiar,master){
 if(!writeEnabled())throw Error('Writing is switched off.');
 if(!familiar?.isOwner||!master?.isOwner||masterIdOf(familiar)!==master.id)throw Error('Familiar could not be assigned.');
 await familiar.update({'system.master.id':null,'system.master.ability':null});
 if(master.familiar===familiar)master.familiar=null;
}
export {allowedAbilityUuid};
