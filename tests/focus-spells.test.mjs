import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {labelledSpell,ORDER_LABEL,parseFocus,parseGranted,parseTradition,parseApparitionLores,loreItemData,focusWanted,grantedFor,domainOf} from '../src/focus-spells.mjs';
import {extrasFor,apparitionSpells,extraEntries} from '../src/l1-extras.mjs';
import {domainSpells,DOMAIN_SPELLS} from '../src/domain-spells.mjs';
import {writeLevelOne,validMore} from '../src/abc-write.mjs';
// Fixtures: Beschreibungen aus PF2e 8.7.2 (pf2e.classfeatures), am 28.12.2026 am Testserver ausgelesen.
const fx=n=>JSON.parse(readFileSync(new URL(`./fixtures/focus/${n}.json`,import.meta.url)));
const bl=n=>fx('sorcerer-bloodline').find(b=>b.name===`Bloodline: ${n}`);
const blFull=n=>fx('sorcerer-bloodline-variants').find(b=>b.name===`Bloodline: ${n}`);
const SRD='Compendium.pf2e.spells-srd.Item.';

test('SPX-20 bloodline: initial, advanced and greater focus spell come from "Bloodline Spells"',()=>{
 assert.deepEqual(parseFocus(bl('Fey').system.description.value),{initial:SRD+'IkS3lDGUpIOMug7v',advanced:SRD+'mBojKJatf9PTYC38',greater:SRD+'DdXKfIjDtORUtUvY'});
 assert.equal(parseFocus(bl('Imperial').system.description.value).greater,null);});
test('SPX-21 every bloodline names three focus spells (Imperial two) and a cantrip and 1st-rank spell, except where the choice decides',()=>{
 for(const b of fx('sorcerer-bloodline')){const h=b.system.description.value,f=parseFocus(h),g=parseGranted(h);
  assert.ok(f.initial&&f.advanced,b.name);
  if(['Elemental'].includes(b.name.slice(11)))assert.equal(g[0],undefined,b.name);else assert.equal(g[0]?.length,1,b.name);}});
test('SPX-22 granted spells by rank; variable ranks stay out and are reported',()=>{
 const g=parseGranted(bl('Fey').system.description.value);assert.deepEqual(g[0],[SRD+'0zU8CPejjQFnhZFI']);assert.deepEqual(g[1],[SRD+'vLA0q0WOK2YPuJs6']);assert.equal(Object.keys(g).length,10);
 assert.equal(parseGranted(bl('Genie').system.description.value)[2],undefined);
 assert.deepEqual(grantedFor(bl('Elemental').system.description.value,[0,1]),{uuids:[],missing:[0,1]});
 assert.equal(grantedFor(bl('Nymph').system.description.value,[0,1]).uuids.length,2);});
test('SPX-23 tradition from the description; the dragon exemplar has none',()=>{
 assert.equal(parseTradition(bl('Fey').system.description.value),'primal');assert.equal(parseTradition(bl('Nymph').system.description.value),'primal');
 assert.equal(parseTradition(bl('Draconic').system.description.value),null);});
test('SPX-24 apparition lore skills: two per apparition, also with the variant text',()=>{
 for(const a of fx('animist-apparition')){const l=parseApparitionLores(a.system.description.value);assert.equal(l.length,2,a.name);assert.ok(l.every(x=>/ Lore$/.test(x)),a.name);}
 const l=fx('animist-apparition').find(a=>a.name.startsWith('Lurker'));assert.deepEqual(parseApparitionLores(l.system.description.value),['Ocean Lore','Sailing Lore']);
 assert.deepEqual(loreItemData('Mountain Lore'),{name:'Mountain Lore',type:'lore',img:'systems/pf2e/icons/default-icons/lore.svg',system:{proficient:{value:1}}});});
test('SPX-25 animist: lore of both attuned apparitions, no duplicates',()=>{
 const a=fx('animist-apparition'),pick=n=>({uuid:n,source:a.find(x=>x.name.startsWith(n))});
 const s=apparitionSpells([pick('Speaker'),pick('Steward')],'Speaker');
 assert.deepEqual(s.lores,['Fortune-Telling Lore','Mountain Lore','Volcano Lore']);});
test('SPX-26 sorcerer level 1: bloodline gives tradition, initial focus spell and the two granted spells',()=>{
 const e=extrasFor('sorcerer',[bl('Fey')]);
 assert.equal(e.tradition,'primal');assert.equal(e.ability,'cha');assert.deepEqual(e.focus,[SRD+'IkS3lDGUpIOMug7v']);
 assert.deepEqual(e.granted,[{rank:0,uuid:SRD+'0zU8CPejjQFnhZFI'},{rank:1,uuid:SRD+'vLA0q0WOK2YPuJs6'}]);assert.deepEqual(e.book,e.granted.map(g=>g.uuid));assert.deepEqual(e.notes,[]);
 const entries=extraEntries({classSlug:'sorcerer',extras:e});assert.equal(entries.length,1);assert.equal(entries[0].kind,'focus');assert.equal(entries[0].tradition,'primal');assert.deepEqual(entries[0].uuids,[SRD+'IkS3lDGUpIOMug7v']);
 const el=extrasFor('sorcerer',[bl('Elemental')]);assert.deepEqual(el.granted,[]);assert.deepEqual(el.notes,['granted-variable']);assert.equal(el.focus.length,1);
 assert.deepEqual(extrasFor('sorcerer',[]).notes,['bloodline-missing']);});
test('SPX-27 domains: 61 domains with an initial spell, apocryphal domains count as the base domain',()=>{
 assert.equal(Object.keys(DOMAIN_SPELLS).length,61);
 assert.equal(domainSpells('fire').initial,DOMAIN_SPELLS.fire[0]);
 assert.deepEqual(domainSpells('air-apocryphal'),domainSpells('air'));assert.equal(domainSpells('nope'),null);
 for(const [k,[i]] of Object.entries(DOMAIN_SPELLS))assert.match(i,/^Compendium\.pf2e\.spells-srd\.Item\.\w{16}$/,k);});
const feat=(slug,sel)=>({type:'feat',name:slug,system:{slug,traits:{otherTags:[]},rules:sel?[{key:'ChoiceSet',flag:Object.keys(sel)[0],selection:Object.values(sel)[0]}]:[]},flags:{}});
test('SPX-28 sorcerer: advanced and greater bloodline spell only with the feats (also planned ones)',()=>{
 const items=[bl('Fey')];
 assert.deepEqual(focusWanted({classSlug:'sorcerer',items}).spells.map(s=>s.rank),['initial']);
 assert.deepEqual(focusWanted({classSlug:'sorcerer',items:[...items,feat('advanced-bloodline')]}).spells.map(s=>s.rank),['initial','advanced']);
 assert.deepEqual(focusWanted({classSlug:'sorcerer',items,planned:['advanced-bloodline','greater-bloodline']}).spells.map(s=>s.uuid),[SRD+'IkS3lDGUpIOMug7v',SRD+'mBojKJatf9PTYC38',SRD+'DdXKfIjDtORUtUvY']);
 const imp=focusWanted({classSlug:'sorcerer',items:[bl('Imperial')],planned:['greater-bloodline']});assert.deepEqual(imp.notes,[{code:'focus-spell-unresolved',source:'Bloodline: Imperial',rank:'greater'}]);
 assert.deepEqual(focusWanted({classSlug:'sorcerer',items:[]}).notes,[{code:'bloodline-missing'}]);});
test('SPX-29 wizard: school spell at level 1, advanced school spell only with the feat',()=>{
 const s=fx('wizard-arcane-school').find(x=>x.name==='School of Battle Magic');
 const a=focusWanted({classSlug:'wizard',items:[s]});assert.equal(a.spells.length,1);assert.equal(a.spells[0].rank,'initial');
 const b=focusWanted({classSlug:'wizard',items:[s],planned:['advanced-school-spell']});assert.deepEqual(b.spells.map(x=>x.rank),['initial','advanced']);
 const u=fx('wizard-arcane-school').find(x=>x.name.includes('Unified'));assert.equal(focusWanted({classSlug:'wizard',items:[u],planned:['advanced-school-spell']}).spells.length>=1,true);});
test('SPX-30 cleric: initial domain spell per Domain Initiate choice, advanced domain only with exactly one domain',()=>{
 const di=feat('domain-initiate',{domainInitiate:'fire'});
 const a=focusWanted({classSlug:'cleric',items:[di]});assert.deepEqual(a.spells.map(s=>[s.source,s.rank,s.uuid]),[['fire','initial',DOMAIN_SPELLS.fire[0]]]);
 const b=focusWanted({classSlug:'cleric',items:[di],planned:['advanced-domain']});assert.equal(b.spells[1].uuid,DOMAIN_SPELLS.fire[1]);
 const two=focusWanted({classSlug:'cleric',items:[di,feat('expanded-domain-initiate',{domainInitiate:'air'})],planned:['advanced-domain']});
 assert.equal(two.spells.length,2);assert.deepEqual(two.notes,[{code:'domain-choice-needed',domains:['fire','air']}]);
 const chosen=focusWanted({classSlug:'cleric',items:[di,feat('expanded-domain-initiate',{domainInitiate:'air'})],planned:['advanced-domain'],domainChoice:'air'});
 assert.deepEqual(chosen.notes,[]);assert.equal(chosen.spells[2].uuid,DOMAIN_SPELLS.air[1]);assert.equal(chosen.spells[2].rank,'advanced');
 assert.deepEqual(focusWanted({classSlug:'cleric',items:[di,feat('expanded-domain-initiate',{domainInitiate:'air'})],planned:['advanced-domain'],domainChoice:'earth'}).notes.map(n=>n.code),['domain-choice-needed'],'a domain the character does not have is refused');
 assert.deepEqual(focusWanted({classSlug:'cleric',items:[]}).spells,[]);
 assert.equal(domainOf(feat('domain-initiate',{domainInitiate:'Compendium.x.fire-apocryphal'})),'fire');
 // Quelle ohne Regelwahl, nur vorbereitetes Item mit Flag
 assert.equal(domainOf({system:{rules:[]},flags:{pf2e:{rulesSelections:{domainInitiate:'air'}}}}),'air');assert.equal(domainOf({system:{rules:[{key:'ChoiceSet',flag:'domainInitiate'}]},flags:{}}),null);});
test('SPX-31 other classes want no focus spells here',()=>{for(const c of ['fighter','rogue'])assert.deepEqual(focusWanted({classSlug:c,items:[]}),{spells:[],notes:[]});});

// Schreiben der Stufe 1: Lore und späte Einträge (Kleriker)
const fakeActor=()=>{const items=[];const a={isOwner:true,type:'character',id:'a1',items:{contents:items,get:id=>items.find(i=>i.id===id),some:f=>items.some(f),get size(){return items.length;},filter:f=>items.filter(f)},
 system:{resources:{focus:{max:0}}},update:async()=>{},flags:{},
 createEmbeddedDocuments:async(t,docs)=>{for(const d of docs)items.push({...d,id:d._id??('i'+items.length)});return docs;}};return {a,items};};
globalThis.fromUuid=async u=>({type:'spell',uuid:u,toObject:()=>({name:u.split('.').pop(),type:'spell',system:{traits:{value:[]},location:{}}})});
test('SPX-32 level 1 write: lore items are created once, after the spell entries',async()=>{
 const {a,items}=fakeActor();items.push({id:'l0',type:'lore',name:'Mountain Lore'});
 const order=[];const orig=a.createEmbeddedDocuments;a.createEmbeddedDocuments=async(t,d,o)=>{order.push(d.map(x=>x.type).join());return orig(t,d,o);};
 await writeLevelOne(a,{lores:['Mountain Lore','Volcano Lore'],
  snapshot:async()=>({key:'k'}),restore:async()=>{},ask:async()=>null});
 assert.equal(items.filter(i=>i.type==='lore').length,2);
 assert.deepEqual(order.at(-1),'lore');});
test('SPX-33 level 1 write rejects invalid lore names',async()=>{
 const {a}=fakeActor();const base={snapshot:async()=>({key:'k'}),restore:async()=>{},ask:async()=>null};
 await assert.rejects(writeLevelOne(a,{...base,lores:['<b>x</b>']}),/Choice is not valid/);
});

// Orakel, Druide, Magus, Barde
const CF=JSON.parse(readFileSync(new URL('./fixtures/focus/class-focus-sources.json',import.meta.url),'utf8'));
const cf=n=>CF.find(x=>x.name===n);
const SPELL=id=>'Compendium.pf2e.spells-srd.Item.'+id;
test('SPX-60 Orakel: Anfangszauber aus dem Geheimnis, Advanced und Greater Revelation über die Talente der Stufe',()=>{
 const items=[cf('Blight')];
 let r=focusWanted({classSlug:'oracle',items});assert.deepEqual(r.spells.map(s=>s.uuid),[SPELL('DnVTBGCsai6zqMwL')]);assert.equal(r.spells[0].tradition,'divine');
 r=focusWanted({classSlug:'oracle',items,planned:['advanced-revelation']});assert.deepEqual(r.spells.map(s=>s.uuid),[SPELL('DnVTBGCsai6zqMwL'),SPELL('CBPcGH1FFDG9vf4Z')]);
 r=focusWanted({classSlug:'oracle',items,planned:['greater-revelation']});assert.equal(r.spells[1].uuid,SPELL('rqoWAxQv4RWbwyAr'));
 assert.ok(focusWanted({classSlug:'oracle',items:[]}).notes.some(n=>n.code==='mystery-missing'));});
test('SPX-61 Druide und Magus: der eine Ordens- bzw. Studienzauber, Tradition primal bzw. arcane',()=>{
 const d=focusWanted({classSlug:'druid',items:[cf('Wave Order')]});assert.deepEqual(d.spells.map(s=>[s.uuid,s.tradition]),[[SPELL('zTN6zuruDUKOea6h'),'primal']]);
 const m=focusWanted({classSlug:'magus',items:[cf('Laughing Shadow')]});assert.deepEqual(m.spells.map(s=>[s.uuid,s.tradition]),[[SPELL('5p9Y4ACrtRM4gTpN'),'arcane']]);});
test('SPX-62 Barde: Counter Performance immer, Wahltalente (Qi, Warden, Lektionen) nur als Hinweis',()=>{
 assert.equal(focusWanted({classSlug:'bard',items:[]}).spells[0].uuid,SPELL('WILXkjU5Yq3yw10r'));
 const r=focusWanted({classSlug:'witch',items:[],planned:['basic-lesson']});assert.deepEqual(r.spells,[]);assert.deepEqual(r.notes,[{code:'focus-choice-needed',feat:'basic-lesson'}]);});

test('FOC-DE German mystery and order descriptions (lang-de-pf2e) parse',()=>{
 const my='<p><strong>Offenbarungszauber</strong></p><ul><li><strong>Grundlagenzauber:</strong> @UUID[Compendium.pf2e.spells-srd.Item.AAA]{Eins}</li><li><strong>Vertiefter Zauber:</strong> @UUID[Compendium.pf2e.spells-srd.Item.BBB]{Zwei}</li><li><strong>Mächtiger Zauber:</strong> @UUID[Compendium.pf2e.spells-srd.Item.CCC]{Drei}</li></ul>';
 assert.deepEqual(parseFocus(my),{initial:SRD+'AAA',advanced:SRD+'BBB',greater:SRD+'CCC'});
 assert.equal(labelledSpell('<p><strong>Ordenszauber</strong> @UUID[Compendium.pf2e.spells-srd.Item.DDD]{Flut}</p>',ORDER_LABEL),SRD+'DDD');
 assert.equal(labelledSpell('<p><strong>Order Spell</strong> @UUID[Compendium.pf2e.spells-srd.Item.EEE]{Surf}</p>',ORDER_LABEL),SRD+'EEE');});
import {parseGrantedVariant,bloodlineVariant} from '../src/focus-spells.mjs';
test('0.14.0-SORC-5 real descriptions: every variant of Draconic, Elemental and Genie yields its ranks',()=>{
 const need={Draconic:{variants:['arcane','divine','occult','primal'],ranks:[2,5,8]},Genie:{variants:['faydhaan','ifrit','jaathoom','jabali','janni'],ranks:[2,5,8]},Elemental:{variants:['air','earth','fire','metal','water','wood'],ranks:[0,1,3,6]}};
 for(const [name,{variants,ranks}] of Object.entries(need))for(const v of variants){
  const g=parseGrantedVariant(blFull(name).system.description.value,v);
  for(const r of ranks)assert.equal(g[r]?.length,1,`${name} ${v} rank ${r}: ${JSON.stringify(g)}`);
  assert.deepEqual(Object.keys(g).map(Number).filter(r=>!ranks.includes(r)),[],`${name} ${v} has no extra ranks`);
 }
 const el=extrasFor('sorcerer',[{...blFull('Elemental'),system:{...blFull('Elemental').system,traits:bl('Elemental').system.traits,rules:[{key:'ChoiceSet',flag:'elementalBloodline',selection:{slug:'air'}}]}}]);
 assert.equal(el.granted.length,2);assert.deepEqual(el.notes,[]);
 const dr=extrasFor('sorcerer',[{...blFull('Draconic'),system:{...blFull('Draconic').system,traits:bl('Draconic').system.traits,rules:[{key:'ChoiceSet',flag:'dragonBloodline',selection:{slug:'brine',tradition:'primal'}}]}}]);
 assert.equal(dr.tradition,'primal');assert.deepEqual(dr.notes,[]);
});
