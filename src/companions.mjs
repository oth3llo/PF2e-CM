// Eidolons and animal companions (PF2e Companion Compendia) are ordinary character actors without a link to
// their master. This module only reads them: kind detection and a pairing with the characters whose real items
// allow such a companion (checked against slugs in PF2e 8.7.2: class features and feats that grant one). If
// more than one character qualifies, the player chooses; the choice lives in the user's own flag, never on an actor.
export const COMPANION_CLASS_SLUGS={eidolon:'eidolon','animal-companion':'animal'};
// Feats (and the class) that give a character this kind of companion.
export const GRANTING_FEATS={
 eidolon:['summoner-dedication'],
 animal:['animal-companion','animal-companion-ranger','faithful-steed','commanders-companion','animal-trainer-dedication','beastmaster-dedication','cavalier-dedication','drake-rider-dedication','unicorn-rider-dedication','spirit-companion','demon-hunting-companion'],
 minion:['prototype-companion','clockwork-reanimator-dedication','rise-my-creature','mammoth-lord-dedication'],
};
// Companions created in the module carry the id of their master (src/companion-create.mjs). That settles the
// pairing even when the master has no granting feat (a tamed animal needs none).
const CREATED_FLAG='pf2e-mobile-player';
export const createdMasterId=c=>{const v=c?.flags?.[CREATED_FLAG]?.companion?.masterId;return typeof v==='string'&&v?v:null;};
// Zuordnung durch das Abhaken in der Pets-Ansicht, am Begleiter selbst gespeichert (gilt auf jedem Gerät und für den GM).
// Eigener Schlüssel, damit sie nicht wie ein im Modul angelegter Begleiter ("created") zählt: gültig nur, wenn der Meister unter den Kandidaten ist.
export const linkedMasterId=c=>{const v=c?.flags?.[CREATED_FLAG]?.companionLink?.masterId;return typeof v==='string'&&v?v:null;};
const GRANTING_CLASSES={eidolon:['summoner']};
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
// Ancestry, heritage, class and background entries of the Companion Compendia (animals, eidolons, constructs) are companion
// templates, not player ancestries. The build pickers must not offer them to a character.
export const COMPANION_PACK_PREFIX='pf2e-animal-companions.';
export function isCompanionTemplate(row,pack){
 if(String(pack?.collection??pack??'').startsWith(COMPANION_PACK_PREFIX))return true;
 const traits=Array.from(row?.system?.traits?.value??[]);
 return traits.includes('eidolon')||traits.includes('minion');
}
export const isCompanion=a=>companionKind(a)!==null;
// Whether this character has a class or feat that gives a companion of this kind.
export function masterFits(kind,master){
 if(!kind||isCompanion(master))return false;
 // Vertrauter: PF2e rechnet am Meister, wie viele Fähigkeiten er hat (Talent "Familiar", Hexenmeister-Merkmal usw.). Größer als 0 heißt, er hat einen.
 if(kind==='familiar')return Number(master?.system?.attributes?.familiarAbilities?.value)>0;
 if((GRANTING_CLASSES[kind]??[]).includes(classSlug(master)))return true;
 const have=slugsOf(master);
 return (GRANTING_FEATS[kind]??[]).some(s=>have.has(s));
}
// owners(actor) returns the ids of the non-GM users that own it; empty means unknown and does not exclude.
// links maps a companion id to a master id (the player's choice).
// Returns {master, candidates, source}: master is set when the companion is settled, source is
// 'created' (made in the module for this master), 'only' (one character qualifies), 'manual' (the player chose), 'choose' (several qualify, no choice yet) or 'none'.
export function resolveMaster(companion,masters,{owners=()=>[],links={}}={}){
 const kind=companionKind(companion);if(!kind)return {master:null,candidates:[],source:'none'};
 const made=createdMasterId(companion);const creator=made?masters.find(m=>m.id===made):null;
 if(creator)return {master:creator,candidates:[creator],source:'created'};
 const mine=new Set(owners(companion));
 const sharing=mine.size?masters.filter(m=>{const o=owners(m);return !o.length||o.some(u=>mine.has(u));}):masters;
 const candidates=sharing.filter(m=>masterFits(kind,m));
 if(!candidates.length)return {master:null,candidates,source:'none'};
 const linked=candidates.find(m=>m.id===linkedMasterId(companion))??candidates.find(m=>m.id===links?.[companion.id]);
 if(linked)return {master:linked,candidates,source:'manual'};
 if(candidates.length===1)return {master:candidates[0],candidates,source:'only'};
 return {master:null,candidates,source:'choose'};
}
// Splits an owned actor list into masters and their companions. Companions that still need a choice stay in
// `choose` (with their candidates), companions no character qualifies for in `orphans`.
export function pairCompanions(actors,opts={}){
 const masters=actors.filter(a=>a?.type==='character'&&!isCompanion(a));
 const byMaster=new Map(masters.map(m=>[m.id,[]]));const choose=[],orphans=[];
 for(const c of actors.filter(isCompanion)){
  const r=resolveMaster(c,masters,opts);
  if(r.master)byMaster.get(r.master.id).push({actor:c,source:r.source});
  else if(r.candidates.length)choose.push({actor:c,candidates:r.candidates});
  else orphans.push({actor:c});
 }
 return {masters,byMaster,choose,orphans};
}
