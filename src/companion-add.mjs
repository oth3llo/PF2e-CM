// Tiergefährte ausbauen: fehlende Gegenstücke (Mature, Nimble/Savage/Indomitable) aus dem Begleiter-Paket einbetten.
// Reine Logik. Die Vergleichszeilen kommen aus companion-dev.mjs (animalRows).
// Spezialisierung: Die erste kommt über "Specialized Animal Companion" (ChoiceSet "benefit", das Modul trägt die Wahl vor
// dem Einbetten ein, PF2e gewährt das gewählte Talent); jede weitere Spezialisierung wird direkt eingebettet. Spezialisierungen
// mit eigener Wahl (Geschwindigkeit, Auspice ...) werden nicht angeboten.
export const ADD_PACK='pf2e-animal-companions.AC-Feats';
export const MATURE='mature-animal-companion';
export const INCREDIBLE=Object.freeze(['nimble-animal-companion','savage-animal-companion','indomitable-animal-companion']);
const ALLOWED=new Set([MATURE,...INCREDIBLE]);
export const SPECIALIZED='specialized-animal-companion';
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
/** Zeilen "specialized" (erste Spezialisierung samt Talent) und "specialization" (weitere). specs = angebotene Spezialisierungs-Slugs ohne eigene Wahl. */
export function specializationPlan(row,have,specs){
 if(!row||row.state!=='missing'||!['specialized','specialization'].includes(row.kind))return null;
 const first=row.kind==='specialized';
 if(!first&&!have.has(SPECIALIZED))return null; // die erste Spezialisierung läuft über die Zeile "specialized"
 const options=[...specs].filter(s=>!have.has(s));
 return {kind:'specialization',mode:first?'first':'more',options,...(!have.has(MATURE)?{blocked:'needs-mature'}:{})};
}
export function checkAdd(plan,slug,have){
 if(!plan)return {ok:false,reason:'none'};
 if(plan.blocked)return {ok:false,reason:plan.blocked};
 if(plan.kind==='specialization')return plan.options.includes(slug)&&!have.has(slug)?{ok:true}:{ok:false,reason:'slug'};
 if(!allowedSlug(slug)||!plan.options.includes(slug))return {ok:false,reason:'slug'};
 if(have.has(slug))return {ok:false,reason:'present'};
 if(plan.kind==='incredible'&&INCREDIBLE.some(s=>have.has(s)))return {ok:false,reason:'present'};
 return {ok:true};
}
