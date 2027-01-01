import test from 'node:test';
import assert from 'node:assert/strict';
import {costOf} from '../src/row-badges.mjs';

test('ROWB-1 costOf reads actions, reactions, free actions and spell times', () => {
  assert.deepEqual(costOf({type:'feat',system:{actionType:{value:'action'},actions:{value:2}}}), {kind:'n',n:2});
  assert.deepEqual(costOf({type:'action',system:{actionType:{value:'reaction'}}}), {kind:'reaction'});
  assert.deepEqual(costOf({type:'action',system:{actionType:{value:'free'}}}), {kind:'free'});
  assert.equal(costOf({type:'feat',system:{actionType:{value:'passive'}}}), null);
  assert.deepEqual(costOf({type:'spell',system:{time:{value:'3'}}}), {kind:'n',n:3});
  assert.deepEqual(costOf({type:'spell',system:{time:{value:'Reaktion'}}}), {kind:'reaction'});
  assert.deepEqual(costOf({type:'spell',system:{time:{value:'1 to 3'}}}), {kind:'n',n:1,range:'1–3'});
  assert.deepEqual(costOf({type:'spell',system:{time:{value:'10 minutes'}}}), {kind:'time',text:'10 min'});
});
