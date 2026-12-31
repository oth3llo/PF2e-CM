// Schritt "Zauber" des Stufenaufstiegs (Paket Zauber, Z-C). Liefert nur Daten, schreibt nichts: der Kern der Übernahme
// (Strang "Stufen auf den Bogen übernehmen") legt die Items an, setzt das Abschluss-Update, prüft und nimmt zurück.
// Form wie vereinbart: prepare(actor, level) -> {status, preview, creates, itemUpdates, actorUpdate, expected, journal}.
// Nie hp.value, nie Zaubereinträge löschen oder neu anlegen. Hinter der Welteinstellung `writeBuild` (setzt der Kern voraus).
import {slugOf} from './access.mjs';
import {readPlan} from './planner.mjs';
import {focusWanted,parseGranted,parseGrantedVariant,bloodlineVariant,domainOf} from './focus-spells.mjs';
import {parseSchool} from './l1-extras.mjs';
import {spellFacts,levelNeeds,levelSlotsFor,readSpellPlan,levelSpellState} from './spell-plan.mjs';
import {classSpellcasting,spellKind,grantedRanks} from './spell-needs.mjs';
import {FOCUS_CHOICES} from './focus-choices.mjs';
import {entryData} from './abc-write.mjs';
import {planSlotChange,findSlotEntry,slotUpdate,slotUndoPart,slotRestoreChecked,verifySlots,SLOT_REASON} from './spell-slots.mjs';

const entrySnapshots=actor=>(actor?.items?.contents??[]).filter(i=>i.type==='spellcastingEntry').map(i=>{const src=i._source??i;return {id:i.id,preparedType:src.system?.prepared?.value,flexible:src.system?.prepared?.flexible===true,tradition:src.system?.tradition?.value,slots:src.system?.slots??{}};});
const uuidEntry=u=>{const m=/^Compendium\.([^.]+\.[^.]+)\.Item\.(.+)$/.exec(String(u));return m?{pack:m[1],id:m[2],uuid:u}:null;};
const spellCopy=(src,entryId,makeId,uuid)=>{const item=structuredClone(src);item._id=makeId();delete item.ownership;delete item.folder;delete item.sort;item.system={...item.system,location:{...(item.system?.location??{}),value:entryId}};item._stats={...(item._stats??{}),compendiumSource:uuid};return item;};
const tagged=(items,tag)=>items.find(i=>(i?.system?.traits?.otherTags??[]).includes(tag))??null;
const newId=()=>globalThis.foundry?.utils?.randomID?.()??Array.from({length:16},()=>'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random()*36)]).join('');

// `load(entry)` holt den Zauber aus dem Kompendium (Rückgabe: Dokument oder Quelle); Standard: fromUuid auf Pack und Id der Wahl.
const defaultLoad=async e=>{const doc=await globalThis.fromUuid?.(`Compendium.${e.pack}.Item.${e.id}`);return doc?.toObject?.()??doc??null;};

export async function prepareSpellStep(actor,level,{user=globalThis.game?.user,load=defaultLoad,makeId=newId,plannedFeats=[],domainChoice=null}={}){
 const facts=spellFacts(actor),notes=[],result={status:'none',preview:[],creates:[],itemUpdates:[],actorUpdate:{},expected:{},journal:{},notes};
 if(!facts.classSlug)return result;
 const caster=!!classSpellcasting(facts.classSlug);
 const blocked=(reason,extra={})=>({status:'blocked',reason,...extra,preview:[],creates:[],itemUpdates:[],actorUpdate:{},expected:{},journal:{},notes});
 const srcItems=(actor.items?.contents??[]).map(i=>i.toObject?.()??i),entries=entrySnapshots(actor),featSlugs=(actor.items?.contents??[]).filter(i=>i.type==='feat').map(slugOf);
 const def=classSpellcasting(facts.classSlug,facts),kind=spellKind({...def,slug:facts.classSlug});

 // 1. Plätze (nur Klassen mit geprüfter Tabelle).
 // Magier mit Lehrplan (nicht Einheitliche Theorie) haben je Rang einen zusätzlichen Platz.
 const school=facts.classSlug==='wizard'?tagged(srcItems,'wizard-arcane-school'):null,bonus=!!school&&parseSchool(school.system?.description?.value).hasCurriculum;
 const slots=caster?planSlotChange({classSlug:facts.classSlug,remaster:facts.remaster,battleCreed:facts.battleCreed,level,entries,featSlugs,bonus}):{writes:[],warnings:[]};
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
 const focusEntries=entries.filter(e=>e.preparedType==='focus');
 const entryFor=w=>{const byTrad=w.tradition?focusEntries.filter(e=>e.tradition===w.tradition):[];return byTrad.length===1?byTrad[0]:focusEntries.length===1?focusEntries[0]:null;};
 let planFeats=[];try{planFeats=readPlan(actor,user);}catch{planFeats=[];}
 const needs=levelNeeds(actor,level,{facts,feats:planFeats}),plan=readSpellPlan(actor,user),focusPicked=[],newEntries=[];
 if(needs){
  const state=levelSpellState(actor,level,plan,{facts,needs});
  if(state.progress.open>0)return blocked('spells-open',{open:state.progress.open});
  if(state.progress.groups.some(g=>g.extra>0))return blocked('spells-extra');
  if(state.progress.signatureOpen.length)return blocked('signature-open',{ranks:state.progress.signatureOpen});
  const target=caster?findSlotEntry(entries,def,level):{entry:null};
  if(caster&&!target.entry)return blocked(target.reason);
  const {slots:placed,orphans}=levelSlotsFor(needs,plan,level),known=new Set(facts.known),ids=[];
  if(orphans.length||placed.some(s=>!s.entry))return blocked('spells-mismatch');
  for(const s of placed){
   const e=s.entry;if(!e)continue;
   if(known.has(e.slug))return blocked('spell-known',{spell:e.name});
   const src=await load(e);if(!src||src.type!=='spell')return blocked('spell-missing',{spell:e.name});
   if(String(e.group).startsWith('focus:')){
    // Fokuszauber aus einer Talentwahl: in den Fokuseintrag der Tradition; fehlt er und die Tradition steht fest, wird er angelegt.
    const fc=FOCUS_CHOICES[e.group.slice(6)]??{};
    let fe=entryFor({tradition:fc.tradition??null});
    if(!fe&&fc.tradition&&!focusEntries.length){const id=makeId();result.creates.push(entryData({kind:'focus',slots:{},tradition:fc.tradition},{name:'Focus spells',ability:fc.ability??'wis',id}));fe={id,tradition:fc.tradition,preparedType:'focus'};focusEntries.push(fe);newEntries.push(id);}
    if(!fe){notes.push({code:focusEntries.length?'focus-entry-ambiguous':'focus-entry-missing',source:e.name,rank:'choice'});continue;}
    const slug=src.system?.slug??slugOf(src);
    if(known.has(slug))continue;
    const fi=spellCopy(src,fe.id,makeId,`Compendium.${e.pack}.Item.${e.id}`);result.creates.push(fi);known.add(slug);
    focusPicked.push({id:fi._id,entry:fe.id});
    result.preview.push({kind:'focus',name:src.name,rank:'choice',source:e.group});
    continue;
   }
   const item=structuredClone(src);item._id=makeId();delete item.ownership;delete item.folder;delete item.sort;
   item.system={...item.system,location:{...(item.system?.location??{}),value:target.entry.id}};
   if(kind==='repertoire'&&!e.cantrip&&e.slotRank>e.spellRank)item.system.location.heightenedLevel=e.slotRank;
   item._stats={...(item._stats??{}),compendiumSource:`Compendium.${e.pack}.Item.${e.id}`};
   result.creates.push(item);ids.push(item._id);known.add(e.slug);
   result.preview.push({kind:'spell',name:e.name,rank:e.slotRank,cantrip:!!e.cantrip,group:e.group});
  }
  if(facts.classSlug!=='sorcerer'&&facts.subclass){const gr=grantedRanks(facts.subclass.slug,facts.subclass.choice);for(const g of needs.groups)if(g.rank!=null&&g.rank>=0&&gr.includes(g.rank)&&g.source==='repertoire')notes.push({code:'granted-spell-missing',rank:g.rank});}
  // Gewährte Zauber der Blutlinie (Zauberer) für Ränge, die diese Stufe neu öffnet. PF2e legt sie nicht an. Von der Wahl abhängige Ränge (Elementar, Drache, Dschinn) nur melden.
  if(facts.classSlug==='sorcerer'&&level>1){
   const b=tagged(srcItems,'sorcerer-bloodline');
   if(b){
    const html=b.system?.description?.value,g=parseGranted(html),vg=parseGrantedVariant(html,bloodlineVariant(b)),hasVariant=Object.keys(vg).length>0,prev=def.slots[level-1]??{},row=def.slots[level]??{};
    for(const r of Object.keys(row).map(Number).filter(r=>r>0&&r<=9&&row[r]>0&&(prev[r]??0)===0)){
     let u=g[r];
     // Gewählte Variante bekannt (Drache, Elementar, Dschinn): ihr Abschnitt füllt die Ränge, die oben nur "variable" heißen; ohne Eintrag gewährt die Variante dort nichts.
     if(u?.length!==1&&hasVariant){u=vg[r];if(!u?.length)continue;}
     if(u?.length!==1){notes.push({code:'granted-variable',rank:r});continue;}
     const ref=uuidEntry(u[0]),src=ref?await load({...ref,name:u[0]}):null;
     if(!src||src.type!=='spell'){notes.push({code:'granted-unresolved',rank:r});continue;}
     const slug=src.system?.slug??slugOf(src);if(known.has(slug)){notes.push({code:'granted-already-known',rank:r,spell:src.name});continue;}
     const item=spellCopy(src,target.entry.id,makeId,u[0]);if(Number(src.system?.level?.value??r)<r)item.system.location.heightenedLevel=r;result.creates.push(item);ids.push(item._id);known.add(slug);
     result.preview.push({kind:'spell',name:src.name,rank:r,cantrip:false,group:'granted'});
    }
   }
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

 // 3. Fokuszauber, die die Talente dieser Stufe bringen (Advanced/Greater Bloodline, Advanced School Spell, Advanced Domain). PF2e legt sie nicht an.
 // Nur was durch die geplanten Talente neu dazukommt; in einen vorhandenen Fokuseintrag, nie einen neuen Eintrag.
 {
  let planned=[];try{planned=readPlan(actor,user).filter(e=>e.level===level).map(e=>e.identity).filter(Boolean);}catch{planned=[];}
  const before=focusWanted({classSlug:facts.classSlug,items:srcItems}),withPlan=focusWanted({classSlug:facts.classSlug,items:[...srcItems,...plannedFeats.filter(f=>f?.type==='feat')],planned,domainChoice});
  const fresh=withPlan.spells.filter(w=>w.rank==='lesson'||!before.spells.some(b=>b.uuid===w.uuid));
  for(const n of withPlan.notes)if(!before.notes.some(b=>JSON.stringify(b)===JSON.stringify(n)))notes.push(n);
  // Domänentalente der Stufe: ohne vorbelegte Wahl (rule.selection) ist die Domäne unbekannt, dann nur melden.
  if(plannedFeats.some(f=>['domain-initiate','expanded-domain-initiate'].includes(f?.system?.slug)&&!domainOf(f))||(!plannedFeats.length&&planned.some(x=>['domain-initiate','expanded-domain-initiate'].includes(x))))notes.push({code:'focus-domain-pending'});
  const focusIds=focusPicked.map(x=>x.id),focusTargets=focusPicked.map(x=>x.entry);
  for(const w of fresh){
   const fe=entryFor(w);
   if(!fe){notes.push({code:focusEntries.length?'focus-entry-ambiguous':'focus-entry-missing',source:w.source,rank:w.rank});continue;}
   const ref=uuidEntry(w.uuid),src=ref?await load({...ref,name:w.uuid}):null;
   if(!src||src.type!=='spell'){notes.push({code:'focus-spell-unresolved',source:w.source,rank:w.rank});continue;}
   const slug=src.system?.slug??slugOf(src);
   if((actor.items?.contents??[]).some(i=>i.type==='spell'&&slugOf(i)===slug&&focusEntries.some(f=>f.id===(i._source??i).system?.location?.value)))continue;
   const item=spellCopy(src,fe.id,makeId,w.uuid);result.creates.push(item);focusIds.push(item._id);focusTargets.push(fe.id);
   result.preview.push({kind:'focus',name:src.name,rank:w.rank,source:w.source});
  }
  if(focusIds.length){result.journal.createdSpells=[...(result.journal.createdSpells??[]),...focusIds];result.expected.focus={entryId:focusTargets[0],ids:focusIds,entries:focusTargets};}
  if(newEntries.length){result.journal.createdEntries=newEntries;result.expected.newEntries=newEntries;}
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
 for(const id of prepared?.expected?.newEntries??[]){const it=actor.items?.get?.(id)??(actor.items?.contents??[]).find(i=>i.id===id);if(!it||it.type!=='spellcastingEntry')problems.push(`entry-missing:${id}`);}
 const fo=prepared?.expected?.focus;
 if(fo)for(const id of fo.ids){const item=actor.items?.get?.(id)??(actor.items?.contents??[]).find(i=>i.id===id);if(!item||item.type!=='spell'){problems.push(`focus-missing:${id}`);continue;}if((item._source??item).system?.location?.value!==(fo.entries?.[fo.ids.indexOf(id)]??fo.entryId))problems.push(`focus-entry:${id}`);}
 return {ok:!problems.length,problems};
}

// Rücknahme: Plätze zurück (Item-Update) und angelegte Zauber löschen. Daten für den Kern, ruft nichts auf.
export function revertSpellWrites(actor,journal){
 const items=actor?.items?.contents??[],itemUpdates=[],conflicts=[];
 const entry=entrySnapshots(actor).find(e=>e.id===journal?.spellSlots?.entryId);
 if(journal?.spellSlots){const r=slotRestoreChecked(journal.spellSlots,entry);if(r.update)itemUpdates.push(r.update);conflicts.push(...r.conflicts);}
 const deleteIds=(journal?.createdSpells??[]).filter(id=>items.some(i=>i.id===id&&i.type==='spell'));
 for(const id of journal?.createdEntries??[])if(items.some(i=>i.id===id&&i.type==='spellcastingEntry'))deleteIds.push(id);
 for(const id of journal?.signatureItems??[])if(items.some(i=>i.id===id&&!(deleteIds.includes(id))))itemUpdates.push({_id:id,'system.location.signature':false});
 return {itemUpdates,deleteIds,conflicts};
}
export {SLOT_REASON};
