import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {classSpellcasting} from '../src/spell-needs.mjs';
import {SLOT_TRUSTED_CLASSES} from '../src/spell-slots.mjs';
const ref=JSON.parse(readFileSync(new URL('./fixtures/pf2e-8.7.2-spell-slots.json',import.meta.url)));
const positive=row=>Object.fromEntries(Object.entries(row).filter(([,v])=>v>0));
for(const [slug,rows] of Object.entries(ref.classes)){
 test(`Z-C Plätze-Tabelle ${slug} stimmt Stufe für Stufe mit PF2e 8.7.2 überein`,()=>{
  const def=classSpellcasting(slug,{remaster:true});
  for(let level=1;level<=20;level++)assert.deepEqual(positive(def.slots[level]),rows[level],`${slug} Stufe ${level}`);});
}
test('Z-C Jede geprüfte Klasse steht in der Vertrauensliste, Animist nicht',()=>{
 for(const slug of Object.keys(ref.classes))assert.ok(SLOT_TRUSTED_CLASSES.includes(slug),slug);
 assert.ok(!SLOT_TRUSTED_CLASSES.includes('animist'));});
