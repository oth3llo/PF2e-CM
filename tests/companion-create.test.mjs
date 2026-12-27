import test from 'node:test';import assert from 'node:assert/strict';
import {makeRequest,validateRequest,canAddRequest,processAll,execute,cleanName} from '../src/companion-create.mjs';
const master=(feats=['summoner-dedication'])=>({id:'M',type:'character',items:{contents:feats.map(slug=>({slug}))}});
const ctx=(o={})=>({master:master(),ownerIds:()=>['U'],allowedSource:()=>true,existing:[],senderId:'U',doneRecent:0,allowEidolon:true,...o});
const req=(o={})=>({...makeRequest({masterId:'M',kind:'eidolon',trigger:'grant',sourceUuid:'Compendium.x.y',name:'Ei'}),...o});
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

test('CC-11 Eidolon anlegen ist gesperrt, solange die ChoiceSets nicht vorbelegt werden',()=>{
 assert.equal(validateRequest(req(),ctx({allowEidolon:false})).reason,'eidolon-unavailable');
 assert.equal(validateRequest(req(),{...ctx(),allowEidolon:undefined}).reason,'eidolon-unavailable');
 assert.equal(validateRequest(req({kind:'animal',trigger:'tame'}),ctx({allowEidolon:false,master:master(['animal-companion'])})).ok,true);});
