// Added for this module (not in PF2e Leveler).
// The vendored parser reads English prerequisite texts. With a translation (Babele, lang-de-pf2e)
// the texts are German and Babele keeps only the description of the original, not the prerequisites.
// Measured on the lang-de-pf2e feats pack (21.12.2026): German texts yield 11 instead of 117 heritage,
// 11 instead of 86 spellcasting and 674 instead of 877 skill checks. The English originals therefore
// ship as a table (prerequisites-en.json, made by tools/extract_prerequisites.py from the PF2e sources
// of the PF2e version in module.json). Feats found there are checked against the English texts; the
// translated texts stay for display. Ported from the archived pf2e-cm module (P4-EN).
import {parseAllPrerequisiteNodes} from './leveler-prerequisites-parsers.mjs';

let packs=new Map(),version=null,total=0;

export function setEnglishPrerequisites(table){
 clearEnglishPrerequisites();
 if(!table||typeof table!=='object'||!table.packs||typeof table.packs!=='object')return 0;
 for(const [pack,entries] of Object.entries(table.packs)){
  if(!entries||typeof entries!=='object')continue;
  const map=new Map();
  for(const [id,texts] of Object.entries(entries))if(Array.isArray(texts)&&texts.length>0&&texts.every(x=>typeof x==='string'))map.set(id,texts);
  packs.set(pack,map);total+=map.size;
 }
 version=typeof table.pf2eVersion==='string'?table.pf2eVersion:null;
 return total;
}
export function clearEnglishPrerequisites(){packs=new Map();version=null;total=0;}
export function englishPrerequisitesInfo(){return {count:total,pf2eVersion:version};}

// uuid: Compendium.<pack>.Item.<id> or Compendium.<pack>.<id>
export function englishPrerequisitesFor(uuid){
 if(total===0||typeof uuid!=='string'||!uuid.startsWith('Compendium.'))return null;
 const parts=uuid.slice('Compendium.'.length).split('.');const id=parts.pop();
 if(parts[parts.length-1]==='Item')parts.pop();
 return packs.get(parts.join('.'))?.get(id)??null;
}
// Items embedded in an actor are looked up through their compendium source. A world copy is its own
// feat (its prerequisites may have been edited) and is checked as written. Index rows carry mpPack and _id.
function featUuids(feat){
 const embedded=Boolean(feat?.parent||feat?.actor||feat?.isEmbedded);
 const ids=embedded?[feat?.uuid,feat?.sourceId,feat?._stats?.compendiumSource,feat?.flags?.core?.sourceId]:[feat?.uuid];
 const id=feat?._id??feat?.id;
 if(!embedded&&!feat?.uuid&&typeof feat?.mpPack==='string'&&typeof id==='string')ids.push(`Compendium.${feat.mpPack}.Item.${id}`);
 return ids.filter(v=>typeof v==='string'&&v);
}
// Only translated worlds: in an English world the system texts are the originals and always current,
// while the table may come from an older PF2e version.
function isTranslated(feat,lang=globalThis.game?.i18n?.lang){
 return feat?.flags?.babele?.translated===true||Boolean(feat?.flags?.babele?.originalName??feat?.originalName)||(typeof lang==='string'&&!lang.toLowerCase().startsWith('en'));
}
export function englishTextsOf(feat,lang){
 if(total===0||!feat||typeof feat!=='object'||!isTranslated(feat,lang))return null;
 for(const uuid of featUuids(feat)){const texts=englishPrerequisitesFor(uuid);if(texts)return texts;}
 return null;
}
const leafMap=(en,original,map)=>{
 if(!en||!original)return;
 if(typeof en.text==='string'&&typeof original.text==='string'){const known=map.get(en.text);if(known===undefined)map.set(en.text,original.text);else if(known!==original.text)map.set(en.text,null);}
 if(Array.isArray(en.children)&&Array.isArray(original.children)&&en.children.length===original.children.length)en.children.forEach((c,i)=>leafMap(c,original.children[i],map));
 else if(en.child&&original.child)leafMap(en.child,original.child,map);
};
const VIA=/^(.*?)( \(via .*\))$/su;
/** {feat, display}: feat has English prerequisites when the table knows it. display(text) maps an English
 *  leaf text back to the translated text (only when both parse to the same structure), else returns it unchanged. */
// Phrasing the vendored parser does not read although the rule is the same: "all martial weapons" means martial weapons.
export function normalizePrerequisiteText(text){return String(text).replace(/\ball (simple|martial|advanced) weapons\b/gi,'$1 weapons');}
export function englishPrerequisiteView(feat,lang){
 const found=englishTextsOf(feat,lang);
 const own=(()=>{const raw=feat?._source?.system?.prerequisites?.value,list=Array.isArray(raw)&&raw.length?raw:feat?.system?.prerequisites?.value;return Array.isArray(list)?list.map(e=>e?.value):[];})();
 const texts=(found??own).map(v=>typeof v==='string'?normalizePrerequisiteText(v):v);
 if(!found&&texts.every((v,i)=>v===own[i]))return {feat,display:t=>t,english:false};
 const entries=texts.map(value=>({value}));
 const copy=Object.create(feat,{
  system:{value:{...feat.system,prerequisites:{...feat.system?.prerequisites,value:entries}},enumerable:true,configurable:true,writable:true},
  _source:{value:feat._source?{...feat._source,system:{...feat._source.system,prerequisites:{...feat._source.system?.prerequisites,value:entries}}}:feat._source,enumerable:true,configurable:true,writable:true}
 });
 let map=null;
 const build=()=>{map=new Map();try{const originals=parseAllPrerequisiteNodes(feat),english=parseAllPrerequisiteNodes(copy);if(originals.length&&originals.length===english.length)english.forEach((n,i)=>leafMap(n,originals[i],map));}catch{}};
 const display=text=>{if(typeof text!=='string')return text;
  // Module language English: the English leaf text is the display text, a translated entry would mix languages.
  if(found&&String(globalThis.game?.i18n?.lang??'').startsWith('en'))return text;
  if(!map)build();const direct=map.get(text);if(direct)return direct;if(direct===null)return text;const via=VIA.exec(text);const base=via?map.get(via[1]):null;if(base)return `${base}${via[2]}`;
  // Structure differs between the two texts: fall back to the translated entry at the same position
  // (never show the English text to a German player when a translation exists).
  const raw=feat._source?.system?.prerequisites?.value,list=Array.isArray(raw)&&raw.length?raw:feat.system?.prerequisites?.value;
  const german=Array.isArray(list)?list.map(e=>e?.value):[];
  if(german.length===texts.length){
   // A leaf of a list ("trained in Nature" out of "trained in Arcana, Nature, Occultism or Religion") belongs to the entry that holds its key words.
   const words=String(text).toLowerCase().replace(/\(via .*$/,'').split(/[^a-z0-9']+/).filter(w=>w.length>3&&!['trained','expert','master','legendary','least','with','that','have','your','skill'].includes(w));
   let hits=texts.map((e,i)=>String(e).includes(text)?i:-1).filter(i=>i>=0);
   if(!hits.length&&words.length)hits=texts.map((e,i)=>words.every(w=>String(e).toLowerCase().includes(w))?i:-1).filter(i=>i>=0);
   if(!hits.length&&texts.length===1)hits=[0];
if(hits.length===1&&typeof german[hits[0]]==='string'&&german[hits[0]].trim())return german[hits[0]];}
  return text;};
 return {feat:copy,display,english:Boolean(found)};
}
export async function loadEnglishPrerequisites({fetchFn=globalThis.fetch,route=p=>globalThis.foundry?.utils?.getRoute?.(p)??p,moduleVersion=globalThis.game?.modules?.get?.('pf2e-mobile-player')?.version,warn=(m,e)=>console.warn(m,e)}={}){
 try{
  const query=moduleVersion?`?v=${encodeURIComponent(moduleVersion)}`:'';
  const response=await fetchFn(`${route('modules/pf2e-mobile-player/src-v0719/prerequisites-en.json')}${query}`);
  if(!response.ok)throw Error(`HTTP ${response.status}`);
  const count=setEnglishPrerequisites(await response.json());
  if(!count)throw Error('table is empty or malformed');
  return count;
 }catch(error){warn('pf2e-mobile-player: English prerequisite table not loaded, translated texts are used',error);return 0;}
}
