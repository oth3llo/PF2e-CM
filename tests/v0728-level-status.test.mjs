import {test} from 'node:test';
import assert from 'node:assert/strict';
import {levelStatus,timelineStatus} from '../src/level-status.mjs';
import {replayAbilityChoices} from '../src/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const SK=['athletics','stealth','acrobatics','arcana'];
function actor(level,{slots={class:[],skill:[],general:[],ancestry:[]},inc=[],hp=10}={}){
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:['str','dex','con','wis']},flaws:{ancestry:[]}}},abilities:{}},
  class:{slug:'fighter',system:{slug:'fighter',hp,classFeatLevels:{value:slots.class},skillFeatLevels:{value:slots.skill},generalFeatLevels:{value:slots.general},ancestryFeatLevels:{value:slots.ancestry},skillIncreaseLevels:{value:inc},trainedSkills:{value:['athletics'],additional:3},items:{}}},
  skills:Object.fromEntries(SK.map(k=>[k,{rank:k==='athletics'?2:0}])),items:{contents:[]},itemTypes:{feat:[]}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;}
function env(plan,entries=[]){const store={['advancement-a']:plan,['plan-a']:entries};globalThis.game={user:{getFlag:(m,k)=>store[k]},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};return game.user;}
const target={mode:'group',groupLevel:9};
const deps=(rows=[],doc=null,features=[])=>({inspect:async()=>rows,resolveDoc:async()=>doc,pendingFeatures:async()=>features});
const entry=(slot,level,extra={})=>({slot,level,kind:'class',pack:'p',id:'x1',identity:'x',classKey:'fighter',name:'X',...extra});
const st=(a,level,plan=empty(),entries=[],extra={})=>{env(plan,entries);return levelStatus(a,level,{plan,entries,variants:{gab:false},...extra});};
test('0.7.28-LS-1 level without slots or choices has nothing to plan',()=>{assert.equal(st(actor(3),4).status,'none');});
test('0.7.28-LS-2 empty feat slot is open, filled slot is done',()=>{
 const a=actor(3,{slots:{class:[4],skill:[],general:[],ancestry:[]}});
 const o=st(a,4);assert.equal(o.status,'open');assert.deepEqual(o.open,['feat-open']);assert.equal(o.started,false);
 const d=st(a,4,empty(),[entry('4:class:0',4)]);assert.equal(d.status,'done');assert.equal(d.started,true);
});
test('0.7.28-LS-3 free boosts: open when missing, done when complete, invalid when duplicated',()=>{
 const a=actor(4);
 assert.equal(st(a,5).status,'open');
 const p=empty();p.boosts[5]=['str','dex','con','wis'];assert.equal(st(a,5,p).status,'done');
 const q=empty();q.boosts[5]=['str','str'];assert.equal(st(a,5,q).status,'invalid');
});
test('0.7.28-LS-4 skill increase open until chosen',()=>{
 const a=actor(2,{inc:[3]});
 assert.equal(st(a,3).status,'open');
 const p=empty();p.skills[3]=['stealth'];assert.equal(st(a,3,p).status,'done');
});
test('0.7.28-LS-5 stored feat of another class or without slot is invalid, and beats open',()=>{
 const a=actor(3,{slots:{class:[4,4],skill:[],general:[],ancestry:[]}});
 const r=st(a,4,empty(),[entry('4:class:0',4,{classKey:'wizard'})]);assert.equal(r.status,'invalid');assert.ok(r.open.includes('feat-open'));
 assert.equal(st(a,4,empty(),[entry('4:class:9',4)]).status,'invalid');
});
test('0.7.28-LS-6 unmet prerequisites handed in from the async check make the level invalid',()=>{
 const a=actor(3,{slots:{class:[4],skill:[],general:[],ancestry:[]}});
 const r=st(a,4,empty(),[entry('4:class:0',4)],{blockedFeatSlots:new Set(['4:class:0'])});assert.equal(r.status,'invalid');
});
test('0.7.28-LS-7 open skill choice of a planned feat keeps the level open',()=>{
 const a=actor(3,{slots:{class:[4],skill:[],general:[],ancestry:[]}});
 const r=st(a,4,empty(),[entry('4:class:0',4,{skillSpecs:[{flag:'skill'}],choices:{}})]);assert.equal(r.status,'open');assert.deepEqual(r.open,['feat-skill-open']);
});
test('0.7.28-LS-8 reached levels are not marked',()=>{const a=actor(4,{slots:{class:[2],skill:[],general:[],ancestry:[]}});assert.equal(st(a,2).status,'none');assert.equal(st(a,4).status,'none');});
test('0.7.28-LS-9 untouched open levels beyond the target stay unmarked, up to the target they are open',()=>{
 const a=actor(3,{slots:{class:[4,6,8],skill:[],general:[],ancestry:[]}});env(empty());
 const t=timelineStatus(a,{target:6,plan:empty(),entries:[],variants:{gab:false}});
 assert.equal(t[4].status,'open');assert.equal(t[6].status,'open');assert.equal(t[8].status,'none');
 const p=timelineStatus(a,{target:3,plan:empty(),entries:[entry('8:class:0',8,{})],variants:{gab:false}});
 assert.equal(p[8].status,'done'); // begonnene Stufe jenseits des Ziels bleibt markiert
 assert.equal(p[6].status,'none');
});
