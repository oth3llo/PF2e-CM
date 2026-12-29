// Tiergefährte ausbauen: fehlende Gegenstücke (Mature, Nimble/Savage/Indomitable) aus dem Begleiter-Paket einbetten.
// Reine Logik. Die Vergleichszeilen kommen aus companion-dev.mjs (animalRows).
// Spezialisierung: Die erste kommt über "Specialized Animal Companion" (ChoiceSet "benefit", das Modul trägt die Wahl vor
// dem Einbetten ein, PF2e gewährt das gewählte Talent); jede weitere Spezialisierung wird direkt eingebettet. Spezialisierungen
// mit eigener Wahl (Geschwindigkeit, Auspice ...) werden nicht angeboten.
import {choiceSetsOf,optionsOf,resolvePicks} from './eidolon-choices.mjs';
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

// Entwicklungstalente des Eidolons: Gegenstück "(CC)" des Beschwörer-Talents aus AC-Evolution-Feats.
// Wahlen (Schadensart, Nahkampf-Angriff) trägt das Modul als `selection` vor dem Einbetten ein, PF2e öffnet keinen Dialog.
export const EVOLUTION_PACK='pf2e-animal-companions.AC-Evolution-Feats';
// Gegenstück -> Gegenstück, das der Eidolon zuerst tragen muss (Voraussetzung im Talent).
export const EVOLUTION_PREREQ=Object.freeze({'blood-frenzy-cc':'bloodletting-claws-cc','dual-energy-heart-cc':'energy-heart-cc','energy-resistance-cc':'energy-heart-cc','magical-adept-cc':'magical-understudy-cc','magical-master-cc':'magical-adept-cc','miniaturize-cc':'shrink-down-cc','towering-size-cc':'hulking-size-cc'});
export const evolutionSlugOk=s=>typeof s==='string'&&(/-cc$/.test(s)||s==='nimble-form');
/** {kind:'evolution',options:[slug],blocked?} oder null. `have` = Slugs auf dem Eidolon. */
export function evolutionPlan(row,have){
 if(!row||row.kind!=='evolution'||row.state!=='missing'||!evolutionSlugOk(row.slug))return null;
 if(have.has(row.slug))return null;
 const pre=EVOLUTION_PREREQ[row.slug];
 return {kind:'evolution',options:[row.slug],...(pre&&!have.has(pre)?{blocked:'needs-prereq',prereq:pre}:{})};
}
/** Wahlen eines Talents aus den ChoiceSets der Quelle. strikes = [{key,label}] der Nahkampfangriffe des Eidolons. Wirft bei Unbekanntem. */
export function evolutionSpecs(src,strikes=[]){
 const specs=[];
 for(const rule of choiceSetsOf(src)){
  if(rule.flag==='damageChoice'){const options=optionsOf(rule);if(!options)throw Error('Unsupported ChoiceSet');specs.push({owner:'self',flag:'damageChoice',options});}
  else if(rule.flag==='strike'){if(!strikes.length)throw Error('No strike');specs.push({owner:'self',flag:'strike',options:strikes.map(s=>({key:s.key,value:s.key,label:s.label??s.key}))});}
  else throw Error('Unsupported ChoiceSet');
 }
 return specs;
}
/** Prüft {flag: key} und liefert {flag: wert}. Dual Energy Heart: Schadensart muss sich von der des Energy Heart unterscheiden (`taken`). */
export function evolutionSelections(specs,picks,{slug,taken}={}){
 const r=resolvePicks(specs,picks);if(!r.ok)return r;
 const sel=r.selections.self??{};
 if(slug==='dual-energy-heart-cc'&&taken&&sel.damageChoice===taken)return {ok:false,reason:'invalid'};
 return {ok:true,selections:sel};
}
