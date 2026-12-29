import test from 'node:test';
import assert from 'node:assert/strict';
import {rarityOf,rarityMarker} from '../src/rarity.mjs';
import {spellVerdict} from '../src/spell-plan.mjs';

test('RAR-1 Seltenheit: häufig ohne Markierung, sonst Farbe und Kürzel',()=>{
 assert.equal(rarityMarker({system:{traits:{rarity:'common'}}}),null);
 assert.equal(rarityMarker({}),null);
 assert.deepEqual(rarityMarker({system:{traits:{rarity:'uncommon'}}}),{rarity:'uncommon',key:'Rarity short · uncommon'});
 assert.equal(rarityMarker({system:{traits:{rarity:'rare'}}}).rarity,'rare');
 assert.equal(rarityMarker({system:{traits:{rarity:'unique'}}}).rarity,'unique');
 assert.equal(rarityOf({system:{traits:{rarity:'bogus'}}}),'common');
 assert.equal(rarityMarker({rarity:'rare'}).rarity,'rare');
});
test('RAR-2 Zauber: Seltenheit sperrt nicht',()=>{
 const row={_id:'s',name:'Rare Z',type:'spell',system:{slug:'rare-z',category:'spell',level:{value:2},traits:{value:[],traditions:['arcane'],rarity:'rare'}}};
 const ctx={slot:{group:'prepared',groupRank:2,cantrip:false},traditions:new Set(['arcane']),known:new Set(),maxRank:3};
 assert.equal(spellVerdict(row,ctx).state,'met');
});
