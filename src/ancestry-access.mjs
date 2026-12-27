// Which ancestry feats a character may take: those with a trait of the character's ancestry or heritage (adopted ancestry
// and mixed ancestry add traits), and feats that carry no creature trait at all. PF2e Leveler filters the same way
// (feat-filter.js buildCategoryQuery, hasUniversalAncestryAccess). Where the module cannot tell (no ancestry known, no
// trait catalogue), every ancestry feat stays allowed. Pure; `config` is CONFIG.PF2E (or a test stand-in).
// Own copy of the alias table of leveler-constants.mjs: the planner must not import the lazily loaded Leveler files.
const ANCESTRY_TRAIT_ALIASES={kholo:['kholo','gnoll'],gnoll:['gnoll','kholo'],dromaar:['dromaar','orc'],'half-orc':['half-orc','orc','dromaar'],aiuvarin:['aiuvarin','elf'],'half-elf':['half-elf','elf','aiuvarin'],ysoki:['ysoki','ratfolk'],ratfolk:['ratfolk','ysoki']};

export const ANCESTRY_FILTER_KEY='ancestryFilter';
export function ancestryFilterEnabled(settings=globalThis.game?.settings,id='pf2e-mobile-player'){
 try{return settings?.get?.(id,ANCESTRY_FILTER_KEY)!==false;}catch{return true;}
}
const slug=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
function add(set,value){
 const k=slug(value);if(!k)return;
 for(const a of ANCESTRY_TRAIT_ALIASES[k]??[k])set.add(a);
 if(k.endsWith('-heritage'))set.add(k.replace(/-heritage$/,''));
}
const traitsOf=doc=>Array.isArray(doc?.system?.traits?.value)?doc.system.traits.value:[];
const featSelection=(feat,keys)=>{const sel=feat?.flags?.pf2e?.rulesSelections??{};for(const k of keys)if(typeof sel[k]==='string')return sel[k];return null;};
// Traits that open ancestry feats for this character. Empty set = ancestry unknown.
export function ancestryTraits(actor){
 const out=new Set();
 const items=actor?.items?.contents??actor?.items??[];
 const ancestry=actor?.ancestry??items.find(i=>i?.type==='ancestry'),heritage=actor?.heritage??items.find(i=>i?.type==='heritage');
 add(out,ancestry?.slug??ancestry?.system?.slug);for(const t of traitsOf(ancestry))add(out,t);
 add(out,heritage?.slug??heritage?.system?.slug);for(const t of traitsOf(heritage))add(out,t);
 if(out.size===0)return out;
 for(const t of actor?.system?.traits?.value??[])add(out,t);
 if((heritage?.slug??heritage?.system?.slug)==='mixed-ancestry'){const v=featSelection(heritage,['mixedAncestry','ancestry']);if(v)add(out,v);}
 for(const feat of items){if(feat?.type!=='feat')continue;if((feat.slug??feat.system?.slug)==='adopted-ancestry'){const v=featSelection(feat,['adoptedAncestry','ancestry']);if(v)add(out,v);}}
 return out;
}
// Creature traits of a feat, i.e. those the system lists as ancestry or creature traits but not as spell traits
// (fire, mental ... describe what a feat does, not who may take it).
export function creatureTraitsOf(item,config=globalThis.CONFIG?.PF2E){
 const own=o=>o&&typeof o==='object'?o:{},has=(rec,k)=>Object.prototype.hasOwnProperty.call(rec,k);
 const anc=own(config?.ancestryTraits),cre=own(config?.creatureTraits),spell=own(config?.spellTraits);
 if(!Object.keys(anc).length&&!Object.keys(cre).length)return null; // no catalogue: cannot tell
 return traitsOf(item).map(t=>String(t).toLowerCase()).filter(t=>has(anc,t)||has(cre,t)&&!has(spell,t));
}
// true = the feat may be taken in an ancestry slot of this character.
export function ancestryFeatAllowed(actor,item,{config=globalThis.CONFIG?.PF2E,enabled=ancestryFilterEnabled()}={}){
 if(!enabled)return true;
 const creature=creatureTraitsOf(item,config);
 if(creature===null||creature.length===0)return true;
 const mine=ancestryTraits(actor);
 if(mine.size===0)return true;
 return creature.some(t=>mine.has(t)||[...mine].some(m=>(ANCESTRY_TRAIT_ALIASES[t]??[]).includes(m)));
}
