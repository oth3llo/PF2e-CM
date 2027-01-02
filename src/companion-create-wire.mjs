// Foundry-Anbindung für das Anlegen von Begleitern (Paket C3, Entwurf). Logik und Prüfungen: companion-create.mjs.
import {ID} from './adapter.mjs';
import {visibleRows} from './source-filter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {FLAG,makeRequest,canAddRequest,validateRequest,execute,processAll,openRequests} from './companion-create.mjs';
import {companionKind} from './companions.mjs';
import {eidolonSpecs,resolvePicks,withSelections,ancestryForExistingClass,ancestryWithoutItems,stepOrder,initialUuidOf,choiceSetsOf,isAbilityItem,abilityWithPreselect} from './eidolon-choices.mjs';

const PKG='pf2e-animal-companions';
export const CLASS_PACK=`${PKG}.AC-Features`;
export const ANCESTRY_PACKS={animal:`${PKG}.AC-Ancestries-and-Class`,eidolon:`${PKG}.AC-Eidolons`,minion:`${PKG}.AC-Construct-Companions`};
const CLASS_NAME={eidolon:'Eidolon',animal:'Animal Companion'};

export const canCreateDirectly=()=>Boolean(game.user?.can?.('ACTOR_CREATE'));
export const allowedSource=(uuid,kind)=>kind==='familiar'?(uuid===''||uuid==null):typeof uuid==='string'&&uuid.startsWith(`Compendium.${ANCESTRY_PACKS[kind]}.Item.`);

// Auswahlliste für die Oberfläche: Arten aus dem Compendium-Paket.
export async function sourceChoices(kind){
 const pack=game.packs.get(ANCESTRY_PACKS[kind]);if(!pack)return [];
 const index=visibleRows(Array.from(await pack.getIndex({fields:['type','system.publication.title','system.source.value']})));
 return index.filter(i=>kind==='animal'?i.type==='ancestry':true).map(i=>({uuid:`Compendium.${pack.collection}.Item.${i._id}`,name:i.name})).sort((a,b)=>a.name.localeCompare(b.name));
}
async function classItemData(kind){
 const pack=game.packs.get(CLASS_PACK);const entry=pack?.index.find(i=>i.type==='class'&&i.name===CLASS_NAME[kind]);
 if(!entry)throw new Error(`Class item ${CLASS_NAME[kind]} not found`);
 const doc=await pack.getDocument(entry._id);return doc.toObject();
}
export const ownersOf=a=>game.users.filter(u=>!u.isGM&&a.testUserPermission?.(u,'OWNER')).map(u=>u.id);

const sourceIdOf=i=>i.sourceId??i._stats?.compendiumSource??null;
const classUuid=()=>{const e=game.packs.get(CLASS_PACK)?.index.find(i=>i.type==='class'&&i.name===CLASS_NAME.eidolon);return e?`Compendium.${CLASS_PACK}.Item.${e._id}`:null;};
async function sourceOf(uuid){const d=await fromUuid(uuid);if(!d)throw new Error(`Source not found: ${uuid}`);const o=d.toObject();o._stats??={};o._stats.compendiumSource=uuid;o._stats.duplicateSource=null;return o;}

// Eidolon: Quellen laden und die Wahlen des Spielers gegen die Optionen prüfen, bevor ein Actor entsteht.
export async function loadEidolonSources(ancestryUuid){
 const anc=await fromUuid(ancestryUuid);
 if(!anc||anc.type!=='ancestry'||!(anc.system?.traits?.value??[]).includes('eidolon')||!allowedSource(ancestryUuid,'eidolon'))throw new Error('source');
 const clsUuid=classUuid();if(!clsUuid)throw new Error(`Class item ${CLASS_NAME.eidolon} not found`);
 const cls=await sourceOf(clsUuid);const grants=cls.system.rules.filter(r=>r.key==='GrantItem'&&typeof r.uuid==='string');
 const byName={};for(const g of grants){const d=await fromUuid(g.uuid);if(d)byName[d.name]=await sourceOf(g.uuid);}
 if(!byName['Primary Attack']||!byName['Secondary Attack'])throw new Error('Eidolon attacks not found');
 const ancestry=await sourceOf(ancestryUuid);
 // Start-Merkmal (Dragon Breath, Elemental Core): Wahlen nur, wenn es ChoiceSets hat; Vergabe über "Eidolon Ability".
 let initial=null,ability=null,initialSource=null,route=null;
 const initUuid=initialUuidOf(ancestry);
 if(initUuid){const d=await fromUuid(initUuid);if(d&&choiceSetsOf(d.toObject()).length){initial=d.toObject();
  const entries=Object.values(ancestry.system.items??{}).filter(e=>e?.uuid);
  if(entries.some(e=>e.uuid===initUuid)){route='direct';initialSource=await sourceOf(d.uuid);}
  else for(const e of entries){const a=await fromUuid(e.uuid);if(a&&isAbilityItem(a.toObject())){route='ability';ability=await sourceOf(e.uuid);break;}}
  if(!route)throw new Error('Eidolon Ability not found');}}
 return {ancestry,cls,clsUuid,primary:byName['Primary Attack'],secondary:byName['Secondary Attack'],initial,ability,initialSource,route};
}
export async function prepareRequest(req){
 if(req.kind!=='eidolon')return null;
 const src=await loadEidolonSources(req.sourceUuid);
 const specs=eidolonSpecs(src);const r=resolvePicks(specs,req.choices);
 if(!r.ok)throw new Error(`choices-${r.reason}`);
 return {...src,specs,selections:r.selections};
}
// Formular: Wahlen mit lesbaren Beschriftungen (Namen aus dem PF2e-System und dem Begleiter-Paket, in der Sprache des Clients).
const LABELS={eidolonKAS:'Key attribute',primaryStrike:'Primary attack',primaryTraitsD8:'Primary attack trait',primaryStrikeDamage:'Primary damage type',secondaryStrikeDamage:'Secondary damage type',eidolonType:'Eidolon type',dragonTradition:'Dragon tradition',companionSize:'Size',breathDamage:'Breath weapon damage',shape:'Breath weapon shape',element:'Element',newTrait:'Plant trait'};
const FORM_KEYS={'1d8-variable':'D8','1d6-fatal':'D6Fatal','1d6-forceful-sweep':'D6ForcefulSweep','1d6-deadly-finesse':'D6DeadlyFinesse'};
const loc=k=>{const v=game.i18n?.localize?.(k);return v&&v!==k?v:null;};
async function optionText(spec,o){
 if(spec.flag==='primaryStrike')return loc(`COMP.SpecificRule.Eidolon.Prompt.Strikes.Choices.${FORM_KEYS[o.key]}`)??o.key;
 if(spec.flag==='eidolonType'){try{return (await fromUuid(o.key))?.name??o.key;}catch{return o.key;}}
 const cfg=CONFIG.PF2E??{};
 const table={element:cfg.weaponTraits,breathDamage:cfg.damageTypes,primaryTraitsD8:cfg.weaponTraits,primaryStrikeDamage:cfg.damageTypes,secondaryStrikeDamage:cfg.damageTypes,companionSize:cfg.actorSizes,dragonTradition:cfg.magicTraditions}[spec.flag];
 return (o.label&&loc(o.label))||(table&&loc(table[o.key]))||o.key;
}
export async function eidolonForm(ancestryUuid){
 const specs=eidolonSpecs(await loadEidolonSources(ancestryUuid));const out=[];
 for(const sp of specs)out.push({flag:sp.flag,label:LABELS[sp.flag]??sp.flag,requires:sp.requires,options:await Promise.all(sp.options.map(async o=>({key:o.key,trait:o.trait,text:await optionText(sp,o)})))});
 return {specs:out};
}
// Einbetten in der Reihenfolge Waffen, Klasse, Abstammung; vorhandene Items (gleiche Quelle) werden übersprungen, so setzt ein Abbruch fort.
async function embedEidolon(actor,uuid,p){
 const make=async(src,keep=true)=>{const d=foundry.utils.deepClone(src);d._id=foundry.utils.randomID();await actor.createEmbeddedDocuments('Item',[d],{keepId:keep});};
 const has=u=>actor.items.some(i=>sourceIdOf(i)===u);
 const plan=stepOrder(p.specs,p.route);
 for(const step of plan){
  if(step==='primary'&&!has(p.primary._stats.compendiumSource))await make(withSelections(p.primary,p.selections.primary));
  if(step==='secondary'&&!has(p.secondary._stats.compendiumSource))await make(withSelections(p.secondary,p.selections.secondary));
  if(step==='class'&&!has(p.clsUuid))await make(withSelections(p.cls,p.selections.class));
  if(step==='initial'&&!has(p.initialSource._stats.compendiumSource))await make(withSelections(p.initialSource,p.selections.initial));
  if(step==='ability'&&!has(p.ability._stats.compendiumSource))await make(abilityWithPreselect(p.ability,p.selections.initial));
  if(step==='ancestry'&&!actor.items.some(i=>i.type==='ancestry')){
   let a=withSelections(p.ancestry,p.selections.ancestry);
   if(plan.includes('class'))a=ancestryForExistingClass(a,p.clsUuid);
   if(p.route)a=ancestryWithoutItems(a,[p.initialSource?._stats.compendiumSource,p.ability?._stats.compendiumSource].filter(Boolean));
   await make(a);}
 }
}
async function embedAnimal(actor,uuid){
 const src=await fromUuid(uuid);if(!src)throw new Error('Source not found');
 const toMake=[];
 if(!actor.items.some(i=>i.type==='ancestry'))toMake.push(foundry.utils.mergeObject(src.toObject(),{_stats:{compendiumSource:uuid}}));
 if(!actor.items.some(i=>i.type==='class'))toMake.push(await classItemData('animal'));
 for(const d of toMake)await actor.createEmbeddedDocuments('Item',[d]);
}

const deps=(log=()=>{})=>({
 findByRequest:id=>game.actors.find(a=>a.flags?.[ID]?.companion?.requestId===id)??null,
 createActor:data=>Actor.create(data),
 prepare:prepareRequest,
 embed:async(actor,uuid,prepared)=>{
  const kind=actor.flags[ID].companion.kind;
  if(kind!=='familiar'){
   if(kind==='eidolon'&&!prepared)throw new Error('choices-missing');
   if(kind==='eidolon')await embedEidolon(actor,uuid,prepared);else await embedAnimal(actor,uuid);
  }
  // Der Standardwert der Trefferpunkte (12) entsteht vor der Klasse; ohne Angleichung beginnt der Begleiter verletzt.
  const hp=actor.system?.attributes?.hp;
  if(hp&&hp.max>0&&hp.value!==hp.max)await actor.update({'system.attributes.hp.value':hp.max});
 },
 setState:(actor,state)=>actor.update({[`flags.${ID}.companion.state`]:state}),
 log,
});

// Spieler-Client: direkt anlegen, wenn erlaubt; sonst Absicht ins eigene User-Flag.
export async function requestCompanion(master,{kind,trigger,sourceUuid,name,choices}){
 if(!setupComplete())return {ok:false,reason:'setup'};
 const req=makeRequest({masterId:master.id,kind,trigger,sourceUuid,name,choices});
 const flag=game.user.getFlag(ID,FLAG)??{};
 if(!canAddRequest(flag))return {ok:false,reason:'pending'};
 if(canCreateDirectly()){
  const ctx=requestContext(game.user,req);const v=validateRequest(req,ctx);
  if(!v.ok)return {ok:false,reason:v.reason};
  const r=await execute(req,master,game.user.isGM?(ownersOf(master)[0]??game.user.id):game.user.id,deps());
  await game.user.setFlag(ID,FLAG,{...flag,[req.id]:{...req,state:r.ok?'done':(r.actor&&!game.user.isGM?'open':'failed'),actorId:r.actor?.id,reason:r.reason??''}});
  return {ok:r.ok,direct:true,actor:r.actor,reason:r.reason};
 }
 await game.user.setFlag(ID,FLAG,{...flag,[req.id]:req});
 return {ok:true,direct:false,requestId:req.id};
}

export function requestContext(user,req,now=Date.now()){
 const master=game.actors.get(req.masterId);
 const existing=game.actors.filter(a=>a.flags?.[ID]?.companion?.masterId===req.masterId&&!(a.flags[ID].companion.requestId===req.id&&a.flags[ID].companion.state==='creating')).map(a=>({kind:a.flags[ID].companion.kind,requestId:a.flags[ID].companion.requestId}));
 // Von Hand angelegte Vertraute zählen mit (Meister steht in system.master.id), sonst bekäme der Charakter einen zweiten.
 for(const a of game.actors)if(a.type==='familiar'&&a.system?.master?.id===req.masterId&&a.flags?.[ID]?.companion?.requestId!==req.id&&!existing.some(e=>e.kind==='familiar'))existing.push({kind:'familiar',requestId:null});
 const flag=user.getFlag(ID,FLAG)??{};
 const doneRecent=Object.values(flag).filter(r=>r.state==='done'&&now-r.ts<3600000).length;
 return {master,ownerIds:a=>user.isGM?[...new Set([...ownersOf(a),user.id])]:ownersOf(a),allowedSource,existing,senderId:user.id,doneRecent};
}

// Aktiver GM: arbeitet alle offenen Anfragen ab. Nur ein Weg, kein socketlib (Beratung 23.12.).
let running=false;
export async function gmSweep(){
 if(running||!game.user?.isGM||game.users.activeGM?.id!==game.user.id||!setupComplete())return [];
 running=true;
 try{
  const users=game.users.filter(u=>!u.isGM&&openRequests(u.getFlag(ID,FLAG)).length);if(!users.length)return [];
  const out=await processAll(users,{...deps(),readFlag:u=>u.getFlag(ID,FLAG)??{},writeFlag:(u,v)=>u.update({[`flags.${ID}.${FLAG}`]:v}),context:(u,r,now)=>requestContext(u,r,now)});
  if(out.length)ChatMessage.create({whisper:ChatMessage.getWhisperRecipients('GM').map(u=>u.id),content:`<p>PF2e Mobile Player: ${out.map(o=>`${o.id} ${o.state}${o.reason?` (${o.reason})`:''}`).join(', ')}</p>`});
  return out;
 }finally{running=false;}
}
export function registerGmWorker(){
 Hooks.on('updateUser',(u,change)=>{if(change?.flags?.[ID]?.[FLAG]!==undefined||foundry.utils.hasProperty(change,`flags.${ID}.${FLAG}`))gmSweep();});
 Hooks.on('userConnected',()=>gmSweep());
 gmSweep();
}
export const kindOf=companionKind;
