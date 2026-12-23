import {test} from 'node:test';
import assert from 'node:assert/strict';
import {companionDevRows,eidolonRows,animalRows,devSummary,devItemName,EVOLUTION_COUNTERPART} from '../src/companion-dev.mjs';
let n=0;
const feat=(slug,extra={})=>({id:`i${++n}`,type:'feat',slug,system:{slug,traits:{value:extra.traits??[]},level:{value:extra.level??1,taken:extra.taken}},grantedBy:extra.grantedBy??null});
const actor=(cls,level,items=[],traits=[])=>({type:'character',level,class:cls?{slug:cls}:null,system:{traits:{value:traits}},items:{contents:items}});
const by=(rows,id)=>rows.find(r=>r.id===id);

test('CDEV-1 eidolon: evolution feat of the master needs its (CC) counterpart on the eidolon',()=>{
 const master=actor('summoner',5,[feat('alacritous-action',{traits:['evolution']}),feat('eidolons-trample',{traits:['evolution']}),feat('airborne-form',{traits:['evolution']})]);
 const eid=actor('eidolon',5,[feat('alacritous-action-cc')],['eidolon']);
 const rows=eidolonRows(master,eid);
 assert.equal(by(rows,'evolution:alacritous-action').state,'ok');
 assert.equal(by(rows,'evolution:eidolons-trample').state,'missing');assert.equal(by(rows,'evolution:eidolons-trample').slug,'trample-cc');
 assert.equal(by(rows,'evolution:airborne-form').state,'none');
});
test('CDEV-2 eidolon class features appear from their level and boosts need four choices',()=>{
 const boost=feat('eidolon-ability-boosts-5th');
 const kids=['strength-boost','dexterity-boost','constitution-boost'].map(s=>feat(s,{grantedBy:{id:boost.id}}));
 const eid=actor('eidolon',5,[boost,...kids,feat('shared-vigilance')],['eidolon']);
 const rows=eidolonRows(actor('summoner',5),eid);
 assert.equal(by(rows,'feature:shared-vigilance').state,'ok');assert.equal(by(rows,'feature:eidolon-unarmed-expertise').state,'missing');
 assert.equal(by(rows,'boost:5').state,'open');assert.equal(by(rows,'boost:5').chosen,3);
 assert.equal(by(rows,'boost:10'),undefined);assert.equal(by(rows,'feature:eidolon-symbiosis'),undefined);
});
test('CDEV-3 summoner dedication maps to the adjustment item',()=>{
 const rows=eidolonRows(actor('fighter',3,[feat('summoner-dedication')]),actor('eidolon',3,[],['eidolon']));
 assert.equal(by(rows,'evolution:summoner-dedication').slug,EVOLUTION_COUNTERPART['summoner-dedication']);assert.equal(by(rows,'evolution:summoner-dedication').state,'missing');
});
test('CDEV-4 animal companion chain: mature, incredible (nimble or savage), specializations counted',()=>{
 const master=actor('druid',14,[feat('animal-companion'),feat('mature-animal-companion-druid'),feat('incredible-companion-druid'),feat('specialized-companion-druid'),feat('apex-companion')]);
 const pet=actor('animal-companion',14,[feat('mature-animal-companion'),feat('savage-animal-companion'),feat('specialized-animal-companion')],['animal','minion']);
 const rows=animalRows(master,pet);
 assert.equal(by(rows,'animal:mature').state,'ok');assert.equal(by(rows,'animal:incredible').state,'ok');assert.equal(by(rows,'animal:specialized').state,'ok');
 assert.equal(by(rows,'animal:specializations').state,'missing');assert.deepEqual([by(rows,'animal:specializations').have,by(rows,'animal:specializations').expected],[0,1]);
 assert.equal(by(rows,'animal:hint:apex-companion').state,'none');
});
test('CDEV-5 ranger feats count like druid feats, nothing expected without master feats',()=>{
 const master=actor('ranger',6,[feat('animal-companion-ranger'),feat('mature-animal-companion-ranger')]);
 const rows=animalRows(master,actor('animal-companion',6,[],['animal','minion']));
 assert.deepEqual(rows.map(r=>[r.id,r.state]),[['animal:mature','missing']]);
 assert.deepEqual(animalRows(actor('ranger',2,[feat('animal-companion-ranger')]),actor('animal-companion',2,[],['animal','minion'])),[]);
});
test('CDEV-6 level row and summary; other companion kinds get the level row only',()=>{
 const rows=companionDevRows(actor('summoner',7),actor('eidolon',5,[],['eidolon']));
 assert.equal(by(rows,'level').state,'missing');
 assert.equal(by(companionDevRows(actor('summoner',5),actor('eidolon',7,[],['eidolon'])),'level').state,'info');
 assert.equal(by(companionDevRows(actor('summoner',5),actor('eidolon',5,[],['eidolon'])),'level').state,'ok');
 const construct=actor(null,4,[],['construct','minion']);assert.deepEqual(companionDevRows(actor('inventor',4),construct).map(r=>r.id),['level']);
 assert.deepEqual(devSummary([{state:'ok'},{state:'missing'},{state:'open'},{state:'none'}]),{missing:1,open:1,ok:1,none:1});
});
test('CDEV-7 readable names',()=>{assert.equal(devItemName('alacritous-action-cc'),'Alacritous Action (CC)');assert.equal(devItemName('mature-animal-companion'),'Mature Animal Companion');});
