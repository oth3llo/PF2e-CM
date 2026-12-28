import {test} from 'node:test';import assert from 'node:assert/strict';
import {spellNeeds,spellProgress,classSpellcasting,grantedRanks,signatureRanks,spellKind} from '../src/spell-needs.mjs';
const ids=n=>n.groups.map(g=>`${g.id}:${g.need}`).join(',');
test('Z-A Zauberer Stufe 2: ein neuer Platz Rang 1',()=>{const n=spellNeeds({classSlug:'sorcerer',level:2});assert.equal(n.kind,'repertoire');assert.equal(ids(n),'rank-1:1');assert.equal(n.total,1);});
test('Z-A Zauberer Stufe 3: neuer Rang 2 mit 3 Plätzen, einer aus der Blutlinie',()=>{
 assert.equal(ids(spellNeeds({classSlug:'sorcerer',level:3})),'rank-2:3');
 const withBloodline=spellNeeds({classSlug:'sorcerer',level:3,subclass:{slug:'bloodline-aberrant'}});assert.equal(ids(withBloodline),'rank-2:2');});
test('SPX-40 Zauberer: Blutlinie gewährt nur beim Öffnen eines Ranges einen Zauber, spätere Plätze wählt der Spieler',()=>{
 const sub={slug:'bloodline-aberrant'};
 assert.equal(ids(spellNeeds({classSlug:'sorcerer',level:2,subclass:sub})),'rank-1:1');
 assert.equal(ids(spellNeeds({classSlug:'sorcerer',level:4,subclass:sub})),'rank-2:1');
 assert.equal(ids(spellNeeds({classSlug:'sorcerer',level:1,subclass:sub})),'cantrip:4,rank-1:2');});
test('Z-A Zauberer: Signaturzauber ab Stufe 3 für jeden vorhandenen Rang, später für neue Ränge',()=>{
 assert.deepEqual(spellNeeds({classSlug:'sorcerer',level:3}).signature,[1,2]);
 assert.deepEqual(spellNeeds({classSlug:'sorcerer',level:5}).signature,[3]);
 assert.deepEqual(spellNeeds({classSlug:'sorcerer',level:4}).signature,[]);});
test('Z-A Beschwörer hat unbegrenzte Signaturzauber, keine Wahl',()=>{assert.deepEqual(spellNeeds({classSlug:'summoner',level:3})?.signature??[],[]);});
test('Z-A Magier: 2 Zauberbuch-Zauber je Stufe, Cantrip Expansion bringt 2 Zaubertricks',()=>{
 const n=spellNeeds({classSlug:'wizard',level:5});assert.equal(n.kind,'spellbook');assert.equal(ids(n),'book:2');
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:5,featSlugs:['cantrip-expansion']})),'book:2,book-cantrip:2');});
test('Z-A Kleriker und Druide wählen nichts beim Aufstieg',()=>{assert.equal(spellNeeds({classSlug:'cleric',level:3}),null);assert.equal(spellNeeds({classSlug:'druid',level:3}),null);assert.equal(spellNeeds({classSlug:'fighter',level:3}),null);});
test('Z-A Bard Stufe 2: ein Platz Rang 1, Zaubertricks unverändert',()=>{assert.equal(ids(spellNeeds({classSlug:'bard',level:2})),'rank-1:1');});
test('Z-A Magus Neuauflage und Altausgabe unterscheiden sich in der Tabelle',()=>{
 assert.notDeepEqual(classSpellcasting('magus').slots[5],classSpellcasting('magus',{remaster:true}).slots[5]);
 assert.equal(classSpellcasting('cleric',{battleCreed:true}).bounded,true);});
test('Z-A Gewährte Ränge folgen der Auswahl der Unterklasse',()=>{
 assert.deepEqual(grantedRanks('unbekannt'),[]);
 assert.ok(grantedRanks('bloodline-aberrant').includes(2));});
test('Z-A gebundene Plätze stimmen mit der Tabelle des Leveler-Ports überein',async()=>{
 const {BOUNDED_SPELL_SLOTS}=await import('../archive/pf2e-cm-v0.3.11/scripts/core/leveler/classes/bounded-spell-slots.js');
 const mine=classSpellcasting('cleric',{battleCreed:true}).slots;
 for(let n=1;n<=20;n++){const ref=Object.fromEntries(Object.entries(BOUNDED_SPELL_SLOTS[n]).map(([k,v])=>[k==='cantrips'?'0':k,v]));assert.deepEqual(mine[n],ref,`Stufe ${n}`);}});
test('Z-A Fortschritt zählt je Rang und meldet Überschuss',()=>{
 const n=spellNeeds({classSlug:'sorcerer',level:3});
 let p=spellProgress(n,[{slotRank:2},{slotRank:2},{slotRank:1}]);
 assert.equal(p.open,1);assert.equal(p.groups[0].extra,0);assert.deepEqual(p.signatureOpen,[1,2]);
 p=spellProgress(n,[{slotRank:2},{slotRank:2},{slotRank:2,signature:true},{slotRank:2},{slotRank:1,signature:true}]);
 assert.equal(p.open,0);assert.equal(p.groups[0].extra,1);assert.deepEqual(p.signatureOpen,[]);});
test('Z-A Zaubertrick-Gruppe zählt nur Zaubertricks, Zauberbuch nur Rangzauber',()=>{
 const n=spellNeeds({classSlug:'wizard',level:3,featSlugs:['cantrip-expansion']});
 const p=spellProgress(n,[{slotRank:0,cantrip:true},{slotRank:1},{slotRank:2}]);
 assert.equal(p.groups.find(g=>g.id==='book').open,0);assert.equal(p.groups.find(g=>g.id==='book-cantrip').open,1);});
test('Z-A alle Tabellen: Stufen 1 bis 20 vorhanden, Plätze wachsen nie rückwärts',()=>{
 for(const slug of ['sorcerer','bard','wizard','witch','oracle','psychic','cleric','druid','magus','summoner','necromancer','technomancer','mystic','witchwarper','animist']){
  const def=classSpellcasting(slug);assert.ok(def,slug);for(let n=1;n<=20;n++)assert.ok(def.slots[n],`${slug} ${n}`);
  for(let n=2;n<=20;n++)for(const [r,c] of Object.entries(def.slots[n-1]))if(!def.bounded)assert.ok((def.slots[n][r]??0)>=c||def.slots[n][r]===undefined&&Number(r)>0,`${slug} ${n} ${r}`);}
 assert.equal(spellKind({...classSpellcasting('wizard'),slug:'wizard'}),'spellbook');});
