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
// Lehrplan ab Stufe 2
import {parseCurriculumRanks} from '../src/focus-spells.mjs';
import {spellVerdict,levelSlotsFor} from '../src/spell-plan.mjs';
import {readFileSync} from 'node:fs';
const CUR={1:['Compendium.pf2e.spells-srd.Item.AAA'],2:['Compendium.pf2e.spells-srd.Item.BBB','Compendium.pf2e.spells-srd.Item.CCC'],3:['Compendium.pf2e.spells-srd.Item.DDD']};
test('SPX-52 Lehrplan: Wahl nur dort, wo ein neuer Rang öffnet (Stufe 3, 5), nicht auf Stufe 2 und 4',()=>{
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:2,curriculum:CUR})),'book:2');
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:3,curriculum:CUR})),'book:2,curriculum:1');
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:4,curriculum:CUR})),'book:2');
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:5,curriculum:CUR})),'book:2,curriculum:1');
 assert.equal(ids(spellNeeds({classSlug:'wizard',level:3})),'book:2');
 const g=spellNeeds({classSlug:'wizard',level:3,curriculum:CUR}).groups[1];assert.equal(g.rank,2);assert.deepEqual(g.options,CUR[2]);});
test('SPX-53 Lehrplan: Zauberbuch-Wahl erfüllt den Lehrplanplatz nicht und umgekehrt',()=>{
 const n=spellNeeds({classSlug:'wizard',level:3,curriculum:CUR});
 let p=spellProgress(n,[{slotRank:2,group:'book'},{slotRank:2,group:'book'}]);
 assert.equal(p.groups.find(g=>g.id==='curriculum').open,1);assert.equal(p.groups.find(g=>g.id==='book').extra,0);
 p=spellProgress(n,[{slotRank:2,group:'book'},{slotRank:1,group:'book'},{slotRank:2,group:'curriculum'}]);
 assert.equal(p.open,0);assert.equal(p.groups.find(g=>g.id==='book').extra,0);
 p=spellProgress(n,[{slotRank:1,group:'curriculum'}]);assert.equal(p.groups.find(g=>g.id==='curriculum').open,1);});
test('SPX-54 Lehrplan: Prüfung verlangt Rang und Eintrag aus der Liste',()=>{
 const n=spellNeeds({classSlug:'wizard',level:3,curriculum:CUR}),{slots}=levelSlotsFor(n,[],3),slot=slots.find(s=>s.group==='curriculum');
 assert.deepEqual(slot.options,CUR[2]);
 const ctx={slot,traditions:new Set(['arcane']),known:new Set(),maxRank:2};
 const spell=(id,name,rank)=>({_id:id,name,type:'spell',system:{category:{value:'spell'},level:{value:rank},traits:{value:[],traditions:['arcane'],rarity:'common'}}});
 const ok=spellVerdict(spell('BBB','Darkness',2),ctx,()=>({granted:true}));assert.equal(ok.state,'met');
 const no=spellVerdict(spell('ZZZ','Other',2),ctx,()=>({granted:true}));assert.equal(no.state,'blocked');assert.equal(no.reason,'Spell is not in the curriculum for this rank.');
 const byName=spellVerdict(spell('x','Darkness',2),{...ctx,slot:{...slot,options:['Compendium.pf2e.spells.Item.Darkness']}},()=>({granted:true}));assert.equal(byName.state,'met');});
test('SPX-55 Lehrplan: Listen je Rang aus der Schulbeschreibung',()=>{
 const fx=JSON.parse(readFileSync(new URL('./fixtures/focus/wizard-arcane-school.json',import.meta.url),'utf8'));
 const school=fx.find(i=>/illusion/i.test(i.name))??fx[0];
 const r=parseCurriculumRanks(school.system.description.value);
 assert.ok(r[1]?.length>=1&&r[2]?.length>=1&&r[9]?.length>=1,JSON.stringify(Object.keys(r)));
 assert.deepEqual(parseCurriculumRanks('<p>Unified Magical Theory</p>'),{});});
test('SPX-56 Lehrplan: deutsche Beschreibung ("Lehrplan", "2.:") wird gelesen',()=>{
 const html='<p><strong>Lehrplan</strong></p><ul><li><strong>Zaubertricks:</strong> @UUID[Compendium.pf2e.spells-srd.Item.AAA]{x}</li><li><strong>1.:</strong> @UUID[Compendium.pf2e.spells-srd.Item.B1]{y}, @UUID[Compendium.pf2e.spells-srd.Item.B2]{z}</li><li><strong>2.:</strong> @UUID[Compendium.pf2e.spells-srd.Item.C1]{w}</li><li><strong>9.:</strong> @UUID[Compendium.pf2e.spells-srd.Item.D1]{v}</li></ul>';
 const r=parseCurriculumRanks(html);assert.deepEqual(Object.keys(r),['1','2','9']);assert.equal(r[1].length,2);});
test('SPX-57 deutsche Schule (Fixture vom Testserver): Lehrplan, Zaubertricks, Schulenzauber',async()=>{
 const [sch]=JSON.parse(readFileSync(new URL('./fixtures/focus/wizard-school-de.json',import.meta.url),'utf8'));
 const {parseSchool}=await import('../src/l1-extras.mjs');const {parseFocus}=await import('../src/focus-spells.mjs');
 const html=sch.system.description.value,s=parseSchool(html);
 assert.equal(s.cantrips.length,2);assert.equal(s.rank1.length,3);assert.ok(s.hasCurriculum);assert.ok(s.initial&&s.advanced&&s.initial!==s.advanced);
 const f=parseFocus(html);assert.equal(f.initial,s.initial);assert.equal(f.advanced,s.advanced);
 assert.equal(Object.keys(parseCurriculumRanks(html)).length,9);});
test('SPX-58 deutsche Blutlinien (Übersetzung vom Testserver): Fokuszauber, gewährte Zauber, Tradition',async()=>{
 const [fey,drac]=JSON.parse(readFileSync(new URL('./fixtures/focus/sorcerer-bloodline-de.json',import.meta.url),'utf8'));
 const {parseFocus,parseGranted,parseTradition}=await import('../src/focus-spells.mjs');
 const h=fey.system.description.value,f=parseFocus(h);
 assert.ok(f.initial&&f.advanced&&f.greater&&new Set([f.initial,f.advanced,f.greater]).size===3);
 const g=parseGranted(h);assert.deepEqual(Object.keys(g).sort(),['0','1','2','3','4','5','6','7','8','9']);assert.equal(parseTradition(h),'primal');
 const d=parseGranted(drac.system.description.value);assert.ok(d[0]&&d[1]&&!d[2]&&d[3]&&!d[5]&&d[6]&&!d[8]);
 assert.equal(parseTradition(drac.system.description.value),null);});
