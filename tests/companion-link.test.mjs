import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveMaster,pairCompanions,linkedMasterId} from '../src/companions.mjs';
const ID='pf2e-mobile-player';
const feat=slug=>({type:'feat',slug});
const master=(id,slugs=[])=>({id,type:'character',class:{slug:'wizard'},items:{contents:slugs.map(feat)}});
const eid=(id,flags={})=>({id,type:'character',class:{slug:'eidolon'},system:{traits:{value:['eidolon']}},items:{contents:[]},flags});
const link=masterId=>({[ID]:{companionLink:{masterId}}});

test('CLINK-1 Link am Begleiter entscheidet zwischen mehreren passenden Meistern, Quelle manual',()=>{
 const a=master('a',['summoner-dedication']),b=master('b',['summoner-dedication']);
 assert.equal(resolveMaster(eid('e'),[a,b]).source,'choose');
 const r=resolveMaster(eid('e',link('b')),[a,b]);
 assert.equal(r.master.id,'b');assert.equal(r.source,'manual');
});
test('CLINK-2 Link auf einen Meister, der nicht mehr passt oder fehlt, wird ignoriert',()=>{
 const a=master('a',['summoner-dedication']),b=master('b');
 assert.equal(resolveMaster(eid('e',link('b')),[a,b]).master.id,'a');
 assert.equal(resolveMaster(eid('e',link('weg')),[a,b]).source,'only');
});
test('CLINK-3 Link zählt nicht als im Modul angelegt (kein Eintrag companion.masterId)',()=>{
 const a=master('a',['summoner-dedication']);const e=eid('e',link('a'));
 assert.equal(e.flags[ID].companion,undefined);assert.equal(linkedMasterId(e),'a');
 assert.equal(resolveMaster(e,[a]).source,'manual');
});
test('CLINK-4 User-Flag bleibt Rückfall, Link am Actor hat Vorrang',()=>{
 const a=master('a',['summoner-dedication']),b=master('b',['summoner-dedication']);
 assert.equal(resolveMaster(eid('e'),[a,b],{links:{e:'a'}}).master.id,'a');
 assert.equal(resolveMaster(eid('e',link('b')),[a,b],{links:{e:'a'}}).master.id,'b');
 const p=pairCompanions([a,b,eid('e',link('b'))]);assert.equal(p.byMaster.get('b').length,1);assert.equal(p.choose.length,0);
});

import {isCompanionTemplate,masterFits} from '../src/companions.mjs';
test('CLINK-3 Begleiter-Vorlagen aus dem Companion-Paket werden im Bau-Picker nicht angeboten',()=>{
 assert.equal(isCompanionTemplate({name:'Ankylosaurus'},{collection:'pf2e-animal-companions.AC-Ancestries-and-Class'}),true);
 assert.equal(isCompanionTemplate({name:'Air Elemental'},{collection:'pf2e-animal-companions.AC-Eidolons'}),true);
 assert.equal(isCompanionTemplate({name:'X',system:{traits:{value:['eidolon']}}},{collection:'other.pack'}),true);
 assert.equal(isCompanionTemplate({name:'Elf',system:{traits:{value:['elf','humanoid']}}},{collection:'pf2e.ancestries'}),false);
});
test('CLINK-4 Begleiter-Regel: Magier nur mit gewährendem Talent, Kommandanten-Begleiter und Tiertrainer zählen',()=>{
 const w=slugs=>({id:'w',type:'character',class:{slug:'wizard'},items:{contents:slugs.map(feat)}});
 assert.equal(masterFits('animal',w([])),false);
 assert.equal(masterFits('animal',w(['commanders-companion'])),true);
 assert.equal(masterFits('animal',w(['animal-trainer-dedication'])),true);
 assert.equal(masterFits('animal',w(['arcane-bond'])),false);
});
