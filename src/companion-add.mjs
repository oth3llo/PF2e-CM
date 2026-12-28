// Tiergefährte ausbauen: fehlende Gegenstücke (Mature, Nimble/Savage/Indomitable) aus dem Begleiter-Paket einbetten.
// Reine Logik. Die Vergleichszeilen kommen aus companion-dev.mjs (animalRows). Spezialisierungen haben eine Wahl
// (ChoiceSet "benefit" mit Filter) und bleiben vorerst beim Ziehen aus dem Compendium.
export const ADD_PACK='pf2e-animal-companions.AC-Feats';
export const MATURE='mature-animal-companion';
export const INCREDIBLE=Object.freeze(['nimble-animal-companion','savage-animal-companion','indomitable-animal-companion']);
const ALLOWED=new Set([MATURE,...INCREDIBLE]);
export const allowedSlug=s=>ALLOWED.has(s);

/** Was die Zeile anbieten kann: {options:[slug], blocked?} oder null (keine Schaltfläche). `have` = Slugs auf dem Begleiter. */
export function addPlan(row,have){
 if(!row||row.state!=='missing')return null;
 if(row.kind==='mature')return {kind:'mature',options:[MATURE]};
 if(row.kind==='incredible'){
  const options=(row.choices??INCREDIBLE).filter(allowedSlug);
  return have.has(MATURE)?{kind:'incredible',options}:{kind:'incredible',options,blocked:'needs-mature'};
 }
 return null;
}
export function checkAdd(plan,slug,have){
 if(!plan)return {ok:false,reason:'none'};
 if(plan.blocked)return {ok:false,reason:plan.blocked};
 if(!allowedSlug(slug)||!plan.options.includes(slug))return {ok:false,reason:'slug'};
 if(have.has(slug))return {ok:false,reason:'present'};
 if(plan.kind==='incredible'&&INCREDIBLE.some(s=>have.has(s)))return {ok:false,reason:'present'};
 return {ok:true};
}
