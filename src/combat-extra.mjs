// Kampfansicht Teil 2: Haltungen und Effekte, Rast, Refocus, Zaubervorbereitung.
// Schreibpfade nach Prüfung gegen PF2e 8.7.2 (siehe docs in CHANGELOG 0.12.0):
// - Selbsteffekt wird wie PF2e #onClickApplyEffect angelegt (keine öffentliche Funktion dafür).
// - Haltung wechseln: erst neu anlegen und prüfen, dann die alte löschen.
// - Rast ruft restForTheNight von PF2e auf, mit Rückfrage und Sicherung davor, ohne Rückgängig.
// - Vorbereiten nur über die Collection-Variante (die am Eintrag awaitet nicht), je Platz mit Prüfung.
import {owned} from './adapter.mjs';
import {withChoiceDelegate} from './abc-write.mjs';
import {guardedWrite} from './backup.mjs';
import {vitalState,clearUndo,currentCombat} from './combat.mjs';

const sluggify = s => String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
export const effectSlug = e => e?.slug ?? sluggify(e?.name);
export const sourceOf = e => e?.sourceId ?? e?._stats?.compendiumSource ?? e?.flags?.core?.sourceId ?? null;
const traitsOf = i => Array.from(i?.system?.traits?.value ?? []);

/** Haltung: Merkmal stance oder Slug stance-... (91 Kompendiumshaltungen tragen nur den Slug). */
export const isStanceEffect = e => e?.type==='effect' && (traitsOf(e).includes('stance') || /^stance-/.test(effectSlug(e)));
export const isStanceAction = i => ['action','feat'].includes(i?.type) && traitsOf(i).includes('stance');
export const selfEffectOf = i => (['action','feat'].includes(i?.type) && i.system?.selfEffect?.uuid) ? i.system.selfEffect : null;
const hidden = e => e?.isIdentified===false || e?.system?.unidentified===true;

/** Eigene, sichtbare Effekte (Aura-Effekte anderer werden angezeigt, aber nicht gelöscht). */
export function effectRows(actor){
  const list = Array.from(actor?.itemTypes?.effect ?? []).filter(e=>!hidden(e));
  return list.map(e=>{
    const badge = e.system?.badge ?? null;
    const counter = badge?.type==='counter' && !e.system?.expired && !e.isExpired;
    return {
      id:e.id,name:e.name,img:e.img??'',stance:isStanceEffect(e),fromAura:!!(e.fromAura||e.flags?.pf2e?.aura),
      expired:!!(e.system?.expired||e.isExpired),
      counter:counter?{value:Number(badge.value),min:Number(badge.min??0),max:Number(badge.max??Infinity),loop:!!badge.loop}:null,
      badgeValue:badge?.type==='value'&&badge.value!=null?badge.value:null,
      duration:durationText(e.system?.duration),
    };
  });
}
export function durationText(d){
  if(!d||d.unit==='unlimited')return '';
  if(d.unit==='encounter')return 'encounter';
  const v = Number(d.value);
  return Number.isFinite(v)?`${v} ${d.unit}`:String(d.unit??'');
}

/** Aktionen und Talente mit Selbsteffekt. Haltungen zuerst. */
export function selfEffectRows(actor){
  const effects = Array.from(actor?.itemTypes?.effect ?? []);
  const items = [...(actor?.itemTypes?.action??[]),...(actor?.itemTypes?.feat??[])];
  const rows = [];
  for(const item of items){
    const ref = selfEffectOf(item);
    if(!isStanceAction(item)&&!ref)continue;
    const active = ref ? effects.find(e=>sourceOf(e)===ref.uuid&&!e.fromAura) : null;
    const stance = isStanceAction(item) || isStanceEffect(active);
    const freq = item.system?.frequency;
    rows.push({id:item.id,name:item.name,img:item.img??'',stance,canUse:!!ref,activeId:active?.id??null,
      uses:freq&&Number.isFinite(freq.max)?{value:Number(freq.value),max:Number(freq.max)}:null});
  }
  return rows.sort((a,b)=>(b.stance-a.stance)||String(a.name).localeCompare(String(b.name)));
}

/** Quelle des neuen Effekts wie bei PF2e (Herkunft = die Aktion, Ziel = der Charakter). */
export function effectSource(effect,item,actor,token=null,validTraits={}){
  const src = effect.toObject();
  delete src._id;
  const origin = {actor:actor.uuid,token:token?.uuid??null,item:item.uuid,spellcasting:null,rollOptions:item.getOriginData?.().rollOptions??[]};
  const traits = traitsOf(item).filter(t=>t in validTraits);
  return {...src,_id:null,system:{...src.system,context:{origin,target:{actor:actor.uuid,token:token?.uuid??null},roll:null},traits:{...(src.system?.traits??{}),value:traits}}};
}

const locks = new Set();
async function locked(actor,fn){
  if(locks.has(actor.id))throw Error('Another change is still running.');
  locks.add(actor.id);
  try{return await fn();}finally{locks.delete(actor.id);}
}
const effectIds = actor => new Set(Array.from(actor.itemTypes?.effect??[]).map(e=>e.id));
const choiceOff = e => (e?.system?.rules??[]).some(r=>r?.key==='ChoiceSet'&&r.ignored===true);

/**
 * Selbsteffekt einer Aktion anwenden. Eine Haltung ersetzt die bisherigen Haltungen (nach erfolgreichem Anlegen).
 * ask: Antwortfunktion für ChoiceSet-Fragen von PF2e (askChoice). Rückgabe: {effect,replaced:[Namen]}.
 */
export async function useSelfEffect(actor,itemId,{ask,keepOthers=false}={}){
  if(!owned(actor))throw Error('Character is not editable.');
  const item = actor.items.get(itemId);
  const ref = selfEffectOf(item);
  if(!ref)throw Error('This action has no effect to apply.');
  return locked(actor,async()=>{
    let stance = isStanceAction(item);
    const current = Array.from(actor.itemTypes.effect);
    if(current.some(e=>sourceOf(e)===ref.uuid&&!e.fromAura))throw Error('Effect is already active.');
    const freq = item.system?.frequency;
    let effect = null;
    try{effect = await globalThis.fromUuid(ref.uuid);}catch{effect = null;}
    if(!effect||effect.type!=='effect')throw Error('The effect cannot be read.');
    // Manche Haltungstalente tragen das Merkmal nicht (z. B. Stonestrike Stance): der Effekt verrät sie am Slug.
    stance = stance || isStanceEffect(effect);
    if(!stance&&freq&&Number.isFinite(freq.max)&&freq.value<=0)throw Error('No uses left.');
    const token = actor.getActiveTokens?.(true,true)?.[0] ?? null;
    const source = effectSource(effect,item,actor,token,effect.constructor?.validTraits??globalThis.CONFIG?.PF2E?.effectTraits??{});
    const before = effectIds(actor);
    let created = null;
    try{
      const {result} = await withChoiceDelegate(ask??(async()=>null),()=>actor.createEmbeddedDocuments('Item',[source]));
      created = result?.[0] ?? null;
    }catch(e){
      // Abbruch im Auswahldialog: PF2e legt den Effekt mit abgeschalteter Regel trotzdem an. Neu entstandene Kopien entfernen.
      const stray = Array.from(actor.itemTypes.effect).filter(x=>!before.has(x.id)).map(x=>x.id);
      if(stray.length)await actor.deleteEmbeddedDocuments('Item',stray).catch(()=>{});
      throw e;
    }
    if(!created)throw Error('The effect could not be applied (immune or not allowed).');
    if(choiceOff(created)){await actor.deleteEmbeddedDocuments('Item',[created.id]).catch(()=>{});throw Error('Cancelled.');}
    const replaced = [];
    if(stance&&!keepOthers){
      const old = Array.from(actor.itemTypes.effect).filter(e=>e.id!==created.id&&isStanceEffect(e)&&!e.fromAura&&!e.flags?.pf2e?.aura&&!hidden(e));
      if(old.length){
        await actor.deleteEmbeddedDocuments('Item',old.map(e=>e.id));
        for(const e of old)if(actor.items.has(e.id))throw Error('The previous stance could not be removed. Remove it by hand.');
        replaced.push(...old.map(e=>e.name));
      }
    }
    if(!stance&&freq&&Number.isFinite(freq.max)&&freq.value>0)await item.update({'system.frequency.value':freq.value-1});
    return {effect:created,replaced};
  });
}

export async function removeEffect(actor,effectId){
  if(!owned(actor))throw Error('Character is not editable.');
  const e = actor.items.get(effectId);
  if(!e||e.type!=='effect'||e.fromAura||e.flags?.pf2e?.aura)throw Error('Effect cannot be removed here.');
  await actor.deleteEmbeddedDocuments('Item',[effectId]);
}

/** Zähler eines Effekts ändern. Unter dem Minimum wird nie gelöscht (decrease() täte das). */
export async function stepEffect(actor,effectId,direction){
  if(!owned(actor)||![-1,1].includes(direction))throw Error('Effect cannot be changed.');
  const e = actor.items.get(effectId);
  const badge = e?.system?.badge;
  if(!e||e.type!=='effect'||badge?.type!=='counter'||e.system?.expired||e.isExpired)throw Error('Effect cannot be changed.');
  const value = Number(badge.value);
  if(direction<0){
    if(value<=Number(badge.min??0))throw Error('At the minimum. Remove the effect instead.');
    return e.decrease();
  }
  if(value>=Number(badge.max??Infinity)&&!badge.loop)throw Error('At the maximum.');
  return e.increase();
}

// ---------------------------------------------------------------- Rast

const lastRest = new Map();
export const lastRestAt = actor => lastRest.get(actor?.id) ?? null;
export function restBlocker(actor,combat=currentCombat()){
  const s = vitalState(actor?.system?.attributes);
  if(s.dying>0)return 'dying';
  const mine = combat?.started && Array.from(combat.combatants?.contents??combat.combatants??[]).some(c=>(c.actorId===actor.id||c.actor?.id===actor.id)&&!c.isDefeated);
  return mine?'combat':null;
}

/**
 * Rast für die Nacht (PF2e restForTheNight). Rückfrage und Dialog macht die Oberfläche.
 * Nicht rückgängig zu machen: vorher wird eine Sicherung angelegt, bei Fehlschlag wird nichts geschrieben.
 */
export async function restForTheNight(actor,{endStances=false,combat=currentCombat(),guard=guardedWrite}={}){
  if(!owned(actor))throw Error('Character is not editable.');
  const fn = globalThis.game?.pf2e?.actions?.restForTheNight;
  if(typeof fn!=='function')throw Error('PF2e rest is unavailable.');
  const blocker = restBlocker(actor,combat);
  if(blocker==='dying')throw Error('Cannot rest while dying.');
  if(blocker==='combat')throw Error('Cannot rest during an encounter.');
  return locked(actor,()=>guard(actor,{reason:'rest',risk:'risky'},async()=>{
    try{
      await fn({actors:actor,skipDialog:true});
      if(endStances){
        const ids = Array.from(actor.itemTypes.effect).filter(e=>isStanceEffect(e)&&!e.fromAura).map(e=>e.id);
        if(ids.length)await actor.deleteEmbeddedDocuments('Item',ids);
      }
    }catch(e){
      actor.reset?.();
      throw Error('The rest was only partly written. Check the character.');
    }
    clearUndo(actor);
    lastRest.set(actor.id,Date.now());
  }));
}

export const canRefocus = actor => { const f=actor?.system?.resources?.focus; return !!f&&Number(f.max)>0&&Number(f.value)<Number(f.max); };
/** Refocus (10 Minuten): +1 Fokuspunkt, höchstens bis zum Maximum. */
export async function refocus(actor){
  if(!owned(actor))throw Error('Character is not editable.');
  if(!canRefocus(actor))throw Error('No focus point to regain.');
  const value = Number(actor.system.resources.focus.value)+1;
  return locked(actor,async()=>{
    if(typeof actor.updateResource==='function')await actor.updateResource('focus',value);
    else await actor.update({'system.resources.focus.value':value});
  });
}

// ---------------------------------------------------------------- Zaubervorbereitung

export const slotKey = groupId => groupId==='cantrips' ? 0 : Number(groupId);
export const validGroup = g => g==='cantrips' || (Number.isInteger(g)&&g>=1&&g<=10);

/** Nur vorbereitete, nicht flexible Einträge. */
export const canPrepare = entry => !!entry&&entry.isPrepared===true&&entry.isFlexible!==true&&entry.isFocusPool!==true&&entry.isRitual!==true;

/** Zauber des Eintrags, die in einen Platz der Gruppe passen (Grundrang <= Platzrang, Zaubertricks nur in Zaubertrick-Plätze). */
export function prepCandidates(prepList,groupId){
  if(!prepList||!validGroup(groupId))return [];
  const ranks = groupId==='cantrips' ? [0] : Array.from({length:groupId},(_,i)=>i+1);
  const out = [];
  for(const r of ranks)for(const row of prepList[r]??[])if(row?.spell)out.push(row.spell);
  return out.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}

// ---- Klassen mit voller Zauberliste (Kleriker, Druide): der Eintrag ist am Anfang leer, PF2e verlangt aber, dass ein
// vorbereiteter Zauber als Item im Eintrag liegt. Das Modul legt ihn beim Vorbereiten dort an (wie "Zauber hinzufügen" am Bogen).
export const LIST_CLASSES = ['cleric', 'druid', 'animist'];
const LIST_TRADITION = {cleric: 'divine', druid: 'primal', animist: 'divine'};
export const isListCaster = (actor, entry) => {
  const slug = actor?.class?.slug ?? actor?.system?.details?.class?.slug ?? '';
  return canPrepare(entry) && LIST_CLASSES.includes(slug) && (entry?.tradition ?? entry?.system?.tradition?.value) === LIST_TRADITION[slug];
};
// Klassen mit Zauberbuch (Magier, Hexe, Magus ...): neue Zauber kommen durch Lernen ins Buch (Schriftrolle, Lehrer). Das Modul bietet die Liste der Tradition an; was der Charakter gelernt hat, entscheidet der Tisch.
export const BOOK_CLASSES = ['wizard', 'witch', 'magus', 'necromancer', 'technomancer'];
export const isBookCaster = (actor, entry) => {
  const slug = actor?.class?.slug ?? actor?.system?.details?.class?.slug ?? '';
  return canPrepare(entry) && BOOK_CLASSES.includes(slug) && !entry?.isFlexible && !!(entry?.tradition ?? entry?.system?.tradition?.value);
};
export const canAddFromList = (actor, entry) => isListCaster(actor, entry) || isBookCaster(actor, entry);
export const entryTradition = entry => entry?.tradition ?? entry?.system?.tradition?.value ?? null;

/** Zeilen aus dem Zauber-Paket (Index), die in einen Platz der Gruppe passen. have: Quell-UUIDs, die schon im Eintrag liegen. */
export function listCandidates(rows, {tradition, groupId, query = '', have = new Set(), limit = 60} = {}) {
  if (!tradition || !validGroup(groupId)) return [];
  const q = String(query ?? '').trim().toLocaleLowerCase();
  const out = [];
  for (const r of rows ?? []) {
    if (r?.type !== 'spell') continue;
    const traits = r.system?.traits?.value ?? [];
    const cantrip = traits.includes('cantrip');
    if ((groupId === 'cantrips') !== cantrip) continue;
    if (traits.includes('focus') || r.system?.category === 'ritual') continue;
    if (!(r.system?.traits?.traditions ?? []).includes(tradition)) continue;
    const rank = Number(r.system?.level?.value);
    if (!cantrip && !(Number.isFinite(rank) && rank >= 1 && rank <= groupId)) continue;
    if (have.has(r.uuid)) continue;
    const name = String(r.name ?? '');
    const orig = String(r.flags?.babele?.originalName ?? r.originalName ?? '');
    if (q && !name.toLocaleLowerCase().includes(q) && !orig.toLocaleLowerCase().includes(q)) continue;
    out.push(r);
  }
  return out.sort((a, b) => (Number(a.system?.level?.value) - Number(b.system?.level?.value)) || String(a.name).localeCompare(String(b.name))).slice(0, limit);
}

/** Zauber der Liste in den Eintrag legen (falls er dort fehlt), ohne einen Platz zu belegen (Zauberbuch lernen). Gibt den Zauber des Eintrags zurück. */
export async function addListSpell(actor, entryId, groupId, doc) {
  if (!owned(actor)) throw Error('Character is not editable.');
  if (!validGroup(groupId)) throw Error('Spell slot unavailable.');
  const collection = actor.spellcasting?.collections?.get?.(entryId);
  const entry = collection?.entry;
  if (!collection || !canAddFromList(actor, entry)) throw Error('Spells of this entry cannot be prepared here.');
  if (!doc || doc.type !== 'spell' || doc.isFocusSpell || doc.isRitual) throw Error('Spell unavailable.');
  if ((groupId === 'cantrips') !== !!doc.isCantrip) throw Error('Spell does not fit this slot.');
  if (groupId !== 'cantrips' && doc.baseRank > groupId) throw Error('Spell does not fit this slot.');
  const tradition = entryTradition(entry);
  if (!tradition || !(doc.system?.traits?.traditions ?? []).includes(tradition)) throw Error('Spell does not fit this slot.');
  const uuid = doc.uuid;
  const found = () => Array.from(collection.values?.() ?? []).find(sp => sp?.type === 'spell' && (sp.sourceId ?? sp._stats?.compendiumSource) === uuid);
  let spell = found();
  if (!spell) {
    spell = await locked(actor, () => guardedWrite(actor, {reason: 'add-item', risk: 'routine'}, async () => {
      const made = await collection.addSpell(doc, {groupId});
      return made ?? found();
    }));
  }
  if (!spell || spell.type !== 'spell') throw Error('Adding the spell failed.');
  return spell;
}

/** Zauber der Liste in den Eintrag legen (falls er dort fehlt) und den Platz belegen. doc: Spell-Dokument aus dem Paket. */
export async function addListSpellAndPrepare(actor, entryId, groupId, index, doc, expectedId = null) {
  if (!Number.isInteger(index) || index < 0) throw Error('Spell slot unavailable.');
  const spell = await addListSpell(actor, entryId, groupId, doc);
  return prepareSlot(actor, entryId, groupId, index, spell.id, expectedId);
}

/**
 * Einen Platz neu besetzen (spell) oder leeren (spellId null). expectedId schützt vor Änderungen zwischen Anzeige und Tippen.
 */
export async function prepareSlot(actor,entryId,groupId,index,spellId,expectedId=null){
  if(!owned(actor))throw Error('Character is not editable.');
  if(!validGroup(groupId)||!Number.isInteger(index)||index<0)throw Error('Spell slot unavailable.');
  const collection = actor.spellcasting?.collections?.get?.(entryId);
  const entry = collection?.entry;
  if(!collection||!canPrepare(entry))throw Error('Spells of this entry cannot be prepared here.');
  const key = slotKey(groupId);
  const slots = entry.system?.slots?.[`slot${key}`]?.prepared;
  if(!Array.isArray(slots)||index>=slots.length)throw Error('Spell slot unavailable.');
  const currentId = slots[index]?.id ?? null;
  if(currentId!==(expectedId??null))throw Error('The spell slot changed in the meantime.');
  let spell = null;
  if(spellId){
    spell = collection.get(spellId);
    if(!spell||spell.type!=='spell')throw Error('Spell unavailable.');
    if((groupId==='cantrips')!==!!spell.isCantrip)throw Error('Spell does not fit this slot.');
    if(groupId!=='cantrips'&&spell.baseRank>groupId)throw Error('Spell does not fit this slot.');
  }
  return locked(actor,async()=>{
    const done = await collection.prepareSpell(spell,groupId,index);
    const after = entry.system?.slots?.[`slot${key}`]?.prepared?.[index]?.id ?? null;
    if(!done||after!==(spell?.id??null))throw Error('Preparing the spell failed.');
    return spell;
  });
}
