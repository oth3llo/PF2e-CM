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
