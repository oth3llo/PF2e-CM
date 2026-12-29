import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSchool,parsePatron,parseApparition,traditionFromItems,extrasFor,apparitionSpells,apparitionsReady,extraEntries,focusPool} from '../src/l1-extras.mjs';
import {writeLevelOne,validMore,spellSetup,entryData} from '../src/abc-write.mjs';
// Fixtures: Beschreibung und Regeln der Klassenmerkmale aus PF2e 8.7.2 (packs/pf2e/class-features), sonst unverändert.
const fx=n=>JSON.parse(readFileSync(new URL(`./fixtures/l1-extras/${n}.json`,import.meta.url)));
const SRD='Compendium.pf2e.spells-srd.Item.';

test('SPX-01 school: curriculum cantrips, rank 1 list and school spells come from the description',()=>{
 const p=parseSchool(fx('school-of-battle-magic').system.description.value);
 assert.deepEqual(p.cantrips,[SRD+'Shield',SRD+'Telekinetic Projectile']);
 assert.deepEqual(p.rank1,[SRD+'Breathe Fire',SRD+'Force Barrage',SRD+'Mystic Armor']);
 assert.equal(p.initial,SRD+'Force Bolt');assert.equal(p.advanced,SRD+'Energy Absorption');assert.equal(p.hasCurriculum,true);});
test('SPX-02 school of unified magical theory has no curriculum, but still a school spell',()=>{
 const p=parseSchool(fx('school-of-unified-magical-theory').system.description.value);
 assert.equal(p.hasCurriculum,false);assert.deepEqual(p.cantrips,[]);assert.equal(p.initial,SRD+'Hand of the Apprentice');});
test('SPX-03 patron: hex cantrip first, familiar spell after; several familiar spells mean a choice',()=>{
 assert.deepEqual(parsePatron(fx('spinner-of-threads').system.description.value),{hex:SRD+'Nudge Fate',familiar:[SRD+'Sure Strike']});
 const w=parsePatron(fx('wilding-steward').system.description.value);
 assert.equal(w.hex,SRD+'Wilding Word');assert.deepEqual(w.familiar,[SRD+'Summon Animal',SRD+'Summon Plant or Fungus']);});
test('SPX-04 apparition: cantrip, 1st-rank spell and vessel spell (the later ranks are ignored)',()=>{
 assert.deepEqual(parseApparition(fx('crafter-in-the-vault').system.description.value),{cantrip:SRD+'Sigil',rank1:SRD+'Mending',vessel:SRD+'Traveling Workshop'});
 const l=parseApparition(fx('lamentation-of-sinister-deals').system.description.value);assert.deepEqual([l.cantrip,l.rank1,l.vessel],[SRD+'Message',SRD+'Sure Strike',SRD+'Wish Market']);});
test('SPX-05 tradition comes from the rules of patron and eidolon',()=>{
 assert.equal(traditionFromItems([fx('spinner-of-threads')]),'occult');
 assert.equal(traditionFromItems([fx('angel-eidolon')]),'divine');
 assert.equal(traditionFromItems([{system:{rules:[]}}]),null);});
const school=()=>({...fx('school-of-battle-magic'),system:{...fx('school-of-battle-magic').system,traits:{...fx('school-of-battle-magic').system.traits,otherTags:['wizard-arcane-school']}}});
test('SPX-06 wizard: one curriculum cantrip, two curriculum 1st-rank spells, one extra slot each, school spell as focus',()=>{
 const e=extrasFor('wizard',[school()]);
 assert.deepEqual(e.choose.map(c=>[c.id,c.count,c.options.length]),[['curriculum-cantrip',1,2],['curriculum-rank1',2,3]]);
 assert.deepEqual(e.extraSlots,{0:1,1:1});assert.deepEqual(e.focus,[SRD+'Force Bolt']);assert.equal(e.tradition,'arcane');});
test('SPX-07 wizard without a school item reports it; unified theory has no extra slots',()=>{
 assert.deepEqual(extrasFor('wizard',[]).notes,['school-missing']);
 const u=fx('school-of-unified-magical-theory');u.system.traits.otherTags=['wizard-arcane-school'];
 const e=extrasFor('wizard',[u]);assert.deepEqual(e.extraSlots,{});assert.deepEqual(e.choose,[]);assert.deepEqual(e.notes,['no-curriculum']);assert.deepEqual(e.focus,[SRD+'Hand of the Apprentice']);});
test('SPX-08 witch: tradition and hex cantrip from the patron, familiar spell goes to the book, a choice stays a choice',()=>{
 const sp=fx('spinner-of-threads');sp.system.traits.otherTags=['witch-patron'];
 const e=extrasFor('witch',[sp]);assert.equal(e.tradition,'occult');assert.deepEqual(e.focusCantrips,[SRD+'Nudge Fate']);assert.deepEqual(e.book,[SRD+'Sure Strike']);assert.deepEqual(e.choose,[]);
 const wi=fx('wilding-steward');wi.system.traits.otherTags=['witch-patron'];
 const w=extrasFor('witch',[wi]);assert.deepEqual(w.book,[]);assert.equal(w.choose[0].options.length,2);
 assert.deepEqual(extrasFor('witch',[]).notes,['patron-missing']);});
test('SPX-09 summoner: Evolution Surge and Boost Eidolon, tradition from the eidolon, Charisma',()=>{
 const ei=fx('angel-eidolon');const e=extrasFor('summoner',[ei]);
 assert.equal(e.tradition,'divine');assert.equal(e.ability,'cha');assert.deepEqual(e.focus,[SRD+'Evolution Surge']);assert.deepEqual(e.focusCantrips,[SRD+'Boost Eidolon']);});
test('SPX-10 other classes have no extras',()=>{for(const c of ['fighter','cleric','rogue'])assert.equal(extrasFor(c,[]),null,c);});
test('SPX-11 animist: two apparitions give two cantrips, two 1st-rank spells and the primary vessel spell',()=>{
 const a=[{uuid:'u1',source:fx('crafter-in-the-vault')},{uuid:'u2',source:fx('lamentation-of-sinister-deals')}];
 const s=apparitionSpells(a,'u2');
 assert.deepEqual(s.cantrips,[SRD+'Sigil',SRD+'Message']);assert.deepEqual(s.rank1,[SRD+'Mending',SRD+'Sure Strike']);assert.equal(s.vessel,SRD+'Wish Market');
 assert.equal(apparitionsReady(a,'u1'),true);assert.equal(apparitionsReady(a,'x'),false);assert.equal(apparitionsReady([a[0],a[0]],'u1'),false);assert.equal(apparitionsReady([a[0]],'u1'),false);});
test('SPX-12 extraEntries: animist gets a spontaneous apparition entry with one 1st-rank slot (signature) and a focus entry with the vessel spell',()=>{
 const e=extrasFor('animist',[]);const ap={cantrips:['c1','c2'],rank1:['r1','r2'],vessel:'v1'};
 const out=extraEntries({classSlug:'animist',extras:e,apparition:ap});
 assert.deepEqual(out.map(x=>[x.id,x.kind,x.tradition,x.ability]),[['apparition','spontaneous','divine','wis'],['focus','focus','divine','wis']]);
 assert.deepEqual(out[0].slots,{1:1});assert.equal(out[0].signature,true);assert.deepEqual(out[0].uuids,['c1','c2','r1','r2']);assert.deepEqual(out[1].uuids,['v1']);
 const sm=extraEntries({classSlug:'summoner',extras:extrasFor('summoner',[fx('angel-eidolon')])});assert.deepEqual(sm.map(x=>x.kind),['focus']);assert.deepEqual(sm[0].uuids,[SRD+'Evolution Surge',SRD+'Boost Eidolon']);
 assert.deepEqual(extraEntries({classSlug:'cleric',extras:null}),[]);});
test('SPX-13 animist L1 setup: 2 cantrips and one 1st-rank spell prepared, nothing to choose',()=>{
 const s=spellSetup({classSlug:'animist'});assert.deepEqual(s.slots,{0:2,1:1});assert.equal(s.kind,'prepared');assert.equal(s.tradition,'divine');});
test('SPX-14 focusPool counts focus spells without the cantrip trait, at most 3',()=>{
 const f=t=>({system:{traits:{value:t}}});
 assert.equal(focusPool([f(['focus']),f(['focus','cantrip']),f(['hex','cantrip'])]),1);assert.equal(focusPool([f(['focus']),f(['focus']),f(['focus']),f(['focus'])]),3);});
test('SPX-15 entryData for a focus entry has no slots and prepared value focus',()=>{
 const e=entryData({kind:'focus',slots:{},tradition:'arcane'},{name:'F',ability:'int',id:'f1'});
 assert.equal(e.system.prepared.value,'focus');assert.deepEqual(e.system.slots,{});assert.equal(e.system.tradition.value,'arcane');});
test('SPX-16 validMore: only focus and spontaneous, Compendium uuids, known tradition, one focus entry, none when the actor has one',()=>{
 const ok={kind:'focus',tradition:'arcane',uuids:[SRD+'Force Bolt']};
 assert.equal(validMore([ok]),true);assert.equal(validMore([]),true);
 assert.equal(validMore([{...ok,kind:'prepared'}]),false);assert.equal(validMore([{...ok,uuids:['x']}]),false);assert.equal(validMore([{...ok,tradition:null}]),false);
 assert.equal(validMore([ok,ok]),false);
 assert.equal(validMore([ok],{items:[{type:'spellcastingEntry',system:{prepared:{value:'focus'}}}]}),false);});

// writeLevelOne mit zusätzlichen Einträgen: Entry zuerst, Zauber mit keepId, Signatur nur bei Zaubern (nicht bei Zaubertricks), Fokuspunkte aufgefüllt.
function actorWithCreate(){
 const items=Object.defineProperty([{id:'c',type:'class'}],'size',{get(){return this.length;}});items.get=function(id){return this.find(i=>i.id===id);};
 const a={id:'a2',type:'character',isOwner:true,flags:{},system:{attributes:{hp:{max:20,value:20}},resources:{focus:{max:0,value:0}}},items,_updates:[],_created:[]};
 a.update=async u=>{a._updates.push(u);};
 a.createEmbeddedDocuments=async(t,docs,o)=>{a._created.push({docs,o});for(const d of docs){items.push({id:d._id,type:d.type,system:d.system});if(d.type==='spell'&&d.system.traits.value.includes('focus')&&!d.system.traits.value.includes('cantrip'))a.system.resources.focus.max+=1;}};
 return a;}
test('SPX-17 writeLevelOne writes focus and apparition entries, signs only non-cantrips and fills the focus pool',async()=>{
 const a=actorWithCreate();
 const spells={[SRD+'Sigil']:['cantrip'],[SRD+'Mending']:[],[SRD+'Wish Market']:['focus']};
 globalThis.fromUuid=async u=>spells[u]?{type:'spell',uuid:u,toObject:()=>({type:'spell',name:u,system:{traits:{value:spells[u]},location:{}}})}:null;
 await writeLevelOne(a,{more:[
  {kind:'spontaneous',name:'Apparition spells',tradition:'divine',ability:'wis',slots:{1:1},uuids:[SRD+'Sigil',SRD+'Mending'],signature:true},
  {kind:'focus',name:'Focus spells',tradition:'divine',ability:'wis',slots:{},uuids:[SRD+'Wish Market']}],
  snapshot:async()=>({key:'k'}),restore:async()=>{},extraUpdate:{x:1}});
 assert.equal(a._created.length,2);assert.equal(a._created[0].o.keepId,true);
 const [ent,c1,c2]=a._created[0].docs;assert.equal(ent.type,'spellcastingEntry');assert.deepEqual(Object.keys(ent.system.slots),['slot1']);
 assert.equal(c1.system.location.signature,undefined);assert.equal(c2.system.location.signature,true);assert.equal(c1.system.location.value,ent._id);
 assert.equal(a._created[1].docs[0].system.prepared.value,'focus');
 const last=a._updates.at(-1);assert.equal(last['system.resources.focus.value'],1);assert.equal(last.x,1);});
test('SPX-18 writeLevelOne rolls back when an extra spell is missing',async()=>{
 const a=actorWithCreate();let restored=false;globalThis.fromUuid=async()=>null;globalThis.game={packs:{get:()=>null}};
 await assert.rejects(writeLevelOne(a,{more:[{kind:'focus',name:'F',tradition:'arcane',ability:'int',slots:{},uuids:[SRD+'Nope']}],snapshot:async()=>({key:'k'}),restore:async()=>{restored=true;}}),/not valid/);
 assert.equal(restored,true);});

test('SPX-63 Stufe 1: Orakel, Druide, Magus, Barde bekommen ihren Fokuszauber, Tradition und Attribut',async()=>{
 const {readFileSync}=await import('node:fs');
 const CF=JSON.parse(readFileSync(new URL('./fixtures/focus/class-focus-sources.json',import.meta.url),'utf8')),cf=n=>CF.find(x=>x.name===n);
 const o=extrasFor('oracle',[cf('Blight')]);assert.deepEqual([o.focus,o.tradition,o.ability],[['Compendium.pf2e.spells-srd.Item.DnVTBGCsai6zqMwL'],'divine','cha']);
 const d=extrasFor('druid',[cf('Wave Order')]);assert.deepEqual([d.focus,d.tradition,d.ability],[['Compendium.pf2e.spells-srd.Item.zTN6zuruDUKOea6h'],'primal','wis']);
 assert.equal(extrasFor('magus',[cf('Laughing Shadow')]).focus.length,1);
 const b=extrasFor('bard',[]);assert.equal(b.focus.length,1);assert.equal(b.focusCantrips.length,1);assert.equal(b.tradition,'occult');
 assert.deepEqual(extrasFor('oracle',[]).notes,['mystery-missing']);});
test('SPX-69 Champion: Weihezauber zur Wahl, Liste nach der Quelle der Gottheit',()=>{
 const o=f=>extrasFor('champion',[],{font:f}).choose[0].options.map(u=>u.split('.').pop());
 assert.deepEqual(o(['heal']),['ZL97DcoJ8us6EwAF','zNN9212H2FGfM7VS']);
 assert.deepEqual(o(['harm']),['ZL97DcoJ8us6EwAF','jFmWSIpJGGebim6y']);
 assert.equal(o(['heal','harm']).length,3);assert.equal(o(null).length,3);
 assert.deepEqual(extrasFor('champion',[],{font:null}).notes,['deity-unknown']);
 const x=extrasFor('champion',[],{font:['heal']});assert.deepEqual([x.tradition,x.ability,x.choose[0].target],['divine','cha','focus']);});
