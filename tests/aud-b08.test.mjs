import {test} from 'node:test';import assert from 'node:assert/strict';
import {findSlotEntry,SLOT_REASON} from '../src/spell-slots.mjs';
import {classSpellcasting} from '../src/spell-needs.mjs';
// Archetyp-Zauberer: ein zweiter Eintrag gleicher Art und Tradition (z. B. Wizard Dedication neben einem Magier).
const def=classSpellcasting('wizard',{remaster:true});
const slots=row=>Object.fromEntries(Object.entries(row).filter(([,v])=>v>0).map(([r,n])=>[`slot${r}`,{max:n}]));
const wizard=level=>({id:'cls',preparedType:'prepared',tradition:'arcane',slots:slots(def.slots[level])});
test('AUD-B08 archetype entry with other slots does not make the class entry ambiguous',()=>{
 const dedication={id:'arc',preparedType:'prepared',tradition:'arcane',slots:{slot1:{max:1}}};
 for(const level of [4,5,6]){
  const r=findSlotEntry([dedication,wizard(level-1)],def,level);
  assert.equal(r.entry?.id,'cls',`level ${level}`);
 }
});
test('AUD-B08 two entries that both fit stay ambiguous and say so',()=>{
 const twin=l=>({...wizard(l),id:'twin'});
 const r=findSlotEntry([wizard(4),twin(4)],def,5);
 assert.equal(r.reason,SLOT_REASON.ENTRY_AMBIGUOUS);
});
