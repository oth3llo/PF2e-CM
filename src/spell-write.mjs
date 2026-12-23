// Schritt "Zauber" des Stufenaufstiegs (Paket Zauber, Z-C). Liefert nur Daten, schreibt nichts: der Kern der Übernahme
// (Strang "Stufen auf den Bogen übernehmen") legt die Items an, setzt das Abschluss-Update, prüft und nimmt zurück.
// Form wie vereinbart: prepare(actor, level) -> {status, preview, creates, itemUpdates, actorUpdate, expected, journal}.
// Nie hp.value, nie Zaubereinträge löschen oder neu anlegen. Hinter der Welteinstellung `writeBuild` (setzt der Kern voraus).
import {slugOf} from './access.mjs';
import {spellFacts,levelNeeds,levelSlotsFor,readSpellPlan,levelSpellState} from './spell-plan.mjs';
import {classSpellcasting,spellKind,grantedRanks} from './spell-needs.mjs';
import {planSlotChange,findSlotEntry,slotUpdate,slotUndoPart,slotRestoreChecked,verifySlots,SLOT_REASON} from './spell-slots.mjs';

const entrySnapshots=actor=>(actor?.items?.contents??[]).filter(i=>i.type==='spellcastingEntry').map(i=>{const src=i._source??i;return {id:i.id,preparedType:src.system?.prepared?.value,flexible:src.system?.prepared?.flexible===true,tradition:src.system?.tradition?.value,slots:src.system?.slots??{}};});
const newId=()=>globalThis.foundry?.utils?.randomID?.()??Array.from({length:16},()=>'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random()*36)]).join('');

// `load(entry)` holt den Zauber aus dem Kompendium (Rückgabe: Dokument oder Quelle); Standard: fromUuid auf Pack und Id der Wahl.
const defaultLoad=async e=>{const doc=await globalThis.fromUuid?.(`Compendium.${e.pack}.Item.${e.id}`);return doc?.toObject?.()??doc??null;};

export async function prepareSpellStep(actor,level,{user=globalThis.game?.user,load=defaultLoad,makeId=newId}={}){
 const facts=spellFacts(actor),notes=[],result={status:'none',preview:[],creates:[],itemUpdates:[],actorUpdate:{},expected:{},journal:{},notes};
 if(!facts.classSlug||!classSpellcasting(facts.classSlug))return result;
 const blocked=(reason,extra={})=>({status:'blocked',reason,...extra,preview:[],creates:[],itemUpdates:[],actorUpdate:{},expected:{},journal:{},notes});
 const entries=entrySnapshots(actor),featSlugs=(actor.items?.contents??[]).filter(i=>i.type==='feat').map(slugOf);
 const def=classSpellcasting(facts.classSlug,facts),kind=spellKind({...def,slug:facts.classSlug});

 // 1. Plätze (nur Klassen mit geprüfter Tabelle).
 const slots=planSlotChange({classSlug:facts.classSlug,remaster:facts.remaster,battleCreed:facts.battleCreed,level,entries,featSlugs});
 if(slots.skip){notes.push({code:slots.skip,ranks:slots.ranks});}
 else{
  for(const w of slots.warnings)notes.push({code:w.code,rank:w.rank,max:w.max,table:w.table});
  if(slots.writes.length){
   result.itemUpdates.push(slotUpdate(slots.entryId,slots.writes));
   result.journal.spellSlots=slotUndoPart(slots.entryId,slots.writes);
   result.expected.slots={entryId:slots.entryId,writes:slots.writes,allBefore:structuredClone(entries.find(e=>e.id===slots.entryId)?.slots??{})};
   for(const w of slots.writes)result.preview.push({kind:'slots',rank:w.rank,from:w.before.max,to:w.after.max,change:w.kind});
  }
 }

 // 2. Gewählte Zauber der Stufe.
 const needs=levelNeeds(actor,level,{facts}),plan=readSpellPlan(actor,user);
 if(needs){
  const state=levelSpellState(actor,level,plan,{facts,needs});
  if(state.progress.open>0)return blocked('spells-open',{open:state.progress.open});
  if(state.progress.groups.some(g=>g.extra>0))return blocked('spells-extra');
  if(state.progress.signatureOpen.length)return blocked('signature-open',{ranks:state.progress.signatureOpen});
  const target=findSlotEntry(entries,def,level);
  if(!target.entry)return blocked(target.reason);
  if(facts.subclass){const gr=grantedRanks(facts.subclass.slug,facts.subclass.choice);for(const g of needs.groups)if(g.rank!=null&&g.rank>=0&&gr.includes(g.rank)&&g.source==='repertoire')notes.push({code:'granted-spell-missing',rank:g.rank});}
  const {slots:placed,orphans}=levelSlotsFor(needs,plan,level),known=new Set(facts.known),ids=[];
  if(orphans.length||placed.some(s=>!s.entry))return blocked('spells-mismatch');
  for(const s of placed){
   const e=s.entry;if(!e)continue;
   if(known.has(e.slug))return blocked('spell-known',{spell:e.name});
   const src=await load(e);if(!src||src.type!=='spell')return blocked('spell-missing',{spell:e.name});
   const item=structuredClone(src);item._id=makeId();delete item.ownership;delete item.folder;delete item.sort;
   item.system={...item.system,location:{...(item.system?.location??{}),value:target.entry.id}};
   if(kind==='repertoire'&&!e.cantrip&&e.slotRank>e.spellRank)item.system.location.heightenedLevel=e.slotRank;
   item._stats={...(item._stats??{}),compendiumSource:`Compendium.${e.pack}.Item.${e.id}`};
   result.creates.push(item);ids.push(item._id);known.add(e.slug);
   result.preview.push({kind:'spell',name:e.name,rank:e.slotRank,cantrip:!!e.cantrip,group:e.group});
  }
  // Signaturzauber: Kennzeichen am Item (angelegter Zauber oder vorhandenes Item).
  const sigs=plan.filter(e=>e.level===level&&e.group==='sig'),signed=[];
  for(const g of sigs){
   const created=result.creates.find(c=>(c.system?.slug??slugOf(c))===g.slug);
   if(created){created.system.location.signature=true;result.preview.push({kind:'signature',name:g.name,rank:g.slotRank});continue;}
   const have=(actor.items?.contents??[]).find(i=>i.type==='spell'&&slugOf(i)===g.slug&&(i._source??i).system?.location?.value===target.entry.id);
   if(!have||(have._source??have).system?.location?.signature===true)return blocked('signature-unresolved',{spell:g.name});
   result.itemUpdates.push({_id:have.id,'system.location.signature':true});signed.push(have.id);result.preview.push({kind:'signature',name:g.name,rank:g.slotRank});
  }
  if(signed.length)result.journal.signatureItems=signed;
  if(ids.length){result.journal.createdSpells=ids;result.expected.spells={entryId:target.entry.id,ids,slugs:result.creates.map(c=>c.system?.slug??slugOf(c))};}
 }
 result.level=level;result.status=result.creates.length||result.itemUpdates.length?'ok':'none';
 return result;
}

// Nach dem Schreiben: Plätze und Zauber-Items wie erwartet. Rückgabe {ok,problems}.
export function verifySpellWrites(actor,prepared){
 const problems=[],facts=spellFacts(actor);
 const sl=prepared?.expected?.slots;
 if(sl){const r=verifySlots({classSlug:facts.classSlug,remaster:facts.remaster,battleCreed:facts.battleCreed,entryId:sl.entryId,writes:sl.writes,entries:entrySnapshots(actor),allBefore:sl.allBefore,level:prepared.level});problems.push(...r.problems);}
 const sp=prepared?.expected?.spells;
 if(sp)for(const id of sp.ids){const item=actor.items?.get?.(id)??(actor.items?.contents??[]).find(i=>i.id===id);if(!item||item.type!=='spell'){problems.push(`spell-missing:${id}`);continue;}const loc=(item._source??item).system?.location?.value;if(loc!==sp.entryId)problems.push(`spell-entry:${id}`);}
 return {ok:!problems.length,problems};
}

// Rücknahme: Plätze zurück (Item-Update) und angelegte Zauber löschen. Daten für den Kern, ruft nichts auf.
export function revertSpellWrites(actor,journal){
 const items=actor?.items?.contents??[],itemUpdates=[],conflicts=[];
 const entry=entrySnapshots(actor).find(e=>e.id===journal?.spellSlots?.entryId);
 if(journal?.spellSlots){const r=slotRestoreChecked(journal.spellSlots,entry);if(r.update)itemUpdates.push(r.update);conflicts.push(...r.conflicts);}
 const deleteIds=(journal?.createdSpells??[]).filter(id=>items.some(i=>i.id===id&&i.type==='spell'));
 for(const id of journal?.signatureItems??[])if(items.some(i=>i.id===id&&!(deleteIds.includes(id))))itemUpdates.push({_id:id,'system.location.signature':false});
 return {itemUpdates,deleteIds,conflicts};
}
export {SLOT_REASON};
