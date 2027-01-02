import {whenBabeleReady,translatePackIndex,translationEntry,primeNameTables,germanNameByEnglish} from './babele.mjs';
// Presentation only. Never change document names or reveal unidentified items.
const clean=s=>typeof s==='string'?s.trim():'';
function splitKnown(name, original, leadParen=true){
 if(!original||name===original)return null;
 const separators=['/',' / ',' | ',' - ',' – ',' — ',' : ','\n',' · ',' // '];
 for(const sep of separators){
  if(name.endsWith(sep+original))return [name.slice(0,-(sep+original).length).trim(),original];
  if(name.startsWith(original+sep))return [name.slice((original+sep).length).trim(),original];
 }
 for(const [l,r] of [['(',')'],['[',']'],['{','}']]){
  const suffix=` ${l}${original}${r}`;
  if(name.endsWith(suffix))return [name.slice(0,-suffix.length).trim(),original];
  if(leadParen&&name.startsWith(original+` ${l}`)&&name.endsWith(r))return [name.slice(original.length+2,-1).trim(),original];
 }
 return null;
}
function sourceReference(item){
 if(item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified'))return null;
 const uuid=item?.sourceId??item?._stats?.compendiumSource??item?.flags?.core?.sourceId;
 const m=typeof uuid==='string'&&uuid.match(/^Compendium\.([^\.]+\.[^\.]+)\.(?:Item\.)?([^\.]+)$/);
 if(!m)return null;
 const pack=globalThis.game?.packs?.get?.(m[1]);
 if(!pack||pack.visible!==true)return null;
 return {pack,id:m[2]};
}
function sourceIndex(item){const ref=sourceReference(item);return ref?.pack.index?.get?.(ref.id)??null;}
const nameIndexRequests=new WeakMap();
export async function primeItemNameIndexes(items){
 await whenBabeleReady();
 const tables=await primeNameTables(items.filter(i=>!sourceReference(i)));
 const packs=new Set(items.map(sourceReference).filter(Boolean).map(r=>r.pack));const jobs=[];
 for(const pack of packs){if(nameIndexRequests.has(pack)||typeof pack.getIndex!=='function')continue;const job=Promise.resolve().then(async()=>translatePackIndex(pack,await pack.getIndex({fields:['name','flags.babele.originalName','originalName','flags.babele.translated']}))).catch(()=>null);nameIndexRequests.set(pack,job);jobs.push(job);}
 if(!jobs.length)return tables;await Promise.all(jobs);return true;
}
function itemNamesCore(item){
 const name=String(item?.name??'');
 if(item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified'))return {display:name,search:name};
 const source=sourceIndex(item), lang=globalThis.game?.i18n?.lang??'en';
 const sourceOriginal=clean(source?.flags?.babele?.originalName??source?.originalName);
 // A verified source match allows an unchanged English inventory name to use its translated source name.
 if(sourceOriginal&&sourceOriginal===name&&source?.name&&source.name!==name){const pair=splitKnown(source.name,sourceOriginal);const translated=pair?.[0]??source.name;return {display:lang.startsWith('de')?translated:lang.startsWith('en')?sourceOriginal:name,search:`${translated} ${sourceOriginal}`};}
 if(sourceOriginal&&source?.name===name&&sourceOriginal!==name&&!splitKnown(name,sourceOriginal)){return {display:lang.startsWith('en')?sourceOriginal:name,search:`${name} ${sourceOriginal}`};}
 const own=[item?.flags?.babele?.originalName,item?.['flags.babele.originalName'],item?.originalName].map(clean).filter(Boolean);
 const originals=[...own,...[source?.flags?.babele?.originalName,source?.originalName,source?.name].map(clean).filter(Boolean)];
 // "Original (Text)" only counts as a dual name when the item itself names its original. Otherwise the brackets are a
 // choice made on the item, e.g. "Weapon Legend (Axe)".
 for(const original of originals){const pair=splitKnown(name,original,own.includes(original));if(pair?.[0])return {display:lang.startsWith('de')?pair[0]:lang.startsWith('en')?pair[1]:name,search:pair.join(' ')};}
 // Babele stores the translated name on world and actor items and keeps the English name in flags.babele.originalName.
 // The module language decides: English shows the original, anything else keeps the stored name. A name that already
 // contains the original (dual label) is handled by the branches above and below.
 const babeleOriginal=clean(item?.flags?.babele?.originalName??item?.['flags.babele.originalName']??item?.originalName);
 if(babeleOriginal&&babeleOriginal!==name&&!name.includes(babeleOriginal)&&(item?.flags?.babele?.translated===true||item?.flags?.babele?.hasTranslation===true)){
  return {display:lang.startsWith('en')?babeleOriginal:name,search:`${name} ${babeleOriginal}`};
 }
 // Only infer a dual-name delimiter when an identical compendium name corroborates it.
 // Parentheses alone are ambiguous and may be rules-relevant (e.g. potion grade).
 if(source?.name===name && (source?.flags?.babele?.translated===true || source?.translated===true)){const parts=name.split(/\s+(?:\/|\||·|—|–)\s+/);if(parts.length===2&&parts.every(p=>p.trim())){
  const [de,en]=parts.map(clean);return {display:lang.startsWith('de')?de:lang.startsWith('en')?en:name,search:`${de} ${en}`};
 }}
 // German PF2e stores its bilingual label as German/English without spaces.
 // Restrict the fallback to that exact shape and an active German translation module.
 // No persistent writes, no fallback on unidentified items (guard above).
 if(globalThis.game?.modules?.get?.('lang-de-pf2e')?.active && /^[^/]+\/[^/]+$/.test(name) && !name.includes(' / ') && (!item?.flags?.babele?.originalName || name.includes(item.flags.babele.originalName)) && (!item?.originalName || name.includes(item.originalName))){
  const [de,en]=name.split('/').map(clean);
  if(de&&en&&/\p{L}/u.test(de)&&/\p{L}/u.test(en)&&!/^https?:/i.test(de))return {display:lang.startsWith('de')?de:lang.startsWith('en')?en:name,search:`${de} ${en}`};
 }
 {const de=germanNameByEnglish(item?.type,name);if(de)return {display:lang.startsWith('de')?de:name,search:`${de} ${name}`};}
 return {display:name,search:name};
}
// A choice in brackets ("Fighter Weapon Mastery (Club)", "Weapon Legend (Axe)") stays as it is; the name in front of it
// is translated on its own.
// PF2e names spellcasting entries "<Class> Spells" / "<Class> Focus Spells" in English even with the German module.
const ENTRY_DE=[[/ Focus Spells$/,' Fokuszauber'],[/ Innate Spells$/,' Angeborene Zauber'],[/ Spells$/,' Zauber']];
function entryName(item,names){
 if(item?.type!=='spellcastingEntry'||!String(globalThis.game?.i18n?.lang??'').startsWith('de'))return names;
 let d=names.display;for(const [re,to] of ENTRY_DE)if(re.test(d)){d=d.replace(re,to);break;}
 return d===names.display?names:{...names,display:d};
}
export function itemNames(item){return entryName(item,itemNamesBracket(item));}
function itemNamesBracket(item){
 const whole=itemNamesCore(item);
 const name=String(item?.name??'');const m=name.match(/^(.*\S)\s+(\([^()]*\))$/);
 if(!m||item?.isIdentified===false)return whole;
 const base=itemNamesCore(Object.create(item,{name:{value:m[1]}}));
 if(base.display===m[1]&&base.search===m[1])return whole;
 if(base.search.includes(m[2].slice(1,-1).trim()))return whole;
 return {display:`${base.display} ${m[2]}`,search:`${base.search} ${m[2]}`};
}
export const itemName=i=>itemNames(i).display;
// German description for an actor item whose own text is English (written from the English compendium).
export async function translatedItemDescription(item){
 try{
  if(!item||item.isIdentified===false||item.flags?.babele?.translated===true)return '';
  const ref=sourceReference(item);if(!ref)return '';
  await whenBabeleReady();
  const index=await ref.pack.getIndex({fields:['name','flags.babele.originalName','originalName']});
  const entry=index?.get?.(ref.id);if(!entry)return '';
  const english=clean(entry.flags?.babele?.originalName??entry.originalName)||clean(entry.name);
  const tr=await translationEntry(ref.pack,english);
  return typeof tr?.description==='string'?tr.description:'';
 }catch{return '';}
}
