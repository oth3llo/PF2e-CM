// Zauberplätze beim Stufenaufstieg (Paket Zauber, Z-C), reiner Teil. Aus dem archivierten Z5a übernommen und auf die
// neuen Tabellen (`spell-tables.mjs`, Rang 0 = Zaubertricks) angepasst. Kein Foundry-Aufruf.
// PF2e 8.7.2 erhöht die Plätze eines Zaubereintrags beim Stufenwechsel nicht selbst: sie stehen als Zahlen in der Quelle des Eintrags
// (system.slots.slotN.max / .value). Regel je Rang 1 bis 10, T = Tabellenwert der Zielstufe, max = Wert am Bogen:
//   max == T  nichts. max < T  auf T anheben ("step", wenn der Bogen noch den Wert der Vorstufe hatte, sonst "catchup"),
//   value wächst um dieselbe Differenz. max > T  nie absenken (Talent, Gegenstand), Meldung "slot-above";
//   Ausnahme: eine Tabelle, die selbst schrumpft (gebundenes Zaubern), und der Bogen steht noch auf dem alten Wert.
// Ausgelassen und gemeldet (die Stufe läuft weiter): Klassen, deren Tabelle nicht geprüft ist, Bögen mit Talent, das die Plätze umformt,
// flexible Einträge, ein Bogen, der in mehr als zwei Rängen unter der Tabelle liegt. Zaubertrick-Plätze (slot0) und `prepared` bleiben unberührt.
import {classSpellcasting} from './spell-needs.mjs';

export const SLOT_REASON=Object.freeze({NO_CLASS:'no-spellcasting',ENTRY_MISSING:'spell-entry-missing',ENTRY_AMBIGUOUS:'spell-entry-ambiguous',DEVIATES:'slots-deviate',UNTRUSTED:'slots-class-untrusted',BLOCKED:'slots-feat-blocked',FLEXIBLE:'slots-flexible'});
// Tabellen, die Zeile für Zeile mit PF2e 8.7.2 übereinstimmen (Journale und Klassenmerkmale, siehe tests/spell-slots-tables.test.mjs).
// Oracle, Magus und Beschwörer nur in der Remaster-Fassung (das ältere Orakel und die gebundenen Plätze weichen ab).
// Nicht aufgenommen: Animist (Tabelle des Leveler-Ports addiert vorbereitete und Erscheinungs-Plätze).
export const SLOT_TRUSTED_CLASSES=Object.freeze(['wizard','cleric','druid','witch','bard','sorcerer','oracle','psychic','magus','summoner','necromancer','technomancer','mystic','witchwarper']);
export const SLOT_REMASTER_ONLY=Object.freeze(['oracle','magus','summoner']);
export const SLOT_BLOCKING_FEATS=Object.freeze(['wellspring-magic','spell-blending','flexible-spellcaster']);
const TRADITIONS=['arcane','divine','occult','primal'];
export const slotKey=rank=>`slot${rank}`;
const rankCounts=row=>{const out={};for(const [k,v] of Object.entries(row??{})){const r=Number(k);if(Number.isInteger(r)&&r>=1&&r<=10)out[r]=Number(v)||0;}return out;};

// Der Eintrag der Klasse: gleiche Art (vorbereitet/spontan), bei fester Tradition gleiche Tradition. Fokus, angeboren, Gegenstände nie.
// entries: [{id,preparedType,tradition,flexible,slots}]. Rückgabe {entry} oder {reason}.
export function findSlotEntry(entries,def,level=null){
 const type=def?.type;if(!type||!def?.slots)return {reason:SLOT_REASON.NO_CLASS};
 const want=type==='dual'?def.animistType:type;
 const fixed=TRADITIONS.includes(def.tradition)?def.tradition:null;
 const list=(entries??[]).filter(e=>e.preparedType===want&&(!fixed||e.tradition===fixed));
 if(!list.length)return {reason:SLOT_REASON.ENTRY_MISSING};
 if(list.length>1){
  // Mehrere Einträge gleicher Art (Archetyp-Zauberei, Kurrikulum): nur der, dessen Plätze der Tabelle der Vorstufe entsprechen, ist eindeutig.
  const prev=level&&def.slots?.[level-1]?rankCounts(def.slots[level-1]):null;
  const fits=prev?list.filter(e=>Object.entries(prev).every(([r,n])=>Number(e.slots?.[slotKey(r)]?.max??0)===n)):[];
  if(fits.length===1)return {entry:fits[0]};
  return {reason:SLOT_REASON.ENTRY_AMBIGUOUS};
 }
 return {entry:list[0]};
}

// Was der Aufstieg auf `level` in den Klasseneintrag schreibt. Rückgabe {entryId,writes,warnings} oder {skip,ranks?}.
// bonus: ein zusätzlicher Platz je Rang mit Plätzen (Lehrplan des Magiers: "extra spell slot at each spell rank", Journal Wizard); Zaubertricks bleiben unberührt.
export function planSlotChange({classSlug,remaster=false,battleCreed=false,level,entries,featSlugs=[],trusted=SLOT_TRUSTED_CLASSES,bonus=false}){
 const def=classSpellcasting(classSlug,{remaster,battleCreed});if(!def?.slots)return {skip:SLOT_REASON.NO_CLASS};
 const table=def.slots;if(!table[level-1]||!table[level])return {entryId:null,writes:[],warnings:[]};
 if(!trusted.includes(classSlug)||(SLOT_REMASTER_ONLY.includes(classSlug)&&!remaster))return {skip:SLOT_REASON.UNTRUSTED};
 if(featSlugs.some(s=>SLOT_BLOCKING_FEATS.includes(s)))return {skip:SLOT_REASON.BLOCKED};
 const found=findSlotEntry(entries,def,level);if(!found.entry)return {skip:found.reason};
 const entry=found.entry;if(entry.flexible===true)return {skip:SLOT_REASON.FLEXIBLE};
 // Bonus nur für Rang 1 bis 9 und nur, wenn der Bogen den Zusatzplatz der Vorstufe schon hat (sonst Bogen ohne Bonus oder getrennter Lehrplan-Eintrag: wie bisher).
 const baseNow=rankCounts(table[level]),baseBefore=rankCounts(table[level-1]);
 const hasBonus=bonus&&Object.entries(baseBefore).filter(([r,n])=>n>0&&Number(r)<=9).every(([r,n])=>Number(entry.slots?.[slotKey(r)]?.max??0)===n+1);
 const plus=c=>hasBonus?Object.fromEntries(Object.entries(c).map(([r,n])=>[r,n>0&&Number(r)<=9?n+1:n])):c;
 const now=plus(baseNow),before=plus(baseBefore);
 const ranks=[...new Set([...Object.keys(now),...Object.keys(before)].map(Number))].sort((a,b)=>a-b);
 const writes=[],warnings=[];
 for(const rank of ranks){
  const slot=entry.slots?.[slotKey(rank)]??{max:0,value:0},max=Number(slot.max??0),value=Number(slot.value??0),from=before[rank]??0,to=now[rank]??0;
  if(max===to){if(from!==to&&max!==from)warnings.push({rank,code:'slot-ambiguous',max,table:to});continue;}
  if(max>to){if(to<from&&max===from)writes.push({rank,key:slotKey(rank),kind:'step',before:{max,value},after:{max:to,value:Math.min(to,value)}});else warnings.push({rank,code:'slot-above',max,table:to});continue;}
  const kind=from!==to&&max===from?'step':'catchup';
  writes.push({rank,key:slotKey(rank),kind,before:{max,value},after:{max:to,value:Math.min(to,Math.max(0,value+(to-max)))}});
 }
 const below=ranks.filter(r=>Number(entry.slots?.[slotKey(r)]?.max??0)<(now[r]??0));
 if(below.length>2&&writes.some(w=>w.kind==='catchup'))return {skip:SLOT_REASON.DEVIATES,ranks:below};
 return {entryId:writes.length||warnings.length?entry.id:null,writes,warnings};
}

// Item-Update des Eintrags: max und value jedes geänderten Rangs zusammen (PF2e kappt value sonst am alten max).
export function slotUpdate(entryId,writes){const u={_id:entryId};for(const w of writes){u[`system.slots.${w.key}.max`]=w.after.max;u[`system.slots.${w.key}.value`]=w.after.value;}return u;}
export const slotUndoPart=(entryId,writes)=>({v:1,entryId,before:Object.fromEntries(writes.map(w=>[w.key,{max:w.before.max,value:w.before.value}])),after:Object.fromEntries(writes.map(w=>[w.key,{max:w.after.max,value:w.after.value,kind:w.kind}]))});
// Rücknahme gegen den aktuellen Bogen: nur wenn max noch dem geschriebenen Wert entspricht; value um die Differenz zurück, in [0, alt].
export function slotRestoreChecked(part,entry){
 if(!part?.entryId)return {update:null,conflicts:[]};
 if(!entry)return {update:null,conflicts:['entry-missing']};
 const u={_id:part.entryId},conflicts=[];
 for(const [k,b] of Object.entries(part.before??{})){
  const a=part.after?.[k],now=entry.slots?.[k]??{};
  if(Number(now.max??0)!==a.max){conflicts.push(`${k}-changed`);continue;}
  u[`system.slots.${k}.max`]=b.max;u[`system.slots.${k}.value`]=Number(now.value??0)===a.value?b.value:Math.min(b.max,Math.max(0,Number(now.value??0)-(a.max-b.max)));
 }
 return {update:Object.keys(u).length>1?u:null,conflicts};
}
export function slotRestore(part){const keys=Object.keys(part?.before??{});if(!part?.entryId||!keys.length)return null;const u={_id:part.entryId};for(const k of keys){u[`system.slots.${k}.max`]=part.before[k].max;u[`system.slots.${k}.value`]=part.before[k].value;}return u;}

// Nachprüfung: Plätze der geschriebenen Ränge wie erwartet, kein anderer Rang verändert, genau ein Kandidat.
export function verifySlots({classSlug,remaster=false,battleCreed=false,entryId,writes,entries,allBefore,level=null}){
 const def=classSpellcasting(classSlug,{remaster,battleCreed}),problems=[],found={entry:entries.find(e=>e.id===entryId)};
 if(!found.entry)return {ok:false,problems:['entry-missing']};
 const slots=found.entry.slots??{},written=new Set(writes.map(w=>w.key));
 for(const w of writes){const s=slots[w.key]??{};if(Number(s.max??0)!==w.after.max)problems.push(`${w.key}-max`);if(Number(s.value??0)!==w.after.value)problems.push(`${w.key}-value`);}
 for(const [k,was] of Object.entries(allBefore??{})){if(written.has(k))continue;const s=slots[k]??{};if(Number(s.max??0)!==Number(was.max??0))problems.push(`${k}-changed`);}
 return {ok:!problems.length,problems};
}
