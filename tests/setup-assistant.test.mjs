import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findSources,copiesBySource,planCopies,canFinish,buildCopyData,verifyCopy,runCopies,setupComplete,assertSetup,FOLDER_NAME} from '../src/setup-backup.mjs';
import {isBackupCopy,owned,characters} from '../src/adapter.mjs';
import {guardedWrite} from '../src/backup.mjs';
import {levelUpEnabled} from '../src/levelup.mjs';
import {xpEnabled} from '../src/xp.mjs';
import {levelCharacters} from '../src/target-level.mjs';

const ID='pf2e-mobile-player';
const users=[{id:'gm',name:'GM',isGM:true},{id:'p1',name:'Anna',isGM:false,character:{id:'c3'}},{id:'p2',name:'Ben',isGM:false}];
const mk=(id,type,extra={})=>({id,name:extra.name??id,type,isOwner:true,ownership:{default:0,...(extra.ownership??{})},flags:extra.flags??{},system:extra.system??{details:{level:{value:3}}},items:extra.items??[],
  toObject(){return JSON.parse(JSON.stringify({_id:id,_stats:{x:1},name:this.name,type,ownership:this.ownership,flags:this.flags,system:this.system,items:this.items,folder:null}));}});
const items=[{_id:'i1',type:'feat',name:'Toughness',system:{slug:'toughness'}},{_id:'i2',type:'weapon',name:'Sword',system:{slug:'sword'}}];

test('SETUP-01 sources: player-owned characters, familiar and companion of one, not GM-only or unassigned actors',()=>{
  const actors=[mk('c1','character',{ownership:{p1:3}}),mk('c2','character',{ownership:{gm:3}}),mk('c3','character'),mk('c4','character'),
    mk('f1','familiar',{system:{master:{id:'c1'}}}),mk('e1','character',{flags:{[ID]:{companion:{masterId:'c1'}}}}),mk('n1','npc',{ownership:{p2:3}})];
  const s=findSources(actors,users);
  assert.deepEqual(s.map(x=>x.id).sort(),['c1','c3','e1','f1','n1']);
  assert.equal(s.find(x=>x.id==='c1').role,'main');assert.equal(s.find(x=>x.id==='f1').role,'companion');
  assert.ok(s.findIndex(x=>x.id==='c1')<s.findIndex(x=>x.id==='f1'),'masters first');
});
test('SETUP-02 backup copies are never sources and never characters',()=>{
  const copy=mk('k1','character',{ownership:{p1:3},flags:{[ID]:{backupCopy:{sourceId:'c1'}}}});
  assert.equal(isBackupCopy(copy),true);assert.equal(owned(copy),false);
  assert.deepEqual(findSources([copy],users),[]);
  globalThis.game={actors:{contents:[copy,mk('c1','character')]}};
  assert.deepEqual(characters().map(a=>a.id),['c1']);
  delete globalThis.game;
});
test('SETUP-03 a copy imported over its original stays visible (sourceId equals own id)',()=>{
  assert.equal(isBackupCopy(mk('c1','character',{flags:{[ID]:{backupCopy:{sourceId:'c1'}}}})),false);
});
test('SETUP-04 copy data: new name, GM-only, folder, other module flags removed, source recorded',()=>{
  const src=mk('c1','character',{name:'Rurik',ownership:{p1:3},flags:{[ID]:{created:{requestId:'r'},companionLink:{masterId:'x'}},core:{a:1}},items});
  const d=buildCopyData(src,{folderId:'F',now:5,label:n=>`${n} (Sicherung)`});
  assert.equal(d._id,undefined);assert.equal(d._stats,undefined);assert.equal(d.name,'Rurik (Sicherung)');assert.deepEqual(d.ownership,{default:0});assert.equal(d.folder,'F');
  assert.deepEqual(Object.keys(d.flags[ID]),['backupCopy']);assert.equal(d.flags[ID].backupCopy.sourceId,'c1');assert.equal(d.flags.core.a,1);assert.equal(d.items.length,2);
  assert.equal(src.ownership.p1,3,'source untouched');
});
test('SETUP-05 a familiar copy points at the master copy, not the original',()=>{
  const f=mk('f1','familiar',{system:{master:{id:'c1'},details:{level:{value:1}}}});
  assert.equal(buildCopyData(f,{masterCopyId:'K1'}).system.master.id,'K1');
  assert.equal(buildCopyData(f,{}).system.master.id,null);
});
test('SETUP-06 verify: same items and level, otherwise rejected',()=>{
  const a=mk('c1','character',{items}).toObject();
  assert.equal(verifyCopy(a,a).ok,true);
  assert.equal(verifyCopy({...a,items:[items[0]]},a).reason,'items');
  assert.equal(verifyCopy({...a,system:{details:{level:{value:4}}}},a).reason,'level');
});
function env(actors){
  const world=[...actors];let n=0;
  return {world,deps:{folderId:'F',now:1,label:x=>`${x} (B)`,findCopy:id=>copiesBySource(world).get(id)??null,
    createActor:async d=>{const a=mk('k'+(++n),d.type,{name:d.name,ownership:d.ownership,flags:d.flags,system:d.system,items:d.items});world.push(a);return a;},deleteActor:async a=>{world.splice(world.indexOf(a),1);}}};
}
test('SETUP-07 run creates one copy per source, a second run creates none (no duplicates)',async()=>{
  const actors=[mk('c1','character',{ownership:{p1:3},items}),mk('f1','familiar',{system:{master:{id:'c1'},details:{level:{value:1}}}})];
  const {world,deps}=env(actors);
  const plan=()=>planCopies(findSources(world,users),copiesBySource(world));
  const r1=await runCopies(plan(),deps);
  assert.deepEqual(r1.map(r=>r.state),['created','created']);assert.equal(world.length,4);assert.equal(canFinish(plan()),true);
  const fam=world.find(a=>a.flags[ID]?.backupCopy?.sourceId==='f1');assert.equal(fam.system.master.id,world.find(a=>a.flags[ID]?.backupCopy?.sourceId==='c1').id);
  const r2=await runCopies(plan(),deps);
  assert.deepEqual(r2.map(r=>r.state),['skipped','skipped']);assert.equal(world.length,4);
});
test('SETUP-07b default ownership given by PF2e is reset to none; a copy that stays visible is removed',async()=>{
  const actors=[mk('c1','character',{ownership:{p1:3},items})];const {world,deps}=env(actors);
  const orig=deps.createActor;deps.createActor=async d=>{const a=await orig({...d,ownership:{default:1}});return a;};
  deps.lockOwnership=async a=>{a.ownership={...a.ownership,default:0};};
  let r=await runCopies(planCopies(findSources(world,users),copiesBySource(world)),deps);
  assert.equal(r[0].state,'created');assert.equal(world.find(isBackupCopy).ownership.default,0);
  const e2=env([mk('c1','character',{ownership:{p1:3},items})]);const o2=e2.deps.createActor;e2.deps.createActor=async d=>o2({...d,ownership:{default:1}});e2.deps.lockOwnership=async()=>{};
  r=await runCopies(planCopies(findSources(e2.world,users),copiesBySource(e2.world)),e2.deps);
  assert.equal(r[0].state,'failed');assert.equal(e2.world.filter(isBackupCopy).length,0);
});
test('SETUP-08 a copy made meanwhile by a second tab is found again before creating',async()=>{
  const actors=[mk('c1','character',{ownership:{p1:3},items})];const {world,deps}=env(actors);
  const plan=planCopies(findSources(world,users),copiesBySource(world));
  world.push(mk('k9','character',{flags:{[ID]:{backupCopy:{sourceId:'c1'}}}}));
  const r=await runCopies(plan,deps);assert.equal(r[0].state,'skipped');assert.equal(world.length,2);
});
test('SETUP-09 failed verification removes the bad copy and reports it; others continue',async()=>{
  const actors=[mk('c1','character',{ownership:{p1:3},items}),mk('c2','character',{ownership:{p2:3},items})];const {world,deps}=env(actors);
  let first=true;const orig=deps.createActor;deps.createActor=async d=>{if(first){first=false;d={...d,items:[]};}return orig(d);};
  const r=await runCopies(planCopies(findSources(world,users),copiesBySource(world)),deps);
  assert.deepEqual(r.map(x=>x.state),['failed','created']);assert.equal(world.filter(isBackupCopy).length,1);
});
test('SETUP-10 an actor with a running level up is not copied and blocks finishing',async()=>{
  const actors=[mk('c1','character',{ownership:{p1:3},items,flags:{[ID]:{levelup:{id:'x'}}}})];const {world,deps}=env(actors);
  const plan=planCopies(findSources(world,users),copiesBySource(world));
  assert.equal(plan[0].status,'busy');const r=await runCopies(plan,deps);assert.equal(r[0].state,'busy');assert.equal(world.length,1);assert.equal(canFinish(plan),false);
});
test('SETUP-11 the gate: open setup blocks guarded writes and the write switches, done opens them',async()=>{
  let done=false;
  globalThis.game={user:{id:'u',isGM:false},users:{contents:[]},settings:{get:(m,k)=>k==='setupDone'?done:true}};
  assert.equal(setupComplete(),false);assert.throws(()=>assertSetup(),/Setup not finished/);
  assert.equal(levelUpEnabled(),false);assert.equal(xpEnabled(),false);
  await assert.rejects(guardedWrite({id:'a'},{reason:'x'},async()=>1),/Setup not finished/);
  done=true;assert.equal(levelUpEnabled(),true);assert.equal(xpEnabled(),true);
  delete globalThis.game;
});
test('SETUP-12 a settings read error counts as not finished',()=>{
  assert.equal(setupComplete({settings:{get(){throw Error('unregistered');}}}),false);
});
test('SETUP-13 level targets ignore copies even if they keep a player owner',()=>{
  const copy=mk('k1','character',{ownership:{p1:3},flags:{[ID]:{backupCopy:{sourceId:'c1'}}}});copy.class={};
  assert.deepEqual(levelCharacters({actors:{contents:[copy]},users:{get:id=>users.find(u=>u.id===id)}}).map(a=>a.id),[]);
});
test('SETUP-14 folder name is the documented one',()=>{assert.equal(FOLDER_NAME,'PF2e Mobile Player Sicherung');});
