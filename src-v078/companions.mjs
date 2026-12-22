// Eidolons and animal companions (PF2e Companion Compendia) are ordinary character actors without a link to
// their master. This module only reads them: kind detection and a pairing by ownership, then class, then a
// manual choice stored in the user's own flag (never on an actor).
export const COMPANION_CLASS_SLUGS={eidolon:'eidolon','animal-companion':'animal'};
const MASTER_CLASSES={eidolon:['summoner'],animal:['druid','ranger']};
const traitsOf=a=>Array.from(a?.system?.traits?.value??[]);
const classSlug=a=>String(a?.class?.slug??'');
const slugsOf=a=>new Set((a?.items?.contents??[]).map(i=>String(i.slug??'')).filter(Boolean));
// 'eidolon' | 'animal' | 'minion' (other companion types such as constructs) | null
export function companionKind(a){
 if(a?.type!=='character')return null;
 const bySlug=COMPANION_CLASS_SLUGS[classSlug(a)];if(bySlug)return bySlug;
 const traits=traitsOf(a);
 if(traits.includes('eidolon'))return 'eidolon';
 if(traits.includes('minion'))return traits.includes('animal')?'animal':'minion';
 return null;
}
export const isCompanion=a=>companionKind(a)!==null;
// A master can own this kind of companion by class (summoner: eidolon, druid/ranger: animal companion) or by a
// feat that names an animal companion (archetypes).
export function masterFits(kind,master){
 if(isCompanion(master))return false;
 const classes=MASTER_CLASSES[kind];
 if(!classes)return null;
 if(classes.includes(classSlug(master)))return true;
 if(kind==='animal')return [...slugsOf(master)].some(s=>/(^|-)animal-companion(-|$)/.test(s));
 return false;
}
// owners(actor) returns the ids of the non-GM users that own it; empty means unknown and does not exclude.
// links maps a companion id to a master id (manual choice).
// Returns {master, candidates, source}: master is set when unambiguous.
export function resolveMaster(companion,masters,{owners=()=>[],links={}}={}){
 const kind=companionKind(companion);if(!kind)return {master:null,candidates:[],source:'none'};
 const mine=new Set(owners(companion));
 const sharing=mine.size?masters.filter(m=>{const o=owners(m);return !o.length||o.some(u=>mine.has(u));}):masters;
 const linked=sharing.find(m=>m.id===links?.[companion.id]);
 if(linked)return {master:linked,candidates:[linked],source:'manual'};
 const byClass=sharing.filter(m=>masterFits(kind,m)===true);
 if(byClass.length===1)return {master:byClass[0],candidates:byClass,source:'class'};
 if(byClass.length>1)return {master:null,candidates:byClass,source:'ambiguous'};
 if(sharing.length===1)return {master:sharing[0],candidates:sharing,source:'only'};
 return {master:null,candidates:sharing,source:sharing.length?'ambiguous':'none'};
}
// Splits an owned actor list into masters and their companions. Unassigned companions stay in `loose`.
export function pairCompanions(actors,opts={}){
 const masters=actors.filter(a=>a?.type==='character'&&!isCompanion(a));
 const byMaster=new Map(masters.map(m=>[m.id,[]]));const loose=[];
 for(const c of actors.filter(isCompanion)){
  const r=resolveMaster(c,masters,opts);
  if(r.master)byMaster.get(r.master.id).push({actor:c,source:r.source});else loose.push({actor:c,candidates:r.candidates,source:r.source});
 }
 return {masters,byMaster,loose};
}
