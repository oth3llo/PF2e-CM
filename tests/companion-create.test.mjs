import test from 'node:test';import assert from 'node:assert/strict';
import {makeRequest,validateRequest,canAddRequest,processAll,execute,cleanName} from '../src/companion-create.mjs';
const master=(feats=['summoner-dedication'])=>({id:'M',type:'character',items:{contents:feats.map(slug=>({slug}))}});
const ctx=(o={})=>({master:master(),ownerIds:()=>['U'],allowedSource:()=>true,existing:[],senderId:'U',doneRecent:0,...o});
const req=(o={})=>({...makeRequest({masterId:'M',kind:'eidolon',trigger:'grant',sourceUuid:'Compendium.x.y',name:'Ei',choices:{primaryStrike:'1d6-fatal'}}),...o});
test('CC-1 gültige Anfrage',()=>assert.equal(validateRequest(req(),ctx()).ok,true));
test('CC-2 fremder Absender',()=>assert.equal(validateRequest(req(),ctx({senderId:'X'})).reason,'owner'));
test('CC-3 Voraussetzung am Bogen fehlt',()=>assert.equal(validateRequest(req(),ctx({master:master([])})).reason,'prerequisite'));
test('CC-4 Duplikat und zweiter Begleiter',()=>{
 assert.equal(validateRequest(req(),ctx({existing:[{kind:'eidolon',requestId:'zz'}]})).reason,'already-has');
 const r=req();assert.equal(validateRequest(r,ctx({existing:[{kind:'eidolon',requestId:r.id}]})).reason,'duplicate');});
test('CC-5 Zähmen: Grenze, kein Eidolon',()=>{
 const t=req({kind:'animal',trigger:'tame'});
 assert.equal(validateRequest(t,ctx({master:master(['animal-companion']),existing:Array(4).fill({kind:'animal',requestId:'a'})})).reason,'limit');
 assert.equal(validateRequest(req({trigger:'tame'}),ctx()).reason,'tame-eidolon');
 assert.equal(validateRequest(t,ctx()).reason,'prerequisite');
 assert.equal(validateRequest(t,ctx({master:master(['animal-companion'])})).ok,true);});
test('CC-10 gezähmtes Tier ohne gewährendes Talent wird abgelehnt (Spieler- und GM-Weg prüfen dasselbe)',()=>{
 const t=req({kind:'animal',trigger:'tame'});
 assert.equal(validateRequest(t,ctx({master:master([])})).reason,'prerequisite');
 assert.equal(validateRequest(t,ctx({master:master(['beastmaster-dedication'])})).ok,true);});
test('CC-6 Quelle, Rate, Verfall, Name',()=>{
 assert.equal(validateRequest(req(),ctx({allowedSource:()=>false})).reason,'source');
 assert.equal(validateRequest(req(),ctx({doneRecent:5})).reason,'rate');
 assert.equal(validateRequest(req({ts:0}),ctx(),40*24*3600*1000).reason,'expired');
 assert.equal(cleanName('<b>Rex</b>'),'bRex/b');});
test('CC-7 nur eine offene Anfrage',()=>{
 assert.equal(canAddRequest({a:{state:'open'}}),false);assert.equal(canAddRequest({a:{state:'done'}}),true);});
const mk=()=>{const st={actors:[],states:[]};return {st,deps:{findByRequest:id=>st.actors.find(a=>a.flags.x?.id===id)??null,
 createActor:async d=>{const a={id:'A'+st.actors.length,flags:{x:{id:d.flags['pf2e-mobile-player'].companion.requestId},'pf2e-mobile-player':d.flags['pf2e-mobile-player']}};st.actors.push(a);return a;},
 embed:async()=>{if(st.fail)throw new Error('boom');},setState:async(a,s)=>{a.flags['pf2e-mobile-player'].companion.state=s;st.states.push(s);}}};};
test('CC-8 execute: Abbruch lässt Actor, Wiederholung setzt fort statt neu anzulegen',async()=>{
 const {st,deps}=mk();const r=req();st.fail=true;
 const a=await execute(r,master(),'U',deps);assert.equal(a.ok,false);assert.equal(st.actors.length,1);
 st.fail=false;const b=await execute(r,master(),'U',deps);assert.equal(b.ok,true);assert.equal(st.actors.length,1);
 const c=await execute(r,master(),'U',deps);assert.equal(c.resumed,true);});
test('CC-9 processAll: lehnt ab, legt an, schreibt Status',async()=>{
 const {deps}=mk();const good=req(),bad=req({id:'req-bad',masterId:'Z'});
 const flags={U:{[good.id]:good,[bad.id]:bad}};
 const out=await processAll([{id:'U'}],{...deps,readFlag:u=>flags[u.id],writeFlag:async(u,v)=>{flags[u.id]=v;},
  context:()=>ctx()},Date.now());
 assert.deepEqual(out.map(o=>o.state).sort(),['done','rejected']);assert.equal(flags.U[good.id].state,'done');});

test('CC-11 Eidolon braucht Wahlen, gezähmte Tiere nicht',()=>{
 assert.equal(validateRequest(req({choices:{}}),ctx()).reason,'choices-missing');
 assert.equal(validateRequest(req({choices:undefined}),ctx()).reason,'choices-missing');
 assert.equal(validateRequest(req({kind:'animal',trigger:'tame',choices:{}}),ctx({master:master(['animal-companion'])})).ok,true);});
test('CC-12 prepare schlägt fehl: kein Actor entsteht; schlägt embed fehl, bleibt der Actor zum Fortsetzen',async()=>{
 const {st,deps}=mk();const r=req();
 const a=await execute(r,master(),'U',{...deps,prepare:async()=>{throw new Error('choices-invalid');}});
 assert.equal(a.ok,false);assert.equal(a.reason,'choices-invalid');assert.equal(st.actors.length,0);
 let got=null;const b=await execute(r,master(),'U',{...deps,prepare:async()=>({x:1}),embed:async(ac,u,p)=>{got=p;}});
 assert.equal(b.ok,true);assert.deepEqual(got,{x:1});assert.equal(st.actors.length,1);});

// Vertrauter anlegen (Paket Vertraute)
import {buildActorData} from '../src/companion-create.mjs';
import {masterFits} from '../src/companions.mjs';
const withFam=n=>({id:'M',type:'character',system:{attributes:{familiarAbilities:{value:n}}},items:{contents:[]}});
test('CC-13 Vertrauter: Voraussetzung ist familiarAbilities > 0, kein Zähmen, nur einer',()=>{
 const f=req({kind:'familiar',sourceUuid:'',choices:{}});
 assert.equal(masterFits('familiar',withFam(2)),true);assert.equal(masterFits('familiar',withFam(0)),false);assert.equal(masterFits('familiar',{id:'x',type:'character',items:{contents:[]}}),false);
 assert.equal(validateRequest(f,ctx({master:withFam(2),allowedSource:()=>true})).ok,true);
 assert.equal(validateRequest(f,ctx({master:withFam(0),allowedSource:()=>true})).reason,'prerequisite');
 assert.equal(validateRequest({...f,trigger:'tame'},ctx({master:withFam(2)})).reason,'tame-familiar');
 assert.equal(validateRequest(f,ctx({master:withFam(2),existing:[{kind:'familiar',requestId:null}]})).reason,'already-has');
});
test('CC-14 Vertrauter: Actor-Daten mit Typ familiar und Meister im Datenfeld',()=>{
 const f=req({kind:'familiar',sourceUuid:'',choices:{},name:''});
 const d=buildActorData(f,{id:'M'},'U',{classItemName:'Familiar'});
 assert.equal(d.type,'familiar');assert.equal(d.name,'Familiar');assert.deepEqual(d.system.master,{id:'M',ability:null});assert.equal(d.ownership.U,3);
 assert.equal(buildActorData(req(),{id:'M'},'U',{classItemName:'Eidolon'}).type,'character');
});
