import {owned} from './adapter.mjs';
export async function spellEntries(actor){
 if(!owned(actor))return [];
 const collections=actor.spellcasting?.collections;
 if(!collections?.values)return [];
 return Promise.all(Array.from(collections.values()).map(async collection=>{
  const entry=collection.entry;
  try {const data=await entry.getSheetData({spells:collection});return {id:collection.id??entry.id,entry,data};}
  catch(error){console.warn('PF2e Mobile Player spell entry',error);return {id:collection.id??entry?.id,entry,data:null};}
 }));
}
export function spellRank(row,group){const rank=row?.castRank??(row?.spell?.isCantrip||row?.spell?.isFocusSpell?group.maxRank:typeof group.id==='number'?group.id:row?.spell?.rank);return Number.isInteger(rank)&&rank>=1&&rank<=10?rank:null;}
export function canCastRow(actor,entry,group,row){
 if(!row?.spell||!spellRank(row,group)||typeof entry?.cast!=='function')return false;
 const s=row.spell;
 if(s.parentItem)return typeof s.parentItem.consume==='function'&&!row.expended;
 if(s.atWill)return true;
 const cost=s.system?.cast?.focusPoints;
 if(cost>0&&!(actor.system.resources?.focus?.value>=cost))return false;
 if(row.expended)return false;
 if(!s.isCantrip&&group.uses?.value===0)return false;
 if(row.uses?.value===0)return false;
 return true;
}
export async function castRow(actor,entryId,groupId,index,expectedId,expectedRank){
 if(!owned(actor))throw Error('Character is not editable.');
 const entryData=(await spellEntries(actor)).find(e=>e.id===entryId);
 const group=entryData?.data?.groups?.find(g=>g.id===groupId);
 const row=group?.active?.[index];
 if(!row||row.spell?.id!==expectedId||spellRank(row,group)!==expectedRank||!canCastRow(actor,entryData.entry,group,row))throw Error('Spell unavailable.');
 if(row.spell.parentItem)return row.spell.parentItem.consume();
 return entryData.entry.cast(row.spell,{rank:expectedRank,slotId:index});
}
