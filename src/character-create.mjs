// Leeren Charakter anlegen (Paket 2, Entwurf). Reine Logik, Foundry-Zugriffe kommen über `deps`.
// Weg wie bei den Begleitern: Hat der Spieler ACTOR_CREATE, legt sein Client den Actor selbst an. Sonst schreibt er nur
// eine Absicht in sein User-Flag `characterRequests`, und der aktive GM-Client legt den leeren Actor mit dem Spieler als
// Besitzer an. Abstammung, Hintergrund und Klasse trägt danach immer der Spieler-Client ein (Besitzer dürfen Items anlegen).
import {ID} from './adapter.mjs';
import {cleanName} from './companion-create.mjs';

export const FLAG='characterRequests';
export const MAX_OPEN=1, MAX_PER_DAY=10, MAX_OWNED=25, EXPIRE_MS=30*24*3600*1000;

export function makeRequest({name},now=Date.now(),rnd=Math.random){
 return {id:`chr-${now.toString(36)}-${Math.floor(rnd()*1e9).toString(36)}`,name:cleanName(name),ts:now,state:'open'};
}
// ctx: {ownedCount: Charaktere, die der Absender schon besitzt, doneRecent: erledigte Anfragen der letzten 24 Stunden, existing: Request-IDs vorhandener Actors}
export function validateRequest(req,ctx,now=Date.now()){
 const no=reason=>({ok:false,reason});
 if(!req||typeof req!=='object'||typeof req.id!=='string')return no('format');
 if(!/^chr-[a-z0-9]{1,12}-[a-z0-9]{1,12}$/.test(req.id))return no('format');
 if(!Number.isFinite(req.ts)||req.ts>now+60000)return no('format');
 if(!req.name)return no('name');
 if(now-req.ts>EXPIRE_MS)return no('expired');
 if((ctx.existing??[]).includes(req.id))return no('duplicate');
 if((ctx.ownedCount??0)>=MAX_OWNED)return no('limit');
 if((ctx.doneRecent??0)>=MAX_PER_DAY)return no('rate');
 return {ok:true};
}
export const openRequests=v=>Object.entries(v??{}).filter(([k,r])=>r?.state==='open'&&r.id===k).map(([,r])=>r);
export const canAddRequest=v=>openRequests(v).length<MAX_OPEN;

export function buildActorData(req,ownerUserId){
 return {name:cleanName(req.name),type:'character',ownership:{default:0,[ownerUserId]:3},flags:{[ID]:{created:{requestId:req.id,state:'creating'}}}};
}
// deps: findByRequest(id)->actor|null, createActor(data)->actor
export async function execute(req,ownerUserId,deps){
 let actor=deps.findByRequest(req.id);
 if(!actor)actor=await deps.createActor(buildActorData(req,ownerUserId));
 return {ok:true,actor};
}
export async function processAll(users,deps,now=Date.now()){
 const out=[];
 for(const user of users){
  for(const req of openRequests(deps.readFlag(user))){
   const flag=deps.readFlag(user);
   const ctx=deps.context(user,req,now),dup=(ctx.existing??[]).includes(req.id);
   if(dup){const a=deps.findByRequest(req.id);await deps.writeFlag(user,{...flag,[req.id]:{...req,state:'done',actorId:a?.id}});out.push({id:req.id,state:'done'});continue;}
   const v=validateRequest(req,ctx,now);
   if(!v.ok){await deps.writeFlag(user,{...flag,[req.id]:{...req,state:'rejected',reason:v.reason}});out.push({id:req.id,state:'rejected',reason:v.reason});continue;}
   try{const r=await execute(req,user.id,deps);await deps.writeFlag(user,{...flag,[req.id]:{...req,state:'done',actorId:r.actor?.id}});out.push({id:req.id,state:'done'});}
   catch(e){await deps.writeFlag(user,{...flag,[req.id]:{...req,state:'failed',reason:String(e?.message??e)}});out.push({id:req.id,state:'failed'});}
  }
 }
 return out;
}
