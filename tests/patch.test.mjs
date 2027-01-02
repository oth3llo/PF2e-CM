import {test} from 'node:test';import assert from 'node:assert/strict';
import {itemNames} from '../src/item-names.mjs';import {resolutionWarning,mobileDevice} from '../src/mobile-warning.mjs';import {canInvest} from '../src/inventory.mjs';
const item={name:'Heiltrank (Healing Potion)',flags:{babele:{originalName:'Healing Potion'}}};
test('German names display German, both searchable',()=>{globalThis.game={i18n:{lang:'de'}};assert.deepEqual(itemNames(item),{display:'Heiltrank',search:'Heiltrank Healing Potion'});});
test('English uses known original',()=>{globalThis.game={i18n:{lang:'en'}};assert.equal(itemNames(item).display,'Healing Potion');});
test('custom parentheses preserved',()=>{assert.equal(itemNames({name:'Sword (custom)'}).display,'Sword (custom)');assert.equal(itemNames({...item,name:'My potion (gift)'}).display,'My potion (gift)');});
test('unidentified original never exposed',()=>{assert.deepEqual(itemNames({...item,name:'Unknown potion',isIdentified:false}),{display:'Unknown potion',search:'Unknown potion'});});
test('investment recognizes native and raw traits',()=>{const a={toggleInvested(){}};assert.ok(canInvest(a,{system:{traits:{value:['invested']}}}));assert.ok(!canInvest(a,{traits:new Set(['invested']),isIdentified:false}));assert.ok(!canInvest(a,{traits:new Set(['magical'])}));});
test('resolution only',()=>{assert.ok(resolutionWarning('Foundry Virtual Tabletop requires a minimum screen resolution of 1024px'));assert.ok(resolutionWarning('Foundry Virtual Tabletop benötigt eine Mindestauflösung'));assert.ok(!resolutionWarning('Foundry VTT WebGL error'));});
test('mobile detection preserves desktop',()=>{assert.ok(mobileDevice({userAgent:'iPhone'}));assert.ok(mobileDevice({platform:'MacIntel',maxTouchPoints:5},{width:1024,height:1366}));assert.ok(!mobileDevice({platform:'Win32',maxTouchPoints:2},{width:1920,height:1080}));});
test('original name preceding translation',()=>{globalThis.game={i18n:{lang:'de'}};assert.equal(itemNames({...item,name:'Healing Potion (Heiltrank)'}).display,'Heiltrank');globalThis.game.i18n.lang='en';assert.equal(itemNames({...item,name:'Healing Potion / Heiltrank'}).display,'Healing Potion');});
test('source index supplies missing embedded metadata',()=>{globalThis.game={i18n:{lang:'de'},packs:new Map([['pf2e.equipment-srd',{visible:true,index:new Map([['abc',{name:'Healing Potion'}]])}]])};assert.equal(itemNames({name:'Heiltrank / Healing Potion',sourceId:'Compendium.pf2e.equipment-srd.Item.abc'}).display,'Heiltrank');});
test('no source access for unidentified items',()=>{globalThis.game={i18n:{lang:'en'},packs:{get(){throw Error('must not inspect')}}};assert.equal(itemNames({name:'Unknown',isIdentified:false,sourceId:'Compendium.pf2e.equipment-srd.Item.abc'}).display,'Unknown');});
test('resolution text without brand and viewport variants',()=>{assert.ok(resolutionWarning('Die Bildschirmauflösung muss mindestens 1366 x 768 Pixel betragen.'));assert.ok(resolutionWarning('Your viewport is below the minimum size of 1024px by 768px'));assert.ok(!resolutionWarning('Foundry VTT WebGL initialization error'));assert.ok(!resolutionWarning('Foundry VTT requires a minimum texture resolution for this image'));});
test('ambiguous custom delimiter is preserved',()=>{globalThis.game={i18n:{lang:'de'},packs:new Map([['pf2e.equipment-srd',{visible:true,index:new Map([['abc',{name:'Sword / Gift'}]])}]])};assert.equal(itemNames({name:'Sword / Gift',sourceId:'Compendium.pf2e.equipment-srd.Item.abc'}).display,'Sword / Gift');});
test('reported compact slash with original metadata',()=>{globalThis.game={i18n:{lang:'de'}};const i={name:'Holzschild/Wooden Shield',flags:{babele:{originalName:'Wooden Shield'}}};assert.equal(itemNames(i).display,'Holzschild');game.i18n.lang='en';assert.equal(itemNames(i).display,'Wooden Shield');});
test('reported compact slash without metadata with German PF2e active',()=>{globalThis.game={i18n:{lang:'de'},modules:new Map([['lang-de-pf2e',{active:true}]])};const i={name:'Holzschild/Wooden Shield'};assert.deepEqual(itemNames(i),{display:'Holzschild',search:'Holzschild Wooden Shield'});game.i18n.lang='en';assert.equal(itemNames(i).display,'Wooden Shield');assert.equal(i.name,'Holzschild/Wooden Shield');assert.equal(itemNames({...i,isIdentified:false}).display,i.name);});
test('compact slash preserved without German module',()=>{globalThis.game={i18n:{lang:'de'}};assert.equal(itemNames({name:'Sword/Gift'}).display,'Sword/Gift');});
test('exact reported warning',()=>{for(const word of ['dimension','deimension'])assert.ok(resolutionWarning(`Foundry Virtual Tabletop requires a usable window ${word} of 1024px by 768px or greater. The current window are 393px by 671px. You currently have a zoom factor applied either at the operating system or browser level, which is reducing the effective size of your window...`));assert.ok(!resolutionWarning('Foundry Virtual Tabletop requires a usable window texture of 1024px by 768px or greater.'));});
test('choice in brackets stays, own original needed for "Original (Text)"',()=>{
 globalThis.game={i18n:{lang:'de'},packs:new Map([['pf2e.classfeatures',{visible:true,index:new Map([['abc',{name:'Weapon Legend'}]])}]])};
 const i={name:'Weapon Legend (Axe)',sourceId:'Compendium.pf2e.classfeatures.Item.abc'};
 assert.equal(itemNames(i).display,'Weapon Legend (Axe)');
 game.packs.get('pf2e.classfeatures').index.set('abc',{name:'Legendärer Waffenmeister / Weapon Legend',originalName:'Weapon Legend'});
 assert.equal(itemNames(i).display,'Legendärer Waffenmeister (Axe)');
 assert.equal(itemNames({name:'Kämpferwaffenmeisterschaft/Fighter Weapon Mastery (Club)',flags:{babele:{originalName:'Fighter Weapon Mastery'}}}).display,'Kämpferwaffenmeisterschaft (Club)');
});
test('spellcasting entry names follow the German language',()=>{
 globalThis.game={i18n:{lang:'de'}};
 assert.equal(itemNames({name:'Magier Spells',type:'spellcastingEntry'}).display,'Magier Zauber');
 assert.equal(itemNames({name:'Magier Focus Spells',type:'spellcastingEntry'}).display,'Magier Fokuszauber');
 globalThis.game.i18n.lang='en';
 assert.equal(itemNames({name:'Magier Spells',type:'spellcastingEntry'}).display,'Magier Spells');
});
test('item without compendium source gets its German name from the translation file',async()=>{
 const {primeItemNameIndexes}=await import('../src/item-names.mjs');
 globalThis.game={i18n:{lang:'de'},modules:new Map([['lang-de-pf2e',{active:true}]]),packs:new Map()};
 const real=globalThis.fetch;
 globalThis.fetch=async url=>String(url).includes('pf2e.feats-srd')?{ok:true,json:async()=>({entries:{'Animal Companion':{name:'Tiergefährte'}}})}:{ok:false};
 try{
  const i={name:'Animal Companion',type:'feat'};
  assert.equal(itemNames(i).display,'Animal Companion');
  await primeItemNameIndexes([i]);
  assert.equal(itemNames(i).display,'Tiergefährte');
  globalThis.game.i18n.lang='en';
  assert.equal(itemNames(i).display,'Animal Companion');
 }finally{globalThis.fetch=real;}
});
