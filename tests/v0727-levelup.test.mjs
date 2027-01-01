import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyLevelUp,recoverLevelUp,buildStep,markerOf,levelUpLedgerOf} from '../src/levelup.mjs';
import {checkLevelUp} from '../src/levelup-check.mjs';
import {ledgerOf} from '../src/build-write.mjs';
import {replayAbilityChoices,intSkillOwed} from '../src/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const clone=o=>JSON.parse(JSON.stringify(o));
function setPath(o,path,v){const ks=path.split('.');let c=o;for(const k of ks.slice(0,-1))c=c[k]??={};const last=ks.at(-1);if(last.startsWith('-='))delete c[last.slice(2)];else c[last]=v;}
function actor(level=4){
 const src={name:'T',system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex']},flaws:{ancestry:[]}}},abilities:{},skills:{athletics:{rank:2}},attributes:{hp:{value:30,max:40}}},flags:{}};
 const items=new Map();
 const a={id:'a',type:'character',isOwner:true,name:'T',_source:src,calls:[],fail:null,
  get level(){return src.system.details.level.value;},
  system:{abilities:{},attributes:{hp:{value:30,max:40}}},
  class:{slug:'fighter',system:{slug:'fighter',hp:10,classFeatLevels:{value:[5]},skillFeatLevels:{value:[]},generalFeatLevels:{value:[]},ancestryFeatLevels:{value:[]},skillIncreaseLevels:{value:[5]},trainedSkills:{value:['athletics'],additional:3},items:{}}},
  skills:{athletics:{rank:2},stealth:{rank:0}},itemTypes:{feat:[]},
  items:{contents:[],get:id=>items.get(id)},
  toObject(){return clone(src);},getFlag(m,k){return src.flags?.[m]?.[k];},
  async update(u){a.calls.push(['update',u]);if(a.fail==='update')throw Error('veto');for(const [p,v] of Object.entries(u))setPath(src,p,clone(v));
   const l=src.system.details.level.value;a.system.details&&0;a.level2=l;for(const [k,v] of Object.entries(a.skills))v.rank=src.system.skills?.[k]?.rank??v.rank;},
  async createEmbeddedDocuments(t,docs,o){a.calls.push(['create',docs.map(d=>d._id),o]);if(a.fail==='create')throw Error('create failed');for(const d of docs)items.set(d._id,d);a.items.contents=[...items.values()];},
  async deleteEmbeddedDocuments(t,ids){a.calls.push(['delete',ids]);for(const i of ids)items.delete(i);a.items.contents=[...items.values()];}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));
 return a;}
function env(plan,entries=[],{enabled=true,target=9}={}){const store={'advancement-a':plan,'plan-a':entries};const flags={};
 globalThis.Hooks={on:()=>1,off:()=>{}};
 globalThis.game={user:{id:'u',name:'P',getFlag:(m,k)=>store[k]??flags[k],setFlag:async(m,k,v)=>{flags[k]=v;}},users:{contents:[]},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}},
  settings:{get:(m,k)=>k==='setupDone'?true:k==='writeLevelUp'?enabled:k==='levelTarget'?{mode:'group',groupLevel:target,perActor:{}}:undefined}};return game.user;}
const feat={name:'Feat X',type:'feat',system:{rules:[{key:'ChoiceSet',flag:'skill',choices:[]}],level:{value:1,taken:null}},toObject(){return clone({name:this.name,type:'feat',system:this.system});}};
const deps=(rows,doc=feat)=>({check:{inspect:async()=>rows,resolveDoc:async()=>doc,pendingFeatures:async()=>[],languageContext:()=>({rarities:{common:['taldane','elven'],uncommon:['aklo']},labels:{}})},resolveDoc:async()=>doc,newId:(n=>()=>'id'+(++n))(0)});
const plan5=()=>{const p=empty();p.boosts[5]=['str','dex','con','wis'];p.skills[5]=['stealth'];return p;};
const entry={slot:'5:class:0',level:5,pack:'p',id:'x1',name:'Feat X',choices:{skill:'stealth'},skillSpecs:[{flag:'skill'}]};
test('0.7.27-LU-1 happy path: marker, feat created with preset choice and location, one final update, marker gone, ledger entry',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);
 const r=await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.equal(r.level,5);assert.equal(a._source.system.details.level.value,5);assert.equal(markerOf(a),null);
 assert.deepEqual(a._source.system.build.attributes.boosts[5],['str','dex','con','wis']);assert.equal(a._source.system.skills.stealth.rank,1);
 const created=[...a.items.contents];assert.equal(created.length,1);assert.equal(created[0].system.location,'class-5');assert.equal(created[0].system.level.taken,5);
 assert.equal(created[0].system.rules[0].selection,'stealth');assert.equal(created[0].flags.system.rulesSelections.skill,'stealth');
 assert.deepEqual(a.calls.find(c=>c[0]==='create')[2],{keepId:true});
 assert.equal(levelUpLedgerOf(a)[0].kind,'levelup');assert.deepEqual(levelUpLedgerOf(a)[0].createdItemIds,['id1']);assert.equal(ledgerOf(a).length,0,'the build ledger (undoLast) never sees a level up');
 assert.ok(!a.calls.some(c=>c[0]==='update'&&Object.keys(c[1]).some(k=>k.includes('attributes.hp'))),'hp.value is never written');
});
test('0.7.27-LU-2 off, not ready and an existing marker write nothing',async()=>{
 const a=actor(4);let user=env(plan5(),[entry],{enabled:false});
 await assert.rejects(applyLevelUp(a,{user,deps:deps([])}),/switched off/);assert.equal(a.calls.length,0);
 user=env(empty(),[]);await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([])}),/not ready/);assert.equal(a.calls.length,0);
 user=env(plan5(),[entry]);a._source.flags['pf2e-mobile-player']={levelup:{attempt:'x',to:5,from:4,startedAt:1,heartbeat:1}};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/already running/);assert.equal(a.calls.length,0);
});
test('0.7.27-LU-3 creating the feat fails: level untouched, nothing left, marker cleared',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a.fail='create';
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/create failed/);
 assert.equal(a._source.system.details.level.value,4);assert.equal(a.items.contents.length,0);assert.equal(markerOf(a),null);assert.equal(levelUpLedgerOf(a).length,0);
});
test('0.7.27-LU-4 final update fails: created items are deleted again, level stays, marker cleared',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/veto/);
 assert.equal(a._source.system.details.level.value,4);assert.equal(a.items.contents.length,0);assert.equal(markerOf(a),null);
});
test('0.7.27-LU-5 a dialog during creation is closed, counted and rolls everything back',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);
 const handlers=[];globalThis.Hooks={on:(n,f)=>{handlers.push(f);return handlers.length;},off:()=>{}};
 const real=a.createEmbeddedDocuments.bind(a);a.createEmbeddedDocuments=async(t,d,o)=>{await real(t,d,o);class PickAThingPrompt{constructor(){this.item={name:'Feat X'};}close(){return Promise.resolve();}}handlers.forEach(h=>h(new PickAThingPrompt()));};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/dialog/);
 assert.equal(a.items.contents.length,0);assert.equal(a._source.system.details.level.value,4);assert.equal(markerOf(a),null);
});
test('0.7.27-LU-6 a second device taking over the marker stops this run without touching the sheet',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;await real(u);if(n===1)a._source.flags['pf2e-mobile-player'].levelup.attempt='other';};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}));
 assert.equal(a._source.system.details.level.value,4);assert.equal(a.items.contents.length,0);
 assert.equal(markerOf(a).attempt,'other','the foreign marker is not removed');
});
test('0.7.27-LU-7 double tap is refused while running',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);const d=deps([{key:'5:class:0',eligibility:'met'}]);
 const p1=applyLevelUp(a,{user,wait:async()=>{},deps:d});await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:d}));await p1;assert.equal(a.items.contents.length,1);
});
test('0.7.27-LU-8 recover: fresh marker is refused, stale one with unreached level rolls back, reached level keeps items',async()=>{
 const a=actor(4);env(empty());a._source.flags['pf2e-mobile-player']={levelup:{attempt:'x',from:4,to:5,startedAt:1000,heartbeat:1000,createdItemIds:['i1'],snapshot:{level:4,ranks:{}}}};
 await assert.rejects(recoverLevelUp(a,{now:2000}),/already running/);
 await a.createEmbeddedDocuments('Item',[{_id:'i1',name:'f'}]);
 assert.equal((await recoverLevelUp(a,{now:100000})).recovered,'rolled-back');assert.equal(a.items.contents.length,0);assert.equal(markerOf(a),null);
 const b=actor(5);b._source.flags['pf2e-mobile-player']={levelup:{attempt:'x',from:4,to:5,phase:'B2',startedAt:1,heartbeat:1,createdItemIds:['i2'],snapshot:{level:4,ranks:{}}}};
 await b.createEmbeddedDocuments('Item',[{_id:'i2',name:'f'}]);
 assert.equal((await recoverLevelUp(b,{now:100000})).recovered,'level-kept');assert.equal(b.items.contents.length,1);assert.equal(markerOf(b),null);
});
test('0.7.27-LU-9 buildStep: only planned paths, skill rank from the prepared rank, nothing written',()=>{
 const a=actor(4);env(plan5());const before=JSON.stringify(a._source);
 const s=buildStep(a,5,plan5(),[],{},()=>'z');
 assert.deepEqual(Object.keys(s.update).sort(),['system.build.attributes.boosts.5','system.details.level.value','system.skills.stealth.rank']);assert.equal(s.update['system.skills.stealth.rank'],1);
 assert.equal(JSON.stringify(a._source),before);
});

test('0.7.27-LU-10 the final update lands but a dialog opened: everything is rolled back from the marker, level and items',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);const handlers=[];globalThis.Hooks={on:(n,f)=>{handlers.push(f);return handlers.length;},off:()=>{}};
 const real=a.update.bind(a);let n=0;a.update=async u=>{n++;await real(u);if(n===3){class PickAThingPrompt{constructor(){this.item={name:'Feature'};}close(){return Promise.resolve();}}handlers.forEach(h=>h(new PickAThingPrompt()));}};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/dialog/);
 assert.equal(a._source.system.details.level.value,4);assert.equal(a._source.system.skills.stealth?.rank??0,0);assert.equal(a.items.contents.length,0);assert.equal(markerOf(a),null);assert.equal(levelUpLedgerOf(a).length,0);
});
test('0.7.27-LU-11 deleting the items fails during rollback: the marker stays so that it can be cleaned up',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a.fail='create-then-fail';
 const real=a.createEmbeddedDocuments.bind(a);a.createEmbeddedDocuments=async(...x)=>{await real(...x);throw Error('boom');};
 a.deleteEmbeddedDocuments=async()=>{throw Error('no delete');};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/partially/);
 assert.ok(markerOf(a),'marker kept');assert.equal(a.items.contents.length,1);
});
test('0.7.27-LU-12 a foreign marker after creation: own items go, the foreign marker stays',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);const real=a.createEmbeddedDocuments.bind(a);
 a.createEmbeddedDocuments=async(...x)=>{await real(...x);a._source.flags['pf2e-mobile-player'].levelup={attempt:'other',phase:'A',from:4,to:5,startedAt:1,heartbeat:1};};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}));
 assert.equal(a.items.contents.length,0);assert.equal(markerOf(a).attempt,'other');assert.equal(a._source.system.details.level.value,4);
});
test('0.7.27-LU-13 gradual boosts without the earlier boosts of the group are blocked before anything is written',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);
 globalThis.game.pf2e.settings.variants.gab=true;
 let r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([{key:'5:class:0',eligibility:'met'}]).check});assert.ok(r.blocked.some(b=>b.reason==='boosts-gap'));
 assert.equal(a.calls.length,0);
});

// Zauberschritt (PR 97 + Zauberanbindung): Daten kommen von prepareSpellStep, der Kern schreibt, prüft und nimmt zurück.
const casterEntry=()=>({_id:'E1',id:'E1',type:'spellcastingEntry',_source:{system:{slots:{slot3:{max:2,value:2}}}}});
async function casterActor(){
 const a=actor(4);await a.createEmbeddedDocuments('Item',[casterEntry()]);a.calls.length=0;
 a.updateEmbeddedDocuments=async(t,ups)=>{a.calls.push(['embedded',ups]);for(const u of ups){const it=a.items.get(u._id);for(const [p,v] of Object.entries(u))if(p!=='_id')setPath(it._source,p,v);}};
 return a;}
const spellStep=(over={})=>async()=>({status:'ok',level:5,preview:[{kind:'slots',rank:3,from:2,to:3,change:'raise'},{kind:'spell',name:'Fireball'}],
 creates:[{_id:'sp1',id:'sp1',type:'spell',name:'Fireball',system:{}}],itemUpdates:[{_id:'E1','system.slots.slot3.max':3,'system.slots.slot3.value':3}],actorUpdate:{},expected:{},
 journal:{createdSpells:['sp1'],spellSlots:{v:1,entryId:'E1',before:{slot3:{max:2,value:2}},after:{slot3:{max:3,value:3,kind:'raise'}}}},notes:[],...over});
test('0.7.27-LU-14 spell step: spell created with the feats, slots raised before the level, preview in the ledger',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:spellStep()};d.check={...d.check,prepareSpell:spellStep()};
 await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:d});
 assert.ok(a.items.get('sp1'));assert.equal(a.items.get('E1')._source.system.slots.slot3.max,3);
 assert.equal(a._source.system.details.level.value,5);assert.equal(markerOf(a),null);
 assert.ok(levelUpLedgerOf(a)[0].createdItemIds.includes('sp1'));assert.equal(levelUpLedgerOf(a)[0].spells[1].name,'Fireball');
 const order=a.calls.map(c=>c[0]);assert.ok(order.indexOf('embedded')>order.indexOf('create'));
});
test('0.7.27-LU-15 a blocked spell step stops before anything is written',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);
 const blocked=async()=>({status:'blocked',reason:'spells-open',open:1});
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:blocked};d.check={...d.check,prepareSpell:blocked};
 const c=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:d.check});
 assert.ok(c.blocked.some(b=>b.kind==='spells'&&b.reason==='spells-open'));
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:d}),/not ready/);assert.equal(a.calls.length,0);
});
test('0.7.27-LU-16 final update fails: spell deleted, slots restored from the marker journal',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:spellStep()};d.check={...d.check,prepareSpell:spellStep()};
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:d}),/veto/);
 assert.equal(a.items.get('sp1'),undefined);assert.equal(a.items.get('E1')._source.system.slots.slot3.max,2);assert.equal(a.items.get('E1')._source.system.slots.slot3.value,2);
 assert.equal(a._source.system.details.level.value,4);assert.equal(markerOf(a),null);
});
test('0.7.27-LU-17 slots changed by someone else since the level up are not touched on rollback',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;if(n===3){a.items.get('E1')._source.system.slots.slot3.max=5;throw Error('veto');}return real(u);};
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:spellStep()};d.check={...d.check,prepareSpell:spellStep()};
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:d}),/veto/);
 assert.equal(a.items.get('E1')._source.system.slots.slot3.max,5);assert.equal(a.items.get('sp1'),undefined);
});
test('0.7.27-LU-18 rollback that dies halfway leaves phase R: recover finishes it instead of keeping the new level',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 const del=a.deleteEmbeddedDocuments.bind(a);let failDelete=true;
 a.deleteEmbeddedDocuments=async(t,ids)=>{if(failDelete)throw Error('delete failed');return del(t,ids);};
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:spellStep()};d.check={...d.check,prepareSpell:spellStep()};
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:d}),/partially/);
 assert.equal(markerOf(a).phase,'R');
 failDelete=false;
 const r=await recoverLevelUp(a,{user,now:Date.now()+120000});
 assert.equal(r.recovered,'rolled-back');assert.equal(a.items.get('sp1'),undefined);assert.equal(a._source.system.details.level.value,4);assert.equal(markerOf(a),null);
});
test('0.7.27-LU-19 a late slot update after another device cleaned up is reverted',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:spellStep()};d.check={...d.check,prepareSpell:spellStep()};
 const real=a.updateEmbeddedDocuments;
 a.updateEmbeddedDocuments=async(t,ups)=>{await real(t,ups);if(ups[0]?._id==='E1'&&ups[0]['system.slots.slot3.max']===3){a._source.flags['pf2e-mobile-player'].levelup=null;await a.deleteEmbeddedDocuments('Item',['sp1']);}};
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:d}));
 assert.equal(a.items.get('E1')._source.system.slots.slot3.max,2);assert.equal(a._source.system.details.level.value,4);
});

test('0.7.27-LU-20 Int boost: the chosen skill is trained with the level, rollback restores it',async()=>{
 const a=actor(4),p=plan5();p.boosts[5]=['str','dex','con','int'];p.intSkills={5:['arcana']};p.intLanguages={5:['elven']};a.skills.arcana={rank:0};a._source.system.details.languages={value:['taldane']};
 const user=env(p,[entry]);
 const r=await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.equal(r.level,5);assert.equal(a._source.system.skills.arcana.rank,1);assert.equal(a._source.system.skills.stealth.rank,1);
 assert.deepEqual(a._source.system.build.attributes.boosts[5],['str','dex','con','int']);
 assert.deepEqual(a._source.system.details.languages.value,['taldane','elven']);
});
test('0.7.27-LU-22 Int language rollback restores the language list',async()=>{
 const a=actor(4),p=plan5();p.boosts[5]=['str','dex','con','int'];p.intSkills={5:['arcana']};p.intLanguages={5:['elven']};a.skills.arcana={rank:0};a._source.system.details.languages={value:['taldane']};
 const user=env(p,[entry]);const real=a.update.bind(a);let n=0;a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/veto/);
 assert.deepEqual(a._source.system.details.languages.value,['taldane']);assert.equal(a._source.system.skills.arcana?.rank??0,0);assert.equal(markerOf(a),null);
});
test('0.7.27-LU-21 Int boost with the skills missing writes nothing',async()=>{
 const a=actor(4),p=plan5();p.boosts[5]=['str','dex','con','int'];
 const user=env(p,[entry]);
 await assert.rejects(applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/not ready/);assert.equal(a.calls.length,0);
});

const gradualPlan=()=>{const p=empty();p.boosts[4]=['con'];return p;};
test('RULE-GAB-1 gradual boosts: the level boost lands in the group bucket (key 5) after the earlier ones, nothing else is written',async()=>{
 const a=actor(3),user=env(gradualPlan(),[]);globalThis.game.pf2e.settings.variants.gab=true;
 a._source.system.build.attributes.boosts[5]=['str','dex'];
 const r=await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([])});
 assert.equal(r.level,4);assert.equal(a._source.system.details.level.value,4);assert.deepEqual(a._source.system.build.attributes.boosts[5],['str','dex','con']);
 assert.equal(a._source.system.build.attributes.boosts[4],undefined,'no bucket under the level key');assert.equal(markerOf(a),null);
});
test('RULE-GAB-2 gradual boosts: a failed write restores the group bucket',async()=>{
 const a=actor(3),user=env(gradualPlan(),[]);globalThis.game.pf2e.settings.variants.gab=true;
 a._source.system.build.attributes.boosts[5]=['str','dex'];
 const real=a.update.bind(a);let n=0;a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([])}));
 assert.equal(a._source.system.details.level.value,3);assert.deepEqual(a._source.system.build.attributes.boosts[5],['str','dex']);assert.equal(markerOf(a),null);
});
test('RULE-GAB-3 gradual boosts: an attribute already raised in the group is refused, a missing earlier boost blocks',async()=>{
 const a=actor(3),user=env(gradualPlan(),[]);globalThis.game.pf2e.settings.variants.gab=true;
 a._source.system.build.attributes.boosts[5]=['con','dex'];
 let r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([]).check});assert.ok(r.blocked.some(b=>b.reason==='boosts-invalid'));
 a._source.system.build.attributes.boosts[5]=['dex'];
 r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([]).check});assert.ok(r.blocked.some(b=>b.reason==='boosts-gap'));
});
import {featLocation} from '../src/levelup.mjs';
test('RULE-LOC-1 paragon and mythic calling slots get their own group, other slots keep group-level',()=>{
 const a=actor(4);env(empty(),[]);
 a.class.system.ancestryFeatLevels={value:[1,5,9,13,17]};
 const v={fa:false,gab:false,abp:null,mythic:null,paragon:true,dual:false};
 assert.equal(featLocation(a,'3:ancestry:0','ancestry',3,v),'bonus-3');
 assert.equal(featLocation(a,'1:ancestry:0','ancestry',1,v),'ancestry-1','the regular slot keeps its place');
 assert.equal(featLocation(a,'1:ancestry:1','ancestry',1,v),'bonus-1');
 globalThis.game.pf2e.settings.campaign={feats:{sections:[{id:'ancestryParagon'}]}};
 assert.equal(featLocation(a,'3:ancestry:0','ancestry',3,v),'ancestryParagon-3');
 assert.equal(featLocation(a,'1:mythic-calling:0','mythic-calling',1,v),'mythic-calling');
 assert.equal(featLocation(a,'5:class:0','class',5,{...v,paragon:false}),'class-5');
});
test('XP-LU-1 one level costs max XP once, the XP path stays out of the ledger changes',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a._source.system.details.xp={value:1250,max:1000};
 await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.equal(a._source.system.details.xp.value,250);assert.ok(!levelUpLedgerOf(a)[0].changes.some(c=>c.path.includes('xp')));
});
test('XP-LU-2 no XP deduction when the GM raised the level without XP',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a._source.system.details.xp={value:300,max:1000};
 await applyLevelUp(a,{user,now:1000,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.equal(a._source.system.details.xp.value,300);
});
test('XP-LU-3 rollback gives the XP back and keeps XP entered meanwhile',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a._source.system.details.xp={value:1250,max:1000};const handlers=[];globalThis.Hooks={on:(n,f)=>{handlers.push(f);return handlers.length;},off:()=>{}};
 const real=a.update.bind(a);let n=0;a.update=async u=>{n++;await real(u);if(n===3){a._source.system.details.xp.value+=100;class PickAThingPrompt{constructor(){this.item={name:'Feature'};}close(){return Promise.resolve();}}handlers.forEach(h=>h(new PickAThingPrompt()));}};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}),/dialog/);
 assert.equal(a._source.system.details.level.value,4);assert.equal(a._source.system.details.xp.value,1350);
});
test('XP-LU-4 a second device that finished first: this run writes nothing and takes no second XP',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);a._source.system.details.xp={value:2100,max:1000};
 // Gerät 2 hebt die Stufe zwischen Plan und Schreiben (während der Sicherung) auf 5
 const orig=user.setFlag;user.setFlag=async(...x)=>{a._source.system.details.level.value=5;return orig(...x);};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}));
 assert.equal(a._source.system.details.xp.value,2100);assert.equal(a.items.contents.length,0);
});

const manualMods=a=>{a._source.system.abilities={str:{mod:4},dex:{mod:3},con:{mod:3},int:{mod:3},wis:{mod:2},cha:{mod:0}};return a;};
const modsOf=a=>Object.fromEntries(keys.map(k=>[k,a._source.system.abilities[k]?.mod]));
test('MAN-1 manual attributes: the level up writes the mods (3 to 4, 4 to 4,5) and mirrors the choice, nothing is blocked',async()=>{
 const a=manualMods(actor(4)),user=env(plan5(),[entry]);
 const r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([{key:'5:class:0',eligibility:'met'}]).check});
 assert.equal(r.status,'ready');assert.deepEqual(r.preview.manualBoosts.map(w=>[w.key,w.before,w.after]),[['str',4,4.5],['dex',3,4],['con',3,4],['wis',2,3]]);
 await applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.deepEqual(modsOf(a),{str:4.5,dex:4,con:4,int:3,wis:3,cha:0});assert.deepEqual(a._source.system.build.attributes.boosts[5],['str','dex','con','wis']);assert.equal(a._source.system.details.level.value,5);
});
test('MAN-2 manual attributes: a failing final update gives the mods back',async()=>{
 const a=manualMods(actor(4)),user=env(plan5(),[entry]);const real=a.update.bind(a);let n=0;
 a.update=async u=>{n++;if(n===3)throw Error('veto');return real(u);};
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}));
 assert.deepEqual(modsOf(a),{str:4,dex:3,con:3,int:3,wis:2,cha:0});assert.equal(a._source.system.details.level.value,4);assert.equal(markerOf(a),null);
});
test('MAN-3 manual attributes: a sheet that left manual mode or changed a mod before the final update is not written',async()=>{
 for(const change of [a=>{a._source.system.abilities={};},a=>{a._source.system.abilities.str.mod=3;}]){
  const a=manualMods(actor(4)),user=env(plan5(),[entry]);const real=a.createEmbeddedDocuments.bind(a);
  a.createEmbeddedDocuments=async(...x)=>{await real(...x);change(a);};
  await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},deps:deps([{key:'5:class:0',eligibility:'met'}])}));
  assert.equal(a._source.system.details.level.value,4);assert.equal(a.items.contents.length,0);
  assert.ok(!a.calls.some(c=>c[0]==='update'&&Object.keys(c[1]).some(k=>k.startsWith('system.abilities.'))),'no ability path is written');
 }
});
test('MAN-4 manual attributes: Int owed follows the mod from the source (3 to 4 gives one, 4 to 4,5 none), reached levels stay unknown',()=>{
 const a=manualMods(actor(4)),p=empty();p.boosts[5]=['int','str','dex','con'];
 env(p);assert.equal(intSkillOwed(a,p,5),1);
 a._source.system.abilities.int.mod=4;assert.equal(intSkillOwed(a,p,5),0);
 assert.equal(intSkillOwed(a,p,4),null);assert.equal(intSkillOwed(a,empty(),5),null,'an unchosen level is unknown');assert.equal(intSkillOwed(a,p,6),0);
});
test('MAN-5 manual attributes with gradual boosts: blocked in the middle of a group with its own reason',async()=>{
 const a=manualMods(actor(4)),user=env(plan5(),[entry]);globalThis.game.pf2e.settings.variants.gab=true;
 const r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([{key:'5:class:0',eligibility:'met'}]).check});
 assert.ok(r.blocked.some(b=>b.reason==='boosts-gap-manual'));assert.equal(a.calls.length,0);
});

// 0.14.0 (Bogen-frei): PF2e-Fragen beim Anlegen beantwortet das Modul selbst, wenn `ask` übergeben wird.
function fakePrompt(name,choices){const sel={v:undefined};return {constructor:{name:'PickAThingPrompt'},item:{name},prompt:'Select',choices,allowNoSelection:false,selection:undefined,closed:false,close(){this.closed=true;return Promise.resolve();}};}
function promptingActor(a,handlersRef,names){const real=a.createEmbeddedDocuments.bind(a);const prompts=[];a.createEmbeddedDocuments=async(t,d,o)=>{await real(t,d,o);for(const n of names){const p=fakePrompt(n,[{value:'a',label:'A'},{value:'b',label:'B'}]);prompts.push(p);handlersRef.forEach(h=>h(p));await new Promise(r=>setTimeout(r,5));}};return prompts;}
test('0.14.0-LU-7 with ask, PF2e questions of a created feat are answered by the module and the level is applied',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);
 const handlers=[];globalThis.Hooks={on:(n,f)=>{handlers.push(f);return handlers.length;},off:()=>{}};
 const prompts=promptingActor(a,handlers,['Gate Junction','Energized Spark']);
 const seen=[];
 const r=await applyLevelUp(a,{user,now:1000,wait:async()=>{},ask:async info=>{seen.push(info.name);return 'b';},deps:deps([{key:'5:class:0',eligibility:'met'}])});
 assert.equal(r.level,5);assert.deepEqual(seen,['Gate Junction','Energized Spark']);
 assert.deepEqual(prompts.map(p=>p.selection.value),['b','b']);assert.equal(a._source.system.details.level.value,5);assert.equal(markerOf(a),null);
});
test('0.14.0-LU-8 cancelling a module question rolls everything back',async()=>{
 const a=actor(4),user=env(plan5(),[entry]);
 const handlers=[];globalThis.Hooks={on:(n,f)=>{handlers.push(f);return handlers.length;},off:()=>{}};
 promptingActor(a,handlers,['Gate Junction']);
 const {CANCEL}=await import('../src/abc-write.mjs');
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},ask:async()=>CANCEL,deps:deps([{key:'5:class:0',eligibility:'met'}])}),/Cancelled/);
 assert.equal(a.items.contents.length,0);assert.equal(a._source.system.details.level.value,4);assert.equal(markerOf(a),null);
});
import {gradualGroupBefore} from '../src/advancement.mjs';
test('0.14.0-MAN-6 manual attributes with gradual boosts: the plan fills the earlier boosts of the group, otherwise the old block stays',async()=>{
 const a=manualMods(actor(4)),user=env(plan5(),[entry]);globalThis.game.pf2e.settings.variants.gab=true;
 const v={gab:true};
 const p=plan5();p.boosts[2]=['str'];p.boosts[3]=['dex'];p.boosts[4]=['con'];p.boosts[5]=['wis'];
 assert.deepEqual(gradualGroupBefore(a,p,5,v),['str','dex','con']);
 assert.equal(gradualGroupBefore(a,plan5(),5,v),null,'earlier levels unknown');
 const r=await checkLevelUp(a,{user,target:{mode:'group',groupLevel:9},deps:deps([{key:'5:class:0',eligibility:'met'}]).check});
 assert.ok(r.blocked.some(b=>b.reason==='boosts-gap-manual'));
 const b=actor(4);globalThis.game.pf2e.settings.variants.gab=true;assert.equal(gradualGroupBefore(b,p,5,v),null,'a non-manual sheet still needs its real boosts');
});
test('0.14.0-LU-9 Advanced Domain with several domains: the module asks the domain and prepares the spell step again with it',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);
 const calls=[];
 const prep=async(actorArg,level,opts)=>{calls.push(opts.domainChoice??null);return opts.domainChoice?spellStep()():spellStep({notes:[{code:'domain-choice-needed',domains:['fire','air']}]})();};
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:prep};d.check={...d.check,prepareSpell:spellStep()};
 const asked=[];
 await applyLevelUp(a,{user,now:1000,wait:async()=>{},ask:async info=>{asked.push(info.choices.map(c=>c.value));return 'air';},deps:d});
 assert.deepEqual(asked,[['fire','air']]);assert.deepEqual(calls,[null,'air']);assert.equal(a._source.system.details.level.value,5);
});
test('0.14.0-LU-10 cancelling the domain question stops before anything is written',async()=>{
 const a=await casterActor(),user=env(plan5(),[entry]);
 const prep=async()=>spellStep({notes:[{code:'domain-choice-needed',domains:['fire','air']}]})();
 const d={...deps([{key:'5:class:0',eligibility:'met'}]),prepareSpell:prep};d.check={...d.check,prepareSpell:spellStep()};
 const {CANCEL}=await import('../src/abc-write.mjs');
 await assert.rejects(applyLevelUp(a,{user,wait:async()=>{},ask:async()=>CANCEL,deps:d}),/Cancelled/);
 assert.equal(a._source.system.details.level.value,4);assert.equal(a.calls.filter(c=>c[0]==='create'||c[0]==='update').length,0);assert.equal(markerOf(a),null);
});
