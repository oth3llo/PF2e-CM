import {test} from 'node:test';
import assert from 'node:assert/strict';
import {userIsGM,nextState,failureKind,emergencyVisible,emergencyUrl,joinPath,pickLanguage,createBoot,startBoot,STORE_FAILS} from '../src/boot.mjs';

// Minimal DOM double: enough for createBoot (elements, append, remove, classList, dataset, querySelector).
function el(tag){const n={tag,className:'',children:[],textContent:'',dataset:{},hidden:false,listeners:{},isConnected:false,
 append(...c){for(const x of c){this.children.push(x);x.parent=this;x.isConnected=this.isConnected;}},
 remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);},
 setAttribute(){},addEventListener(e,f){this.listeners[e]=f;},
 querySelector(sel){return walk(this).find(x=>sel.slice(1)&&x.className.split(' ').includes(sel.slice(1)))??null;},
 querySelectorAll(sel){return walk(this).filter(x=>x.className.split(' ').includes(sel.slice(1)));}};return n;}
function walk(n){return n.children.flatMap(c=>[c,...walk(c)]);}
function env({online=true,lang='de',failures=0,game}={}){
 const classes=new Set();const body=el('body');body.isConnected=true;
 const doc={body,documentElement:{classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}},
  createElement:el,getElementById:id=>walk(body).find(x=>x.id===id)??null};
 const mark=n=>{n.isConnected=true;n.children.forEach(mark);};const origAppend=body.append.bind(body);body.append=(...c)=>{origAppend(...c);c.forEach(mark);};
 const store=new Map(failures?[[STORE_FAILS,String(failures)]]:[]);
 const timers=[];const calls={reload:0,assign:[]};
 return {classes,body,store,timers,calls,doc,
  env:{doc,local:{getItem:k=>k==='core.language'?JSON.stringify(lang):null},session:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
   nav:{language:'en',onLine:online},loc:{reload:()=>calls.reload++,assign:u=>calls.assign.push(u),pathname:'/game',href:'https://x.test/game?a=1'},
   setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length;},clearTimeout:i=>{timers[i-1].cleared=true;},getGame:()=>game}};
}

test('BOOT-1 state table: init to ready, error recovers, ready ignores failures, logout is final',()=>{
 assert.equal(nextState('init','ready'),'ready');
 assert.equal(nextState('init','fail'),'error');
 assert.equal(nextState('init','timeout'),'error');
 assert.equal(nextState('error','ready'),'ready');
 assert.equal(nextState('ready','fail'),'ready');
 assert.equal(nextState('ready','timeout'),'ready');
 assert.equal(nextState('init','logout'),'logout');
 assert.equal(nextState('logout','ready'),'logout');
});
test('BOOT-2 failure kinds, emergency after two failures, urls',()=>{
 assert.equal(failureKind({online:false,event:'fail'}),'connection');
 assert.equal(failureKind({online:true,event:'timeout'}),'timeout');
 assert.equal(failureKind({online:true,event:'fail'}),'init');
 assert.equal(emergencyVisible(0),false);assert.equal(emergencyVisible(1),false);assert.equal(emergencyVisible(2),true);assert.equal(emergencyVisible('3'),true);
 assert.equal(emergencyUrl('https://x.test/game?a=1'),'https://x.test/game?a=1&mobile-player=0');
 assert.equal(emergencyUrl('https://x.test/game?mobile-player=1'),'https://x.test/game?mobile-player=0');
 assert.equal(joinPath('/game'),'/join');assert.equal(joinPath('/foundry/game/'),'/foundry/join');
 assert.equal(pickLanguage('"de"','en-US'),'de');assert.equal(pickLanguage(null,'de-AT'),'de');assert.equal(pickLanguage('"fr"','fr'),'en');
});
test('BOOT-3 start shows one loading view, ready removes it and the failure counter',()=>{
 const e=env({failures:1});const boot=createBoot(e.env);boot.start();
 assert.equal(e.classes.has('mp-boot'),true);
 const root=e.doc.getElementById('pf2e-mp-boot');assert.ok(root);assert.equal(root.dataset.state,'init');
 assert.equal(walk(root).find(x=>x.className==='mp-boot-status').textContent,'Dein Kodex wird geöffnet …');
 assert.equal(e.timers.length,1);assert.equal(e.timers[0].ms,60000);
 boot.ready();
 assert.equal(boot.state,'ready');assert.equal(e.classes.has('mp-boot'),false);assert.equal(e.doc.getElementById('pf2e-mp-boot'),null);
 assert.equal(e.store.has(STORE_FAILS),false);assert.equal(e.timers[0].cleared,true);
});
test('BOOT-4 error view: counts the failure, emergency exit only from the second failure on',()=>{
 const e1=env();const b1=createBoot(e1.env);b1.start();b1.fail(new Error('x'));
 const r1=e1.doc.getElementById('pf2e-mp-boot');assert.equal(r1.dataset.state,'error');
 assert.equal(walk(r1).find(x=>x.className==='mp-boot-status').textContent,'Der Kodex konnte nicht geöffnet werden.');
 assert.equal(e1.store.get(STORE_FAILS),'1');assert.equal(r1.querySelector('.mp-boot-emergency').hidden,true);
 b1.fail(new Error('again'));assert.equal(e1.store.get(STORE_FAILS),'1','a repeated failure in the same page load counts once');
 const e2=env({failures:1});const b2=createBoot(e2.env);b2.start();b2.fail(new Error('x'));
 assert.equal(e2.store.get(STORE_FAILS),'2');assert.equal(e2.doc.getElementById('pf2e-mp-boot').querySelector('.mp-boot-emergency').hidden,false);
 const e3=env({online:false});const b3=createBoot(e3.env);b3.start();b3.fail(new Error('x'));
 assert.equal(walk(e3.doc.getElementById('pf2e-mp-boot')).find(x=>x.className==='mp-boot-detail').textContent,'Überprüfe deine Verbindung und versuche es erneut.');
});
test('BOOT-5 watchdog (60 s) moves init to error, a late ready recovers',()=>{
 const e=env();const boot=createBoot(e.env);boot.start();e.timers[0].f();
 assert.equal(boot.state,'error');assert.equal(e.doc.getElementById('pf2e-mp-boot').dataset.state,'error');
 boot.ready();assert.equal(boot.state,'ready');assert.equal(e.doc.getElementById('pf2e-mp-boot'),null);
});
test('BOOT-6 retry reloads, logout uses game.logOut or the join page, emergency leaves the mobile view',()=>{
 const e=env();const boot=createBoot(e.env);boot.start();boot.fail(new Error('x'));
 boot.retry();assert.equal(e.calls.reload,1);
 boot.emergency();assert.deepEqual(e.calls.assign,['https://x.test/game?a=1&mobile-player=0']);assert.equal(e.store.has(STORE_FAILS),false);
 let out=0;const e2=env({game:{logOut:()=>out++}});const b2=createBoot(e2.env);b2.start();b2.logout();assert.equal(out,1);assert.equal(b2.state,'logout');assert.deepEqual(e2.calls.assign,[]);
 const e3=env();const b3=createBoot(e3.env);b3.start();b3.logout();assert.deepEqual(e3.calls.assign,['/join']);
});
test('BOOT-7 repeated start never doubles the view or the timers of one boot',()=>{
 const e=env();const boot=createBoot(e.env);boot.start();boot.start();
 assert.equal(walk(e.body).filter(x=>x.id==='pf2e-mp-boot').length,1);
 const g={document:e.doc,navigator:{userAgent:'iPhone'},localStorage:{getItem:()=>null},sessionStorage:e.env.session,location:{search:'',href:'https://x.test/game',pathname:'/game'},game:{userId:'u',data:{users:[{_id:'u',role:1}]}},setTimeout:()=>1,clearTimeout(){}};
 g.setTimeout=g.setTimeout.bind(g);
 const first=startBoot(g);const second=startBoot(g);assert.ok(first);assert.equal(first,second);
});
test('BOOT-9 GM detection from world data, dismissal in the init hook',()=>{
 assert.equal(userIsGM({game:{userId:'u',data:{users:[{_id:'u',role:4}]}}}),true);
 assert.equal(userIsGM({game:{userId:'u',data:{users:[{_id:'u',role:1}]}}}),false);
 assert.equal(userIsGM({game:{}}),null);
 const e=env();let initCb=null;
 const g={document:e.doc,navigator:{userAgent:'iPhone'},localStorage:{getItem:()=>null},sessionStorage:e.env.session,location:{search:'',href:'https://x.test/game',pathname:'/game'},game:{},setTimeout:()=>1,clearTimeout(){},Hooks:{once:(n,f)=>{if(n==='init')initCb=f;}}};
 const boot=startBoot(g);assert.ok(boot);assert.equal(boot.state,'init');
 g.game={userId:'u',data:{users:[{_id:'u',role:4}]}};initCb();assert.equal(boot.state,'ready');
 const e2=env();let cb2=null;const g2={...g,__pf2eMpBoot:undefined,document:e2.doc,sessionStorage:e2.env.session,Hooks:{once:(n,f)=>{cb2=f;}},game:{}};
 const b2=startBoot(g2);g2.game={userId:'u',data:{users:[{_id:'u',role:1}]}};cb2();assert.equal(b2.state,'init');
});
test('BOOT-8 no boot layer for GM, desktop, opt-out or the emergency URL',()=>{
 const mk=(over)=>{const e=env();return {document:e.doc,navigator:{userAgent:'iPhone'},localStorage:{getItem:()=>null},sessionStorage:e.env.session,location:{search:'',href:'https://x.test/game',pathname:'/game'},game:{userId:'u',data:{users:[{_id:'u',role:1}]}},setTimeout:()=>1,clearTimeout(){},...over};};
 assert.equal(startBoot(mk({navigator:{userAgent:'Windows NT'}})),null);
 assert.equal(startBoot(mk({localStorage:{getItem:()=> 'false'}})),null);
 assert.equal(startBoot(mk({location:{search:'?mobile-player=0',href:'x',pathname:'/game'}})),null);
});
