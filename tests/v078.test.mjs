import {test} from 'node:test';
import assert from 'node:assert/strict';
import {companionKind,isCompanion,resolveMaster,pairCompanions,masterFits} from '../src-v078/companions.mjs';
const mk=(id,type,cls,traits=[],items=[])=>({id,type,class:cls?{slug:cls}:null,system:{traits:{value:traits}},items:{contents:items.map(slug=>({slug}))}});
const eid=mk('e','character','eidolon',['beast','eidolon']);
const bear=mk('b','character','animal-companion',['animal','minion']);
const construct=mk('c','character',null,['construct','minion']);
const summoner=mk('s','character','summoner');
const druid=mk('d','character','druid');
const fighter=mk('f','character','fighter');
test('V078-1 kind from class slug first, then traits; non characters never',()=>{
 assert.equal(companionKind(eid),'eidolon');assert.equal(companionKind(bear),'animal');assert.equal(companionKind(construct),'minion');
 assert.equal(companionKind(mk('x','character',null,['eidolon'])),'eidolon');
 assert.equal(companionKind(mk('y','character',null,['animal','minion'])),'animal');
 assert.equal(companionKind(summoner),null);assert.equal(companionKind(mk('z','familiar','eidolon')),null);assert.equal(isCompanion(fighter),false);
});
test('V078-2 unique class match pairs eidolon with the summoner and animal with druid',()=>{
 const r=pairCompanions([summoner,druid,fighter,eid,bear]);
 assert.deepEqual(r.byMaster.get('s').map(x=>x.actor.id),['e']);assert.deepEqual(r.byMaster.get('d').map(x=>x.actor.id),['b']);assert.equal(r.loose.length,0);
});
test('V078-3 a single master takes any companion when no class fits',()=>{
 const r=pairCompanions([fighter,eid]);assert.deepEqual(r.byMaster.get('f').map(x=>x.source),['only']);
});
test('V078-4 several masters and no class match stay unassigned with candidates',()=>{
 const r=pairCompanions([fighter,druid,eid]);assert.equal(r.loose.length,1);assert.deepEqual(r.loose[0].candidates.map(m=>m.id).sort(),['d','f']);
});
test('V078-5 two summoners are ambiguous, a manual link decides',()=>{
 const s2=mk('s2','character','summoner');
 assert.equal(pairCompanions([summoner,s2,eid]).loose.length,1);
 const r=pairCompanions([summoner,s2,eid],{links:{e:'s2'}});assert.deepEqual(r.byMaster.get('s2').map(x=>x.source),['manual']);assert.equal(r.loose.length,0);
});
test('V078-6 ownership narrows masters: only masters sharing a non-GM owner count',()=>{
 const own={s:['u1'],s2:['u2'],e:['u2']};
 const r=resolveMaster(eid,[summoner,mk('s2','character','summoner')],{owners:a=>own[a.id]??[]});
 assert.equal(r.master.id,'s2');assert.equal(r.source,'class');
});
test('V078-7 a link to a master the companion does not share is ignored',()=>{
 const own={s:['u1'],e:['u2']};
 const r=resolveMaster(eid,[summoner,fighter],{owners:a=>own[a.id]??[],links:{e:'s'}});assert.notEqual(r.source,'manual');
});
test('V078-8 animal companion archetype feat counts for a master',()=>{
 const arch=mk('a','character','fighter',[],['animal-companion-ranger']);
 assert.equal(masterFits('animal',arch),true);assert.equal(masterFits('animal',fighter),false);assert.equal(masterFits('eidolon',summoner),true);assert.equal(masterFits('minion',summoner),null);
});
test('V078-9 companions are never masters',()=>{assert.equal(masterFits('animal',eid),false);assert.deepEqual(pairCompanions([eid,bear]).masters,[]);assert.equal(pairCompanions([eid,bear]).loose.length,2);});
