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
export function spellcastingState(actor){
 const items=actor?.items?.contents??actor?.items??[];
 const entries=items.filter(i=>i?.type==='spellcastingEntry'),spells=items.filter(i=>i?.type==='spell');
 const traditions=new Set(),spellNames=new Set(),spellTraits=new Set();
 for(const e of entries){const t=e.system?.tradition?.value;if(t)traditions.add(t);}
 for(const sp of spells){const slug=sp.slug??slugify(sp.name);if(slug)spellNames.add(slug);for(const t of sp.system?.traits?.value??[])spellTraits.add(t);for(const t of sp.system?.traits?.traditions??[])void t;}
 return {hasSpellcastingEntry:entries.length>0,hasClassSpellcasting:entries.some(e=>['prepared','spontaneous','flexible'].includes(e.system?.prepared?.value)),hasSpellSlots:entries.some(e=>['prepared','spontaneous','flexible'].includes(e.system?.prepared?.value)),focusPool:Number(actor?.system?.resources?.focus?.max)>0,traditions,spellNames,spellTraits,innateAncestrySpellSourceTraits:new Set()};
}
export function divineFontState(actor,classFeatures){
 const items=actor?.items?.contents??actor?.items??[];const slugs=new Set([...(classFeatures??[]),...items.map(i=>i?.slug).filter(Boolean)]);
 if(slugs.has('healing-font'))return 'healing';if(slugs.has('harmful-font'))return 'harmful';return null;
}
export function currentBuildState(actor,classFeatures){
 const p=proficiencyState(actor);
 return {...p,lores:loreState(actor),deity:deityState(actor),senses:senseState(actor),spellcasting:spellcastingState(actor),divineFont:divineFontState(actor,classFeatures)};
}
