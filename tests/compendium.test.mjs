import test from 'node:test';import assert from 'node:assert/strict';
import {shouldAutoOpen,readablePacks,searchIndex,getChoice,addEquipment,descriptionText,rankFeats} from '../src-v0719/compendium.mjs';
const doc={type:'shield',name:'Holzschild/Wooden Shield',toObject:()=>({_id:'x',type:'shield',name:'Holzschild/Wooden Shield'})};
const pack={visible:true,documentName:'Item',collection:'pf2e.equipment',getIndex:async()=>new Map([['x',{_id:'x',type:'shield',name:doc.name}],['f',{_id:'f',type:'feat',name:'Talent'}]]),getDocument:async()=>doc};
globalThis.game={packs:new Map([[pack.collection,pack]]),i18n:{lang:'de'},modules:new Map([['lang-de-pf2e',{active:true}]])};
test('mobile player only, recovery override',()=>{assert.equal(shouldAutoOpen({isGM:false},true,null),true);assert.equal(shouldAutoOpen({isGM:true},true,null),false);assert.equal(shouldAutoOpen({isGM:false},false,null),false);assert.equal(shouldAutoOpen({isGM:false},true,'0'),false);});
test('exclude hidden and actor packs',()=>assert.deepEqual(readablePacks([pack,{...pack,visible:false},{...pack,documentName:'Actor'}]),[pack]));
test('bilingual and type-filtered search',async()=>{for(const q of ['Holzschild','Wooden Shield'])assert.equal((await searchIndex(pack,['shield'],q)).length,1);assert.equal((await searchIndex(pack,['feat'],'Shield')).length,0);});
test('reject inaccessible packs and wrong types',async()=>{await assert.rejects(getChoice({...pack,visible:false},'x',['shield']));await assert.rejects(getChoice(pack,'x',['feat']));});
test('equipment import preserves name without source id collision',async()=>{let created;await addEquipment({type:'character',isOwner:true,createEmbeddedDocuments:async(_,data)=>{created=data}},pack,'x');assert.equal(created[0].name,doc.name);assert.equal(created[0]._id,undefined);});
test('reject unowned actors',async()=>assert.rejects(addEquipment({type:'character',isOwner:false},pack,'x')));
test('unidentified description not exposed',()=>{assert.equal(descriptionText({isIdentified:false,system:{description:{value:'secret'}}}),'');assert.equal(descriptionText({system:{description:{value:'<p>Text</p>'}}}),'<p>Text</p>');});
test('index search includes separately stored original name',async()=>{const p={...pack,getIndex:async()=>new Map([['x',{_id:'x',type:'shield',name:'Holzschild',flags:{babele:{originalName:'Wooden Shield'}}}]])};game.packs.set('other',p);try{assert.equal((await searchIndex(p,['shield'],'Wooden Shield')).length,1)}finally{game.packs.delete('other')}});

test('native description resolves rules without revealing secrets',async()=>{const {enrichedDescription}=await import('../src-v0719/compendium.mjs');let opts;const item={system:{description:{value:'@Check[fortitude|dc:20]'}},getDescription:async o=>{opts=o;return {value:'<p>Fortitude DC 20</p>',gm:'secret'}}};assert.equal(await enrichedDescription(item),'<p>Fortitude DC 20</p>');assert.equal(opts.secrets,false);assert.equal(opts.relativeTo,item);assert.equal(opts.custom,true);assert.equal(opts.embeds,false);});
test('unidentified item never calls native enrichment',async()=>{const {enrichedDescription}=await import('../src-v0719/compendium.mjs');assert.equal(await enrichedDescription({isIdentified:false,getDescription:()=>{throw Error('must not call')}}),'');});
test('fallback preserves checks and explicit link names',async()=>{const {readableRuleText}=await import('../src-v0719/compendium.mjs');assert.equal(readableRuleText('@UUID[Compendium.foo.bar]{Schildblock} @Check[type:fortitude|dc:20|basic:true]'),'Schildblock fortitude · DC 20 · basic:true');assert.equal(readableRuleText('@UUID[Compendium.foo.bar]'),'@UUID[Compendium.foo.bar]');});
test('filters distinguish rank, rarity, type, trait and subcategory',async()=>{const {filterChoices}=await import('../src-v0719/compendium.mjs');const rows=[{name:'B',type:'feat',system:{level:{value:4},category:'class',traits:{rarity:'rare',value:['fighter']}}},{name:'A',type:'feat',system:{level:{value:2},category:'class',traits:{rarity:'common',value:['fighter']}}},{name:'C',type:'spell',system:{level:{value:1},traits:{rarity:'common',traditions:['arcane']}}}];assert.deepEqual(filterChoices(rows,{type:'feat',category:'class',maxLevel:'2',rarity:'common',trait:'fighter'}).map(i=>i.name),['A']);assert.deepEqual(filterChoices(rows,{tradition:'arcane'}).map(i=>i.name),['C']);assert.deepEqual(filterChoices(rows,{sort:'level'}).map(i=>i.name),['C','A','B']);});
test('bilingual names are presented separately rather than duplicated',async()=>{const {indexDisplayNames}=await import('../src-v0719/compendium.mjs');assert.deepEqual(indexDisplayNames({name:'Holzschild/Wooden Shield'}),{primary:'Holzschild',secondary:'Wooden Shield'});});
test('unchanged English inventory item uses verified translated source but custom names remain intact',async()=>{const {itemNames}=await import('../src-v0719/item-names.mjs');const p={visible:true,index:new Map([['abc',{name:'Holzschild/Wooden Shield',flags:{babele:{originalName:'Wooden Shield'}}}]])};game.packs.set('pf2e.test',p);const base={sourceId:'Compendium.pf2e.test.Item.abc'};try{assert.equal(itemNames({...base,name:'Wooden Shield'}).display,'Holzschild');assert.equal(itemNames({...base,name:'My Shield'}).display,'My Shield');assert.equal(itemNames({...base,name:'Wooden Shield',isIdentified:false}).display,'Wooden Shield');}finally{game.packs.delete('pf2e.test');}});
test('hidden source cannot supply translated names',async()=>{const {itemNames}=await import('../src-v0719/item-names.mjs');game.packs.set('pf2e.secret',{visible:false,get index(){throw Error('must not inspect')}});try{assert.equal(itemNames({name:'Wooden Shield',sourceId:'Compendium.pf2e.secret.Item.abc'}).display,'Wooden Shield');}finally{game.packs.delete('pf2e.secret');}});
test('index names order follows language and unidentified names remain protected',async()=>{const {indexDisplayNames,bilingualIndexNames}=await import('../src-v0719/compendium.mjs');const row={name:'Holzschild',flags:{babele:{originalName:'Wooden Shield'}}};game.i18n.lang='en';try{assert.deepEqual(indexDisplayNames(row),{primary:'Wooden Shield',secondary:'Holzschild'});assert.deepEqual(indexDisplayNames({...row,isIdentified:false}),{primary:'Holzschild',secondary:''});assert.equal(bilingualIndexNames({...row,isIdentified:false}),'Holzschild');}finally{game.i18n.lang='de';}});
test('search normalizes delimiters and flattened original metadata',async()=>{const {matchesSearch}=await import('../src-v0719/compendium.mjs');assert.equal(matchesSearch({name:'Kämpferwaffenmeisterschaft/Fighter Weapon Mastery'},'fighter weapon mastery'),true);assert.equal(matchesSearch({name:'Holzschild','flags.babele.originalName':'Wooden Shield'},'wooden shield'),true);});
test('context prevents importing wrong equipment type',async()=>{let writes=0;await assert.rejects(addEquipment({type:'character',isOwner:true,createEmbeddedDocuments:async()=>writes++},pack,'x',['armor']));assert.equal(writes,0);});
test('personal language writes native setting only',async()=>{const {setPlayerLanguage}=await import('../src-v0719/language.mjs');let args;const g={settings:{settings:new Map([['core.language',{scope:'user'}]]),set:async(...a)=>args=a}};await setPlayerLanguage('en',g);assert.deepEqual(args,['core','language','en']);g.settings.settings.set('core.language',{scope:'world'});await assert.rejects(setPlayerLanguage('de',g));await assert.rejects(setPlayerLanguage('fr',g));});
test('feat bilingual compact names respect language even with original metadata',async()=>{const {itemNames}=await import('../src-v0719/item-names.mjs');const item={name:'Kämpferwaffenmeisterschaft/Fighter Weapon Mastery',type:'feat',flags:{babele:{originalName:'Fighter Weapon Mastery'}}};assert.equal(itemNames(item).display,'Kämpferwaffenmeisterschaft');game.i18n.lang='en';try{assert.equal(itemNames(item).display,'Fighter Weapon Mastery');}finally{game.i18n.lang='de';}});

test('feat picker order: selectable first, level descending, then name',()=>{
 const f=(name,level,blocked=false)=>({name,system:{level:{value:level}},blocked});
 const rows=[f('Bär',1),f('Adler',3),f('Zebra',3),f('Ahorn',5,true),f('Xerus',7,true),f('Ameise',1),f('Ohne Stufe',undefined)];
 const out=rankFeats(rows,r=>r.blocked?'blocked':'met').map(x=>x.row.name);
 assert.deepEqual(out,['Adler','Zebra','Ameise','Bär','Ohne Stufe','Xerus','Ahorn']);
});

import {packMayHold} from '../src-v0719/compendium.mjs';
test('picker packs: packs without the wanted item types are skipped, unknown indexes are kept',()=>{
 const pack=types=>({index:new Map(types.map((t,i)=>[String(i),{type:t}]))});
 assert.equal(packMayHold(pack(['feat','action']),['feat']),true);
 assert.equal(packMayHold(pack(['equipment','weapon']),['feat']),false);
 assert.equal(packMayHold({},['feat']),true);
 assert.equal(packMayHold({index:new Map()},['feat']),true);
});

import {cacheStamp} from '../src-v0719/index-cache.mjs';
test('picker cache: stamp changes with module version, language and pack size, not with names',()=>{
 const game=v=>({system:{id:'pf2e',version:'8.7.2'},version:'14.371',i18n:{lang:'de'},modules:new Map([['babele',{version:'2.9.1'}],['lang-de-pf2e',{version:v}],['pf2e-mobile-player',{version:'0.7.19'}]])});
 const pack=n=>({collection:'pf2e.feats-srd',metadata:{packageName:'pf2e'},index:{size:n}});
 const base=cacheStamp(pack(10),game('1'));
 assert.equal(cacheStamp(pack(10),game('1')),base);
 assert.notEqual(cacheStamp(pack(11),game('1')),base);
 assert.notEqual(cacheStamp(pack(10),game('2')),base);
});
