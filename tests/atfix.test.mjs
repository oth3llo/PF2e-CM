import {test} from 'node:test';
import assert from 'node:assert/strict';
import {landSpeed} from '../src/build-state.mjs';

test('ATF-1 land speed is read from movement.speeds.land (PF2e 8.7.2), old fields are only a fallback',()=>{
  assert.equal(landSpeed({system:{movement:{speeds:{land:{value:30}}}}}),30);
  assert.equal(landSpeed({system:{movement:{speeds:{land:{value:25,total:35}}}}}),25);
  assert.equal(landSpeed({system:{movement:{speeds:{land:{total:20}}}}}),20);
  assert.equal(landSpeed({system:{attributes:{speed:{total:40}}}}),40);
  assert.equal(landSpeed({system:{}}),null);
  assert.equal(landSpeed({system:{movement:{speeds:{land:{value:0}}}}}),0);
  assert.equal(landSpeed(null),null);
});

import {backgroundLores} from '../src/abc-write.mjs';
test('ATF-2 background lores come from trainedSkills.lore, invalid names are dropped',()=>{
  assert.deepEqual(backgroundLores({background:{system:{trainedSkills:{lore:['Scribing Lore',' Scribing Lore','Bad<Name']}}}}),['Scribing Lore']);
  assert.deepEqual(backgroundLores({}),[]);
});

import {hasHistoricalDrafts} from '../src/advancement.mjs';
test('ATF-3 picks of levels the module applied itself are not historical drafts',()=>{
  const a={level:4,system:{details:{level:{value:4}}},flags:{'pf2e-mobile-player':{levelupLedger:[{kind:'levelup',level:3}]}}};
  assert.equal(hasHistoricalDrafts(a,{skills:{3:['athletics']},boosts:{}}),false);
  assert.equal(hasHistoricalDrafts(a,{skills:{2:['athletics']},boosts:{}}),true,'a level not applied by the module stays a draft');
  assert.equal(hasHistoricalDrafts({...a,flags:{}},{skills:{3:['athletics']},boosts:{}}),true);
});

import {changeImpact} from '../src/abc-write.mjs';
test('ATF-4 granted actions are not reported as staying, physical items are',()=>{
  const items=[{type:'feat',name:'Fighter Thing',_id:'f1',system:{category:'classfeature'}},{type:'action',name:'Reactive Strike',flags:{pf2e:{grantedBy:{id:'f1'}}}},{type:'weapon',name:'Dagger',flags:{pf2e:{grantedBy:{id:'f1'}}}}];
  assert.deepEqual(changeImpact('class',items,1).leftover,['Dagger']);
});
