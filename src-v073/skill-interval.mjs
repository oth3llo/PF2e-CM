// Interval estimate of a skill rank at a past level. PF2e does not record when a skill increase
// was taken, so a past rank cannot be reconstructed, only bounded:
//   hi = min(today's rank, rank cap at that level)   (ranks do not fall without retraining)
//   lo = max(fixed training, today's rank - later increases - later unmodelled grants)
// A requirement counts as met only if the lower bound meets it, as unmet only if the upper bound
// misses it. In between it stays unknown. Nothing is invented from today's values.
const cap=level=>level>=15?4:level>=7?3:2;
export function skillBounds({rank,level,fixedTrained=false,laterIncreases=0,laterBoostLevels=0,unmodelledLater=false}){
 if(!Number.isInteger(rank)||rank<0||rank>4)return null;
 const hi=Math.min(rank,cap(level));
 const fixed=fixedTrained&&rank>=1?1:0;
 const lo=unmodelledLater?fixed:Math.max(fixed,rank-laterIncreases-laterBoostLevels);
 return {lo:Math.min(lo,hi),hi};
}
// Rule elements that can raise a skill rank or add an unmodelled choice.
const risky=r=>r&&(r.key==='GrantItem'||r.key==='ChoiceSet'||(r.key==='ActiveEffectLike'&&/skills\./.test(String(r.path??''))));
export function laterGrantsUnmodelled(items,level){
 return (items??[]).some(i=>{const taken=i?.system?.level?.taken;return Number.isInteger(taken)&&taken>level&&Array.isArray(i.system?.rules)&&i.system.rules.some(risky);});
}
export function boundsFor(actor,level,live,{fixedTrained=new Set(),increaseLevels=[],boostLevels=[]}={}){
 const lo={},hi={},later=n=>n>level&&n<=live;
 const laterIncreases=increaseLevels.filter(later).length,laterBoostLevels=boostLevels.filter(later).length;
 const unmodelledLater=laterGrantsUnmodelled(actor?.items?.contents??actor?.items,level);
 for(const [slug,s] of Object.entries(actor?.skills??{})){
  const b=skillBounds({rank:s?.rank,level,fixedTrained:fixedTrained.has(slug),laterIncreases,laterBoostLevels,unmodelledLater});
  if(b){lo[slug]=b.lo;hi[slug]=b.hi;}
 }
 return {lo,hi};
}
