import {test} from 'node:test';
import assert from 'node:assert/strict';
import {currentCombat,vitalState,dropPlan,recoveryPlan,stabilizePlan,healPlan,createUndoStack,undoCheck,snapshot,sameSnapshot,combatInfo,changeHp,fallUnconscious,applyRecovery,undoLast,undoSize,stepCondition,ensureCombatant,endTurn} from '../src/combat.mjs';

function fakeActor({hp=20,max=20,temp=0,conds={},locked=[]}={}){
  const a={id:'a1',type:'character',isOwner:true,_c:{...conds},calls:[]};
  a.system={attributes:{hp:{value:hp,max,temp},dying:{value:0,max:4},wounded:{value:0,max:3},doomed:{value:0}}};
  const sync=()=>{for(const k of ['dying','wounded','doomed'])a.system.attributes[k].value=a._c[k]??0;};
  a.update=async u=>{a.calls.push(['update',u]);for(const [k,v] of Object.entries(u)){const key=k.split('.').pop();a.system.attributes.hp[key]=v;}};
  a.getCondition=s=>a._c[s]?{slug:s,value:['dying','wounded','doomed','frightened'].includes(s)?a._c[s]:null,isLocked:locked.includes(s)}:null;
  a.increaseCondition=async(s,o={})=>{a.calls.push(['inc',s,o]);const n=(a._c[s]??0)+(o.value??1);a._c[s]=o.max?Math.min(n,o.max):n;if(s==='dying')a._c.unconscious=1;sync();};
  a.decreaseCondition=async(s,o={})=>{a.calls.push(['dec',s,o]);if(o.forceRemove||(a._c[s]??0)<=1){delete a._c[s];if(s==='dying')delete a._c.unconscious;}else a._c[s]--;sync();};
  sync();return a;
}
test('CMB-1 dropping to 0 HP: dying 1 plus wounded, critical one more, capped by doomed max',()=>{
  const s=vitalState({hp:{value:0,max:20},dying:{max:4},wounded:{value:1}});
  assert.deepEqual(dropPlan(s),{dead:false,dying:2});
  assert.deepEqual(dropPlan(s,{critical:true}),{dead:false,dying:3});
  const doomed=vitalState({hp:{value:0,max:20},dying:{max:2},wounded:{value:2}});
  assert.deepEqual(dropPlan(doomed),{dead:true,dying:2});
  assert.equal(dropPlan(vitalState({dying:{max:0}})).dead,true);
});
test('CMB-2 recovery: success lowers, failure raises, reaching 0 stabilizes with wounded +1, max is death',()=>{
  const s=vitalState({hp:{value:0,max:20},dying:{value:2,max:4},wounded:{value:1}});
  assert.deepEqual(recoveryPlan(s,-1),{dying:1,wounded:1,dead:false,unconscious:true});
  assert.deepEqual(recoveryPlan(s,1),{dying:3,wounded:1,dead:false,unconscious:true});
  assert.equal(recoveryPlan(s,2).dead,true);
  assert.equal(recoveryPlan(s,2).dying,4);
  assert.deepEqual(recoveryPlan(s,-2),{dying:0,wounded:2,dead:false,unconscious:true});
  assert.throws(()=>recoveryPlan(s,0));
  assert.throws(()=>recoveryPlan({...s,dying:0},-1));
});
test('CMB-3 wounded never exceeds its maximum when stabilizing',()=>{
  const s=vitalState({hp:{value:0,max:20},dying:{value:1,max:4},wounded:{value:3,max:3}});
  assert.equal(stabilizePlan(s).wounded,3);
});
test('CMB-4 healing from 0 HP removes dying and raises wounded; other heals do nothing',()=>{
  const down=vitalState({hp:{value:0,max:20},dying:{value:2,max:4},wounded:{value:1}});
  assert.deepEqual(healPlan(down,5),{dying:0,wounded:2,unconscious:false});
  assert.equal(healPlan(down,0),null);
  assert.equal(healPlan(vitalState({hp:{value:7,max:20}}),12),null);
});
test('CMB-5 undo stack is bounded and per actor',()=>{
  const st=createUndoStack(3);for(let i=0;i<5;i++)st.push('a',{i});st.push('b',{i:9});
  assert.equal(st.size('a'),3);assert.equal(st.peek('a').i,4);assert.equal(st.pop('b').i,9);assert.equal(st.size('b'),0);
});
test('CMB-6 undo refuses when something changed in between or a condition is locked',()=>{
  const a=fakeActor();const before=snapshot(a);a.system.attributes.hp.value=15;const after=snapshot(a);
  assert.equal(undoCheck({before,after},snapshot(a)).ok,true);
  a.system.attributes.hp.value=14;
  assert.equal(undoCheck({before,after},snapshot(a)).ok,false);
  assert.equal(undoCheck(null,after).ok,false);
  const b=fakeActor();const bb=snapshot(b);b._c.dying=1;const ba=snapshot(b);
  assert.equal(undoCheck({before:bb,after:ba},ba,s=>s==='dying').ok,false);
});
test('CMB-7 damage then undo restores HP and temp HP exactly',async()=>{
  const a=fakeActor({hp:20,max:20,temp:5});
  await changeHp(a,8,'damage');
  assert.deepEqual([a.system.attributes.hp.value,a.system.attributes.hp.temp],[17,0]);
  assert.equal(undoSize(a),1);
  await undoLast(a);
  assert.deepEqual([a.system.attributes.hp.value,a.system.attributes.hp.temp],[20,5]);
  assert.equal(undoSize(a),0);
});
test('CMB-8 undo is refused after a foreign change and then drops the entry',async()=>{
  const a=fakeActor({hp:20,max:20});
  await changeHp(a,5,'damage');a.system.attributes.hp.value=3;
  await assert.rejects(()=>undoLast(a),/Changed in the meantime/);
  assert.equal(undoSize(a),0);
});
test('CMB-9 falling, recovery success and healing handle dying and wounded as one group',async()=>{
  const a=fakeActor({hp:0,max:20});
  await fallUnconscious(a,false);
  assert.equal(a._c.dying,1);assert.equal(a._c.unconscious,1);
  await applyRecovery(a,-1);
  assert.equal(a._c.dying,undefined);assert.equal(a._c.wounded,1);
  assert.equal(a._c.unconscious,1,'stays unconscious at 0 HP, otherwise it would count as dead');
  await undoLast(a);
  assert.equal(a._c.dying,1);assert.equal(a._c.wounded,undefined);
  await undoLast(a);
  assert.equal(a._c.dying,undefined);assert.equal(a._c.unconscious,undefined);
});
test('CMB-10 healing a dying character removes dying and adds wounded',async()=>{
  const a=fakeActor({hp:0,max:20,conds:{dying:2,wounded:1,unconscious:1}});
  await changeHp(a,6,'heal');
  assert.equal(a.system.attributes.hp.value,6);
  assert.equal(a._c.dying,undefined);assert.equal(a._c.unconscious,undefined);assert.equal(a._c.wounded,2);
  await undoLast(a);
  assert.equal(a.system.attributes.hp.value,0);assert.equal(a._c.dying,2);assert.equal(a._c.wounded,1);
});
test('CMB-11 new dying is created with value and cap by doomed max',async()=>{
  const a=fakeActor({hp:0,max:20});a.system.attributes.dying.max=2;a._c.wounded=2;a.system.attributes.wounded.value=2;
  const plan=await fallUnconscious(a,false);
  assert.equal(plan.dead,true);assert.equal(a._c.dying,undefined,'death is reported, nothing is written');
});
test('CMB-12 condition steps: raise, lower to removal, locked refused',async()=>{
  const a=fakeActor({conds:{frightened:2},locked:['sickened']});a._c.sickened=1;
  await stepCondition(a,'frightened',-1);assert.equal(a._c.frightened,1);
  await stepCondition(a,'frightened',-1);assert.equal(a._c.frightened,undefined);
  await assert.rejects(()=>stepCondition(a,'frightened',-1),/No active/);
  await assert.rejects(()=>stepCondition(a,'sickened',-1),/controlled/);
});
test('CMB-13 combat info hides names of non-player sides and finds own initiative and turn',()=>{
  const mk=(id,actorId,ini,player,hidden=false)=>({id,actorId,name:'N'+id,initiative:ini,hidden,isDefeated:false,actor:{id:actorId,hasPlayerOwner:player}});
  const cs=[mk('c1','a1',18,true),mk('c2','g1',20,false),mk('c3','g2',5,false,true)];
  const combat={started:true,round:2,turn:0,combatants:{contents:cs},turns:[cs[1],cs[0],cs[2]]};
  combat.turn=1;
  const i=combatInfo(combat,{id:'a1'});
  assert.equal(i.state,'in');assert.equal(i.myTurn,true);assert.equal(i.initiative,18);assert.equal(i.round,2);
  assert.equal(i.tracker.length,2,'hidden combatant omitted');
  assert.equal(i.tracker[0].name,'','enemy name not leaked');
  assert.equal(i.tracker[1].name,'Nc1');
  assert.equal(combatInfo(combat,{id:'zz'}).state,'notIn');
  assert.equal(combatInfo(null,{id:'a1'}).state,'none');
  combat.turn=0;assert.equal(combatInfo(combat,{id:'a1'}).myTurn,false);
  assert.equal(combatInfo(combat,{id:'a1'}).currentName,'');
});
test('CMB-14 combatant is created from the linked token without canvas',async()=>{
  const a=fakeActor();let made;
  a.getDependentTokens=()=>[{id:'t1',parent:{id:'s1'},hidden:false}];
  const combat={combatants:{contents:[]},scene:{id:'s1'},createEmbeddedDocuments:async(k,d)=>{made=d[0];return [{id:'cx'}];}};
  assert.equal((await ensureCombatant(a,combat)).id,'cx');
  assert.deepEqual(made,{tokenId:'t1',sceneId:'s1',actorId:'a1',hidden:false});
  a.getDependentTokens=()=>[];
  await assert.rejects(()=>ensureCombatant(a,combat),/Ask the GM/);
  await assert.rejects(()=>ensureCombatant(a,null),/No active encounter/);
});
test('CMB-15 end turn only on own turn',async()=>{
  const a=fakeActor();let n=0;
  const c1={id:'c1',actorId:'a1',initiative:5,actor:{id:'a1',hasPlayerOwner:true}},c2={id:'c2',actorId:'g',initiative:9,actor:{id:'g'}};
  const combat={started:true,round:1,turn:1,combatants:{contents:[c1,c2]},turns:[c2,c1],nextTurn:async()=>{n++;}};
  await endTurn(a,combat);assert.equal(n,1);
  combat.turn=0;await assert.rejects(()=>endTurn(a,combat),/not your turn/);
});
test('CMB-16 healing a stable unconscious character at 0 HP wakes it without touching wounded',async()=>{
  const a=fakeActor({hp:0,max:20,conds:{unconscious:1,wounded:1}});
  await changeHp(a,4,'heal');
  assert.equal(a._c.unconscious,undefined);assert.equal(a._c.wounded,1);assert.equal(a.system.attributes.hp.value,4);
  await undoLast(a);
  assert.equal(a._c.unconscious,1);assert.equal(a.system.attributes.hp.value,0);
});

test('CMB-ACT the active combat wins over an old, shown combat',()=>{
  const old={id:'old',started:false},act={id:'act',active:true,started:true};
  globalThis.game={combat:old,combats:{active:act}};
  assert.equal(currentCombat().id,'act');
  globalThis.game={combat:old,combats:{}};
  assert.equal(currentCombat().id,'old');
  globalThis.game={combats:{}};
  assert.equal(currentCombat(),null);
  delete globalThis.game;
});
