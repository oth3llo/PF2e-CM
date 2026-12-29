// Build state the prerequisite matcher needs besides skills and feats: proficiencies, lores, deity,
// senses, spellcasting, divine font. Derived from the actor as it is today. Items and ranks of a past
// level are not reconstructed (PF2e stores no history), so callers use this only for the current level.
const slugify=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const rank=v=>{const n=Number(v?.rank??v?.value??v);return Number.isFinite(n)?n:0;};
const names=x=>x instanceof Set?[...x]:Array.isArray(x)?x:x&&typeof x==='object'?Object.keys(x):[];
export function proficiencyState(actor){
 const s=actor?.system??{},out={};
 out.perception=rank(s.perception??s.attributes?.perception);
 for(const k of ['fortitude','reflex','will'])out[k]=rank(s.saves?.[k]);
 const defenses=s.proficiencies?.defenses??{};for(const [k,v] of Object.entries(defenses)){out[k]=rank(v);out[k+'-armor']=rank(v);}
 if('unarmored' in out)out['unarmored-defense']=out.unarmored;
 const dcs=s.proficiencies?.classDCs??{};const best=Math.max(0,...Object.values(dcs).map(rank),rank(s.attributes?.classDC));out.classdc=best;
 const weapons={};for(const [k,v] of Object.entries(s.proficiencies?.attacks??{}))weapons[k]=rank(v);
 return {proficiencies:out,weaponProficiencies:weapons};
}
export function loreState(actor){
 const lores={};
 for(const item of actor?.items?.contents??actor?.items??[]){
  if(item?.type!=='lore')continue;const r=rank(item.system?.proficient);const slug=slugify(item.slug??item.name);
  for(const key of new Set([slug,slug.replace(/-lore$/,''),slugify(String(item.name??'').replace(/\blore\b/i,''))].filter(Boolean)))lores[key]=Math.max(lores[key]??0,r);
 }
 return lores;
}
export function deityState(actor){
 const d=actor?.deity??[...(actor?.items?.contents??[])].find(i=>i?.type==='deity');
 if(!d)return null;
 const sys=d.system??{},domains=new Set([...names(sys.domains?.primary),...names(sys.domains?.alternate),...names(sys.domains)].map(slugify).filter(Boolean));
 const what=sys.sanctification?.what;
 return {slug:d.slug??slugify(d.name),name:d.name,category:sys.category,domains,sanctification:{what:Array.isArray(what)?what:[]}};
}
export function senseState(actor){
 const set=new Set();for(const sense of actor?.system?.perception?.senses??actor?.system?.attributes?.senses??[]){const t=typeof sense==='string'?sense:sense?.type;if(t)set.add(slugify(t));}
 return set;
}
// Highest spell rank with at least one slot in a class entry (system.slots.slotN.max). Innate and focus entries have none.
function maxSlotRank(entries){let top=0;for(const e of entries)for(let n=1;n<=10;n++)if(Number(e.system?.slots?.['slot'+n]?.max)>0)top=Math.max(top,n);return top;}
export function spellcastingState(actor){
 const items=actor?.items?.contents??actor?.items??[];
 const entries=items.filter(i=>i?.type==='spellcastingEntry'),spells=items.filter(i=>i?.type==='spell');
 const traditions=new Set(),spellNames=new Set(),spellTraits=new Set();
 for(const e of entries){const t=e.system?.tradition?.value;if(t)traditions.add(t);}
 for(const sp of spells){const slug=sp.slug??slugify(sp.name);if(slug)spellNames.add(slug);for(const t of sp.system?.traits?.value??[])spellTraits.add(t);for(const t of sp.system?.traits?.traditions??[])void t;}
 return {hasSpellcastingEntry:entries.length>0,hasClassSpellcasting:entries.some(e=>['prepared','spontaneous','flexible'].includes(e.system?.prepared?.value)),hasSpellSlots:entries.some(e=>['prepared','spontaneous','flexible'].includes(e.system?.prepared?.value)),focusPool:Number(actor?.system?.resources?.focus?.max)>0,maxSlotRank:maxSlotRank(entries),traditions,spellNames,spellTraits,innateAncestrySpellSourceTraits:new Set()};
}
export function divineFontState(actor,classFeatures){
 const items=actor?.items?.contents??actor?.items??[];const slugs=new Set([...(classFeatures??[]),...items.map(i=>i?.slug).filter(Boolean)]);
 if(slugs.has('healing-font'))return 'healing';if(slugs.has('harmful-font'))return 'harmful';return null;
}
// Land speed in feet. PF2e 8.7.2 keeps it at system.movement.speeds.land; attributes.speed is only the fallback of older data.
export function landSpeed(actor){
 const sys=actor?.system??{};
 for(const v of [sys.movement?.speeds?.land?.value,sys.movement?.speeds?.land?.total,sys.attributes?.speed?.total,sys.attributes?.speed?.value]){const n=Number(v);if(v!==null&&v!==undefined&&v!==''&&Number.isFinite(n))return n;}
 return null;
}
// Speeds other than land (system.movement.speeds, e.g. swim, fly) with their value in feet.
export function speedState(actor){
 const map=new Map(),speeds=actor?.system?.movement?.speeds??{};
 for(const [k,v] of Object.entries(speeds)){const n=Number(v?.value);if(k!=='land'&&Number.isFinite(n)&&n>0)map.set(slugify(k),n);}
 for(const o of actor?.system?.attributes?.speed?.otherSpeeds??[]){const n=Number(o?.value),k=slugify(o?.type);if(k&&Number.isFinite(n)&&n>0)map.set(k,Math.max(map.get(k)??0,n));}
 return map;
}
// Size as PF2e writes it: tiny, sm, med, lg, huge, grg.
export function sizeState(actor){const v=actor?.system?.traits?.size?.value??actor?.size;return typeof v==='string'&&v?v:null;}
// Number of owned feats per trait (stance, oath, ...), for texts like "at least two stances".
export function featTraitState(actor){
 const out={};
 for(const i of actor?.items?.contents??actor?.items??[]){if(i?.type!=='feat')continue;for(const t of new Set(i.system?.traits?.value??[]))out[t]=(out[t]??0)+1;}
 return out;
}
export function companionState(actor){
 const slugs=new Set((actor?.items?.contents??actor?.items??[]).map(i=>i?.slug??slugify(i?.name)));
 let familiar=false;try{familiar=Boolean(actor?.familiar);}catch{}
 return {familiar:familiar||['familiar','witchs-familiar','wizard-familiar'].some(k=>slugs.has(k)),animal:[...slugs].some(k=>/(^|-)animal-companion$/.test(k)),construct:[...slugs].some(k=>/(^|-)construct-companion$/.test(k))};
}
export function currentBuildState(actor,classFeatures){
 const p=proficiencyState(actor);
 return {...p,lores:loreState(actor),deity:deityState(actor),senses:senseState(actor),spellcasting:spellcastingState(actor),divineFont:divineFontState(actor,classFeatures),companions:companionState(actor),speeds:speedState(actor),size:sizeState(actor),featTraits:featTraitState(actor)};
}

// Chronological model of proficiency ranks (Opus advice 21.12.2026). Lower bound = class item ranks plus
// unconditional ActiveEffectLike/MartialProficiency upgrades of owned items taken at or before the level.
// Upper bound for a past level = today's rank (ranks only grow, retraining aside). When the model reproduces
// today's ranks exactly, the lower bound is also exact. Rules with predicates or non-numeric values are not trusted.
const RANK_PATH=/^system\.(?:(perception)|saves\.([a-z]+)|proficiencies\.defenses\.([a-z-]+)|proficiencies\.attacks\.([a-z-]+)|proficiencies\.classDCs\.([a-z-]+)|attributes\.classDC)\.rank$/;
export function rankTarget(path){
 const m=RANK_PATH.exec(String(path??''));if(!m)return null;
 if(m[1])return {group:'p',key:'perception'};if(m[2])return {group:'p',key:m[2]};if(m[3])return {group:'p',key:m[3]};
 if(m[4])return {group:'w',key:m[4]};return {group:'p',key:'classdc'};
}
function takenLevel(item){const t=item?.system?.level?.taken;if(Number.isFinite(Number(t)))return Number(t);return ['feat'].includes(item?.type)?null:1;}
export function modelProficiencies(actor,level){
 const cls=actor?.class??(actor?.items?.contents??actor?.items??[]).find(i=>i?.type==='class');
 const p={},w={};if(!cls)return null;
 const cs=cls.system??{};
 p.perception=rank(cs.perception);for(const k of ['fortitude','reflex','will'])p[k]=rank(cs.savingThrows?.[k]);
 for(const [k,v] of Object.entries(cs.defenses??{})){p[k]=rank(v);p[k+'-armor']=rank(v);}
 if('unarmored' in p)p['unarmored-defense']=p.unarmored;
 p.classdc=1;
 for(const [k,v] of Object.entries(cs.attacks??{}))if(typeof v!=='object')w[k]=rank(v);
 const raise=(t,v)=>{const bag=t.group==='w'?w:p;bag[t.key]=Math.max(bag[t.key]??0,v);if(t.group==='p'&&bag===p&&t.key in defenseKeys)bag[t.key+'-armor']=bag[t.key];};
 const defenseKeys={unarmored:1,light:1,medium:1,heavy:1};
 const items=actor?.items?.contents??actor?.items??[];
 const rules=[];
 for(const item of items){
  if(!item||!['feat','heritage','background','ancestry'].includes(item.type))continue;
  const taken=takenLevel(item);if(taken==null||taken>level)continue;
  for(const r of item.system?.rules??[])rules.push(r);
 }
 for(const r of rules){
  if(r?.predicate&&(Array.isArray(r.predicate)?r.predicate.length:true))continue;
  if(r?.key==='ActiveEffectLike'&&['upgrade','override'].includes(r.mode)&&typeof r.value==='number'){const t=rankTarget(r.path);if(t)raise(t,r.value);}
 }
 for(const r of rules){
  if(r?.key!=='MartialProficiency'||(r.predicate&&r.predicate.length)||!r.slug)continue;
  const v=typeof r.value==='number'?r.value:r.sameAs?w[r.sameAs]??p[r.sameAs]:null;if(Number.isFinite(v))w[r.slug]=Math.max(w[r.slug]??0,v);
 }
 if('unarmored' in p)p['unarmored-defense']=p.unarmored;
 return {proficiencies:p,weaponProficiencies:w};
}
const EMPTY_BUILD={lores:{},deity:null,senses:new Set(),companions:{familiar:false,animal:false,construct:false},spellcasting:{hasSpellcastingEntry:false,hasClassSpellcasting:false,hasSpellSlots:false,focusPool:false,traditions:new Set(),spellNames:new Set(),spellTraits:new Set(),innateAncestrySpellSourceTraits:new Set()},divineFont:null};
export function buildBounds(actor,level,live,classFeatures,{projection=null,unmodeled=false,project=null}={}){
 if(!Number.isInteger(level)||!Number.isInteger(live)||level===live)return null;
 const today=currentBuildState(actor,classFeatures);
 if(level>live){
  // With a prefetched plan projection (build-projection.mjs) the lower bound grows with the plan; the upper bound
  // (`projected`) exists only where the projection is complete and the plan grants nothing unnamed.
  if(projection&&project){const side=project(today,{...projection,level});const lo={...today,...side};return {kind:'future',lo,hi:null,projected:projection.complete&&!unmodeled?lo:null};}
  return {kind:'future',lo:today,hi:null};
 }
 const model=modelProficiencies(actor,level),atLive=modelProficiencies(actor,live);
 const tp=today.proficiencies,tw=today.weaponProficiencies;
 let exact=Boolean(model&&atLive);
 if(exact){for(const [k,v] of Object.entries(tp))if((atLive.proficiencies[k]??0)!==v){exact=false;break;}}
 if(exact){for(const [k,v] of Object.entries(tw))if((atLive.weaponProficiencies[k]??0)!==v){exact=false;break;}}
 const lo={...EMPTY_BUILD,proficiencies:model?.proficiencies??{},weaponProficiencies:model?.weaponProficiencies??{}};
 const hi=exact?{...today,proficiencies:model.proficiencies,weaponProficiencies:model.weaponProficiencies}:today;
 return {kind:'past',exact,lo,hi};
}
