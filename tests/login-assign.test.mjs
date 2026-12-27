import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseActor,loginState,informDue,informGm,informContent,INFORM_FLAG} from '../src/login-assign.mjs';

test('LOGIN-01 owned character is taken automatically (single)',()=>{assert.equal(chooseActor({ids:['a']}),'a');});
test('LOGIN-02 current choice wins over stored and user character',()=>{assert.equal(chooseActor({ids:['a','b','c'],current:'c',stored:'b',userCharacter:'a'}),'c');});
test('LOGIN-03 stored choice wins over user character, then user character, then first',()=>{
 assert.equal(chooseActor({ids:['a','b','c'],stored:'b',userCharacter:'c'}),'b');
 assert.equal(chooseActor({ids:['a','b','c'],userCharacter:'c'}),'c');
 assert.equal(chooseActor({ids:['a','b','c']}),'a');});
test('LOGIN-04 stored id that is no longer owned is ignored',()=>{assert.equal(chooseActor({ids:['a','b'],current:'x',stored:'y',userCharacter:'z'}),'a');});
test('LOGIN-05 no characters gives null',()=>{assert.equal(chooseActor({ids:[]}),null);assert.equal(chooseActor(),null);});
test('LOGIN-06 state: player without character is asked, GM is not',()=>{
 assert.equal(loginState({ids:['a']}),'has');assert.equal(loginState({ids:[],isGM:false}),'none');assert.equal(loginState({ids:[],isGM:true}),'gm');});
test('LOGIN-07 inform cooldown',()=>{assert.equal(informDue(undefined,1000),true);assert.equal(informDue(1000,2000),false);assert.equal(informDue(1000,1000+3600000),true);});
test('LOGIN-08 content escapes the user name',()=>{assert.ok(informContent('<b>x</b>','y').includes('&lt;b&gt;'));assert.ok(!informContent('<b>x</b>','y').includes('<b>'));});
function fakeUser(flag){const f={};if(flag!==undefined)f[INFORM_FLAG]=flag;return {name:'Anna',getFlag:(m,k)=>f[k],setFlag:async(m,k,v)=>{f[k]=v;},f};}
test('LOGIN-09 informGm whispers all GMs and stores the time',async()=>{
 const sent=[],u=fakeUser();
 const r=await informGm({user:u,users:[{id:'g1',isGM:true},{id:'p1',isGM:false},{id:'g2',isGM:true}],create:async m=>sent.push(m),text:'hat keinen Charakter',now:5000});
 assert.deepEqual(r,{ok:true});assert.deepEqual(sent[0].whisper,['g1','g2']);assert.equal(u.f[INFORM_FLAG],5000);});
test('LOGIN-10 informGm refuses within the cooldown and without GM',async()=>{
 const sent=[];
 assert.deepEqual(await informGm({user:fakeUser(4000),users:[{id:'g',isGM:true}],create:async m=>sent.push(m),text:'x',now:5000}),{ok:false,reason:'recent'});
 assert.deepEqual(await informGm({user:fakeUser(),users:[{id:'p',isGM:false}],create:async m=>sent.push(m),text:'x',now:5000}),{ok:false,reason:'no-gm'});
 assert.equal(sent.length,0);});
