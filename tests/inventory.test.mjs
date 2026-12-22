import {test} from 'node:test';import assert from 'node:assert/strict';
import {inventoryItems,carryOptions,carryItem,containers,stowItem,unstowItem,consumeItem,investItem,quantityItem,postItem,inventorySummary} from '../src-v0717/inventory.mjs';
function fixture(){const w={id:'w',type:'weapon',system:{equipped:{carryType:'worn'},usage:{type:'held',hands:1},quantity:1},update:async v=>v};const c={id:'c',type:'backpack',system:{}};const d={id:'d',type:'backpack',system:{containerId:'c'}};const p={id:'p',type:'consumable',quantity:2,consume:async()=>42,toMessage:async()=>43};const a={type:'character',isOwner:true,items:{contents:[w,c,d,p,{id:'f',type:'feat'}]},changeCarryType:async(i,o)=>[i.id,o],stowOrUnstow:async(i,c)=>[i.id,c.id],toggleInvested:async id=>id,inventory:{coins:{gp:15},bulk:{value:2,max:8}}};return {a,w,c,d,p};}
test('physical only and ownership',()=>{const {a}=fixture();assert.equal(inventoryItems(a).length,4);a.isOwner=false;assert.equal(inventoryItems(a).length,0)});
test('native grip options',async()=>{const {a}=fixture();assert.deepEqual(await carryItem(a,'w','held2'),['w',{carryType:'held',handsHeld:2,inSlot:false}]);});
test('native armor slot',async()=>{const {a,w}=fixture();w.type='armor';w.system.usage={type:'worn',where:'armor'};assert.deepEqual(await carryItem(a,'w','equip'),['w',{carryType:'worn',handsHeld:0,inSlot:true}]);});
test('invalid carry and ownership rejected',async()=>{const {a}=fixture();await assert.rejects(carryItem(a,'w','attached'));a.isOwner=false;await assert.rejects(carryItem(a,'w','held1'));});
test('container cycles excluded',()=>{const {a,c}=fixture();assert.deepEqual(containers(a,c),[]);});
test('stow delegates and rejects invalid destination',async()=>{const {a}=fixture();assert.deepEqual(await stowItem(a,'w','c'),['w','c']);await assert.rejects(stowItem(a,'w','w'));});
test('consume native, nonconsumable rejected',async()=>{const {a,p}=fixture();assert.equal(await consumeItem(a,'p'),42);await assert.rejects(consumeItem(a,'w'));p.quantity=0;await assert.rejects(consumeItem(a,'p'));});
test('investment trait required',async()=>{const {a,w}=fixture();await assert.rejects(investItem(a,'w'));w.traits=new Set(['invested']);assert.equal(await investItem(a,'w'),'w');});
test('quantity validated',async()=>{const {a}=fixture();assert.deepEqual(await quantityItem(a,'w',3),{'system.quantity':3});for(const v of [0,-1,1.5,NaN])await assert.rejects(quantityItem(a,'w',v));});
test('post native item card',async()=>{const {a}=fixture();assert.equal(await postItem(a,'p'),43);await assert.rejects(postItem(a,'f'));});
test('summary uses native values, missing coins not zero',()=>{const {a}=fixture();assert.deepEqual(inventorySummary(a),{coins:{pp:null,gp:15,sp:null,cp:null},bulk:2,max:8});});

test('unstow delegates only for contained item',async()=>{const {a,w}=fixture();a.stowOrUnstow=async(i,c)=>[i.id,c];await assert.rejects(unstowItem(a,'w'));w.system.containerId='c';assert.deepEqual(await unstowItem(a,'w'),['w',undefined]);});
