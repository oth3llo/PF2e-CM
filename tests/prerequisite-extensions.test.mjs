import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseExtensionPrerequisite,matchExtension} from '../src/prerequisite-extensions.mjs';
import {speedState,sizeState,featTraitState,spellcastingState} from '../src/build-state.mjs';
import {parsePrerequisiteNode} from '../src/leveler-prerequisites-parsers.mjs';
import {checkPrerequisites} from '../src/leveler-prerequisites-prerequisite-checker.mjs';
globalThis.game={i18n:{lang:'en',has:()=>false,localize:s=>s},settings:{get:()=>undefined}};

const feat=text=>({system:{prerequisites:{value:[{value:text}]}}});
const met=(text,state)=>{const r=checkPrerequisites(feat(text),state);const v=r.tree?.met;return v===null||v===undefined?'unknown':v;};
const base={weaponProficiencies:{simple:2,martial:2,unarmed:1},proficiencies:{fortitude:3,reflex:2,will:1},languages:new Set(['common','elven','dwarven']),
 spellcasting:{hasClassSpellcasting:true,focusPool:true,maxSlotRank:3,spellNames:new Set(['dispel-magic']),spellTraits:new Set(['fire','summon'])},
 deity:{slug:'torag',name:'Torag',category:'deity'},speeds:new Map([['swim',20]]),size:'med',featTraits:{stance:2},companions:{construct:true,animal:false}};

test('PREQ-EXT-1 weapon and save rank without a named weapon',()=>{
 assert.equal(met('expert in any kind of weapon',base),true);
 assert.equal(met('expert in any kind of weapon or unarmed attack',base),true);
 assert.equal(met('master proficiency in a weapon',base),false);
 assert.equal(met('expert in at least one saving throw',base),true);
 assert.equal(met('master in at least one saving throw',base),true);
 assert.equal(met('legendary proficiency in at least one saving throw',base),false);
});
test('PREQ-EXT-2 spell slot rank, focus pool, repertoire, spell traits',()=>{
 assert.equal(met('can cast 3rd rank spells',base),true);
 assert.equal(met('ability to cast 6th-rank or higher spells from spell slots',base),false);
 assert.equal(met('can cast 3rd rank spells',{...base,spellcasting:{}}),false);
 assert.equal(met('You have a focus pool.',base),true);
 assert.equal(met('dispel magic in your spell repertoire',base),true);
 assert.equal(met('heal in your spell repertoire',base),false);
 assert.equal(met('at least one summon spell in your spellbook or repertoire',base),true);
 assert.equal(met('at least one spell with the air, cold, earth, fire, plant, or water trait',base),true);
 assert.equal(met('can cast at least one spell with the vitality trait',base),false);
 assert.equal(met('spell repertoire or ability to prepare spells',base),true);
});
test('PREQ-EXT-3 deity names; any deity; philosophies do not count as a religion',()=>{
 assert.equal(met('worshipper of Torag or Angradd',base),true);
 assert.equal(met('you worship Milani',base),false);
 assert.equal(met('worshipper of Torag or Angradd',{...base,deity:null}),false);
 assert.equal(met('follower of a specific religion',base),true);
 assert.equal(met('follower of a specific religion',{...base,deity:{slug:'atheism',category:'philosophy'}}),false);
 assert.equal(met('follower of a specific religion or philosophy',{...base,deity:{slug:'atheism',category:'philosophy'}}),true);
 // a description is not a list of names
 assert.equal(parseExtensionPrerequisite('you worship a good-aligned deity'),null);
 assert.equal(parseExtensionPrerequisite('worships Pharasma or a psychopomp usher'),null);
 assert.equal(parseExtensionPrerequisite('you follow a deity'),null);
});
test('PREQ-EXT-4 speeds, size, language count, feat traits, companion',()=>{
 assert.equal(met('You have a swim Speed',base),true);
 assert.equal(met("You don't have a swim Speed.",base),false);
 assert.equal(met('fly Speed of at least 20 feet',base),false);
 assert.equal(met('fly Speed of at least 20 feet',{...base,speeds:new Map([['fly',25]])}),true);
 assert.equal(met('fly Speed of at least 20 feet',{...base,speeds:new Map([['fly',15]])}),false);
 // negation needs known speeds: without them the answer is unknown, never "met"
 assert.equal(met("You don't have a swim Speed.",{...base,speeds:undefined}),'unknown');
 assert.equal(met('Medium or Small size',base),true);
 assert.equal(met('Tiny size',base),false);
 assert.equal(met('Tiny size',{...base,size:null}),'unknown');
 assert.equal(met('You speak at least three languages.',base),true);
 assert.equal(met('You speak at least four languages.',base),false);
 assert.equal(met('at least two stances',base),true);
 assert.equal(met('at least one stance feat',{...base,featTraits:{}}),false);
 assert.equal(met('any feat with the oath trait',base),false);
 assert.equal(met('construct companion',base),true);
 assert.equal(met('construct companion',{...base,companions:{construct:false}}),false);
});
test('PREQ-EXT-5 texts that decide on story facts stay unread',()=>{
 for(const t of ['evil alignment','member of the Pathfinder Society','You died and returned as a ghost.','at least 100 years old','trained in martial firearms','Hit the Dirt!'])
  assert.equal(parseExtensionPrerequisite(t),null,t);
 assert.equal(parsePrerequisiteNode('evil alignment').type,'unknown');
});
test('PREQ-EXT-6 "or" inside a phrase is not split into two requirements',()=>{
 const n=parsePrerequisiteNode('expert in any kind of weapon or unarmed attack');
 assert.equal(n.kind,'leaf');assert.equal(n.ext,'anyWeapon');
 assert.equal(parsePrerequisiteNode('Medium or Small size').sizes.join(),'med,sm');
});
test('PREQ-EXT-7 actor readers: speeds, size, feat traits, highest slot rank',()=>{
 const a={system:{movement:{speeds:{land:{value:25},swim:{value:20},fly:{value:0}}},attributes:{speed:{otherSpeeds:[{type:'climb',value:10}]}},traits:{size:{value:'sm'}}},
  items:{contents:[{type:'feat',system:{traits:{value:['stance','fighter']}}},{type:'feat',system:{traits:{value:['stance']}}},{type:'action',system:{traits:{value:['stance']}}},
   {type:'spellcastingEntry',system:{prepared:{value:'prepared'},slots:{slot1:{max:3},slot2:{max:2},slot3:{max:0}}}}]}};
 assert.deepEqual([...speedState(a)],[['swim',20],['climb',10]]);
 assert.equal(sizeState(a),'sm');
 assert.equal(featTraitState(a).stance,2);
 assert.equal(spellcastingState(a).maxSlotRank,2);
});
