// Shared access decision for feat choices (picker, document recheck, plan review).
// Rarity is not access: common feats are open, everything else needs a GM grant.
// Grants live in world settings that only a GM can write (never in user or actor flags,
// which the owner could edit). A feat already on the actor does not grant access to plan it again.
const norm=v=>String(v??'').trim().toLowerCase();
export function slugOf(item){
 const s=item?.system?.slug??item?.slug;
 if(typeof s==='string'&&s.trim())return norm(s);
 const n=item?.flags?.babele?.originalName??item?.originalName??item?.name;
 return typeof n==='string'?norm(n.split('/').pop()).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):'';
}
export function parseGrantList(text){return new Set(String(text??'').split(/[\s,;]+/).map(norm).filter(Boolean));}
export function readAccessTable(settings=globalThis.game?.settings,id='pf2e-mobile-player'){
 const read=key=>{try{return settings?.get?.(id,key);}catch{return undefined;}};
 return {slugs:parseGrantList(read('accessSlugs')),uncommon:read('accessUncommon')===true};
}
export function accessVerdict(item,table=readAccessTable()){
 const rarity=item?.system?.traits?.rarity??'common';
 if(rarity==='common')return {granted:true,reason:'common',rarity};
 if(rarity==='uncommon'&&table?.uncommon)return {granted:true,reason:'world',rarity};
 if(table?.slugs?.has(slugOf(item)))return {granted:true,reason:'world',rarity};
 return {granted:false,reason:'missing',rarity};
}
