// Archetype dedication rule: a character cannot take another dedication feat until two other feats of the
// archetype they already follow are taken (PF2e Player Core, Archetypes). The PF2e data carries the rule in
// no prerequisite text, so the module checks it itself. PF2e Leveler has the same rule (computeArchetypeDedicationProgress);
// this is a smaller own version: a feat belongs to a dedication when its prerequisite text names that dedication
// (or a feat that belongs to it). Pure, no Foundry globals.
export const SECOND_DEDICATION_EXCEPTIONS=Object.freeze(['cavalier-dedication']);
const norm=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const mentions=(text,slug)=>!!slug&&`-${text}-`.includes(`-${slug}-`);
const traitsOf=doc=>(doc?.system?.traits?.value??doc?.traits??[]).map(x=>String(x).toLowerCase());
// info about one feat; `prereq` = English prerequisite strings. Returns null for a non-feat.
export function archetypeInfo(doc,{level=null,prereq=null}={}){
 if(!doc||doc.type&&doc.type!=='feat')return null;
 const traits=traitsOf(doc),slug=norm(doc.slug??doc.system?.slug??doc.name);
 const list=prereq??(Array.isArray(doc.system?.prerequisites?.value)?doc.system.prerequisites.value.map(e=>e?.value):[]);
 return {slug,level,dedication:traits.includes('dedication')&&traits.includes('archetype'),archetype:traits.includes('archetype'),prereq:list.filter(x=>typeof x==='string').map(norm)};
}
// For each dedication: the other feats that belong to it. A feat that names no dedication at all is "loose".
export function dedicationProgress(priors){
 const dedications=priors.filter(p=>p.dedication),others=priors.filter(p=>!p.dedication&&p.archetype);
 const result=new Map();
 for(const d of dedications)result.set(d.slug,new Set());
 for(const [dslug,set] of result){
  let grew=true;const names=new Set([dslug]);
  while(grew){
   grew=false;
   for(const f of others){
    if(set.has(f.slug))continue;
    if(f.prereq.some(text=>[...names].some(n=>mentions(text,n)))){set.add(f.slug);names.add(f.slug);grew=true;}
   }
  }
 }
 const claimed=new Set([...result.values()].flatMap(s=>[...s]));
 const loose=others.filter(f=>!claimed.has(f.slug)&&!f.prereq.some(text=>dedications.some(d=>mentions(text,d.slug))));
 return {counts:new Map([...result].map(([k,v])=>[k,v.size])),loose:loose.length};
}
// priors: archetypeInfo of the feats taken before the candidate (own and planned). unreadable: some prior feat could not
// be read (no verdict can rely on the count then). Returns {applies, status: met|unmet|unknown, open:[slugs]}.
export function dedicationVerdict(candidate,priors,{unreadable=false}={}){
 if(!candidate?.dedication)return {applies:false,status:'met',open:[]};
 const own=priors.filter(p=>p.dedication&&p.slug!==candidate.slug);
 if(!own.length)return {applies:true,status:'met',open:[]};
 const {counts,loose}=dedicationProgress(priors.filter(p=>p.slug!==candidate.slug));
 const open=[];let maybe=false;
 for(const [slug,count] of counts){
  if(count>=2)continue;
  if(own.length===1&&SECOND_DEDICATION_EXCEPTIONS.includes(slug))continue;
  // A single dedication: archetype feats that name no dedication (their archetype is only in a journal) count for it.
  if(own.length===1&&count+loose>=2)continue;
  open.push(slug);if(count+loose>=2)maybe=true;
 }
 if(!open.length)return {applies:true,status:'met',open};
 return {applies:true,status:maybe||unreadable?'unknown':'unmet',open};
}
