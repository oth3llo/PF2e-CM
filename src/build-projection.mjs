// Build state of a planned level above today (Paket D2). Today's sheet plus the rules of what the plan adds up to
// that level: class features the class item lists for the new levels and the planned feats. The idea follows
// PF2e Leveler's computeBuildState (plan laid over the sheet, result thrown away; MIT, see LICENSE-LEVELER.txt).
// Only unconditional rules are read; anything with a predicate, a choice or a formula is left out, and a plan that
// may grant unnamed things (`unmodeled`) can prove "met" but never refute (the caller drops the upper bound).
// Modelled: attack, defense, save, perception and class DC ranks; extra speeds; size; highest spell slot rank.
// Not modelled (stays today's value as lower bound only): languages, senses, lores, deity, spell lists.
import {rankTarget} from './build-state.mjs';
import {classSpellcasting,maxRank} from './spell-needs.mjs';

const DEFENSE=new Set(['unarmored','light','medium','heavy']);
const SIZES={tiny:'tiny',sm:'sm',small:'sm',med:'med',medium:'med',lg:'lg',large:'lg',huge:'huge',grg:'grg',gargantuan:'grg'};
const noPredicate=r=>!r?.predicate||(Array.isArray(r.predicate)&&!r.predicate.length);

/** Rank rules of class features and planned feats that apply on top of today. */
export function projectSide(today,{classRules=[],featRules=[],landSpeed=null,classSlug=null,level=null,remaster=false}={}){
 const p={...(today.proficiencies??{})},w={...(today.weaponProficiencies??{})};
 const speeds=new Map(today.speeds instanceof Map?today.speeds:[]);let size=today.size??null;
 const raise=(t,v)=>{const bag=t.group==='w'?w:p;bag[t.key]=Math.max(bag[t.key]??0,v);if(t.group==='p'&&DEFENSE.has(t.key))bag[t.key+'-armor']=bag[t.key];};
 const rules=[...classRules,...featRules].filter(r=>r&&noPredicate(r));
 for(const r of rules){
  if(r.key==='ActiveEffectLike'&&['upgrade','override'].includes(r.mode)&&typeof r.value==='number'){const t=rankTarget(r.path);if(t)raise(t,r.value);}
  else if(r.key==='MartialProficiency'&&r.slug){const v=typeof r.value==='number'?r.value:r.sameAs?(w[r.sameAs]??p[r.sameAs]):null;if(Number.isFinite(v))w[r.slug]=Math.max(w[r.slug]??0,v);}
  else if(r.key==='BaseSpeed'&&typeof r.selector==='string'){
   const kind=/^([a-z]+)-speed$/.exec(r.selector)?.[1];if(!kind||kind==='land')continue;
   const v=typeof r.value==='number'?r.value:typeof r.value==='string'&&/@actor\.(?:system\.)?attributes\.speed\.(?:total|value)/.test(r.value)?landSpeed:null;
   if(Number.isFinite(v)&&v>0)speeds.set(kind,Math.max(speeds.get(kind)??0,v));
  }
  else if(r.key==='CreatureSize'&&typeof r.value==='string'&&SIZES[r.value.toLowerCase()])size=SIZES[r.value.toLowerCase()];
 }
 if('unarmored' in p)p['unarmored-defense']=p.unarmored;
 const side={proficiencies:p,weaponProficiencies:w,speeds,size};
 // Slots follow the class table at that level; only for a character that has a class spellcasting entry today.
 if(today.spellcasting?.hasClassSpellcasting&&classSlug&&Number.isInteger(level)){
  const def=classSpellcasting(classSlug,{remaster});const top=def?maxRank(def,level):0;
  if(top>0)side.spellcasting={...today.spellcasting,maxSlotRank:Math.max(today.spellcasting.maxSlotRank??0,top)};
 }
 return side;
}

// Check types and extension kinds the projection may refute (a clear "no"). Everything else stays lower-bound only:
// weapon ranks too, because MartialProficiency rules with a definition (Fighter Weapon Mastery/Legend) are not mapped onto
// the weapon categories. Measured on the test world: a fighter L5 projected to L13 reproduced every save, perception,
// defense and class DC rank of a real L13 fighter, but its simple/martial/advanced/unarmed ranks came out one lower.
export const PROJECTED_TYPES=new Set(['proficiency']);
export const PROJECTED_EXT=new Set(['anySave','slotRank','speed','size']);
// Weapon rank texts are still proven "met" from the (lower) projected state.
export const PROVEN_EXT=new Set(['anyWeapon']);

/** Async part: documents of class features gained after today up to `level`, and the rules of planned feats. */
export async function prefetchProjection(actor,level,live,plannedRows=[],{resolve=globalThis.fromUuid}={}){
 if(!Number.isInteger(level)||!Number.isInteger(live)||level<=live)return null;
 const cls=actor?.class??(actor?.items?.contents??[]).find(i=>i?.type==='class');if(!cls)return null;
 const classRules=[];let complete=true;
 const entries=Object.values(cls.system?.items??{}).filter(e=>Number(e?.level)>live&&Number(e?.level)<=level);
 for(const e of entries){
  if(!e?.uuid||typeof resolve!=='function'){complete=false;continue;}
  try{const doc=await resolve(e.uuid);if(!doc){complete=false;continue;}for(const r of doc.system?.rules??[])classRules.push(r);}catch{complete=false;}
 }
 const featRules=[];
 for(const row of plannedRows)if(row?.planned&&row.doc&&Number(row.level)<=level&&row.eligibility!=='blocked')for(const r of row.doc.system?.rules??[])featRules.push(r);
 const landSpeed=Number(actor?.system?.attributes?.speed?.total??actor?.system?.attributes?.speed?.value);
 return {classRules,featRules,complete,landSpeed:Number.isFinite(landSpeed)?landSpeed:null,classSlug:cls.slug??null};
}
