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
