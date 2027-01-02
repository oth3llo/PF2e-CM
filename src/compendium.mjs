import {itemNames} from './item-names.mjs';
import {assertSetup} from './setup-gate.mjs';
import {owned} from './adapter.mjs';
import {guardedWrite} from './backup.mjs';
import {whenBabeleReady,translatePackIndex} from './babele.mjs';
import {visibleRows,docVisible} from './source-filter.mjs';
export const equipmentTypes=['weapon','armor','shield','equipment','consumable','treasure','backpack','book','ammo'];
export function shouldAutoOpen(user,mobile,override){return user?.isGM===false&&mobile&&override!=='0';}
export function readablePacks(packs=globalThis.game?.packs){return Array.from(packs?.contents??packs?.values?.()??[]).filter(p=>p.visible===true&&p.documentName==='Item');}
const hiddenIdentity=item=>item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified');
export function bilingualIndexNames(item){const names=itemNames(item);if(hiddenIdentity(item))return names.display;return [...new Set([String(item.name??''),names.search,item.flags?.babele?.originalName,item['flags.babele.originalName'],item.originalName].filter(v=>typeof v==='string'&&v.trim()))].join(' ' );}
export function searchText(value){return String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/\s*[/|]\s*/g,' ').replace(/\s+/g,' ').trim();}
const haystacks=new WeakMap();
export function matchesSearch(item,query){let h=haystacks.get(item);if(h===undefined){h=searchText(bilingualIndexNames(item));if(item&&typeof item==='object')haystacks.set(item,h);}return h.includes(searchText(query));}
// The default index (name, type, img) is already loaded at startup. Asking for more fields costs a server round trip per pack, so skip packs that cannot hold the wanted types.
export function packMayHold(pack,types){const index=pack?.index;if(!index||typeof index.values!=='function'||!index.size)return true;for(const i of index.values())if(types.includes(i.type))return true;return false;}
const INDEX_FIELDS=['name','type','img','flags.babele.originalName','originalName','system.level.value','system.time.value','system.actionType.value','system.actions.value','system.slug','system.maxTakable','system.prerequisites.value','system.ancestry.slug','system.category','system.traits.rarity','system.traits.value','system.traits.traditions','system.identification.status','system.price.value','system.price.per','system.publication.title','system.source.value'];
const rowRequests=new Map();
// Translated slim rows of one pack, read once per page load.
export function packRows(pack){
 const known=rowRequests.get(pack);if(known)return known;
 const promise=(async()=>{await whenBabeleReady();const index=await translatePackIndex(pack,await pack.getIndex({fields:INDEX_FIELDS}));return Array.from(index.contents??index.values());})();
 rowRequests.set(pack,promise);promise.catch(()=>{if(rowRequests.get(pack)===promise)rowRequests.delete(pack);});
 return promise;
}
export async function searchIndex(pack,types,query){if(!readablePacks().includes(pack))throw Error('Compendium unavailable.');if(!packMayHold(pack,types))return [];await whenBabeleReady();if(!readablePacks().includes(pack))throw Error('Compendium unavailable.');const rows=visibleRows(await packRows(pack));const q=query.trim().toLocaleLowerCase();return rows.filter(i=>types.includes(i.type)&&matchesSearch(i,q));}
// keepPlanned: schon gewählte/geplante Einträge werden nicht nach Quelle gefiltert (nur neue Auswahl).
export async function getChoice(pack,id,types,keepPlanned=false){if(!readablePacks().includes(pack))throw Error('Compendium unavailable.');const doc=await pack.getDocument(id);if(!doc||!types.includes(doc.type)||!readablePacks().includes(pack)||(!keepPlanned&&!docVisible(doc)))throw Error('Compendium unavailable.');return doc;}
export async function addEquipment(actor,pack,id,types=equipmentTypes){assertSetup();if(!owned(actor))throw Error('Character is not editable.');const doc=await getChoice(pack,id,types.filter(t=>equipmentTypes.includes(t)));if(!owned(actor))throw Error('Character is not editable.');const data=doc.toObject();delete data._id;return guardedWrite(actor,{reason:'add-item',risk:'routine'},()=>actor.createEmbeddedDocuments('Item',[data]));}
// Actor items translated by Babele keep the English description in flags.babele.originalPayload; in an English module language show it.
export function originalDescription(item){
 if(!String(globalThis.game?.i18n?.lang??'').startsWith('en'))return '';
 const b=item?.flags?.babele;const raw=b?.originalPayload?.description;
 return (b?.translated===true||b?.hasTranslation===true)&&typeof raw==='string'&&raw.trim()?raw:'';
}
export function descriptionText(item){if(item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified'))return '';return typeof item?.system?.description?.value==='string'?item.system.description.value:'';}

// Native PF2e description enrichment, with no writes or secret blocks.
export async function enrichedDescription(item){
 const original=originalDescription(item);const raw=original||descriptionText(item);
 if(item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified'))return '';
 const options={secrets:false,relativeTo:item,custom:true,documents:true,embeds:false,rolls:false};
 try{if(!original&&typeof item?.getDescription==='function'){const result=await item.getDescription(options);if(typeof result?.value==='string')return result.value;}}catch(e){console.warn('PF2e Mobile Player: native description unavailable',e);}
 try{const editor=globalThis.foundry?.applications?.ux?.TextEditor??globalThis.TextEditor;if(typeof editor?.enrichHTML==='function')return await editor.enrichHTML(raw,{...options,rollData:item?.getRollData?.()??{}});}catch(e){console.warn('PF2e Mobile Player: description enrichment unavailable',e);}
 return raw;
}
export function readableRuleText(text){
 // Keep unknown macros and their parameters intact rather than silently deleting rules.
 return text.replace(/@(UUID|Compendium|Check|Damage|Template|Localize)\[([^\]]+)\](?:\{([^}]+)\})?/g,(full,kind,body,label)=>{
 if(kind==='Check'){const parts=body.split('|');const type=parts.find(x=>x.startsWith('type:'))?.slice(5)??parts[0];const dc=parts.find(x=>x.startsWith('dc:'))?.slice(3);const extra=parts.filter(x=>x!==type&&!x.startsWith('type:')&&!x.startsWith('dc:'));return [label??type,dc?'DC '+dc:'',...extra].filter(Boolean).join(' · ');}
 if(kind==='UUID'||kind==='Compendium')return label??full;
 return label?`${label} (${body})`:full;
 });
}
export function filterChoices(rows,{type='',category='',maxLevel='',rarity='',trait='',tradition='',sort='name'}={}){
 const lang=globalThis.game?.i18n?.lang??'en';
 const level=i=>i.system?.level?.value;
 return rows.filter(i=>(!type||i.type===type)&&(!category||i.system?.category===category)&&(!rarity||i.system?.traits?.rarity===rarity)&&(!trait||i.system?.traits?.value?.includes(trait))&&(!tradition||i.system?.traits?.traditions?.includes(tradition))&&(maxLevel===''||(Number.isFinite(level(i))&&level(i)<=Number(maxLevel)))).sort((a,b)=>(sort==='level'?((level(a)??Infinity)-(level(b)??Infinity)||0):0)||itemNames(a).display.localeCompare(itemNames(b).display,lang));
}
export function indexDisplayNames(item){const primary=itemNames(item).display;if(hiddenIdentity(item))return {primary,secondary:''};const original=item.flags?.babele?.originalName??item['flags.babele.originalName']??item.originalName;const pair=String(item.name??'').split('/').map(s=>s.trim());if(pair.length===2&&pair.includes(primary))return {primary,secondary:pair.find(s=>s!==primary)??''};if(typeof original==='string'&&original!==primary&&original.trim()){return globalThis.game?.i18n?.lang?.startsWith('en')?{primary:original,secondary:primary}:{primary,secondary:original};}return {primary,secondary:''};}

// Feat pickers: selectable entries first, then blocked ones; inside each group level descending, then display name ascending.
export function rankFeats(rows,stateOf=()=>'met'){
 const lang=globalThis.game?.i18n?.lang??'en';
 const level=i=>Number.isFinite(i.system?.level?.value)?i.system.level.value:-1;
 return rows.map(row=>({row,state:stateOf(row)})).sort((a,b)=>(a.state==='blocked')-(b.state==='blocked')||level(b.row)-level(a.row)||itemNames(a.row).display.localeCompare(itemNames(b.row).display,lang));
}
