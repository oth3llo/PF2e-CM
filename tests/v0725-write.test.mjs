import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planBuildWrites,updateOf,undoUpdate,applyBuild,undoLast,ledgerOf} from '../src/build-write.mjs';
import {replayAbilityChoices} from '../src/historical-state.mjs';
import {ID} from '../src/adapter.mjs';
const keys=['str','dex','con','int','wis','cha'];
const SK=['athletics','stealth','acrobatics','arcana','society','nature'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const clone=o=>JSON.parse(JSON.stringify(o));
function setPath(o,path,v){const ks=path.split('.');let c=o;for(const k of ks.slice(0,-1))c=c[k]??={};c[ks.at(-1)]=v;}
function actor(level=4,{boosts5=['str','dex','con','wis']}={}){
 const src={name:'T',system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:boosts5},flaws:{ancestry:[]}}},abilities:{},skills:Object.fromEntries(SK.map(k=>[k,{rank:k==='athletics'?2:0}])),attributes:{hp:{value:30,max:30}}},flags:{}};
 const a={id:'a',type:'character',isOwner:true,level,name:'T',_source:src,updates:[],
  system:{details:{level:{value:level}},build:src.system.build,abilities:{}},
  class:{slug:'fighter',system:{slug:'fighter',classFeatLevels:{value:[1,2,4]},skillIncreaseLevels:{value:[3,5,7]},trainedSkills:{value:['athletics'],additional:3},items:{}}},
  skills:Object.fromEntries(SK.map(k=>[k,{rank:src.system.skills[k].rank}])),items:{contents:[]},
  toObject(){return clone(src);},getFlag(m,k){return src.flags?.[m]?.[k];},
  async update(u){if(a.fail==='before')throw Error('veto');for(const [p,v] of Object.entries(u)){setPath(src,p,clone(v));const m=p.match(/^system\.skills\.(\w+)\.rank$/);if(m)a.skills[m[1]].rank=v;}a.updates.push(u);if(a.fail==='after')setPath(src,'system.skills.athletics.rank',0);}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));
 return a;}
function env(plan,{enabled=true}={}){const flags={};const user={id:'u',getFlag:(m,k)=>k==='advancement-a'||k.startsWith('advancement')?plan:flags[k],setFlag:async(m,k,v)=>{flags[k]=v;}};
 globalThis.game={user,users:{contents:[]},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}},settings:{get:(m,k)=>k==='setupDone'?true:k==='writeBuild'?enabled:undefined}};return user;}
const full=(over={})=>{const p=empty();p.creation.skills=['stealth','acrobatics','arcana'];p.skills[3]=['athletics'];return {...p,...over};};
test('0.7.26-W1 open ranks are raised to the plan, equal ranks are not written, nothing is lowered',()=>{
 const a=actor(4);env(full());
 const {writes,blocked}=planBuildWrites(a,full());
 assert.deepEqual(writes.map(w=>[w.skill,w.before,w.after]).sort(),[['acrobatics',0,1],['arcana',0,1],['stealth',0,1]]);
 assert.equal(writes.some(w=>w.skill==='athletics'),false);assert.deepEqual(blocked,[]);
 const b=actor(4);b.skills.stealth.rank=3;b._source.system.skills.stealth.rank=3;
 const r=planBuildWrites(b,full());assert.equal(r.writes.some(w=>w.skill==='stealth'),false);assert.ok(r.blocked.some(x=>x.skill==='stealth'&&x.reason==='deviation'));
});
test('0.7.26-W2 an incomplete plan or an open draft blocks rank writes',()=>{
 const a=actor(4);const none=empty();none.skills[3]=['athletics'];
 const r=planBuildWrites(a,none);assert.deepEqual(r.writes,[]);assert.ok(r.blocked.some(x=>x.kind==='rank'&&x.reason==='incomplete'));
 const d=full();d.retraining={x:{a:1}};const r2=planBuildWrites(a,d);assert.deepEqual(r2.writes,[]);assert.ok(r2.blocked.some(x=>x.reason==='draft'));
});
test('0.7.26-W3 free boosts: open pot is written, Int, manual and swaps are blocked',()=>{
 const a=actor(5,{boosts5:['str','dex']});const p=full({boosts:{5:['str','dex','con','wis']}});p.skills[3]=['athletics'];
 const r=planBuildWrites(a,p);const w=r.writes.find(x=>x.kind==='boost');assert.ok(w);assert.equal(w.path,'system.build.attributes.boosts.5');assert.deepEqual(w.after,['str','dex','con','wis']);
 const pi=full({boosts:{5:['str','dex','con','int']}});assert.ok(planBuildWrites(a,pi).blocked.some(x=>x.kind==='boost'&&x.reason==='int'));
 const pw=full({boosts:{5:['str','dex','con','wis']}});const full5=actor(5);full5._source.system.build.attributes.boosts[5]=['str','dex','con','cha'];
 assert.ok(planBuildWrites(full5,pw).blocked.some(x=>x.kind==='boost'&&x.reason==='swap'));
 const m=actor(5,{boosts5:['str','dex']});m._source.system.abilities={str:{value:18}};assert.ok(planBuildWrites(m,p).blocked.some(x=>x.kind==='boost'&&x.reason==='manual'));
});
test('0.7.26-W4 apply writes only the planned paths plus the ledger in one update, keeps the backup, and undo restores',async()=>{
 const a=actor(4);const user=env(full());
 const entry=await applyBuild(a,{user,now:1000});
 assert.equal(a.updates.length,1);const keysW=Object.keys(a.updates[0]).sort();
 assert.deepEqual(keysW,['flags.pf2e-mobile-player.ledger','system.skills.acrobatics.rank','system.skills.arcana.rank','system.skills.stealth.rank']);
 assert.equal(ledgerOf(a).length,1);assert.equal(a.skills.stealth.rank,1);
 assert.ok(Object.keys(user).length&&entry.changes.length===3);
 await undoLast(a,{user,now:2000});
 assert.equal(a.skills.stealth.rank,0);assert.equal(ledgerOf(a).length,0);
});
test('0.7.26-W5 switched off, nothing to write and vetoed updates write nothing',async()=>{
 const a=actor(4);const user=env(full(),{enabled:false});
 await assert.rejects(applyBuild(a,{user}),/switched off/);
 env(full());a.fail='before';await assert.rejects(applyBuild(a,{user}),/Nothing was written/);assert.equal(a.skills.stealth.rank,0);
 const done=actor(4);for(const k of ['stealth','acrobatics','arcana']){done.skills[k].rank=1;done._source.system.skills[k].rank=1;}
 env(full());await assert.rejects(applyBuild(done,{user}),/Nothing to write/);
});
test('0.7.26-W6 a second tap while writing is refused',async()=>{
 const a=actor(4);const user=env(full());const p1=applyBuild(a,{user,now:1});await assert.rejects(applyBuild(a,{user,now:2}));await p1;assert.equal(a.updates.length,1);
});
test('0.7.26-W7 undo is refused when the sheet changed since the entry',async()=>{
 const a=actor(4);const user=env(full());await applyBuild(a,{user,now:1});
 a._source.system.skills.stealth.rank=2;a.skills.stealth.rank=2;
 await assert.rejects(undoLast(a,{user}),/changed since/);assert.equal(a.skills.stealth.rank,2);assert.equal(ledgerOf(a).length,1);
});
test('0.7.26-W8 planning does not touch the actor',()=>{
 const a=actor(4);env(full());const before=JSON.stringify(a._source);planBuildWrites(a,full());assert.equal(JSON.stringify(a._source),before);assert.equal(a.updates.length,0);
 assert.deepEqual(updateOf([{path:'x',after:1}]),{x:1});assert.equal(undoUpdate({changes:[{path:'system.skills.stealth.rank',before:0,after:1}]},a),null);
});
const intPlan=(over={})=>{const p=empty();p.creation.skills=['stealth','acrobatics','arcana'];p.skills[3]=['athletics'];p.skills[5]=['acrobatics'];p.boosts[5]=['str','dex','con','int'];p.intSkills={5:['nature']};return {...p,...over};};
test('0.7.27-W-INT-1 an Int boost in a pot with free slots is written together with the free skill it brings',()=>{
 const a=actor(5,{boosts5:['str','dex','con']});env(intPlan());
 const {writes,blocked}=planBuildWrites(a,intPlan(),{live:5});
 assert.ok(writes.some(w=>w.kind==='boost'&&w.level===5&&w.after.includes('int')),JSON.stringify(blocked));
 assert.equal(writes.find(w=>w.skill==='nature')?.after,1);
});
test('0.7.27-W-INT-2 an Int boost that replaces a chosen one is blocked and the ranks that rest on it are not written either',()=>{
 const a=actor(5,{boosts5:['str','dex','con','wis']});env(intPlan());
 const {writes,blocked}=planBuildWrites(a,intPlan(),{live:5});
 assert.ok(blocked.some(x=>x.kind==='boost'&&x.reason==='swap'));assert.equal(writes.some(w=>w.kind==='rank'),false);assert.ok(blocked.some(x=>x.kind==='rank'&&x.reason==='int'));
});
test('0.7.27-W-INT-3 a Lore pick is never written: it holds back the Int boost, a missing pick does too',()=>{
 const a=actor(5,{boosts5:['str','dex','con']});a.skills['warfare-lore']={rank:0};env(intPlan());
 const lore=intPlan({intSkills:{5:['warfare-lore']}});
 const r=planBuildWrites(a,lore,{live:5});assert.ok(r.blocked.some(x=>x.kind==='boost'&&x.reason==='int'));assert.equal(r.writes.some(w=>w.kind==='rank'),false);
 const none=intPlan({intSkills:{}});const r2=planBuildWrites(a,none,{live:5});assert.ok(r2.blocked.some(x=>x.kind==='boost'&&x.reason==='int'));
});
