// Kampfansicht: reine Regeln (testbar ohne Foundry) und die dünne Schreibschicht dazu.
// Regeln (Remaster): Fall auf 0 TP gibt sterbend 1 + verwundet (kritisch 2 + verwundet). Sterbend 4 (oder Maximum nach
// Verhängnis) ist der Tod. Fällt sterbend auf 0, wird es entfernt und verwundet steigt um 1. Heilung von 0 TP entfernt
// sterbend ebenso mit verwundet +1. PF2e setzt unconscious über das Sterbend-Item selbst und erhöht verwundet nicht.
import {ID,owned,hpUpdates,staminaOf} from './adapter.mjs';

export const UNDO_LIMIT = 10;
export const VALUED = ['dying','wounded','doomed'];
export const TRACKED = ['dying','wounded','doomed','unconscious','frightened','sickened','clumsy','enfeebled','stupefied','drained','off-guard','prone','slowed','stunned','fatigued'];
const clampInt = (n,min,max) => Math.min(max,Math.max(min,n));

/** Sterbend-Zustand aus den abgeleiteten Actor-Werten. max ist bereits um Verhängnis reduziert. */
export function vitalState(attrs){
  const num = (v,d=0) => Number.isFinite(Number(v)) ? Number(v) : d;
  const hp = attrs?.hp ?? {};
  return {
    hp:num(hp.value), max:num(hp.max), temp:num(hp.temp),
    dying:num(attrs?.dying?.value), dyingMax:num(attrs?.dying?.max,4),
    wounded:num(attrs?.wounded?.value), woundedMax:num(attrs?.wounded?.max,3),
    doomed:num(attrs?.doomed?.value),
  };
}

/** Fall auf 0 TP: neuer sterbend-Wert oder Tod. */
export function dropPlan(state,{critical=false}={}){
  if(state.dyingMax<=0)return {dead:true,dying:0};
  const wanted = (critical?2:1) + state.wounded;
  const dying = clampInt(wanted,1,state.dyingMax);
  return {dead:dying>=state.dyingMax,dying};
}

/** Erholungswurf angewendet: delta ist -2, -1, +1 oder +2. */
export function recoveryPlan(state,delta){
  if(![-2,-1,1,2].includes(delta))throw Error('Invalid recovery result.');
  if(state.dying<1)throw Error('Not dying.');
  const next = state.dying + delta;
  if(next<=0)return stabilizePlan(state);
  const dying = Math.min(next,state.dyingMax);
  return {dying,wounded:state.wounded,dead:dying>=state.dyingMax,unconscious:true};
}

/** Stabilisieren (sterbend 0 erreicht): bleibt bei 0 TP bewusstlos, verwundet +1. */
export function stabilizePlan(state){
  const cap = state.woundedMax>0 ? state.woundedMax : 3;
  return {dying:0,wounded:Math.min(state.wounded+1,cap),dead:false,unconscious:state.hp<=0};
}

/** Heilung/neue TP: von 0 TP über 0 hebt sterbend auf, verwundet +1. */
export function healPlan(state,newHp,{unconscious=false}={}){
  if(state.dying===0&&state.hp<=0&&newHp>0&&unconscious)return {dying:0,wounded:state.wounded,unconscious:false};
  if(state.dying>0&&state.hp<=0&&newHp>0){
    const cap = state.woundedMax>0 ? state.woundedMax : 3;
    return {dying:0,wounded:Math.min(state.wounded+1,cap),unconscious:false};
  }
  return null;
}

export const isDown = state => state.max>0 && state.hp<=0;

/** Ein Schnappschuss der Felder, die der Rückgängig-Stapel schützt. */
export function snapshot(actor){
  const hp = actor.system?.attributes?.hp ?? {};
  const conditions = {};
  for(const slug of TRACKED){
    const c = actor.getCondition?.(slug);
    conditions[slug] = c ? (Number.isFinite(c.value) && c.value!==null ? Number(c.value) : 1) : 0;
  }
  const sp=staminaOf(actor);
  return {hp:Number(hp.value),temp:Number(hp.temp??0),...(sp?{sp:sp.value}:{}),hero:heroPoints(actor),conditions};
}
export const heroPoints = actor => { const v=Number(actor?.system?.resources?.heroPoints?.value??0); return Number.isFinite(v)?v:0; };
export function sameSnapshot(a,b){
  if(a.hp!==b.hp||a.temp!==b.temp||(a.sp??null)!==(b.sp??null)||(a.hero??0)!==(b.hero??0))return false;
  return TRACKED.every(slug=>(a.conditions[slug]??0)===(b.conditions[slug]??0));
}
export function changedConditions(from,to){
  return TRACKED.filter(slug=>(from.conditions[slug]??0)!==(to.conditions[slug]??0));
}

/** Stapel pro Actor, nur im Speicher. */
export function createUndoStack(limit=UNDO_LIMIT){
  const stacks = new Map();
  return {
    push(id,entry){const s=stacks.get(id)??[];s.push(entry);while(s.length>limit)s.shift();stacks.set(id,s);},
    peek(id){const s=stacks.get(id);return s?.[s.length-1]??null;},
    pop(id){const s=stacks.get(id);return s?.pop()??null;},
    size(id){return stacks.get(id)?.length??0;},
    clear(id){stacks.delete(id);},
  };
}
/** Prüft, ob der Eintrag noch rückgängig gemacht werden darf. Gibt {ok,reason} zurück. */
export function undoCheck(entry,current,locked=()=>false){
  if(!entry)return {ok:false,reason:'Nothing to undo.'};
  if(!sameSnapshot(entry.after,current))return {ok:false,reason:'Changed in the meantime, cannot undo.'};
  const slugs = changedConditions(entry.before,entry.after);
  if(slugs.some(locked))return {ok:false,reason:'Condition is controlled by another effect.'};
  return {ok:true};
}

// ---------------------------------------------------------------- Kampf (Anzeige)

/**
 * Kampfstand für einen Actor. combat und actor sind Foundry-Objekte, nur gelesen.
 * Namen anderer Seiten werden nicht verraten: nur Spielercharaktere tragen Namen.
 */
export function combatInfo(combat,actor){
  if(!combat||!actor)return {state:'none'};
  const list = Array.from(combat.combatants?.contents ?? combat.combatants ?? []);
  const mine = list.find(c=>c.actorId===actor.id||c.actor?.id===actor.id);
  const turns = Array.from(combat.turns ?? []);
  const current = combat.started ? (turns[combat.turn] ?? null) : null;
  const visible = c => !c.hidden;
  const tracker = (turns.length?turns:list).filter(visible).map(c=>({
    id:c.id,
    name:c.actor?.hasPlayerOwner?(c.name??c.actor?.name??''):'',
    friend:!!c.actor?.hasPlayerOwner,
    initiative:Number.isFinite(c.initiative)?c.initiative:null,
    defeated:!!c.isDefeated,
    active:!!current&&c.id===current.id,
    mine:!!mine&&c.id===mine.id,
  }));
  return {
    state:mine?'in':'notIn',
    started:!!combat.started,
    round:Number(combat.round)||0,
    initiative:mine&&Number.isFinite(mine.initiative)?mine.initiative:null,
    myTurn:!!mine&&!!current&&current.id===mine.id,
    currentFriend:!!current?.actor?.hasPlayerOwner,
    currentName:current?.actor?.hasPlayerOwner?(current.name??''):'',
    tracker,
    combatantId:mine?.id??null,
  };
}

// ---------------------------------------------------------------- Schreiben

export async function setConditionValue(actor,slug,value){
  if(!owned(actor)||!TRACKED.includes(slug)||!Number.isSafeInteger(value)||value<0)throw Error('Condition change not allowed.');
  const cur = actor.getCondition?.(slug);
  if(cur?.isLocked)throw Error('Condition is controlled by another effect.');
  const have = cur ? (Number.isFinite(cur.value)&&cur.value!==null ? Number(cur.value) : 1) : 0;
  if(have===value)return;
  const valued = VALUED.includes(slug) || cur?.value!=null && Number.isFinite(cur.value);
  if(value===0){
    if(typeof actor.decreaseCondition!=='function')throw Error('PF2e condition API unavailable.');
    await actor.decreaseCondition(slug,{forceRemove:true});
    return;
  }
  if(!valued){ // Zustände ohne Wert: nur an oder aus
    if(!cur)await actor.increaseCondition(slug);
    return;
  }
  if(value>have){
    const max = slug==='dying' ? actor.system?.attributes?.dying?.max : undefined;
    const opts = cur ? {value:value-have} : {value};
    if(Number.isFinite(max))opts.max=max;
    await actor.increaseCondition(slug,opts);
  }else{
    for(let i=have;i>value;i--)await actor.decreaseCondition(slug);
  }
}

const undo = createUndoStack();
export const undoSize = actor => undo.size(actor.id);
export const undoLabel = actor => undo.peek(actor.id)?.label ?? null;
export const clearUndo = actor => undo.clear(actor.id);

/** Führt fn aus und merkt Vorher/Nachher, wenn sich etwas geändert hat. */
export async function recorded(actor,label,fn){
  if(!owned(actor))throw Error('Character is not editable.');
  const before = snapshot(actor);
  await fn();
  const after = snapshot(actor);
  if(!sameSnapshot(before,after))undo.push(actor.id,{label,before,after});
}

export async function undoLast(actor){
  if(!owned(actor))throw Error('Character is not editable.');
  const entry = undo.peek(actor.id);
  const check = undoCheck(entry,snapshot(actor),slug=>!!actor.getCondition?.(slug)?.isLocked);
  if(!check.ok){if(entry&&check.reason==='Changed in the meantime, cannot undo.')undo.clear(actor.id);throw Error(check.reason);}
  const {before,after}=entry;
  if(before.hp!==after.hp||before.temp!==after.temp||(before.sp??null)!==(after.sp??null)){
    await actor.update({'system.attributes.hp.value':before.hp,'system.attributes.hp.temp':before.temp,...(before.sp!=null?{'system.attributes.hp.sp.value':before.sp}:{})});
  }
  if((before.hero??0)!==(after.hero??0))await actor.update({'system.resources.heroPoints.value':before.hero});
  // sterbend zuerst entfernen/setzen, unconscious zuletzt: PF2e verwaltet es über sterbend
  const order = changedConditions(before,after).sort((a,b)=>(a==='unconscious')-(b==='unconscious'));
  for(const slug of order)await setConditionValue(actor,slug,before.conditions[slug]??0);
  undo.pop(actor.id);
}

/** TP ändern wie bisher (rohes Update), danach Sterbend-Folgen bei Heilung von 0 TP. */
export async function changeHp(actor,amount,mode){
  if(!owned(actor))throw Error('Invalid HP change.');
  const state = vitalState(actor.system.attributes);
  const updates = hpUpdates(actor,amount,mode,{value:state.hp,max:state.max,temp:state.temp});
  const newHp = updates['system.attributes.hp.value']??state.hp;
  await recorded(actor,mode==='damage'?'Damage':'Healing',async()=>{
    await actor.update(updates);
    const heal = healPlan(state,newHp,{unconscious:!!actor.getCondition?.('unconscious')});
    if(heal){
      if(state.dying>0){
        await setConditionValue(actor,'dying',0);
        await setConditionValue(actor,'wounded',heal.wounded);
      }
      await setConditionValue(actor,'unconscious',0); // bei sterbend schon mit entfernt, sonst stabil bewusstlos
    }
  });
}

/** Knopf "Auf 0 TP gefallen": setzt sterbend (kritisch: +1). */
export async function fallUnconscious(actor,critical){
  const state = vitalState(actor.system.attributes);
  const plan = dropPlan(state,{critical});
  await recorded(actor,'Dying',async()=>{
    if(plan.dead)return;
    await setConditionValue(actor,'dying',plan.dying);
  });
  return plan;
}

/** Ergebnis des Erholungswurfs anwenden (delta -2,-1,+1,+2). Gibt den Plan zurück. */
export async function applyRecovery(actor,delta){
  const state = vitalState(actor.system.attributes);
  const plan = recoveryPlan(state,delta);
  await recorded(actor,'Recovery check',async()=>{
    if(plan.dying===0){
      await setConditionValue(actor,'dying',0);
      await setConditionValue(actor,'wounded',plan.wounded);
      // PF2e entfernt unconscious mit sterbend; bei 0 TP bleibt die Figur bewusstlos
      if(plan.unconscious)await setConditionValue(actor,'unconscious',1);
    }else{
      await setConditionValue(actor,'dying',plan.dying);
    }
  });
  return plan;
}

export async function rollRecovery(actor,event){
  if(!owned(actor)||typeof actor.rollRecovery!=='function')throw Error('Action unavailable.');
  return actor.rollRecovery(event);
}

// Erfolgsgrad des Erholungswurfs (0 kritischer Fehlschlag .. 3 kritischer Erfolg) -> Änderung von sterbend.
const DEGREE_DELTA = {0:2,1:1,2:-1,3:-2};
export const degreeDelta = d => Object.hasOwn(DEGREE_DELTA,d) ? DEGREE_DELTA[d] : null;
const lastAuto = new Map();
const seenMessages = new Set();
export const REROLL_WINDOW_MS = 10*60*1000;

/**
 * Würfelt den Erholungswurf und wendet das Ergebnis sofort an. Gibt immer ein Ergebnis zurück:
 * {applied,delta,degree,plan,reason}. Ändert sich der Charakter während des Wurfs, wird nichts angewendet.
 */
export async function rollAndApplyRecovery(actor,event){
  if(!owned(actor))throw Error('Character is not editable.');
  const before = snapshot(actor);
  const roll = await rollRecovery(actor,event);
  if(!roll)return {applied:false,reason:'no-roll'};
  const degree = roll.degreeOfSuccess ?? roll.options?.degreeOfSuccess ?? null;
  const delta = degreeDelta(degree);
  if(delta===null)return {applied:false,reason:'no-degree',degree};
  if(!sameSnapshot(before,snapshot(actor)))return {applied:false,reason:'changed',degree,delta};
  const plan = await applyRecovery(actor,delta);
  lastAuto.set(actor.id,{at:Date.now(),delta});
  return {applied:true,degree,delta,plan};
}

/** Wiederholter Erholungswurf (Heldenpunkt): erstes Ergebnis zurücknehmen, neues anwenden. Jede Nachricht nur einmal. */
export async function applyRecoveryReroll(actor,message){
  if(!owned(actor)||!message?.id||seenMessages.has(message.id))return {applied:false,reason:'ignored'};
  seenMessages.add(message.id);
  const previous = lastAuto.get(actor.id);
  if(!previous||Date.now()-previous.at>REROLL_WINDOW_MS)return {applied:false,reason:'no-previous'};
  const roll = message.rolls?.[0];
  const degree = roll?.degreeOfSuccess ?? roll?.options?.degreeOfSuccess ?? null;
  const delta = degreeDelta(degree);
  if(delta===null)return {applied:false,reason:'no-degree',degree};
  if(undoLabel(actor)!=='Recovery check')return {applied:false,reason:'undo-failed',degree,delta};
  // PF2e hat den Heldenpunkt schon abgezogen: der Punkt bleibt ausgegeben und gehört nicht zum Rückgängig-Eintrag.
  const top = undo.peek(actor.id);const hero = heroPoints(actor);
  top.before.hero = hero;top.after.hero = hero;
  try{await undoLast(actor);}catch{return {applied:false,reason:'undo-failed',degree,delta};}
  lastAuto.delete(actor.id);
  const state = vitalState(actor.system.attributes);
  if(state.dying<1)return {applied:false,reason:'undo-failed',degree,delta};
  const plan = await applyRecovery(actor,delta);
  lastAuto.set(actor.id,{at:Date.now(),delta});
  return {applied:true,reroll:true,degree,delta,plan};
}

/**
 * Tod abwenden (Player Core S. 413): alle Heldenpunkte (mindestens 1) ausgeben, sterbend endet, der Charakter ist bei 0 TP
 * stabil. Verwundet ändert sich dadurch nicht. PF2e entfernt unconscious mit sterbend mit, deshalb wird es neu gesetzt.
 */
export async function avoidDeath(actor){
  if(!owned(actor))throw Error('Character is not editable.');
  const state = vitalState(actor.system.attributes);
  const hero = heroPoints(actor);
  if(hero<1)throw Error('No hero points left.');
  if(!isDown(state))throw Error('Only possible at 0 HP.');
  await recorded(actor,'Avoid death',async()=>{
    await actor.update({'system.resources.heroPoints.value':0});
    if(state.dying>0)await setConditionValue(actor,'dying',0);
    await setConditionValue(actor,'unconscious',1);
  });
  return {spent:hero};
}

// Wurf mit Heldenpunkt wiederholen (PF2e: Check.rerollFromMessage zieht den Punkt ab und ersetzt die Nachricht).
const REROLLABLE = ['skill-check','perception-check','saving-throw','attack-roll','spell-attack-roll','flat-check','initiative','counteract-check'];
export function canHeroReroll(actor,message){
  if(!actor||!message||!owned(actor))return false;
  if(message.actor?.id!==actor.id)return false;
  if(!(message.isAuthor||globalThis.game?.user?.isGM))return false;
  const ctx = message.flags?.pf2e?.context;
  if(!ctx||!REROLLABLE.includes(ctx.type)||ctx.isReroll)return false;
  if(!message.rolls?.length)return false;
  if(heroPoints(actor)<1)return false;
  return typeof globalThis.game?.pf2e?.Check?.rerollFromMessage==='function';
}
export async function heroReroll(actor,message){
  if(!canHeroReroll(actor,message))throw Error('Reroll not possible.');
  return globalThis.game.pf2e.Check.rerollFromMessage(message,{resource:'hero-points',keep:'new'});
}

export async function stepCondition(actor,slug,direction){
  if(!owned(actor)||![-1,1].includes(direction)||!TRACKED.includes(slug))throw Error('Condition change not allowed.');
  const have = snapshot(actor).conditions[slug];
  if(direction===-1&&!have)throw Error('No active condition.');
  await recorded(actor,'Condition',()=>setConditionValue(actor,slug,Math.max(0,have+direction)));
}

export async function clearCondition(actor,slug){
  if(!owned(actor)||!TRACKED.includes(slug))throw Error('Condition change not allowed.');
  if(!snapshot(actor).conditions[slug])return;
  await recorded(actor,'Condition',()=>setConditionValue(actor,slug,0));
}

// ---------------------------------------------------------------- Initiative

/** Aktiver Kampf der Welt vor dem angezeigten: ein alter, nicht gestarteter Kampf darf Initiative und Zug nicht abfangen. */
export const currentCombat = () => globalThis.game?.combats?.active ?? globalThis.game?.combat ?? null;

/** Combatant des Actors in currentCombat(); legt ihn ohne Canvas an (nur wenn ein Token der Kampfszene existiert). */
export async function ensureCombatant(actor,combat=currentCombat()){
  if(!owned(actor))throw Error('Character is not editable.');
  if(!combat)throw Error('No active encounter.');
  const existing = Array.from(combat.combatants?.contents ?? combat.combatants ?? []).find(c=>c.actorId===actor.id||c.actor?.id===actor.id);
  if(existing)return existing;
  const scene = combat.scene ?? globalThis.game?.scenes?.active;
  const tokens = typeof actor.getDependentTokens==='function' ? actor.getDependentTokens({scenes:scene?[scene]:undefined,linked:true}) : [];
  const token = tokens[0];
  if(!token)throw Error('Ask the GM to add you to the encounter.');
  const created = await combat.createEmbeddedDocuments('Combatant',[{tokenId:token.id,sceneId:token.parent?.id??scene?.id,actorId:actor.id,hidden:!!token.hidden}]);
  const c = created?.[0];
  if(!c)throw Error('Ask the GM to add you to the encounter.');
  return c;
}

export async function rollInitiative(actor,{skipDialog=true}={}){
  const combatant = await ensureCombatant(actor);
  if(typeof actor.initiative?.roll!=='function')throw Error('PF2e check not available.');
  return actor.initiative.roll({combatant,skipDialog});
}

export async function endTurn(actor,combat=currentCombat()){
  if(!owned(actor)||!combat)throw Error('No active encounter.');
  const info = combatInfo(combat,actor);
  if(!info.myTurn)throw Error('It is not your turn.');
  return combat.nextTurn();
}

export {ID};
