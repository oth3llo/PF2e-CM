// Plan storage for Automatic Bonus Progression choices: attribute apex and skill potency. Own user flag, never the
// actor and never the advancement flag (other work changes that shape). Pure rules are in variants.mjs.
import {ID,owned} from './adapter.mjs';
import {abpSkillPotency,validApex,ABP_SKILL_STEPS,ABILITIES} from './variants.mjs';
const key=a=>{if(!owned(a)||!/^[\w-]+$/.test(a.id))throw Error('Character is not editable.');return `abp-${a.id}`;};
export function readAbpPlan(a,user=globalThis.game?.user){
 const v=user?.getFlag?.(ID,key(a)),skills={};
 for(const [n,e] of Object.entries(v?.skills??{})){const lv=Number(n);if(!ABP_SKILL_STEPS[lv])continue;skills[lv]={add:Array.isArray(e?.add)?e.add.filter(s=>typeof s==='string'):[],raise:Array.isArray(e?.raise)?e.raise.filter(s=>typeof s==='string'):[]};}
 return {apex:ABILITIES.includes(v?.apex)?v.apex:null,skills};
}
// Counts still missing for a level (0 when complete or the level has no potency step).
export function abpSkillOpen(plan,level){const spec=ABP_SKILL_STEPS[level];if(!spec)return 0;const e=plan.skills[level]??{};return Math.max(0,spec.add-(e.add?.length??0))+Math.max(0,spec.raise.length-(e.raise?.length??0));}
// Skills a slot may take: `add` = any skill not yet holding a bonus, `raise` = skills whose bonus before this level
// equals the one the step needs and that are not already taken by another raise of the same level.
export function abpSkillChoices(plan,level,kind,index,allSkills){
 const spec=ABP_SKILL_STEPS[level];if(!spec)return [];
 const before=abpSkillPotency(plan.skills,level-1).bonuses;
 const entry=plan.skills[level]??{};
 if(kind==='add'){const taken=new Set([...Object.keys(before),...(entry.add??[]).filter((_,i)=>i!==index)]);return allSkills.filter(s=>!taken.has(s));}
 const need=spec.raise[index],others=(entry.raise??[]).filter((_,i)=>i!==index);
 return Object.entries(before).filter(([s,b])=>b===need&&!others.includes(s)).map(([s])=>s);
}
export async function saveAbpSkill(a,level,kind,index,skill,allSkills,user=globalThis.game?.user){
 const spec=ABP_SKILL_STEPS[level];
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 if(!spec||!['add','raise'].includes(kind)||!Number.isInteger(index)||index<0||index>=(kind==='add'?spec.add:spec.raise.length))throw Error('Invalid skill selection.');
 const plan=readAbpPlan(a,user);
 if(skill!==null&&!abpSkillChoices(plan,level,kind,index,allSkills).includes(skill))throw Error('Invalid skill selection.');
 const entry=plan.skills[level]??{add:[],raise:[]},list=[...(entry[kind]??[])];
 if(index>list.length)throw Error('Invalid skill selection.');
 if(skill===null)list.splice(index,1);else list[index]=skill;
 plan.skills[level]={...entry,[kind]:list.filter(s=>typeof s==='string')};
 await user.setFlag(ID,key(a),plan);return plan;
}
export async function saveAbpApex(a,attribute,level=20,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 if(attribute!==null&&!validApex(attribute,level))throw Error('Invalid boost selection.');
 const plan=readAbpPlan(a,user);plan.apex=attribute;await user.setFlag(ID,key(a),plan);return plan;
}
