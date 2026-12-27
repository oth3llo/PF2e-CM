import {test} from 'node:test';
import assert from 'node:assert/strict';
import {companionKind,isCompanion,resolveMaster,pairCompanions,masterFits} from '../src/companions.mjs';
const mk=(id,type,cls,traits=[],items=[])=>({id,type,class:cls?{slug:cls}:null,system:{traits:{value:traits}},items:{contents:items.map(slug=>({slug}))}});
const eid=mk('e','character','eidolon',['beast','eidolon']);
const bear=mk('b','character','animal-companion',['animal','minion']);
const construct=mk('c','character',null,['construct','minion']);
const summoner=mk('s','character','summoner');
const druid=mk('d','character','druid',[],['animal-companion']);
const druidNoPet=mk('dn','character','druid');
const fighter=mk('f','character','fighter');
const beastmaster=mk('bm','character','fighter',[],['beastmaster-dedication']);
const summonerDedi=mk('sd','character','fighter',[],['summoner-dedication']);
test('V078-1 kind from class slug first, then traits; non characters never',()=>{
 assert.equal(companionKind(eid),'eidolon');assert.equal(companionKind(bear),'animal');assert.equal(companionKind(construct),'minion');
 assert.equal(companionKind(mk('x','character',null,['eidolon'])),'eidolon');
 assert.equal(companionKind(mk('y','character',null,['animal','minion'])),'animal');
 assert.equal(companionKind(summoner),null);assert.equal(companionKind(mk('z','familiar','eidolon')),null);assert.equal(isCompanion(fighter),false);
});
test('V078-2 rules: eidolon fits summoner class or dedication, animal companion fits only with a granting feat',()=>{
 assert.equal(masterFits('eidolon',summoner),true);assert.equal(masterFits('eidolon',summonerDedi),true);assert.equal(masterFits('eidolon',fighter),false);
 assert.equal(masterFits('animal',druid),true);assert.equal(masterFits('animal',druidNoPet),false);assert.equal(masterFits('animal',beastmaster),true);assert.equal(masterFits('animal',summoner),false);
 assert.equal(masterFits('minion',mk('i','character','inventor',[],['prototype-companion'])),true);assert.equal(masterFits('minion',fighter),false);
});
test('V078-3 a companion that only one character qualifies for is set automatically',()=>{
 const r=pairCompanions([summoner,druid,fighter,eid,bear]);
 assert.deepEqual(r.byMaster.get('s').map(x=>x.actor.id),['e']);assert.deepEqual(r.byMaster.get('d').map(x=>x.actor.id),['b']);
 assert.equal(r.choose.length+r.orphans.length,0);assert.deepEqual(r.byMaster.get('s').map(x=>x.source),['only']);
});
test('V078-4 no qualifying character: the companion is an orphan, never forced onto a fighter',()=>{
 const r=pairCompanions([fighter,eid]);assert.equal(r.orphans.length,1);assert.equal(r.byMaster.get('f').length,0);
});
test('V078-5 two qualifying characters need a choice, the choice decides',()=>{
 const s2=mk('s2','character','summoner');
 const r0=pairCompanions([summoner,s2,eid]);assert.equal(r0.choose.length,1);assert.deepEqual(r0.choose[0].candidates.map(m=>m.id).sort(),['s','s2']);
 const r=pairCompanions([summoner,s2,eid],{links:{e:'s2'}});assert.deepEqual(r.byMaster.get('s2').map(x=>x.source),['manual']);assert.equal(r.choose.length,0);
});
test('V078-6 ownership narrows masters: only characters sharing a non-GM owner count',()=>{
 const s2=mk('s2','character','summoner');const own={s:['u1'],s2:['u2'],e:['u2']};
 const r=resolveMaster(eid,[summoner,s2],{owners:a=>own[a.id]??[]});assert.equal(r.master.id,'s2');assert.equal(r.source,'only');
});
test('V078-7 a link to a character that does not qualify or share ownership is ignored',()=>{
 const own={s:['u1'],e:['u2']};
 assert.equal(resolveMaster(eid,[summoner,fighter],{owners:a=>own[a.id]??[],links:{e:'s'}}).master,null);
 assert.equal(resolveMaster(eid,[summoner,fighter],{links:{e:'f'}}).master.id,'s');
});
test('V078-8 one character with two companion kinds gets both',()=>{
 const both=mk('x','character','summoner',[],['animal-companion']);
 const r=pairCompanions([both,eid,bear]);assert.deepEqual(r.byMaster.get('x').map(c=>c.actor.id).sort(),['b','e']);
});
test('V078-9 companions are never masters',()=>{assert.equal(masterFits('animal',eid),false);assert.deepEqual(pairCompanions([eid,bear]).masters,[]);assert.equal(pairCompanions([eid,bear]).orphans.length,2);});
test('V080-1 companion made in the module is paired to its master even without a granting feat',()=>{
 const jens={...mk('j','character','animal-companion',['animal','minion']),flags:{'pf2e-mobile-player':{companion:{masterId:'f',kind:'animal',state:'ready'}}}};
 const r=resolveMaster(jens,[fighter,druid],{});assert.equal(r.master.id,'f');assert.equal(r.source,'created');
 const pr=pairCompanions([fighter,druid,jens],{});assert.equal(pr.byMaster.get('f').length,1);assert.equal(pr.orphans.length,0);
 const gone={...jens,flags:{'pf2e-mobile-player':{companion:{masterId:'missing'}}}};assert.equal(resolveMaster(gone,[fighter],{}).master,null);
});
