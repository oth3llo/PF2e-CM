import {rarityOf} from './rarity.mjs';
import {ID,owned} from './adapter.mjs';
import {skillChoiceSpecs,optionChoiceSpecs,specOptions,specAllows,SKILLS} from './feat-choices.mjs';
import {readSecondClass,dualSlots,dualSkillIncreaseCount} from './dual-plan.mjs';
import {ancestryFeatAllowed} from './ancestry-access.mjs';
import {ownVariantState,paragonSlots,mythicSlots,mythicCandidateMatches} from './variants.mjs';
const fields={class:'classFeatLevels',skill:'skillFeatLevels',general:'generalFeatLevels',ancestry:'ancestryFeatLevels'};
export const currentLevel=a=>Number.isInteger(a?.level)?a.level:Number.isInteger(a?.system?.details?.level?.value)?a.system.details.level.value:null;
export function variantState(game=globalThis.game){
 const variants=game?.pf2e?.settings?.variants??{};
 const read=(key)=>{try{return game?.settings?.get?.('pf2e',key)}catch{return undefined}};
 return {fa:(variants.fa??read('freeArchetypeVariant'))===true,gab:(variants.gab??read('gradualBoostsVariant'))===true,abp:variants.abp??read('automaticBonusVariant')??null,mythic:game?.pf2e?.settings?.campaign?.mythic??read('mythic')??null,...ownVariantState(game)};
}
export function levelSlots(a,level,variants=variantState()){
 if(!Number.isInteger(level)||level<1||level>20||!a?.class?.system)return [];
 const result=[];
 for(const [kind,field] of Object.entries(fields)){
  const levels=a.class.system[field]?.value;
  if(Array.isArray(levels))levels.filter(n=>n===level).forEach((_,i)=>result.push({key:`${level}:${kind}:${i}`,kind,level}));
 }
 if(variants.fa&&level>=2&&level%2===0)result.push({key:`${level}:archetype:0`,kind:'archetype',level});
 if(variants.dual)result.push(...dualSlots(a,level,result));
 if(variants.paragon)result.push(...paragonSlots(a,level,result));
 result.push(...mythicSlots(variants.mythic,level));
 return result;
}
export function levelFeatures(a,level){return Object.values(a?.class?.system?.items??{}).filter(i=>i?.level===level&&typeof i.name==='string');}
export function skillIncreaseCount(a,level){const levels=a?.class?.system?.skillIncreaseLevels?.value;const base=Array.isArray(levels)?levels.filter(x=>x===level).length:null;return base!==null&&ownVariantState().dual?dualSkillIncreaseCount(base,a,level):base;}
export function candidateMatches(a,slot,item,{ignoreLevel=false}={}){
 if(item?.type!=='feat')return false;
 const s=item.system??{}, traits=s.traits?.value??[];
 if(!Number.isFinite(s.level?.value)||(!ignoreLevel&&s.level.value>slot.level))return false;
 if(slot.kind==='mythic'||slot.kind==='mythic-calling')return mythicCandidateMatches(slot,item);
 if(slot.kind==='archetype')return s.category==='class'&&traits.includes('archetype');
 if(slot.kind==='class'){
  if(s.category!=='class')return false;
  const slug=slot.classSlug??a?.class?.slug??a?.class?.system?.slug;
  // Archetypes and explicitly matching class traits; unknown slug is review-only.
  return !slug||traits.includes(slug)||traits.includes('archetype');
 }
 if(slot.kind==='general')return s.category==='general'||(s.category==='skill'&&traits.includes('general'));
 if(slot.kind==='ancestry')return s.category==='ancestry'&&ancestryFeatAllowed(a,item); // ancestry and heritage traits, adopted and mixed ancestry; unknown stays allowed
 return s.category===slot.kind;
}
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
function flagKey(a){if(!owned(a)||!safeId(a.id))throw Error('Character is not editable.');return `plan-${a.id}`;}
export function readPlan(a,user=globalThis.game?.user){
 const key=flagKey(a);const stored=user?.getFlag?.(ID,key);
 return Array.isArray(stored)?stored.filter(e=>e&&typeof e.slot==='string'&&typeof e.pack==='string'&&safeId(e.id)&&typeof e.name==='string').map(e=>({...e})):[];
}
function sourceKey(item,pack){const slug=item?.system?.slug??item?.slug;if(typeof slug==='string'&&slug.trim())return slug.trim();const uuid=item?.sourceId??item?._stats?.compendiumSource??item?.flags?.core?.sourceId;const m=typeof uuid==='string'&&uuid.match(/^Compendium\.([^\.]+\.[^\.]+)\.(?:Item\.)?([^\.]+)$/);return m?`${m[1]}:${m[2]}`:`${pack}:${item?.id??item?._id}`;}
export const classIdentity=a=>a?.class?.slug??a?.class?.system?.slug??a?.class?.id??null;
export function staleChoice(a,entry){return !levelSlots(a,entry.level).some(s=>s.key===entry.slot)||entry.level<=(currentLevel(a)??20)||(entry.classKey!=null&&entry.classKey!==classIdentity(a));}
export function validateCandidate(a,slot,item,entries=[],pack=''){
 const live=currentLevel(a);
 if(!owned(a)||live===null||slot.level<=live||!levelSlots(a,slot.level).some(s=>s.key===slot.key&&s.kind===slot.kind))return {state:'blocked',reason:'Slot unavailable.'};
 if(!candidateMatches(a,slot,item))return {state:'blocked',reason:'Feat does not fit this slot.'};
 const key=sourceKey(item,pack),limit=item.system?.maxTakable;
 const count=entries.filter(e=>e.slot!==slot.key&&e.identity===key).length+(a.items?.contents??[]).filter(i=>i.type==='feat'&&sourceKey(i,'')===key).length;
 if(Number.isFinite(limit)&&limit>0&&count>=limit)return {state:'blocked',reason:'Feat limit reached.'};
 // Future actor state, choice sets, rarity, archetype chains, ancestry access and GM rules are not simulated.
 return {state:'review',reason:'Prerequisites need review.'};
}
// Wahl der Art "Talent aus einer Liste" (ChoiceSet mit itemType), z. B. Basic Flair: die Optionen liefert PF2e selbst.
// Nur genau eine solche Wahl je Talent; jeder Fehler lässt das Talent wie bisher ohne Auswahlfeld.
async function itemChoiceSpecs(a,item,pack,known,deps){
 const rules=Array.isArray(item?.system?.rules)?item.system.rules:[];const open=[];
 rules.forEach((r,i)=>{
  if(r?.key!=='ChoiceSet'||(r.selection!==undefined&&r.selection!==null)||r.predicate)return;
  const c=r.choices;if(!c||typeof c!=='object'||Array.isArray(c)||typeof c.itemType!=='string'||!Array.isArray(c.filter))return;
  const flag=typeof r.flag==='string'&&r.flag?r.flag:typeof r.rollOption==='string'&&r.rollOption?r.rollOption:`choice${i}`;
  if(!known.has(flag))open.push({flag,i});
 });
 if(open.length!==1)return [];
 try{
  const load=deps.itemChoices??(async(actor,uuid)=>(await import('./choice-options.mjs')).choiceOptions(actor,uuid,{}));
  const id=item?.id??item?._id;const res=await load(a,`Compendium.${pack}.Item.${id}`);
  const opts=res?.next?.options;
  if(res?.desktop||!Array.isArray(opts)||!opts.length||opts.length>300||(res.next.index!==undefined&&res.next.index!==open[0].i))return [];
  const options=opts.filter(o=>typeof o?.value==='string'&&o.value).map(o=>({value:o.value,label:String(o.label??o.value),plain:true}));
  if(!options.length)return [];
  return [{flag:open[0].flag,prompt:String(res.next.prompt??''),plainPrompt:true,options}];
 }catch(e){console.warn(ID,'item choice options',e);return [];}
}
export async function saveChoice(a,slot,item,pack,user=globalThis.game?.user,deps={}){
 const entries=readPlan(a,user),id=item?.id??item?._id;
 if(!safeId(id)||typeof pack!=='string'||!pack||typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const verdict=validateCandidate(a,slot,item,entries,pack);if(verdict.state==='blocked')throw Error(verdict.reason);
 const value=entries.filter(e=>e.slot!==slot.key);const specs=skillChoiceSpecs(item),opts=optionChoiceSpecs(item);opts.push(...await itemChoiceSpecs(a,item,pack,new Set([...specs,...opts].map(x=>x.flag)),deps));value.push({slot:slot.key,level:slot.level,kind:slot.kind,pack,id,identity:sourceKey(item,pack),classKey:classIdentity(a),name:String(item.name??''),...(rarityOf(item)!=='common'?{rarity:rarityOf(item)}:{}),state:verdict.state,...(specs.length?{skillSpecs:specs}:{}),...(opts.length?{optionSpecs:opts}:{}),...(specs.length||opts.length?{choices:{}}:{})});
 await user.setFlag(ID,flagKey(a),value);return value;
}
export async function removeChoice(a,slot,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const entries=readPlan(a,user).filter(e=>e.slot!==slot);await user.setFlag(ID,flagKey(a),entries);return entries;
}
// Records which skill the player picks for a skill choice of a planned feat. `ranks` are the skill ranks at the
// feat's level (null when unknown); with ranks the pick must satisfy the feat's own rank condition.
export async function saveSkillChoice(a,slotKey,flag,skill,ranks=null,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const entries=readPlan(a,user),entry=entries.find(e=>e.slot===slotKey),spec=entry?.skillSpecs?.find(s=>s.flag===flag);
 if(!entry||!spec||staleChoice(a,entry))throw Error('Invalid skill choice.');
 if(skill!==null&&(!SKILLS.includes(skill)||!specAllows(spec,skill,ranks)))throw Error('Invalid skill choice.');
 const choices={...entry.choices};if(skill===null)delete choices[flag];else choices[flag]=skill;
 entry.choices=choices;await user.setFlag(ID,flagKey(a),entries);return entries;
}
// Records the value the player picks for a non-skill choice (resistance, sense, saving throw ...) of a planned feat.
export async function saveOptionChoice(a,slotKey,flag,value,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const entries=readPlan(a,user),entry=entries.find(e=>e.slot===slotKey),spec=entry?.optionSpecs?.find(s=>s.flag===flag);
 if(!entry||!spec||staleChoice(a,entry))throw Error('Invalid choice.');
 if(value!==null&&!specOptions(spec,globalThis.CONFIG?.PF2E).some(o=>o.value===value))throw Error('Invalid choice.');
 const choices={...entry.choices};if(value===null)delete choices[flag];else choices[flag]=value;
 entry.choices=choices;await user.setFlag(ID,flagKey(a),entries);return entries;
}
// Feats on the sheet that no level view lists: PF2e did not record when they were taken (granted feats, manual items).
export function featsWithoutLevel(a){
 return (a?.items?.contents??[]).filter(i=>i.type==='feat'&&!(Number.isInteger(i.system?.level?.taken)&&i.system.level.taken>=1&&i.system.level.taken<=20));
}
