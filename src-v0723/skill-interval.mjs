// Interval estimate of a skill rank at a past level. PF2e does not record when a skill increase
// was taken, so a past rank cannot be reconstructed, only bounded:
//   hi = min(today's rank, rank cap at that level)   (ranks do not fall without retraining)
//   lo = max(fixed training, today's rank - later increases - later unmodelled grants)
// A requirement counts as met only if the lower bound meets it, as unmet only if the upper bound
// misses it. In between it stays unknown. Nothing is invented from today's values.
// Highest rank a character can have at a level: Expert from level 3 (first skill increase), Master from 7, Legendary
// from 15. Checked against the rank rules of the pf2e 8.7.2 packs (class features, ancestry features, heritages,
// backgrounds, feats): below level 3 only feats (dedications at level 2, Automaton Lore at level 1) raise a skill to
// Expert, and only the Thaumaturge's Adept benefit reaches Master before level 7 (level 5). `expertGrants` says that such
// a source may be in play (default true = the old, permissive cap of 2).
export const skillCap=(level,{expertGrants=true,adept=false}={})=>level>=15?4:level>=7?3:adept&&level>=5?3:level>=3?2:expertGrants?2:1;
export function skillBounds({rank,level,fixedTrained=false,laterIncreases=0,laterBoostLevels=0,unmodelledLater=false,expertGrants=true,adept=false}){
 if(!Number.isInteger(rank)||rank<0||rank>4)return null;
 const hi=Math.min(rank,skillCap(level,{expertGrants,adept}));
 const fixed=fixedTrained&&rank>=1?1:0;
 const lo=unmodelledLater?fixed:Math.max(fixed,rank-laterIncreases-laterBoostLevels);
 return {lo:Math.min(lo,hi),hi};
}
// Rule elements that can raise a skill rank or add an unmodelled choice.
const risky=r=>r&&(r.key==='GrantItem'||r.key==='ChoiceSet'||(r.key==='ActiveEffectLike'&&/skills\./.test(String(r.path??''))));
export function laterGrantsUnmodelled(items,level){
 return (items??[]).some(i=>{const taken=i?.system?.level?.taken;return Number.isInteger(taken)&&taken>level&&Array.isArray(i.system?.rules)&&i.system.rules.some(risky);});
}
const itemLevel=i=>{const taken=i?.system?.level?.taken;if(Number.isInteger(taken))return taken;const v=i?.system?.level?.value;return String(i?.system?.category??'').includes('feature')&&Number.isInteger(v)?v:null;};
// True when a source on the sheet (or a planned feat with unknown grants, `planned`) may raise a skill above Trained at
// or before `level`. Any skill rank rule that is not a plain upgrade to Trained counts; an item without a known
// acquisition level counts as present.
export function expertGrantsPossible(items,level,{planned=false}={}){
 if(planned)return true;
 return (items??[]).some(i=>{
  const at=itemLevel(i);if(at!==null&&at>level)return false;
  return Array.isArray(i?.system?.rules)&&i.system.rules.some(r=>r?.key==='ActiveEffectLike'&&/^system\.skills\..*\.rank$/.test(String(r.path??''))&&!(r.mode==='upgrade'&&r.value===1));
 });
}
export function boundsFor(actor,level,live,{fixedTrained=new Set(),increaseLevels=[],boostLevels=[],plannedGrants=false}={}){
 const lo={},hi={},later=n=>n>level&&n<=live;
 const laterIncreases=increaseLevels.filter(later).length,laterBoostLevels=boostLevels.filter(later).length;
 const unmodelledLater=laterGrantsUnmodelled(actor?.items?.contents??actor?.items,level);
 const expertGrants=expertGrantsPossible(actor?.items?.contents??actor?.items,level,{planned:plannedGrants}),adept=(actor?.class?.slug??actor?.class?.system?.slug)==='thaumaturge';
 for(const [slug,s] of Object.entries(actor?.skills??{})){
  const b=skillBounds({rank:s?.rank,level,fixedTrained:fixedTrained.has(slug),laterIncreases,laterBoostLevels,unmodelledLater,expertGrants,adept});
  if(b){lo[slug]=b.lo;hi[slug]=b.hi;}
 }
 return {lo,hi};
}
