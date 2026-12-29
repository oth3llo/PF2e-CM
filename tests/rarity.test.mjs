import test from 'node:test';
import assert from 'node:assert/strict';
import {rarityOf,rarityMarker} from '../src/rarity.mjs';
import {accessVerdict} from '../src/access.mjs';

test('RAR-1 Seltenheit: häufig ohne Markierung, sonst Farbe und Kürzel',()=>{
 assert.equal(rarityMarker({system:{traits:{rarity:'common'}}}),null);
 assert.equal(rarityMarker({}),null);
 assert.deepEqual(rarityMarker({system:{traits:{rarity:'uncommon'}}}),{rarity:'uncommon',key:'Rarity short · uncommon'});
 assert.equal(rarityMarker({system:{traits:{rarity:'rare'}}}).rarity,'rare');
 assert.equal(rarityMarker({system:{traits:{rarity:'unique'}}}).rarity,'unique');
 assert.equal(rarityOf({system:{traits:{rarity:'bogus'}}}),'common');
 assert.equal(rarityMarker({rarity:'rare'}).rarity,'rare');
});
test('RAR-2 Zauberzugang bleibt nach Seltenheit gesperrt',()=>{
 assert.equal(accessVerdict({system:{traits:{rarity:'rare'}}},{slugs:new Set(),uncommon:false}).granted,false);
});
