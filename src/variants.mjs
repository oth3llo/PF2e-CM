// Rule variants beyond Free Archetype and Gradual Boosts (those live in planner.mjs / advancement.mjs).
// Pure rule data and checks, no Foundry globals except through the optional `game` argument.
//
// Sources (checked 23.12.2026):
// - Ancestry Paragon, Automatic Bonus Progression table: Pathfinder GM Core journal in the PF2e 8.7.2 packs
//   (packs/pf2e/journals/gm-screen.json).
// - ABP potency numbers: pf2e 8.7.2 src/module/actor/character/automatic-bonus-progression.ts. The system applies only
//   attack, defense, perception and save potency; skill potency and devastating attacks are NOT on the sheet.
// - Apex: pf2e 8.7.2 character/document.ts: new modifier = max(mod + 1, 4), stored in system.build.attributes.apex.
// - Mythic slots: pf2e 8.7.2 character/feats/collection.ts (calling slot plus feat slots at 2, 4, ... 20, destiny at 12).
// - Dual Class: Gamemastery Guide pg. 192 f. Only secondary sources were reachable (see docs in the PR); the rules
//   below are marked unverified in the code and not wired into the planner.
// PF2e itself has no setting for Ancestry Paragon or Dual Class, so the module owns a world setting for them.
import {ID} from './adapter.mjs';

export const PARAGON_ANCESTRY_LEVELS=[1,1,3,5,7,9,11,13,15,17,19];
export const MYTHIC_FEAT_LEVELS=[2,4,6,8,10,12,14,16,18,20];
export const MYTHIC_DESTINY_LEVEL=12;

// Module-owned variants (world scope). `mythic` and the PF2e variants are read by variantState in planner.mjs.
export function ownVariantState(game=globalThis.game){
 const read=key=>{try{return game?.settings?.get?.(ID,key)}catch{return undefined}};
 return {paragon:read('ancestryParagon')===true,dual:read('dualClass')===true};
}

// ---- Ancestry Paragon ----------------------------------------------------------------------------------------------
// The paragon schedule replaces the class's ancestry schedule. Extra slots are the multiset difference, so a class or
// ancestry data set with unusual levels still yields the right count.
export function paragonExtraLevels(baseLevels){
 const rest=Array.isArray(baseLevels)?[...baseLevels]:[],extra=[];
 for(const n of PARAGON_ANCESTRY_LEVELS){const i=rest.indexOf(n);if(i>=0)rest.splice(i,1);else extra.push(n);}
 return extra;
}
// `existing` = slots the class data already produced for this level (used for key numbering only).
export function paragonSlots(a,level,existing=[]){
 const base=a?.class?.system?.ancestryFeatLevels?.value;
 if(!Array.isArray(base))return [];
 const count=paragonExtraLevels(base).filter(n=>n===level).length;
 const start=existing.filter(s=>s.kind==='ancestry').length;
 return Array.from({length:count},(_,i)=>({key:`${level}:ancestry:${start+i}`,kind:'ancestry',level,variant:'paragon'}));
}

// ---- Mythic ----------------------------------------------------------------------------------------------------------
// mode: 'disabled' | 'enabled' | 'variant-tiers'. In tier mode the GM raises a tier per feat; the level of the slot stays
// the character level, `tier` is its number 1..10 (the planner cannot know the tier the GM has granted).
export function mythicSlots(mode,level){
 if(!mode||mode==='disabled')return [];
 const result=[];
 if(level===1)result.push({key:'1:mythic-calling:0',kind:'mythic-calling',level:1,variant:'mythic'});
 const i=MYTHIC_FEAT_LEVELS.indexOf(level);
 if(i>=0)result.push({key:`${level}:mythic:0`,kind:'mythic',level,variant:'mythic',...(mode==='variant-tiers'?{tier:i+1}:{}),...(level===MYTHIC_DESTINY_LEVEL?{destiny:true}:{})});
 return result;
}
export function mythicCandidateMatches(slot,item){
 const s=item?.system??{},traits=s.traits?.value??[];
 if(slot.kind==='mythic-calling')return s.category==='calling'||traits.includes('calling');
 if(slot.kind!=='mythic')return false;
 if(!Number.isFinite(s.level?.value)||s.level.value>slot.level)return false;
 if(slot.destiny)return traits.includes('destiny');
 return s.category==='class'&&traits.includes('mythic')&&!traits.includes('calling')&&!traits.includes('destiny');
}

// ---- Automatic Bonus Progression -------------------------------------------------------------------------------------
const step=(level,table)=>table.reduce((v,[from,value])=>level>=from?value:v,0);
export const abpAttack=level=>step(level,[[2,1],[10,2],[16,3]]);
export const abpDefense=level=>step(level,[[5,1],[11,2],[18,3]]);
export const abpPerception=level=>step(level,[[7,1],[13,2],[19,3]]);
export const abpSave=level=>step(level,[[8,1],[14,2],[20,3]]);
export const abpDice=level=>step(level,[[4,2],[12,3],[19,4]]);
export const abpApexLevel=17;
export function abpBenefits(level){
 if(!Number.isInteger(level)||level<1||level>20)return null;
 return {attack:abpAttack(level),defense:abpDefense(level),perception:abpPerception(level),save:abpSave(level),dice:abpDice(level),apex:level>=abpApexLevel,skills:abpSkillTable(level)};
}
// Skill potency: the bonuses a character holds at `level`, sorted high to low (GM Core table). [] below level 3.
const SKILL_TABLE=[[3,[1]],[6,[1,1]],[9,[2,1]],[13,[2,2,1]],[15,[2,2,2,1]],[17,[3,2,2,1,1]],[20,[3,3,2,2,1,1]]];
export function abpSkillTable(level){return step2(level);}
function step2(level){let v=[];for(const [from,value] of SKILL_TABLE)if(level>=from)v=value;return [...v];}
// What a level adds: `add` new skills at +1, `raise` = bonuses of the skills that go up by one (in +1 steps).
export const ABP_SKILL_STEPS={3:{add:1,raise:[]},6:{add:1,raise:[]},9:{add:0,raise:[1]},13:{add:1,raise:[1]},15:{add:1,raise:[1]},17:{add:1,raise:[2]},20:{add:1,raise:[2,1]}};
// plan: {[level]: {add:[skill...], raise:[skill...]}}. Returns {bonuses:{skill:n}, errors:[{level,code,skill?}]}.
// Verifies each step against the table (right number of new skills, raised skills hold the right bonus, no duplicates)
// and that the result equals the table row. Retraining is allowed by the rules at any time, so errors are only advice.
export function abpSkillPotency(plan,level=20){
 const bonuses={},errors=[];
 for(const [n,spec] of Object.entries(ABP_SKILL_STEPS)){
  const lv=Number(n);if(lv>level)break;
  const entry=plan?.[lv]??{},add=Array.isArray(entry.add)?entry.add:[],raise=Array.isArray(entry.raise)?entry.raise:[];
  if(add.length!==spec.add)errors.push({level:lv,code:'add-count'});
  if(raise.length!==spec.raise.length)errors.push({level:lv,code:'raise-count'});
  const wanted=[...spec.raise].sort(),seen=new Set();
  for(const s of raise){
   if(seen.has(s)||!(s in bonuses)){errors.push({level:lv,code:'raise-unknown',skill:s});continue;}
   seen.add(s);const i=wanted.indexOf(bonuses[s]);
   if(i<0||bonuses[s]>=3){errors.push({level:lv,code:'raise-bonus',skill:s});continue;}
   wanted.splice(i,1);
  }
  // Apply raises against the bonuses before this level, then the additions.
  const before={...bonuses};for(const s of seen)if(s in before)bonuses[s]=before[s]+1;
  for(const s of add){if(typeof s!=='string'||!s||s in bonuses){errors.push({level:lv,code:'add-duplicate',skill:s});continue;}bonuses[s]=1;}
 }
 const have=Object.values(bonuses).sort((x,y)=>y-x),want=abpSkillTable(level);
 if(!errors.length&&(have.length!==want.length||have.some((v,i)=>v!==want[i])))errors.push({level,code:'table-mismatch'});
 return {bonuses,errors};
}
// Apex: PF2e raises the modifier to max(mod + 1, 4).
export const apexModifier=mod=>Math.max(Number(mod)+1,4);
export const ABILITIES=['str','dex','con','int','wis','cha'];
export const validApex=(a,level)=>Number.isInteger(level)&&level>=abpApexLevel&&ABILITIES.includes(a);

// ---- Dual Class (unverified rules, not wired into the planner) ------------------------------------------------------
// Secondary sources for GMG pg. 192 f.: class feats and class features of BOTH classes at each class's levels; ability
// boosts, general feats, skill feats and skill increases only once per level; the higher HP value; the higher
// proficiency rank per statistic; each class's spells separate. Open: key attribute boosts (one or both).
// `first`/`second` are class progression objects like actor.class.system (the *FeatLevels and skillIncreaseLevels).
const lv=(c,f)=>Array.isArray(c?.[f]?.value)?c[f].value:[];
export function dualClassProgression(first,second){
 const union=f=>[...new Set([...lv(first,f),...lv(second,f)])].sort((x,y)=>x-y);
 return {
  classFeatLevels:[...lv(first,'classFeatLevels'),...lv(second,'classFeatLevels')].sort((x,y)=>x-y),
  skillFeatLevels:union('skillFeatLevels'),
  generalFeatLevels:union('generalFeatLevels'),
  ancestryFeatLevels:lv(first,'ancestryFeatLevels'),
  skillIncreaseLevels:union('skillIncreaseLevels'),
  verified:false
 };
}
export const dualClassHp=(a,b)=>Math.max(Number(a)||0,Number(b)||0);
export const dualClassRank=(a,b)=>Math.max(Number(a)||0,Number(b)||0);
