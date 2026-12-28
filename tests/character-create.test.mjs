import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRequest,validateRequest,buildActorData,execute,processAll,canAddRequest,MAX_OWNED,MAX_PER_DAY} from '../src/character-create.mjs';

const req=(o={})=>({...makeRequest({name:'Anna'},1000,()=>0.5),...o});
test('NEW-01 request carries only a cleaned name, no actor data',()=>{const r=makeRequest({name:'  <b>Ola</b>\n'},5);assert.equal(r.name,'bOla/b');assert.deepEqual(Object.keys(r).sort(),['id','name','state','ts']);});
test('NEW-02 validation: name, limit, rate, duplicate, expiry',()=>{
 assert.deepEqual(validateRequest(req(),{ownedCount:0},2000),{ok:true});
 assert.equal(validateRequest(req({name:''}),{},2000).reason,'name');
 assert.equal(validateRequest(req(),{ownedCount:MAX_OWNED},2000).reason,'limit');
 assert.equal(validateRequest(req(),{doneRecent:MAX_PER_DAY},2000).reason,'rate');
 assert.equal(validateRequest(req(),{existing:[req().id]},2000).reason,'duplicate');
 assert.equal(validateRequest(req(),{},1000+31*24*3600*1000).reason,'expired');
 assert.equal(validateRequest(null,{}).reason,'format');});
test('NEW-03 only one open request at a time',()=>{assert.equal(canAddRequest({a:{state:'open'}}),false);assert.equal(canAddRequest({a:{state:'done'}}),true);});
test('NEW-04 actor data: owner only, no other player access, marker for resume',()=>{
 const d=buildActorData(req(),'u1');assert.equal(d.type,'character');assert.deepEqual(d.ownership,{default:0,u1:3});assert.equal(d.flags['pf2e-mobile-player'].created.requestId,req().id);});
test('NEW-05 execute reuses an actor with the same request id',async()=>{
 let made=0;const existing={id:'x'};
 assert.equal((await execute(req(),'u1',{findByRequest:()=>existing,createActor:async()=>{made++;}})).actor,existing);assert.equal(made,0);
 const r=await execute(req(),'u1',{findByRequest:()=>null,createActor:async d=>{made++;return {id:'n',d};}});assert.equal(made,1);assert.equal(r.actor.id,'n');});
test('NEW-06 processAll: rejected and failed requests are recorded, others still run',async()=>{
 const flags={u:{a:req({id:'a',name:''}),b:req({id:'b'}),c:req({id:'c'})}};const writes=[];
 const deps={readFlag:u=>flags[u.id],writeFlag:async(u,v)=>{flags[u.id]=v;writes.push(v);},context:()=>({}),findByRequest:()=>null,createActor:async d=>{if(d.flags['pf2e-mobile-player'].created.requestId==='b')throw Error('boom');return {id:'ok'};}};
 const out=await processAll([{id:'u'}],deps,2000);
 assert.deepEqual(out.map(o=>o.state),['rejected','failed','done']);assert.equal(flags.u.c.actorId,'ok');});
