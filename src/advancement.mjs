import {ID,owned} from './adapter.mjs';
import {currentLevel,skillIncreaseCount,variantState} from './planner.mjs';
import {countSkillChoiceSets} from './feat-choices.mjs';
export const abilities=['str','dex','con','int','wis','cha'];
const key=a=>{if(!owned(a)||! /^[\w-]+$/.test(a.id))throw Error('Character is not editable.');return `advancement-${a.id}`;};
export function boostCount(level,gab=false){if(level===1)return 4;return gab?([2,3,4,5,7,8,9,10,12,13,14,15,17,18,19,20].includes(level)?1:0):([5,10,15,20].includes(level)?4:0);}
// A boost draft for a reached level that equals what the sheet holds is a leftover (a level that was taken over or
// raised by hand), not a historical change. It must not make the base state "changed" (hasHistoricalDrafts).
// Only exact, non-inferred source values count; a differing or unknown source keeps the draft. Read-only.
export function dropSettledBoostDrafts(a,boosts,variants=variantState()){
 const live=currentLevel(a);if(!Number.isInteger(live))return boosts;
 const result={};
 for(const [n,v] of Object.entries(boosts??{})){
  const level=Number(n);let settled=false;
  if(Array.isArray(v)&&v.length>0&&level>=1&&level<=live){
   const src=sourceBoostChoices(a,level,variants);
   settled=src.known&&!src.inferred&&src.values.length===v.length&&v.every(k=>src.values.includes(k));
  }
  if(!settled)result[n]=v;
 }
 return result;
}
// Entwürfe zu Talenten, die nicht mehr am Charakter sind (getauscht, gelöscht), zählen nicht mehr und blockieren nichts.
function liveDrafts(a,r){const items=a?.items?.contents;if(!Array.isArray(items))return {...r};return Object.fromEntries(Object.entries(r??{}).filter(([id])=>items.some(i=>i.id===id)));}
export function advancement(a,user=globalThis.game?.user){const v=user?.getFlag?.(ID,key(a));return {boosts:dropSettledBoostDrafts(a,{...v?.boosts}),skills:{...v?.skills},intSkills:{...v?.intSkills},intLanguages:{...v?.intLanguages},retraining:liveDrafts(a,v?.retraining),creation:{items:{...v?.creation?.items},boosts:{...v?.creation?.boosts},skills:Array.isArray(v?.creation?.skills)?[...v.creation.skills]:null}};}
// `grantsAt(ranks,n)` (optional) adds rank grants of planned feats of level n in place, before that level's increases.
export function skillRanks(a,plan,level,grantsAt=null){const ranks=Object.fromEntries(Object.entries(a.skills??{}).filter(([,v])=>Number.isInteger(v.rank)&&v.rank>=0&&v.rank<=4).map(([k,v])=>[k,v.rank]));const invalid=[];for(let n=(currentLevel(a)??20)+1;n<=level;n++){if(grantsAt)grantsAt(ranks,n);for(const k of plan.intSkills?.[n]??[])if(k in ranks&&ranks[k]<1)ranks[k]=1;const selections=plan.skills[n]??[];for(const [i,s] of selections.entries()){const cap=n>=15?4:n>=7?3:2;if(i>=(skillIncreaseCount(a,n)??0)||!(s in ranks)||ranks[s]>=cap){invalid.push({level:n,skill:s});continue;}ranks[s]++;}}return {ranks,invalid};}
// PF2e stores the creation and level-based choices on its build object. Never infer
// which boosts a player took from today's ability modifiers.
const attrAliases={strength:'str',dexterity:'dex',constitution:'con',intelligence:'int',wisdom:'wis',charisma:'cha'};
const attrKey=v=>typeof v==='string'?(attrAliases[v.toLowerCase()]??v.toLowerCase()):null;
export function normalizeBoostBucket(value){
 const result=[];const add=v=>{const k=attrKey(v);if(abilities.includes(k)&&!result.includes(k))result.push(k);};
 if(typeof value==='string')add(value);else if(Array.isArray(value))for(const v of value)add(v);
 else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
  if(v===true||v===1||v==='true'||v==='selected')add(k);
  else if(typeof v==='string')add(v);
  else if(Array.isArray(v))v.forEach(add);
  else if(v&&typeof v==='object'){if(Array.isArray(v.selected))v.selected.forEach(add);else add(v.selected);}
 }
 return result;
}
// Gradual boosts: the sheet keeps the boosts of levels 2-5 under key 5, 7-10 under key 10 and so on (PF2e 8.7.2 character/document.ts).
export const gradualKey=level=>Math.ceil(level/5)*5;
export const gradualIndex=level=>level-(gradualKey(level)-3);
export const sourceBoostBucket=(a,key)=>normalizeBoostBucket(boostSource(a)[key]);
// Manuelle Attribute: Das Feld der Boosts ist nur ein Spiegel, die Werte stehen als absolute Mods am Bogen. Fehlen die früheren
// Boosts der Gruppe im Spiegel, füllt sie der Plan auf (je eine Wahl pro früherer Stufe). null, wenn der Plan sie nicht kennt.
// Gibt sonst die Boosts der Gruppe vor der Stufe zurück (so viele wie gradualIndex(level)).
export function gradualGroupBefore(actor,plan,level,variants){
 const key=gradualKey(level),idx=gradualIndex(level),have=sourceBoostBucket(actor,key);
 if(have.length>=idx)return have.slice(0,idx);
 if(!isManual(actor))return null;
 const fill=[...have];
 for(let lv=key-3+have.length;lv<level;lv+=1){const c=boostChoices(actor,plan,lv,variants);if(c.length!==1)return null;fill.push(c[0]);}
 return fill;
}
const boostSource=a=>a?.system?.build?.attributes?.boosts??a?._source?.system?.build?.attributes?.boosts??{};
export function sourceBoostChoices(a,level,variants=variantState()){
 if(!Number.isInteger(level)||level<1||level>(currentLevel(a)??0))return {values:[],known:false,inferred:false};
 const data=boostSource(a),count=boostCount(level,variants.gab);if(!count)return {values:[],known:false,inferred:false};
 if(variants.gab&&level>1){
  const end=Math.ceil(level/5)*5,group=normalizeBoostBucket(data[end]);
  // Match Leveler's ordered group-seeding convention, but label this mapping inferred.
  const direct=normalizeBoostBucket(data[level]);
  const individual=[end-3,end-2,end-1].some(n=>normalizeBoostBucket(data[n]).length===1);
  if(individual&&direct.length===1)return {values:direct,known:true,inferred:false};
  if(!individual&&group.length){const v=group[level-(end-3)];return {values:v?[v]:[],known:!!v,inferred:true};}
 }
 const values=normalizeBoostBucket(data[level]);return {values:values.slice(0,count),known:values.length>0,inferred:values.length>count};
}
export function boostChoices(a,plan,level,variants=variantState()){
 return Array.isArray(plan?.boosts?.[level])?[...plan.boosts[level]]:sourceBoostChoices(a,level,variants).values;
}
// Levels this module applied to the sheet itself: their stored picks are now on the sheet, not a draft against it.
const appliedLevels=a=>{const l=a?.flags?.[ID]?.levelupLedger;return new Set(Array.isArray(l)?l.filter(e=>e?.kind==='levelup').map(e=>Number(e.level)):[]);};
export function hasHistoricalDrafts(a,plan){
 const live=currentLevel(a)??0,done=appliedLevels(a);
 return Object.entries(plan.boosts??{}).some(([n,v])=>Number(n)<=live&&!done.has(Number(n))&&Array.isArray(v))||Object.entries(plan.skills??{}).some(([n,v])=>Number(n)<=live&&!done.has(Number(n))&&Array.isArray(v))||Object.values(plan.retraining??{}).some(Boolean)||Object.values(plan.creation?.items??{}).some(Boolean)||Object.values(plan.creation?.boosts??{}).some(v=>v&&Object.keys(v).length>0)||Array.isArray(plan.creation?.skills)||Object.entries(plan.intSkills??{}).some(([n,v])=>Number(n)<=live&&!done.has(Number(n))&&Array.isArray(v));
}
// Which areas of the sheet-based baseline a stored draft actually puts in doubt. A draft must not make a result
// unknown that is known without it: a Constitution boost says nothing about skill ranks, a skill draft nothing about
// proficiencies. Areas: attributes (today's modifiers), skills (today's ranks), languages, proficiencies (class state
// such as saves and perception), feats (grants of what was swapped). Pure and read-only.
// `retrainingSkillSafe` is the caller's proof that retrained feats carry no skill or proficiency rules.
export function draftImpact(a,plan,{retrainingSkillSafe=false,variants=variantState()}={}){
 const live=currentLevel(a)??0,items=plan.creation?.items??{},creationBoosts=plan.creation?.boosts??{};
 const creationItems=Object.values(items).some(Boolean),classDraft=!!items.class;
 const creationBoostDraft=Object.values(creationBoosts).some(v=>v&&Object.keys(v).length>0);
 const strings=v=>typeof v==='string'?[v]:Array.isArray(v)?v.flatMap(strings):v&&typeof v==='object'?Object.values(v).flatMap(strings):[];
 let intChanged=creationBoostDraft&&strings(creationBoosts).includes('int'),boostDraft=creationBoostDraft;
 for(const [n,v] of Object.entries(plan.boosts??{})){
  const level=Number(n);if(!(level<=live)||!Array.isArray(v))continue;
  boostDraft=true;const src=sourceBoostChoices(a,level,variants);
  // An unknown source cannot prove that Intelligence stayed untouched.
  if(!src.known||v.includes('int')!==src.values.includes('int'))intChanged=true;
 }
 const skillDraft=Object.entries(plan.skills??{}).some(([n,v])=>Number(n)<=live&&Array.isArray(v))||Object.entries(plan.intSkills??{}).some(([n,v])=>Number(n)<=live&&Array.isArray(v))||Array.isArray(plan.creation?.skills);
 const retraining=Object.values(plan.retraining??{}).some(Boolean),retrainingUnsafe=retraining&&!retrainingSkillSafe;
 return {
  attributes:boostDraft||creationItems,
  skills:skillDraft||creationItems||intChanged||retrainingUnsafe,
  languages:creationItems||intChanged||retrainingUnsafe,
  proficiencies:classDraft||retrainingUnsafe,
  feats:creationItems||retraining,
  any:boostDraft||skillDraft||creationItems||retraining
 };
}
export function validateBoosts(a,plan,level,values,variants=variantState()){
 const live=currentLevel(a),count=boostCount(level,variants.gab);
 if(!owned(a)||live===null||!Number.isInteger(level)||level<1||level>20||!count||!Array.isArray(values)||values.length>count||new Set(values).size!==values.length||values.some(v=>!abilities.includes(v)))throw Error('Invalid boost selection.');
 if(variants.gab&&level>1){const end=Math.ceil(level/5)*5;for(let n=end-3;n<=end;n++)if(n!==level&&boostChoices(a,plan,n,variants).some(v=>values.includes(v)))throw Error('Attribute already boosted in this group.');}
}
export async function saveAdvancement(a,kind,level,values,user=globalThis.game?.user){
 const p=advancement(a,user),live=currentLevel(a);
 if(kind==='boosts'){validateBoosts(a,p,level,values);p.boosts[level]=[...values];}
 else if(kind==='skills'){
  const count=skillIncreaseCount(a,level)??0;
  if(live===null||!Number.isInteger(level)||level<2||level>20||!count||!Array.isArray(values)||values.length>count||values.some(v=>!Object.hasOwn(a.skills??{},v)))throw Error('Invalid skill selection.');
  p.skills[level]=[...values];
  // Historical rank-at-level is not recoverable from a prepared current actor.
  // Never apply today's rank cap to a past draft. Future projection is provisional
  // if any historical choices have been edited.
  if(level>live&&!hasHistoricalDrafts(a,p)&&skillRanks(a,p,level).invalid.some(x=>x.level===level))throw Error('Skill rank limit reached.');
 }else throw Error('Invalid selection.');
 await user.setFlag(ID,key(a),p);return p;
}
export async function resetAdvancement(a,kind,level,user=globalThis.game?.user){
 const p=advancement(a,user);if(!['boosts','skills'].includes(kind)||!Number.isInteger(level)||level<1||level>20)throw Error('Invalid selection.');p[kind][level]=null;await user.setFlag(ID,key(a),p);return p;
}
export const creationTypes=['ancestry','heritage','background','class'];
const itemSlug=item=>item?.slug??item?.system?.slug??null;
export function creationBoostSlots(item,kind){
 const normalize=(key,value)=>{const allowed=normalizeBoostBucket(value?.value??value);if(!allowed.length)return null;const picked=attrKey(value?.selected);return {key:String(key),allowed,selected:allowed.includes(picked)?picked:allowed.length===1?allowed[0]:null};};
 if(!item||!['ancestry','background','class'].includes(kind))return [];
 const raw=kind==='class'?{key:item.system?.keyAbility}:item.system?.boosts;
 return Object.entries(raw??{}).map(([k,v])=>normalize(k,v)).filter(Boolean);
}
export function creationCandidateMatches(a,plan,kind,item){
 if(!creationTypes.includes(kind)||item?.type!==kind)return false;
 if(kind!=='heritage')return true;
 const ancestry=plan?.creation?.items?.ancestry?plan.creation.items.ancestry.slug:itemSlug(a.ancestry);
 const restriction=item.system?.ancestry?.slug;
 return !restriction||!ancestry||restriction===ancestry;
}
export async function saveCreationItem(a,kind,item,pack,user=globalThis.game?.user){
 const p=advancement(a,user);if(!creationCandidateMatches(a,p,kind,item)||typeof pack!=='string'||!pack||typeof item.id!=='string'||!item.id)throw Error('Invalid creation selection.');
 p.creation.items[kind]={name:String(item.name??''),slug:itemSlug(item),id:item.id,pack,ancestrySlug:item.system?.ancestry?.slug??null,slots:creationBoostSlots(item,kind),trainedSkills:Array.isArray(item.system?.trainedSkills?.value)?item.system.trainedSkills.value.filter(v=>typeof v==='string'):null,additionalSkills:Number.isInteger(item.system?.trainedSkills?.additional)?item.system.trainedSkills.additional:null,skillChoices:countSkillChoiceSets(item.system?.rules),flaws:kind==='ancestry'&&item.system?.flaws&&typeof item.system.flaws==='object'?Object.values(item.system.flaws).flatMap(f=>{const values=normalizeBoostBucket(f?.value??f);return values.length===1?values:[];}):null};p.creation.boosts[kind]=null;
 await user.setFlag(ID,key(a),p);return p;
}
export async function resetCreationItem(a,kind,user=globalThis.game?.user){
 const p=advancement(a,user);if(!creationTypes.includes(kind))throw Error('Invalid creation selection.');p.creation.items[kind]=null;p.creation.boosts[kind]=null;await user.setFlag(ID,key(a),p);return p;
}
export function creationSlotChoices(a,p,kind){
 const slots=p.creation?.items?.[kind]?.slots??creationBoostSlots(a[kind],kind);
 const selected=p.creation?.boosts?.[kind]??{};
 return slots.map(slot=>({...slot,selected:Object.hasOwn(selected,slot.key)?selected[slot.key]:slot.selected}));
}
export async function saveCreationBoost(a,kind,slotId,value,user=globalThis.game?.user){
 const p=advancement(a,user),slots=creationSlotChoices(a,p,kind),slot=slots.find(s=>s.key===slotId);
 if(!slot||slot.allowed.length===1||value!==null&&!slot.allowed.includes(value)||value!==null&&slots.some(s=>s.key!==slotId&&s.selected===value))throw Error('Invalid boost selection.');
 p.creation.boosts[kind]={...p.creation.boosts[kind],[slotId]:value};await user.setFlag(ID,key(a),p);return p;
}
export async function resetCreationBoosts(a,kind,user=globalThis.game?.user){const p=advancement(a,user);if(!['ancestry','background','class'].includes(kind))throw Error('Invalid creation selection.');p.creation.boosts[kind]=null;await user.setFlag(ID,key(a),p);return p;}
// `budget` ({fixed,limit}, see initialSkillBudget) is passed by the caller: fixed skills are not free picks, and an
// existing draft above the limit may only shrink.
export async function saveInitialSkills(a,values,user=globalThis.game?.user,budget=null){
 const p=advancement(a,user);
 if(values!==null&&(!Array.isArray(values)||new Set(values).size!==values.length||values.some(v=>!Object.hasOwn(a.skills??{},v))))throw Error('Invalid skill selection.');
 if(values!==null&&budget){
  if(values.some(v=>budget.fixed?.includes(v)&&!p.creation.skills?.includes(v)))throw Error('Invalid skill selection.');
  const before=Array.isArray(p.creation.skills)?p.creation.skills.length:0;
  if(Number.isInteger(budget.limit)&&values.length>budget.limit&&values.length>=before)throw Error('Too many skills selected.');
 }
 p.creation.skills=values===null?null:[...values];await user.setFlag(ID,key(a),p);return p;
}
export function retrainingMatches(original,item,{ignoreLevel=false}={}){const level=original?.system?.level?.taken;return original?.type==='feat'&&item?.type==='feat'&&Number.isInteger(level)&&level>=1&&['class','skill','general','ancestry'].includes(original.system?.category)&&item.system?.category===original.system?.category&&(!String(original.system?.location??'').startsWith('archetype')||(item.system?.traits?.value??[]).includes('archetype'))&&Number.isInteger(item.system?.level?.value)&&(ignoreLevel||item.system.level.value<=level)&&!original.system?.category?.includes('feature');}
export function retrainingCandidateMatches(a,plan,original,item,options={}){if(!retrainingMatches(original,item,options))return false;if(original.system.category==='class'){const cls=plan.creation?.items?.class?plan.creation.items.class.slug:(a.class?.slug??a.class?.system?.slug);const traits=item.system?.traits?.value;if(cls&&Array.isArray(traits)&&traits.length&&!traits.includes(cls)&&!traits.includes('archetype'))return false;}return true;}
export async function saveRetraining(a,original,item,pack,user=globalThis.game?.user){const actual=(a.items?.contents??[]).find(i=>i.id===original.id);const p=advancement(a,user);if(!actual||!retrainingCandidateMatches(a,p,actual,item)||actual.system.level.taken>(currentLevel(a)??0)||typeof pack!=='string'||!pack||typeof item.id!=='string')throw Error('Invalid retraining selection.');p.retraining[actual.id]={original:actual.name,name:item.name,slug:item.slug??item.system?.slug??null,id:item.id,pack,level:actual.system.level.taken};await user.setFlag(ID,key(a),p);return p;}
// setFlag führt Objekte zusammen, ein fehlender Schlüssel würde nichts entfernen: gezielt mit "-=" löschen.
export async function removeRetraining(a,id,user=globalThis.game?.user){if(typeof user.update==='function'){await user.update({[`flags.${ID}.${key(a)}.retraining.-=${id}`]:null});return;}const p=advancement(a,user);delete p.retraining[id];await user.setFlag(ID,key(a),p);}
// Free languages from Intelligence at level n (same count as the skills). `options` = allowed slugs, `others` = slugs planned on other levels or already known.
export async function saveIntLanguages(a,level,values,owed,{options=[],others=[]}={},user=globalThis.game?.user){
 const p=advancement(a,user);
 if(!Number.isInteger(level)||level<2||level>20||!Number.isInteger(owed)||owed<1)throw Error('Invalid language selection.');
 if(values!==null&&(!Array.isArray(values)||values.length>owed||new Set(values).size!==values.length||values.some(v=>!options.includes(v)||others.includes(v))))throw Error('Invalid language selection.');
 p.intLanguages[level]=values===null?[]:[...values]; // leere Liste statt delete: Foundry führt Objekte beim Speichern zusammen, ein gelöschter Schlüssel bliebe stehen
 await user.setFlag(ID,key(a),p);return p;
}
// Free skills from Intelligence at level n. `owed` is intSkillOwed(...); the picks must be skills of the character, no duplicates.
export async function saveIntSkills(a,level,values,owed,user=globalThis.game?.user){
 const p=advancement(a,user);
 if(!Number.isInteger(level)||level<2||level>20||!Number.isInteger(owed)||owed<1)throw Error('Invalid skill selection.');
 if(values!==null&&(!Array.isArray(values)||values.length>owed||new Set(values).size!==values.length||values.some(v=>!Object.hasOwn(a.skills??{},v))))throw Error('Invalid skill selection.');
 if(values===null||!values.length)delete p.intSkills[level];else p.intSkills[level]=[...values];
 await user.setFlag(ID,key(a),p);return p;
}

// Manuelle Attribute (PF2e 8.7.2): `system.abilities.<k>.mod` steht in den Quelldaten, halbe Werte (4,5) sind erlaubt. Ein Fehlendes mod zählt als 0.
export const isManual=a=>Object.keys(a?._source?.system?.abilities??{}).length>0;
export const manualMod=(a,k)=>{const v=Number(a?._source?.system?.abilities?.[k]?.mod);return Number.isFinite(v)?v:0;};
export const bumpMod=m=>Math.min(10,m>=4?m+.5:m+1);
// Was eine Wahl auf manuellem Bogen schreibt: je Attribut absoluter Vorher- und Nachherwert (keine Differenzen, damit eine Rücknahme wiederholbar ist).
export const manualBoostWrites=(a,picks)=>picks.map(k=>{const before=manualMod(a,k);return {key:k,path:`system.abilities.${k}.mod`,before,after:bumpMod(before)};});
