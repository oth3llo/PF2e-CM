// Dual Class: the second class lives in the plan (user flag), the actor keeps its single class item. The rules are the
// GMG summary in variants.mjs (dualClassProgression) and are not verified against the book text.
import {ID,owned} from './adapter.mjs';
const key=a=>{if(!/^[\w-]+$/.test(a?.id??''))throw Error('Character is not editable.');return `dual-${a.id}`;};
const FIELDS=['classFeatLevels','skillFeatLevels','generalFeatLevels','skillIncreaseLevels'];
const levels=v=>Array.isArray(v?.value)?v.value.filter(n=>Number.isInteger(n)&&n>=1&&n<=20):[];
export function readSecondClass(a,user=globalThis.game?.user){
 let v;try{v=user?.getFlag?.(ID,key(a));}catch{return null;}
 if(!v||typeof v.slug!=='string'||typeof v.name!=='string'||!/^[\w-]+$/.test(v.id??''))return null;
 const progression={};for(const f of FIELDS)progression[f]=Array.isArray(v.progression?.[f])?v.progression[f].filter(n=>Number.isInteger(n)&&n>=1&&n<=20):[];
 return {name:v.name,id:v.id,pack:String(v.pack??''),slug:v.slug,progression};
}
export async function saveSecondClass(a,item,pack,user=globalThis.game?.user){
 if(!owned(a))throw Error('Character is not editable.');
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 if(item===null){await user.unsetFlag?.(ID,key(a));return null;}
 const slug=item?.slug??item?.system?.slug,own=a.class?.slug??a.class?.system?.slug;
 if(item?.type!=='class'||typeof slug!=='string'||!slug||slug===own||typeof pack!=='string'||!pack||!/^[\w-]+$/.test(item.id??''))throw Error('Invalid creation selection.');
 const progression={};for(const f of FIELDS)progression[f]=levels(item.system?.[f]);
 const v={name:String(item.name??''),id:item.id,pack,slug,progression};
 await user.setFlag(ID,key(a),v);return readSecondClass(a,user);
}
// Slots the second class adds at `level`. Class feats: all of them. General and skill feats: only where the second class
// grants more than the first at that level (one per level counts once). `existing` = slots from the first class.
export function dualSlots(a,level,existing,second=readSecondClass(a)){
 if(!second)return [];
 const out=[],count=(arr,n)=>arr.filter(x=>x===n).length;
 const first=a?.class?.system??{};
 for(const [kind,field] of [['class','classFeatLevels'],['skill','skillFeatLevels'],['general','generalFeatLevels']]){
  const have=existing.filter(s=>s.kind===kind).length,want=kind==='class'?have+count(second.progression[field],level):Math.max(have,count(second.progression[field],level));
  for(let i=have;i<want;i++)out.push({key:`${level}:${kind}:${i}`,kind,level,variant:'dual',classSlug:kind==='class'?second.slug:undefined});
 }
 void first;
 return out;
}
export const dualSkillIncreaseCount=(first,a,level,second=readSecondClass(a))=>second?Math.max(first??0,second.progression.skillIncreaseLevels.filter(n=>n===level).length):first;
