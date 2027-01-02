export const ID = 'pf2e-mobile-player';
export const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
// Sicherungskopien des Einrichtungsassistenten (flags.<ID>.backupCopy.sourceId) sind keine Charaktere. Die Bedingung
// sourceId !== id hält das Original sichtbar, falls ein GM eine Kopie über das Original importiert.
export const isBackupCopy = a => { const c = a?.flags?.[ID]?.backupCopy; return !!(c && typeof c.sourceId === 'string' && c.sourceId && c.sourceId !== a.id); };
export const owned = a => a?.type === 'character' && a.isOwner && !isBackupCopy(a);
/** Schreibzugriff auf die Gruppe (PF2e-Party): Besitzer des Party-Actors. */
export const partyStashEnabled = () => { try { return globalThis.game?.settings?.get(ID, 'partyStash') !== false; } catch { return true; } };
export const stash = a => a?.type === 'party' && a.isOwner === true && (!!globalThis.game?.user?.isGM || partyStashEnabled());
export const characters = () => (game.actors?.contents ?? []).filter(owned);
export function resource(a,key) {
  const r = key === 'hp' ? a.system.attributes.hp : key === 'focus' ? a.system.resources.focus : a.system.resources.heroPoints;
  return {value:Number(r.value),max:Number(r.max)};
}
export async function changeResource(a,key,delta) {
  if (!owned(a)) throw Error('Character is not editable.');
  if (!['hp','hero','focus'].includes(key) || !Number.isSafeInteger(delta)) throw Error('Invalid resource change.');
  const {value,max}=resource(a,key);
  if (!Number.isFinite(value)||!Number.isFinite(max)||max<0) throw Error('Resource unavailable.');
  const path=key==='hp'?'system.attributes.hp.value':key==='focus'?'system.resources.focus.value':'system.resources.heroPoints.value';
  await a.update({[path]:clamp(value+delta,0,max)});
}
/** Same arithmetic as PF2e ActorPF2e#calculateHealthDelta: damage drains temporary HP first, HP never leaves 0..max, healing never touches temporary HP. */
export function hpDelta(hp,amount,mode){
  const value=Number(hp.value),max=Number(hp.max),temp=Number(hp.temp??0);
  if(!Number.isFinite(value)||!Number.isFinite(max)||!Number.isFinite(temp)||max<=0)throw Error('HP unavailable.');
  if(!Number.isSafeInteger(amount)||amount<1||amount>9999||!['damage','heal'].includes(mode))throw Error('Invalid HP change.');
  if(mode==='heal')return {'system.attributes.hp.value':clamp(value+amount,0,max)};
  const absorbed=Math.min(Math.max(temp,0),amount);
  const updates={'system.attributes.hp.value':clamp(value-(amount-absorbed),0,max)};
  if(absorbed>0)updates['system.attributes.hp.temp']=temp-absorbed;
  return updates;
}
export const staminaOn=()=>!!globalThis.game?.pf2e?.settings?.variants?.stamina;
/** Ausdauerpunkte (Variante Stamina) als {value,max}; null, wenn die Variante aus ist oder der Actor keine hat. */
export function staminaOf(a){
  if(!staminaOn())return null;
  const sp=a?.system?.attributes?.hp?.sp??a?.attributes?.hp?.sp;
  const value=Number(sp?.value),max=Number(sp?.max);
  return Number.isFinite(value)&&Number.isFinite(max)&&max>0?{value,max}:null;
}
/** Updates für Schaden oder Heilung mit Ausdauer: PF2e rechnet selbst (temporäre TP, dann Ausdauer, dann TP). */
export function staminaUpdates(a,amount,mode){
  if(!Number.isSafeInteger(amount)||amount<1||amount>9999||!['damage','heal'].includes(mode))throw Error('Invalid HP change.');
  if(typeof a?.calculateHealthDelta!=='function')throw Error('Stamina variant: change HP on the PF2e sheet.');
  const hp=a.hitPoints??a.attributes?.hp??a.system.attributes.hp;
  const sp=a.system?.attributes?.hp?.sp??a.attributes?.hp?.sp??null;
  const r=a.calculateHealthDelta({hp,sp,delta:mode==='damage'?amount:-amount});
  if(!r?.updates||typeof r.updates!=='object')throw Error('Invalid HP change.');
  return r.updates;
}
/** Updates für Schaden/Heilung, mit oder ohne Ausdauervariante. */
export function hpUpdates(a,amount,mode,hp=a.system.attributes.hp){return staminaOn()?staminaUpdates(a,amount,mode):hpDelta(hp,amount,mode);}
export async function applyHpChange(a,amount,mode){
  if(!owned(a))throw Error('Invalid HP change.');
  return a.update(hpUpdates(a,amount,mode));
}
export async function setStamina(a,value){
  const sp=staminaOf(a);
  if(!owned(a)||!sp||!Number.isSafeInteger(value))throw Error('Invalid HP change.');
  return a.update({'system.attributes.hp.sp.value':clamp(value,0,sp.max)});
}
export const tempHP=a=>Number(a.system.attributes.hp?.temp??0);
export async function setTempHP(a,value){
  if(!owned(a)||!Number.isSafeInteger(value))throw Error('Invalid HP change.');
  return a.update({'system.attributes.hp.temp':clamp(value,0,999)});
}
export async function changeTempHP(a,delta){
  if(!owned(a)||!Number.isSafeInteger(delta))throw Error('Invalid HP change.');
  const cur=tempHP(a);if(!Number.isFinite(cur))throw Error('HP unavailable.');
  return setTempHP(a,cur+delta);
}
export function statistics(a,kind) {
  const entries=kind==='saves'?Object.entries(a.saves??{}):Object.entries(a.skills??{});
  return entries.map(([slug,s])=>({slug,label:s.label??slug,mod:s.mod??s.check?.mod,rank:s.rank})).sort((x,y)=>x.label.localeCompare(y.label));
}
export async function roll(a,slug,skipDialog=true) {
  if (!owned(a)) throw Error('Character is not editable.');
  const stat=a.getStatistic?.(slug);
  if (typeof stat?.check?.roll !== 'function') throw Error('PF2e check not available.');
  return stat.check.roll({skipDialog});
}

export const conditionChoices=['frightened','sickened','clumsy','enfeebled','stupefied','drained','off-guard','prone','slowed','stunned','fatigued','blinded','dazzled','deafened','concealed','invisible','confused','fascinated','fleeing','grabbed','restrained','immobilized','paralyzed','petrified','quickened','unconscious'];
export async function adjustCondition(a,slug,direction){
  if(!owned(a)||!conditionChoices.includes(slug)||![-1,1].includes(direction))throw Error('Condition change not allowed.');
  const method=direction===1?'increaseCondition':'decreaseCondition';
  if(typeof a[method]!=='function')throw Error('PF2e condition API unavailable.');
  const current=a.getCondition?.(slug);
  if(current?.isLocked||current?.readonly)throw Error('Condition is controlled by another effect.');
  if(direction===-1&&!current)throw Error('No active condition.');
  // Wertlose Zustände, die schon (auch überlagert) am Bogen liegen, nicht doppelt anlegen.
  if(direction===1&&(()=>{const all=a.getCondition?.(slug,{all:true});return Array.isArray(all)?all:[];})().some(c=>c&&(c.value==null||!Number.isFinite(c.value))))return;
  return a[method](slug);
}
export async function removeCondition(a,slug){
  if(!owned(a)||!conditionChoices.includes(slug))throw Error('Condition change not allowed.');
  if(typeof a.decreaseCondition!=='function')throw Error('PF2e condition API unavailable.');
  const current=a.getCondition?.(slug);
  if(!current)throw Error('No active condition.');
  if(current.isLocked||current.readonly)throw Error('Condition is controlled by another effect.');
  return a.decreaseCondition(slug,{forceRemove:true});
}
export function modifiers(a,slug,stat){
  const s=stat??a.getStatistic?.(slug);
  return Array.from(s?.check?.modifiers??s?.modifiers??[]).map(m=>({label:m.label??m.slug??'Modifier',...(m.slug?{slug:m.slug}:{}),...(m.type?{type:m.type}:{}),value:m.modifier??m.value,enabled:m.enabled!==false&&!m.ignored}));
}
export async function setHP(a,value){
  if(!owned(a)||!Number.isSafeInteger(value))throw Error('Invalid HP change.');
  const {max}=resource(a,'hp');
  if(!Number.isFinite(max)||max<0)throw Error('HP unavailable.');
  return a.update({'system.attributes.hp.value':clamp(value,0,max)});
}

// Keep native prepared strike objects: no reconstruction of MAP or damage.
export function strikes(a){
 if(!owned(a))return [];
 return (a.system.actions??[]).flatMap(s=>[s,...(s.altUsages??[])]).filter(s=>s.type==='strike'&&s.visible!==false);
}
export async function executeStrike(a,s,mode,index=0,event){
 if(!owned(a)||!strikes(a).includes(s)||s.ready===false||s.canAttack===false)throw Error('Strike unavailable.');
 if(mode==='attack'&&Number.isInteger(index)&&index>=0&&index<=2&&typeof s.variants?.[index]?.roll==='function')return s.variants[index].roll({event});
 if(['damage','critical'].includes(mode)&&typeof s[mode]==='function')return s[mode]({event});
 throw Error('Strike unavailable.');
}
export async function postAction(a,id){
 if(!owned(a))throw Error('Character is not editable.');
 const item=a.items?.contents?.find(i=>i.id===id&&['action','feat'].includes(i.type));
 if(typeof item?.toMessage!=='function')throw Error('Action unavailable.');
 return item.toMessage();
}
export async function useBasicAction(a,slug,event){
 if(!owned(a)||!basicActions.includes(slug))throw Error('Action unavailable.');
 const action=globalThis.game?.pf2e?.actions?.get?.(slug);
 if(typeof action?.use!=='function')throw Error('Action unavailable.');
 return action.use({actors:[a],event});
}
export const basicActions=['demoralize','trip','grapple','shove','feint','tumble-through','seek'];
