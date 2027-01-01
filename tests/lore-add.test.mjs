import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanLoreTopic,loreName,addLore,setLoreRank,removeLore,validRank,loreGranted} from '../src/lore.mjs';

test('LORE-1 topic is trimmed, collapsed and capped',()=>{assert.equal(cleanLoreTopic('  Alchemie   und  Gift '),'Alchemie und Gift');assert.equal(cleanLoreTopic('x'.repeat(200)).length,60);assert.equal(cleanLoreTopic(null),'');});
test('LORE-2 name follows "Lore: Topic"',()=>{assert.equal(loreName('Alkohol','Kenntnis'),'Kenntnis: Alkohol');});
test('LORE-4 rejects empty topic, foreign actor and duplicate',async()=>{
 const made=[];const actor={type:'character',isOwner:true,items:{contents:[{type:'lore',name:'Lore: Alkohol'}]},flags:{},createEmbeddedDocuments:async(t,d)=>{made.push(...d);return d;},update:async()=>{},uuid:'Actor.a',id:'a'};
 await assert.rejects(()=>addLore(actor,'  '),/Enter a topic/);
 await assert.rejects(()=>addLore({...actor,isOwner:false},'Wald'),/not editable/);
 await assert.rejects(()=>addLore(actor,'alkohol'),/already exists/);
});

const loreActor=(value=1,extra={})=>{const updates=[],deleted=[];const item={id:'L1',type:'lore',name:'Lore: Alkohol',system:{proficient:{value}},flags:{},update:async d=>{updates.push(d);},...extra};
 const actor={type:'character',isOwner:true,flags:{},id:'a',uuid:'Actor.a',items:{contents:[item],get:id=>id==='L1'?item:undefined},update:async()=>{},deleteEmbeddedDocuments:async(t,ids)=>{deleted.push(...ids);},createEmbeddedDocuments:async(t,d)=>d};return {actor,updates,deleted};};
test('LORE-5 rank is set as absolute value 0 to 4 and validated',async()=>{
 assert.ok(validRank(0)&&validRank(4)&&!validRank(5)&&!validRank(-1)&&!validRank(1.5));
 const {actor,updates}=loreActor(1);
 await setLoreRank(actor,'L1',3);assert.deepEqual(updates,[{'system.proficient.value':3}]);
 await setLoreRank(actor,'L1',1);assert.equal(updates.length,1);
 await assert.rejects(()=>setLoreRank(actor,'L1',9),/Invalid rank/);
 await assert.rejects(()=>setLoreRank(actor,'nope',2),/not found/);
 await assert.rejects(()=>setLoreRank({...actor,isOwner:false},'L1',2),/not editable/);
});
test('LORE-6 removal deletes own lore but not granted ones',async()=>{
 const flags={};globalThis.game={user:{id:'u1',name:'u1',flags,getFlag:(m,k)=>flags[k],setFlag:async(m,k,v)=>{flags[k]=v;}},users:null};
 const a=loreActor(1);a.actor.toObject=()=>({_id:'a',name:'Hero',type:'character',system:{details:{level:{value:1}}},items:[{_id:'L1'}]});await removeLore(a.actor,'L1');assert.deepEqual(a.deleted,['L1']);
 const g=loreActor(1,{flags:{pf2e:{grantedBy:{id:'X'}}}});assert.ok(loreGranted(g.actor.items.get('L1')));await assert.rejects(()=>removeLore(g.actor,'L1'),/granted/);assert.deepEqual(g.deleted,[]);
});
