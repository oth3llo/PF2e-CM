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
