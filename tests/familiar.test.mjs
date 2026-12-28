import {test} from 'node:test';
import assert from 'node:assert/strict';
import {familiarsOf,freeFamiliars,checkAssign,abilityState,checkAbilityDraft,checkMasterAbility,allowedAbilityUuid} from '../src/familiar.mjs';
const fam=(id,master=null,items=[])=>({id,type:'familiar',system:{master:{id:master}},items:{contents:items}});
const pc=id=>({id,type:'character'});
const act=id=>({id,type:'action'});
const U='Compendium.pf2e.familiar-abilities.Item.';

test('FAM-1 mehrere Vertraute je Meister werden gefunden, fremde nicht',()=>{
 const all=[pc('m'),pc('n'),fam('a','m'),fam('b','m'),fam('c','n')];
 assert.deepEqual(familiarsOf(all,all[0]).map(f=>f.id),['a','b']);
});
test('FAM-2 freie Vertraute: ohne Meister oder mit gelöschtem Meister',()=>{
 const all=[pc('m'),fam('a'),fam('b','weg'),fam('c','m')];
 assert.deepEqual(freeFamiliars(all).map(f=>f.id),['a','b']);
});
test('FAM-3 Zuordnen braucht Besitz an beiden, verweigert fremden lebenden Meister',()=>{
 const all=[pc('m'),pc('n'),fam('a'),fam('b','n'),fam('c','weg'),fam('d','m')];
 const owns=a=>a.id!=='n';
 assert.equal(checkAssign(all[2],all[0],{actors:all,owns}).ok,true);
 assert.equal(checkAssign(all[4],all[0],{actors:all,owns}).ok,true,'toter Meister gilt als meisterlos');
 assert.equal(checkAssign(all[3],all[0],{actors:all,owns:()=>true}).reason,'taken');
 assert.equal(checkAssign(all[2],all[1],{actors:all,owns}).reason,'owner');
 assert.equal(checkAssign(all[5],all[0],{actors:all,owns}).reason,'same');
 assert.equal(checkAssign(all[0],all[0],{actors:all,owns}).reason,'kind');
 assert.equal(checkAssign(all[2],{id:'x',type:'familiar'},{actors:all,owns}).reason,'master');
});
test('FAM-4 Fähigkeiten: Zähler, Überzahl wird nur angezeigt',()=>{
 const s=abilityState(fam('a','m',[act('i1'),act('i2'),{id:'x',type:'feat'}]),2);
 assert.deepEqual([s.used,s.allowed,s.free,s.over],[2,2,0,false]);
 const o=abilityState(fam('a','m',[act('i1'),act('i2'),act('i3')]),2);
 assert.equal(o.over,true);assert.equal(o.free,0);
 assert.equal(abilityState(fam('a'),undefined).allowed,0);
});
test('FAM-5 Entwurf: Quelle, Doppelte, Obergrenze, Tausch bei Vollstand',()=>{
 const s=abilityState(fam('a','m',[act('i1')]),2);
 assert.equal(checkAbilityDraft(s,{add:[U+'A']}).ok,true);
 assert.equal(checkAbilityDraft(s,{add:[U+'A',U+'B']}).reason,'too-many');
 assert.equal(checkAbilityDraft(s,{add:[U+'A',U+'B'],remove:['i1']}).ok,true);
 assert.equal(checkAbilityDraft(s,{add:['Compendium.evil.x.Item.A']}).reason,'source');
 assert.equal(checkAbilityDraft(s,{add:[U+'A']},{existingUuids:new Set([U+'A'])}).reason,'duplicate');
 assert.equal(checkAbilityDraft(s,{remove:['nope']}).reason,'unknown');
 assert.equal(checkAbilityDraft(s,{}).reason,'empty');
 const o=abilityState(fam('a','m',[act('i1'),act('i2'),act('i3')]),2);
 assert.equal(checkAbilityDraft(o,{remove:['i3']}).ok,true);
 assert.equal(checkAbilityDraft(o,{add:[U+'A']}).reason,'too-many');
 assert.equal(checkAbilityDraft(o,{add:[U+'A'],remove:['i3']}).ok,true,'Tausch bleibt erlaubt');
});
test('FAM-6 Attribut und Quelle',()=>{
 assert.equal(checkMasterAbility('cha').ok,true);assert.equal(checkMasterAbility('').value,null);
 assert.equal(checkMasterAbility('foo').ok,false);
 assert.equal(allowedAbilityUuid(U+'x'),true);assert.equal(allowedAbilityUuid('Compendium.pf2e.feats-srd.Item.x'),false);
});
