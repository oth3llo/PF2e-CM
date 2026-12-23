import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTarget,targetLevelFor,levelsPending,saveTarget,levelCharacters,TARGET_MODE} from '../src/target-level.mjs';
const actor=(id,level)=>({id,type:'character',class:{slug:'fighter',system:{}},system:{details:{level:{value:level}}},level});
test('0.7.27-TGT-1 target level: group or per character, never below the sheet',()=>{
 const g={mode:'group',groupLevel:6,perActor:{a:9}},c={mode:'character',groupLevel:6,perActor:{a:9}};
 assert.equal(targetLevelFor(g,'a',5),6);assert.equal(targetLevelFor(c,'a',5),9);assert.equal(targetLevelFor(c,'b',5),5);
 assert.equal(targetLevelFor(g,'a',8),8);assert.equal(targetLevelFor({mode:'group',groupLevel:null},'a',5),5);
});
test('0.7.27-TGT-2 normalize clamps and drops garbage',()=>{
 const n=normalizeTarget({mode:'x',groupLevel:'25',perActor:{a:'3',b:0,'c d':4,e:{}}});
 assert.deepEqual(n,{mode:TARGET_MODE.GROUP,groupLevel:20,perActor:{a:3}});
 assert.deepEqual(normalizeTarget(null),{mode:TARGET_MODE.GROUP,groupLevel:null,perActor:{}});
});
test('0.7.27-TGT-3 levelsPending counts levels still owed, 0 without target',()=>{
 assert.equal(levelsPending(actor('a',5),{mode:'group',groupLevel:8}),3);assert.equal(levelsPending(actor('a',5),{mode:'group',groupLevel:null}),0);assert.equal(levelsPending(actor('a',9),{mode:'group',groupLevel:8}),0);
});
test('0.7.27-TGT-4 only the GM saves; group target covers player characters only',async()=>{
 const stored={};const game={user:{isGM:false},settings:{set:async(m,k,v)=>{stored[k]=v;}},users:{get:id=>({u1:{isGM:false},gm:{isGM:true}})[id]},
  actors:{contents:[{...actor('p',3),ownership:{default:0,u1:3}},{...actor('n',3),ownership:{default:0,gm:3}},{...actor('o',3),ownership:{default:3}}]}};
 await assert.rejects(saveTarget({mode:'group',groupLevel:5},game),/Only the GM/);
 game.user.isGM=true;await saveTarget({mode:'group',groupLevel:50},game);assert.equal(stored.levelTarget.groupLevel,20);
 assert.deepEqual(levelCharacters(game).map(a=>a.id),['p']);
});
