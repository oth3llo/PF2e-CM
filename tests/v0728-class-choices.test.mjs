import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classFeatureSource,classFeatureStatus} from '../src/class-choices.mjs';

const feature={name:'Waffenmeisterschaft',toObject:()=>({name:'WM',system:{rules:[{key:'ChoiceSet',flag:'wm',choices:[{value:'sword'}]}]},flags:{}})};
const stored={choiceSelections:{0:{flag:'wm',value:'sword',label:'Schwert'}}};

test('S2-1 Klassenmerkmal wird mit vorbelegter Auswahl und fester Id angelegt', () => {
  const s=classFeatureSource(feature,stored,()=>'abc');
  assert.equal(s._id,'abc');
  assert.equal(s.system.rules[0].selection,'sword');
  assert.equal(s.flags.pf2e.rulesSelections.wm,'sword');
});
test('S2-2 Status: ohne Wahl offen, mit Wahl bereit, veraltet bei Ungültigkeit, desktop gesperrt', async () => {
  const cls={mode:'pick',rules:[{index:0,flag:'wm'}]};
  const base={classify:async()=>cls,valid:async()=>true};
  assert.equal((await classFeatureStatus({},'u',{...base,stored:null})).status,'open');
  assert.equal((await classFeatureStatus({},'u',{...base,stored})).status,'ready');
  assert.equal((await classFeatureStatus({},'u',{...base,valid:async()=>false,stored})).status,'stale');
  assert.equal((await classFeatureStatus({},'u',{...base,classify:async()=>({mode:'desktop'}),stored})).status,'desktop');
  assert.equal((await classFeatureStatus({},'u',{...base,classify:async()=>({mode:'none'})})).status,'none');
});

import {mountClassChoice} from '../src/class-choice-ui.mjs';
test('0.7.28-S2UI-1 class choice picker asks rule by rule and saves once at the end',async()=>{
 const dom=[];globalThis.game={i18n:{lang:'en',localize:k=>k}};
 const mk=(tag,cls,text)=>{const n={tag,cls,text,children:[],listeners:{},append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},remove(){},addEventListener(e,f){this.listeners[e]=f;}};return n;};
 globalThis.document=undefined;
 const answers=[{skipped:{},next:{index:1,flag:'f',prompt:'p',options:[{value:'sword',label:'Sword'}]}},{skipped:{},next:null}];
 let saved=null,picks=null;
 const host=mk('div');
 const box=mountClassChoice(host,{id:'a'},{uuid:'U',name:'Mastery'},{el:mk,pickRow:(opts,on)=>{picks={opts,on};return mk('row');},act:async fn=>{await fn();},
  options:async()=>answers.shift(),save:async(a,u,n,s)=>{saved={u,n,s};}});
 box.children.find(c=>c.tag==='button').listeners.click();
 await new Promise(r=>setImmediate(r));
 assert.equal(picks.opts[0].label,'Sword');
 picks.on({v:'sword'});
 await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
 assert.equal(saved.u,'U');assert.deepEqual(saved.s[1],{flag:'f',value:'sword',label:'Sword'});
});

import {readClassChoices,saveClassChoice,removeClassChoice} from '../src/class-choices.mjs';
test('0.7.28-S2-flag UUID keys with dots survive a Foundry-style flag store (arrays, not objects)',async()=>{
 const store={};
 // Foundry zerlegt Punkte in Schlüsseln von Objekten zu verschachtelten Objekten; Arrays bleiben unberührt.
 const expand=o=>Array.isArray(o)?o.map(expand):o&&typeof o==='object'?Object.entries(o).reduce((acc,[k,v])=>{const ks=k.split('.');let c=acc;for(const x of ks.slice(0,-1))c=c[x]??={};c[ks.at(-1)]=expand(v);return acc;},{}):o;
 const user={getFlag:(m,k)=>store[k],setFlag:async(m,k,v)=>{store[k]=expand(JSON.parse(JSON.stringify(v)));}};
 const a={id:'a1',isOwner:true},uuid='Compendium.pf2e.classfeatures.Item.gApJtAdNb9ST4Ms9';
 await saveClassChoice(a,uuid,'WM',{0:{flag:'f',value:'axe',label:'Axe'}},user);
 const back=readClassChoices(a,user);
 assert.equal(back[uuid].choiceSelections[0].value,'axe');
 await removeClassChoice(a,uuid,user);assert.deepEqual(readClassChoices(a,user),{});
});

test('AUD-B07 an empty owned-item list after an earlier answer offers to choose again',async()=>{
 globalThis.game={i18n:{lang:'en',localize:k=>k}};
 const mk=(tag,cls,text)=>({tag,cls,text,children:[],listeners:{},append(...c){this.children.push(...c);},replaceChildren(...c){this.children=c;},remove(){},addEventListener(e,f){this.listeners[e]=f;}});
 const answers=[
  {skipped:{},next:{index:3,flag:'origin',prompt:'',options:[{value:'existing',label:'Existing'},{value:'new',label:'New'}]}},
  {desktop:true,reason:'empty'},
  {skipped:{},next:{index:3,flag:'origin',prompt:'',options:[{value:'existing',label:'Existing'},{value:'new',label:'New'}]}},
 ];
 let picks=null,calls=[];
 const host=mk('div');
 const box=mountClassChoice(host,{id:'a'},{uuid:'U',name:'Ikon'},{el:mk,pickRow:(opts,on)=>{picks={opts,on};return mk('row');},act:async fn=>{await fn();},
  options:async(a,u,sel)=>{calls.push(Object.keys(sel).length);return answers.shift();},save:async()=>{}});
 const tick=()=>new Promise(r=>setImmediate(r));
 box.children.find(c=>c.tag==='button').listeners.click();await tick();
 picks.on({v:'existing'});await tick();await tick();
 const again=box.children.find(c=>c.tag==='button');
 assert.ok(again,'choose again button');
 again.listeners.click();await tick();await tick();
 assert.deepEqual(calls,[0,1,0],'selections are cleared before asking again');
});
