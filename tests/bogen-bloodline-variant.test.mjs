import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseGrantedVariant,bloodlineVariant,grantedFor,parseGranted} from '../src/focus-spells.mjs';
const U=(n)=>`@UUID[Compendium.pf2e.spells-srd.Item.${n}]{x}`;
const dragon=`<p>Tradition variable (see Draconic Exemplars below) Bloodline Skills Intimidation Sorcerous Gifts cantrip: ${U('Shield')}; 1st: ${U('Fear')}; 2nd: see Draconic Exemplars below; 3rd: ${U('Haste')}; 5th: see Draconic Exemplars below; Bloodline Spells initial: ${U('Claws')}; Draconic Exemplars At 1st level, choose. Arcane—Tradition arcane; Bloodline Skill Arcana; Sorcerous Gifts 2nd: ${U('Blazing')}; 5th: ${U('Suggest')}; 8th: ${U('Quandary')} Divine—Tradition divine; Bloodline Skill Religion; Sorcerous Gifts 2nd: ${U('Augury')}; 5th: ${U('Immolation')}; 8th: ${U('Inspiration')} Occult—Tradition occult; Sorcerous Gifts 2nd: ${U('Vendetta')}; 5th: ${U('Slither')}</p>`;
const genie=`<p>Granted Spells cantrip: ${U('Detect')}; 1st: ${U('Disguise')}; 2nd: variable (see Genie Type below); 3rd: ${U('Enthrall')}; Bloodline Spells initial: ${U('Veil')} Genie Type At 1st level, choose: faydhaan, ifrit, jaathoom. Janni 2nd: ${U('Food')}; 5th: ${U('Banish')}; Jaathoom 2nd: ${U('Invis')}; 5th: ${U('Scene')}; Ifrit 2nd: ${U('Enlarge')}; 5th: ${U('Form')}</p>`;
const elemental=`<p>Sorcerous Gifts variable Bloodline Spells initial: ${U('Toss')} Elemental Influences At 1st level, choose. Air—Sorcerous Gifts cantrip: ${U('Gale')}; 1st: ${U('Tailwind')}; 3rd: ${U('Wall')}; 6th: ${U('Chain')}; Blood Magic Damage slashing Earth—Sorcerous Gifts cantrip: ${U('Scree')}; 1st: ${U('Rubble')}; 3rd: ${U('Earthbind')}</p>`;
test('0.14.0-SORC-1 draconic: the tradition of the exemplar picks the 2nd and 5th rank spells',()=>{
 const v=parseGrantedVariant(dragon,'divine');
 assert.deepEqual(v[2],['Compendium.pf2e.spells-srd.Item.Augury']);assert.deepEqual(v[5],['Compendium.pf2e.spells-srd.Item.Immolation']);assert.equal(v[8].length,1);
 assert.deepEqual(parseGrantedVariant(dragon,'arcane')[2],['Compendium.pf2e.spells-srd.Item.Blazing']);
 assert.deepEqual(parseGrantedVariant(dragon,'primal'),{},'no section, no guess');
 assert.deepEqual(parseGrantedVariant(dragon,null),{});
});
test('0.14.0-SORC-2 genie type and elemental influence',()=>{
 assert.equal(parseGrantedVariant(genie,'Jaathoom')[5][0].endsWith('Scene'),true);assert.equal(parseGrantedVariant(genie,'janni')[2][0].endsWith('Food'),true);
 const air=parseGrantedVariant(elemental,'air');assert.deepEqual(Object.keys(air).sort(),['0','1','3','6']);
 assert.equal(parseGrantedVariant(elemental,'earth')[1][0].endsWith('Rubble'),true);assert.equal(parseGrantedVariant(elemental,'earth')[6],undefined,'the section ends at the next variant');
});
test('0.14.0-SORC-3 grantedFor with a known variant fills the variable ranks, ranks without a grant are not reported missing',()=>{
 const noVar=grantedFor(elemental,[0,1]);assert.deepEqual(noVar.missing,[0,1]);
 const g=grantedFor(elemental,[0,1],'air');assert.deepEqual(g.missing,[]);assert.equal(g.uuids.length,2);
 const d=grantedFor(dragon,[0,1],'arcane');assert.deepEqual(d.missing,[]);assert.equal(d.uuids.length,2);
});
test('0.14.0-SORC-4 bloodlineVariant reads the ChoiceSet selection: dragons by tradition, elemental by slug, genie by value',()=>{
 assert.equal(bloodlineVariant({system:{rules:[{key:'ChoiceSet',flag:'dragonBloodline',selection:{slug:'brine',tradition:'primal'}}]}}),'primal');
 assert.equal(bloodlineVariant({system:{rules:[{key:'ChoiceSet',flag:'elementalBloodline',selection:{slug:'air'}}]}}),'air');
 assert.equal(bloodlineVariant({system:{rules:[{key:'ChoiceSet',flag:'genie'}]},flags:{pf2e:{rulesSelections:{genie:'ifrit'}}}}),'ifrit');
 assert.equal(bloodlineVariant({system:{rules:[{key:'ChoiceSet',flag:'genie'}]}}),null);
});
