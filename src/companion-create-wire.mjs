// Foundry-Anbindung für das Anlegen von Begleitern (Paket C3, Entwurf). Logik und Prüfungen: companion-create.mjs.
import {ID} from './adapter.mjs';
import {FLAG,makeRequest,canAddRequest,validateRequest,execute,processAll,openRequests} from './companion-create.mjs';
import {companionKind} from './companions.mjs';

const PKG='pf2e-animal-companions';
export const CLASS_PACK=`${PKG}.AC-Features`;
export const ANCESTRY_PACKS={animal:`${PKG}.AC-Ancestries-and-Class`,eidolon:`${PKG}.AC-Eidolons`,minion:`${PKG}.AC-Construct-Companions`};
const CLASS_NAME={eidolon:'Eidolon',animal:'Animal Companion'};

export const canCreateDirectly=()=>Boolean(game.user?.can?.('ACTOR_CREATE'));
export const allowedSource=(uuid,kind)=>typeof uuid==='string'&&uuid.startsWith(`Compendium.${ANCESTRY_PACKS[kind]}.Item.`);

// Auswahlliste für die Oberfläche: Arten aus dem Compendium-Paket.
export async function sourceChoices(kind){
 const pack=game.packs.get(ANCESTRY_PACKS[kind]);if(!pack)return [];
 const index=await pack.getIndex({fields:['type']});
 return index.filter(i=>kind==='animal'?i.type==='ancestry':true).map(i=>({uuid:`Compendium.${pack.collection}.Item.${i._id}`,name:i.name})).sort((a,b)=>a.name.localeCompare(b.name));
}
async function classItemData(kind){
 const pack=game.packs.get(CLASS_PACK);const entry=pack?.index.find(i=>i.type==='class'&&i.name===CLASS_NAME[kind]);
 if(!entry)throw new Error(`Class item ${CLASS_NAME[kind]} not found`);
 const doc=await pack.getDocument(entry._id);return doc.toObject();
}
export const ownersOf=a=>game.users.filter(u=>!u.isGM&&a.testUserPermission?.(u,'OWNER')).map(u=>u.id);

const deps=(log=()=>{})=>({
 findByRequest:id=>game.actors.find(a=>a.flags?.[ID]?.companion?.requestId===id)??null,
 createActor:data=>Actor.create(data),
 embed:async(actor,uuid,choices)=>{
  const kind=actor.flags[ID].companion.kind;
  const have=new Set(actor.items.map(i=>i.sourceId).filter(Boolean));
  const src=await fromUuid(uuid);if(!src)throw new Error('Source not found');
  const toMake=[];
  if(!actor.items.some(i=>i.type==='ancestry'))toMake.push(foundry.utils.mergeObject(src.toObject(),{_stats:{compendiumSource:uuid}}));
  if(!actor.items.some(i=>i.type==='class'))toMake.push(await classItemData(kind));
  for(const d of toMake){const r=choices&&Object.keys(choices).length?{'flags.pf2e.rulesSelections':choices}:{};
   await actor.createEmbeddedDocuments('Item',[foundry.utils.mergeObject(d,r)]);}
 },
 setState:(actor,state)=>actor.update({[`flags.${ID}.companion.state`]:state}),
 log,
});

// Spieler-Client: direkt anlegen, wenn erlaubt; sonst Absicht ins eigene User-Flag.
export async function requestCompanion(master,{kind,trigger,sourceUuid,name,choices}){
 const req=makeRequest({masterId:master.id,kind,trigger,sourceUuid,name,choices});
 const flag=game.user.getFlag(ID,FLAG)??{};
 if(!canAddRequest(flag))return {ok:false,reason:'pending'};
 if(canCreateDirectly()){
  const ctx=requestContext(game.user,req);const v=validateRequest(req,ctx);
  if(!v.ok)return {ok:false,reason:v.reason};
  const r=await execute(req,master,game.user.id,deps());
  await game.user.setFlag(ID,FLAG,{...flag,[req.id]:{...req,state:r.ok?'done':'failed',actorId:r.actor?.id,reason:r.reason??''}});
  return {ok:r.ok,direct:true,actor:r.actor,reason:r.reason};
 }
 await game.user.setFlag(ID,FLAG,{...flag,[req.id]:req});
 return {ok:true,direct:false,requestId:req.id};
}

export function requestContext(user,req,now=Date.now()){
 const master=game.actors.get(req.masterId);
 const existing=game.actors.filter(a=>a.flags?.[ID]?.companion?.masterId===req.masterId).map(a=>({kind:a.flags[ID].companion.kind,requestId:a.flags[ID].companion.requestId}));
 const flag=user.getFlag(ID,FLAG)??{};
 const doneRecent=Object.values(flag).filter(r=>r.state==='done'&&now-r.ts<3600000).length;
 return {master,ownerIds:ownersOf,allowedSource,existing,senderId:user.id,doneRecent};
}

// Aktiver GM: arbeitet alle offenen Anfragen ab. Nur ein Weg, kein socketlib (Beratung 23.12.).
let running=false;
export async function gmSweep(){
 if(running||!game.user?.isGM||game.users.activeGM?.id!==game.user.id)return [];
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
