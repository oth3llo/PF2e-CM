// Foundry-Anbindung für das Anlegen leerer Charaktere (Paket 2, Entwurf). Logik: character-create.mjs.
import {ID} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {FLAG,makeRequest,canAddRequest,validateRequest,execute,processAll,openRequests} from './character-create.mjs';

export const canCreateDirectly=()=>Boolean(game.user?.can?.('ACTOR_CREATE'));
const created=()=>game.actors.filter(a=>a.flags?.[ID]?.created);
export function requestContext(user,now=Date.now()){
 const flag=user.getFlag(ID,FLAG)??{};
 const doneRecent=Object.values(flag).filter(r=>r.state==='done'&&now-r.ts<86400000).length;
 const ownedCount=game.actors.filter(a=>a.type==='character'&&a.testUserPermission?.(user,'OWNER')).length;
 return {ownedCount,doneRecent,existing:created().map(a=>a.flags[ID].created.requestId)};
}
const deps=()=>({findByRequest:id=>created().find(a=>a.flags[ID].created.requestId===id)??null,createActor:data=>Actor.create(data)});

// Spieler-Client. Rückgabe: {ok, direct, actor} oder {ok:false, reason}; bei GM-Weg {ok:true, direct:false}.
export async function requestCharacter({name}){
 if(!setupComplete())return {ok:false,reason:'setup'};
 const req=makeRequest({name});
 const flag=game.user.getFlag(ID,FLAG)??{};
 if(!canAddRequest(flag))return {ok:false,reason:'pending'};
 const v=validateRequest(req,requestContext(game.user));if(!v.ok)return {ok:false,reason:v.reason};
 if(canCreateDirectly()){
  const r=await execute(req,game.user.id,deps());
  await game.user.setFlag(ID,FLAG,{...flag,[req.id]:{...req,state:'done',actorId:r.actor?.id}});
  return {ok:true,direct:true,actor:r.actor};
 }
 await game.user.setFlag(ID,FLAG,{...flag,[req.id]:req});
 return {ok:true,direct:false,requestId:req.id};
}
export const gmOnline=()=>Boolean(game.users?.activeGM);
// Wartet auf den Actor einer Anfrage. cancel() beendet das Warten. Löst mit dem Actor auf (Besitzer = dieser Spieler) oder wirft einen Grund.
export function waitForActor(requestId,{timeoutMs=600000}={}){
 let done=false,stop=()=>{};
 const promise=new Promise((resolve,reject)=>{
  const find=()=>created().find(a=>a.flags[ID].created.requestId===requestId&&a.isOwner)??null;
  const finish=(fn,v)=>{if(done)return;done=true;Hooks.off('createActor',check);Hooks.off('updateUser',check);clearInterval(timer);clearTimeout(limit);fn(v);};
  const check=()=>{if(done)return;const a=find();if(a)return finish(resolve,a);const r=game.user.getFlag(ID,FLAG)?.[requestId];if(r?.state==='rejected'||r?.state==='failed')finish(reject,Error(r.reason==='limit'?'You own too many characters.':r.reason==='rate'?'Too many characters created today.':'Character could not be created.'));};
  Hooks.on('createActor',check);Hooks.on('updateUser',check);
  const timer=setInterval(check,3000),limit=setTimeout(()=>finish(reject,Error('No GM answered. The character is created when a GM is online.')),timeoutMs);
  stop=()=>finish(reject,Error('Cancelled.'));check();
 });
 return {promise,cancel:()=>stop()};
}
export const hasOpenRequest=()=>openRequests(game.user?.getFlag?.(ID,FLAG)).length>0;

let running=false,again=false;
export async function gmSweep(){
 if(!game.user?.isGM||game.users.activeGM?.id!==game.user.id||!setupComplete())return [];
 if(running){again=true;return [];}
 running=true;
 try{
  const users=game.users.filter(u=>!u.isGM&&openRequests(u.getFlag(ID,FLAG)).length);if(!users.length)return [];
  const out=await processAll(users,{...deps(),readFlag:u=>u.getFlag(ID,FLAG)??{},writeFlag:(u,v)=>u.update({[`flags.${ID}.${FLAG}`]:v}),context:(u,r,now)=>requestContext(u,now)});
  if(out.length)ChatMessage.create({whisper:ChatMessage.getWhisperRecipients('GM').map(u=>u.id),content:`<p>PF2e Mobile Player: ${foundry.utils.escapeHTML?foundry.utils.escapeHTML(out.map(o=>`${o.id} ${o.state}${o.reason?` (${o.reason})`:''}`).join(', ')):'character requests processed'}</p>`});
  return out;
 }finally{running=false;if(again){again=false;setTimeout(()=>gmSweep(),0);}}
}
export function registerGmWorker(){
 Hooks.on('updateUser',(u,change)=>{if(foundry.utils.hasProperty(change,`flags.${ID}.${FLAG}`))gmSweep();});
 Hooks.on('userConnected',()=>gmSweep());
 gmSweep();
}
