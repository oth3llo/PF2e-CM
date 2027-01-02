import {test} from 'node:test';import assert from 'node:assert/strict';
import {partyAccess,partyOf,planPartyAccess,ownershipUpdate,stashItems,moveProblem,moveItem,moveCoins} from '../src/party-stash.mjs';
import {sellItem,buyItem} from '../src/equipment.mjs';
globalThis.foundry={utils:{deepClone:o=>structuredClone(o),randomID:()=>'r'+Math.random().toString(36).slice(2,10)}};
const chat=[];globalThis.ChatMessage={create:async m=>{chat.push(m);}};
globalThis.game={users:{contents:[{id:'gm',isGM:true}]},user:{id:'p1',isGM:false}};
const R={pp:1000,gp:100,sp:10,cp:1};
function actor(id,type,{owner=true}={}){
 const items=[],coin={pp:0,gp:0,sp:0,cp:0};
 const a={id,name:id,type,isOwner:owner,items:{contents:items},
  testUserPermission:()=>owner,
  get inventory(){return {get coins(){return {...coin};},
   async addCoins(c){for(const d of Object.keys(R))coin[d]+=c[d]??0;},
   async removeCoins(c){let need=Object.keys(R).reduce((s,d)=>s+(c[d]??0)*R[d],0);const have=Object.keys(R).reduce((s,d)=>s+coin[d]*R[d],0);if(need>have)return false;let rest=have-need;for(const d of ['pp','gp','sp','cp']){coin[d]=Math.floor(rest/R[d]);rest-=coin[d]*R[d];}return true;}};},
  async deleteEmbeddedDocuments(_,ids){const out=[];for(const i of ids){const k=items.findIndex(x=>x.id===i);if(k>=0){out.push(items[k]);items.splice(k,1);}}return out;},
  async createEmbeddedDocuments(_,list){const out=list.map(d=>mk(a,{...d,id:d._id}));items.push(...out);return out;},
  async transferItemToActor(to,item,n){
   if(a.failTarget){item.system.quantity-=n;if(item.system.quantity<1)items.splice(items.indexOf(item),1);throw Error('boom');}
   if(a.refuse)return null;
   item.system.quantity-=n;if(item.system.quantity<1)items.splice(items.indexOf(item),1);
   const same=to.items.contents.find(x=>x.name===item.name&&x.type===item.type);
   if(same){same.system.quantity+=n;return same;}
   const [c]=await to.createEmbeddedDocuments('Item',[{...item.toObject(),_id:'n'+Math.random(),system:{...item.system,quantity:n}}]);return c;}};
 return a;
}
function mk(a,d){const it={id:d.id,type:d.type,name:d.name,assetValue:d.assetValue,system:structuredClone(d.system??{quantity:1}),flags:d.flags??{},get quantity(){return this.system.quantity;},toObject(){return {_id:this.id,name:this.name,type:this.type,system:structuredClone(this.system)};},async update(u){if('system.quantity' in u)this.system.quantity=u['system.quantity'];}};return it;}
const add=(a,d)=>{const i=mk(a,{system:{quantity:1},...d});a.items.contents.push(i);return i;};
function setup(){const c=actor('c','character'),p=actor('p','party');return {c,p};}
game.user.isGM=false;

test('PARTY-1 access: owner writes, observer views, others none',()=>{
 const p={testUserPermission:(u,l)=>l==='OBSERVER'};assert.equal(partyAccess(p,{isGM:false}),'view');
 assert.equal(partyAccess({testUserPermission:()=>true},{isGM:false}),'write');
 assert.equal(partyAccess({testUserPermission:()=>false},{isGM:false}),'none');
 assert.equal(partyAccess(null,{isGM:false}),'none');assert.equal(partyAccess({},{isGM:true}),'write');
});
test('PARTY-2 party of a character: member party first, else active',()=>{
 const a={id:'c'},p1={type:'party',id:'p1',members:[]},p2={type:'party',id:'p2',members:[{id:'c'}]};
 assert.equal(partyOf(a,{contents:[p1,p2],party:p1}),p2);assert.equal(partyOf(a,{contents:[p1],party:p1}),p1);assert.equal(partyOf(a,{contents:[]}),null);
});
test('PARTY-3 ownership plan grants OWNER, remembers old value, restores only its own',()=>{
 const users=[{id:'u1',ownsCharacter:true},{id:'u2',ownsCharacter:true},{id:'u3',ownsCharacter:false},{id:'gm',isGM:true,ownsCharacter:true}];
 const party={id:'P',ownership:{default:2,u1:2,u2:3}};
 const on=planPartyAccess({enabled:true,party,users,grant:{}});
 assert.deepEqual(on.set,{u1:3});assert.deepEqual(on.remove,[]);assert.deepEqual(on.grant,{P:{u1:2}});
 const party2={id:'P',ownership:{default:2,u1:3,u2:3}};
 const off=planPartyAccess({enabled:false,party:party2,users,grant:on.grant});
 assert.deepEqual(off.set,{u1:2});assert.deepEqual(off.grant,{P:{}});
 const fresh=planPartyAccess({enabled:true,party:{id:'P',ownership:{default:2}},users:[{id:'u9',ownsCharacter:true}],grant:{}});
 assert.deepEqual(fresh.grant,{P:{u9:null}});
 const back=planPartyAccess({enabled:false,party:{id:'P',ownership:{default:2,u9:3}},users:[{id:'u9',ownsCharacter:true}],grant:fresh.grant});
 assert.deepEqual(back.remove,['u9']);assert.deepEqual(ownershipUpdate(back,{default:2,u9:3,u1:3}),{default:2,u1:3});assert.deepEqual(ownershipUpdate({set:{u1:3},remove:[]},{default:2}),{default:2,u1:3});
});
test('PARTY-4 ownership plan leaves a value alone that the GM changed afterwards',()=>{
 const grant={P:{u1:2}};const r=planPartyAccess({enabled:false,party:{id:'P',ownership:{u1:1}},users:[{id:'u1',ownsCharacter:true}],grant});
 assert.deepEqual(r.set,{});assert.deepEqual(r.remove,[]);assert.deepEqual(r.grant,{P:{}});
});
test('PARTY-5 move part of a stack into the group and back',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:3}});
 await moveItem(c,p,'in','t',2);
 assert.equal(c.items.contents[0].system.quantity,1);assert.equal(stashItems(p)[0].system.quantity,2);
 await moveItem(c,p,'out',stashItems(p)[0].id,2);
 assert.equal(stashItems(p).length,0);assert.equal(c.items.contents.reduce((s,i)=>s+i.system.quantity,0),3);
 assert.ok(chat.length>=2);
});
test('PARTY-6 nothing moved: refusal is reported',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:1}});c.refuse=true;
 await assert.rejects(moveItem(c,p,'in','t',1),/refused/);assert.equal(c.items.contents.length,1);
});
test('PARTY-7 failure between source and target: the missing part is booked to the target',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:2}});c.failTarget=true;
 await assert.rejects(moveItem(c,p,'in','t',2),/boom/);
 assert.equal(stashItems(p).reduce((s,i)=>s+i.system.quantity,0),2);assert.equal(c.items.contents.length,0);
});
test('PARTY-8 invalid amounts, foreign, read-only and filled containers are refused',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:2}});
 await assert.rejects(moveItem(c,p,'in','t',3),/Invalid quantity/);await assert.rejects(moveItem(c,p,'in','t',0),/Invalid quantity/);
 await assert.rejects(moveItem(c,p,'in','nope',1),/unavailable/);
 add(c,{id:'b',type:'backpack',name:'Rucksack'});add(c,{id:'x',type:'equipment',name:'Seil',system:{quantity:1,containerId:'b'}});
 await assert.rejects(moveItem(c,p,'in','b',1),/Empty the container/);
 assert.match(moveProblem(c,c.items.contents.find(i=>i.id==='b')),/Empty the container/);
 add(c,{id:'g',type:'equipment',name:'Gabe',flags:{pf2e:{grantedBy:{id:'z'}}}});await assert.rejects(moveItem(c,p,'in','g',1),/feature/);
 p.testUserPermission=()=>false;p.isOwner=false;await assert.rejects(moveItem(c,p,'in','t',1),/read-only/);
});
test('PARTY-9 coins in and out, not enough',async()=>{
 const {c,p}=setup();await c.inventory.addCoins({gp:10});
 await moveCoins(c,p,'in',{gp:4});assert.equal(p.inventory.coins.gp,4);assert.equal(c.inventory.coins.gp,6);
 await assert.rejects(moveCoins(c,p,'in',{gp:7}),/Not enough/);
 await moveCoins(c,p,'out',{sp:5});assert.equal(p.inventory.coins.gp,3);assert.equal(p.inventory.coins.sp,5);assert.equal(c.inventory.coins.sp,5);
});
test('PARTY-10 sell from the group pays once and into the group purse',async()=>{
 const {p}=setup();add(p,{id:'s',type:'weapon',name:'Schwert',system:{quantity:2},assetValue:{gp:8}});
 const c1=await sellItem(p,'s',1);assert.deepEqual(c1,{pp:0,gp:2,sp:0,cp:0});assert.equal(p.inventory.coins.gp,2);assert.equal(stashItems(p)[0].system.quantity,1);
 await sellItem(p,'s');assert.equal(stashItems(p).length,0);
 await assert.rejects(sellItem(p,'s'),/unavailable/);
});
test('PARTY-11 sell: a delete that did not hit pays nothing',async()=>{
 const {p}=setup();add(p,{id:'s',type:'weapon',name:'Schwert',system:{quantity:1},assetValue:{gp:8}});
 p.deleteEmbeddedDocuments=async()=>[];
 await assert.rejects(sellItem(p,'s'),/refused/);assert.equal(p.inventory.coins.gp,0);
});
test('PARTY-12 two taps at once run one after the other',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:2}});
 const r=await Promise.allSettled([moveItem(c,p,'in','t',2),moveItem(c,p,'in','t',2)]);
 assert.equal(r[0].status,'fulfilled');assert.equal(r[1].status,'rejected');assert.equal(stashItems(p)[0].system.quantity,2);
});
test('PARTY-13 switched off: owners only view, GM still writes',()=>{
 const was=globalThis.game;
 globalThis.game={...was,settings:{get:()=>false}};
 try{
  assert.equal(partyAccess({testUserPermission:()=>true},{isGM:false}),'view');
  assert.equal(partyAccess({},{isGM:true}),'write');
 }finally{globalThis.game=was;}
});
test('PARTY-14 ambiguous transfer (others moved the same kind meanwhile) creates nothing',async()=>{
 const {c,p}=setup();add(c,{id:'t',type:'equipment',name:'Fackel',system:{quantity:2}});add(p,{id:'u',type:'equipment',name:'Fackel',system:{quantity:5}});
 c.transferItemToActor=async(to,item,n)=>{item.system.quantity-=n;items0(c).splice(0,1);const other=to.items.contents[0];other.system.quantity-=3;return null;};
 const before=p.items.contents.reduce((s,i)=>s+i.system.quantity,0);
 await assert.rejects(moveItem(c,p,'in','t',2),/refused/);
 assert.equal(p.items.contents.reduce((s,i)=>s+i.system.quantity,0),before-3);// nichts zusätzlich erzeugt
});
const items0=a=>a.items.contents;
test('PARTY-15 coin deposit: target refuses, the exact amount goes back',async()=>{
 const {c,p}=setup();await c.inventory.addCoins({gp:10});
 const real=p.inventory;Object.defineProperty(p,'inventory',{get:()=>({get coins(){return real.coins;},addCoins:async()=>{throw Error('nope');},removeCoins:real.removeCoins})});
 await assert.rejects(moveCoins(c,p,'in',{gp:4}),/nope/);assert.equal(c.inventory.coins.gp,10);
});
test('PARTY-16 buying from the compendium pays from the group purse',async()=>{
 const {p}=setup();await p.inventory.addCoins({gp:5});
 const doc={system:{price:{value:{gp:2},per:1}},toObject:()=>({_id:'q',name:'Fackel',type:'equipment',system:{price:{value:{gp:2}},quantity:1}})};
 await buyItem(p,doc,2);assert.equal(p.inventory.coins.gp,1);assert.equal(stashItems(p)[0].system.quantity,2);
 await assert.rejects(buyItem(p,doc,1),/Not enough/);
 p.isOwner=false;await assert.rejects(buyItem(p,doc,1),/not editable/);
});
