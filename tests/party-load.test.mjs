import {test} from 'node:test';import assert from 'node:assert/strict';
import {lightText,groupLoad,memberLoads,planGroupCondition,loadOfParty} from '../src/party-load.mjs';
import {loadInfo} from '../src/party-ui.mjs';
import {receiveCoins,spendCoins} from '../src/equipment.mjs';
import {inventoryItems} from '../src/inventory.mjs';
const bulk=(light,after,max,enc)=>({value:{toLightUnits:()=>light,toString:()=>lightText(light)},encumberedAfter:after,max,isEncumbered:enc,isOverMax:false,maxPercentageInteger:Math.min(100,Math.floor(light/(max*10+10)*100))});
const member=(id,light,after,max)=>({id,name:id,type:'character',inventory:{bulk:bulk(light,after,max,Math.floor(light/10)>after)}});
test('LOAD-1 bulk text',()=>{assert.equal(lightText(0),'0');assert.equal(lightText(3),'3L');assert.equal(lightText(30),'3');assert.equal(lightText(32),'3; 2L');});
const m=(id,light,after,max=after*2,enc=false)=>({id,name:id,light,after,max,encumbered:enc});
test('LOAD-2 Jules example: free capacity is the sum of what each can still carry up to the threshold',()=>{
 const g=groupLoad([m('a',20,5),m('b',20,5),m('c',0,7),m('d',0,7)],0);// frei 3+3+7+7
 assert.equal(g.free,200);assert.equal(g.freeText,'20');assert.equal(g.encumbered,false);
 const after=groupLoad([m('a',30,5),m('b',20,5),m('c',0,7),m('d',0,7)],0);// einer steckt eine Last ein
 assert.equal(after.freeText,'19');
});
test('LOAD-3 the group inventory draws from the pool, below zero everyone is encumbered',()=>{
 const base=[m('a',20,5),m('b',20,5),m('c',0,7),m('d',0,7)];
 assert.equal(groupLoad(base,200).encumbered,false);assert.equal(groupLoad(base,200).freeText,'0');
 assert.equal(groupLoad(base,201).encumbered,true);assert.equal(groupLoad(base,201).poolAfter,-1);
 assert.equal(groupLoad(base,201).overMax,false);assert.equal(groupLoad(base,600).overMax,true);
 // jemand steckt etwas ein: die Gruppe hat weniger, das Gruppeninventar bleibt gleich
 assert.equal(groupLoad([m('a',30,5),...base.slice(1)],200).encumbered,true);
 assert.equal(groupLoad([{...base[0],after:9},...base.slice(1)],201).encumbered,false);// höhere Kapazität eines Einzelnen
 assert.equal(groupLoad([],5),null);
});
test('LOAD-4 members already over the threshold count as zero',()=>{
 const g=groupLoad([m('a',80,5,10,true),m('b',0,5)],0);assert.equal(g.members[0].freeAfter,0);assert.equal(g.free,50);
});
test('LOAD-4b members from the party: only characters with readable values',()=>{
 const party={members:[member('a',45,5,10),{id:'x',type:'npc',inventory:{bulk:bulk(10,5,10)}},{id:'y',type:'character',inventory:{}}],inventory:{bulk:bulk(20,Infinity,Infinity)}};
 assert.deepEqual(memberLoads(party).map(x=>x.id),['a']);const g=loadOfParty(party);assert.equal(g.stash,20);assert.equal(g.free,50-45-20>0?50-45-20:0);assert.equal(g.encumbered,true);
});
test('LOAD-5 condition plan: add for the healthy, never double, remove when done',()=>{
 const load=groupLoad([m('a',0,1,5),m('b',0,1,5,true)],50);// Rest 20, Gruppeninventar 50
 assert.equal(load.encumbered,true);
 assert.deepEqual(planGroupCondition({load,enabled:true,automation:true,tagged:[]}),{add:['a'],remove:[]});
 assert.deepEqual(planGroupCondition({load,enabled:true,automation:true,tagged:['a','b']}),{add:[],remove:['b']});
 assert.deepEqual(planGroupCondition({load,enabled:false,automation:true,tagged:['a']}),{add:[],remove:['a']});
 assert.deepEqual(planGroupCondition({load,enabled:true,automation:false,tagged:['a']}),{add:[],remove:['a']});
 const calm=groupLoad([m('a',0,9,9)],10);
 assert.deepEqual(planGroupCondition({load:calm,enabled:true,automation:true,tagged:['a']}),{add:[],remove:['a']});
});
test('LOAD-6 single load info: thresholds, party without limit',()=>{
 const a={inventory:{bulk:bulk(60,5,10,true)}};const i=loadInfo(a,{settings:{encumbrance:true}});
 assert.equal(i.text,'6');assert.equal(i.encumberedAfter,5);assert.equal(i.max,10);assert.equal(i.encumbered,true);assert.equal(i.automation,true);assert.equal(i.limited,true);
 assert.equal(loadInfo(a,{settings:{}}).automation,false);
 const p=loadInfo({inventory:{bulk:bulk(20,Infinity,Infinity,false)}});assert.equal(p.limited,false);assert.equal(p.encumbered,false);
 assert.equal(loadInfo({}),null);
});
test('LOAD-7 group actor can be read by anyone and edited only by owners',async()=>{
 const items=[{id:'i',type:'equipment',system:{}}];
 const party={id:'P',type:'party',isOwner:false,items:{contents:items},inventory:{coins:{pp:0,gp:1,sp:0,cp:0},async addCoins(){},async removeCoins(){return true;}}};
 assert.equal(inventoryItems(party).length,1);
 await assert.rejects(receiveCoins(party,{gp:1}),/not editable/);
 party.isOwner=true;await receiveCoins(party,{gp:1});
 await assert.rejects(spendCoins(party,{gp:5}),/Not enough/);
});
