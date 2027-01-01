import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanLoreTopic,loreName,loreAllowed,addLore} from '../src/lore.mjs';

test('LORE-1 topic is trimmed, collapsed and capped',()=>{assert.equal(cleanLoreTopic('  Alchemie   und  Gift '),'Alchemie und Gift');assert.equal(cleanLoreTopic('x'.repeat(200)).length,60);assert.equal(cleanLoreTopic(null),'');});
test('LORE-2 name follows "Lore: Topic"',()=>{assert.equal(loreName('Alkohol','Kenntnis'),'Kenntnis: Alkohol');});
test('LORE-3 GM always, players only with the setting',()=>{assert.equal(loreAllowed({isGM:true},false),true);assert.equal(loreAllowed({isGM:false},false),false);assert.equal(loreAllowed({isGM:false},true),true);});
test('LORE-4 rejects when switched off, empty topic, foreign actor and duplicate',async()=>{
 const made=[];const actor={type:'character',isOwner:true,items:{contents:[{type:'lore',name:'Lore: Alkohol'}]},flags:{},createEmbeddedDocuments:async(t,d)=>{made.push(...d);return d;},update:async()=>{},uuid:'Actor.a',id:'a'};
 await assert.rejects(()=>addLore(actor,'x',{allowed:false}),/switched off/);
 await assert.rejects(()=>addLore(actor,'  '),/Enter a topic/);
 await assert.rejects(()=>addLore({...actor,isOwner:false},'Wald'),/not editable/);
 await assert.rejects(()=>addLore(actor,'alkohol'),/already exists/);
});
