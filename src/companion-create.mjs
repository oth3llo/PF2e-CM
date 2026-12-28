// Begleiter anlegen (Paket C3, Entwurf). Reine Logik, Foundry-Zugriffe kommen über `deps`.
// Weg: Hat der Spieler ACTOR_CREATE, legt sein Client selbst an. Sonst schreibt er nur eine Absicht in sein
// User-Flag `companionRequests`; der aktive GM-Client baut Actor, Besitzer und Items selbst (Beratung 23.12.).
import {ID} from './adapter.mjs';
import {GRANTING_FEATS,masterFits} from './companions.mjs';

export const FLAG='companionRequests';
export const KINDS=['eidolon','animal','minion','familiar'];
export const MAX_OPEN=1, MAX_PER_HOUR=5, MAX_TAMED_PER_MASTER=4, EXPIRE_MS=30*24*3600*1000;
export const TRIGGERS=['grant','tame'];
const NAME_MAX=60;

export const cleanName=s=>String(s??'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,NAME_MAX);

// Der Client schickt nur Absicht, nie Actor-Daten.
export function makeRequest({masterId,kind,trigger,sourceUuid,name,choices={}},now=Date.now(),rnd=Math.random){
 return {id:`req-${now.toString(36)}-${Math.floor(rnd()*1e9).toString(36)}`,masterId:String(masterId??''),kind,trigger,
  sourceUuid:String(sourceUuid??''),name:cleanName(name),choices:{...choices},ts:now,state:'open'};
}

// ctx: {master, ownerIds(actor)->ids der Besitzer, allowedSource(uuid,kind)->bool, existing: Begleiter des Meisters [{kind,requestId}],
//       senderId, doneRecent: Anzahl erledigter Anfragen der letzten Stunde}
export function validateRequest(req,ctx,now=Date.now()){
 const no=reason=>({ok:false,reason});
 if(!req||typeof req!=='object')return no('format');
 if(!KINDS.includes(req.kind))return no('kind');
 // Ein Eidolon braucht die Wahlen des Spielers (Schlüssel je ChoiceSet); die Prüfung gegen die Optionen läuft beim Ausführen (prepare).
 if(req.kind==='eidolon'&&!(req.choices&&typeof req.choices==='object'&&Object.keys(req.choices).length))return no('choices-missing');
 if(!TRIGGERS.includes(req.trigger))return no('trigger');
 if(now-req.ts>EXPIRE_MS)return no('expired');
 const m=ctx.master;
 if(!m||m.id!==req.masterId||m.type!=='character')return no('master');
 if(!ctx.ownerIds(m).includes(ctx.senderId))return no('owner');
 if(!ctx.allowedSource(req.sourceUuid,req.kind))return no('source');
 if((ctx.existing??[]).some(e=>e.requestId===req.id))return no('duplicate');
 const sameKind=(ctx.existing??[]).filter(e=>e.kind===req.kind).length;
 // Wer einen Begleiter nicht führen kann (kein Klassenmerkmal oder Talent, das ihn gewährt), legt ihn auch nicht an.
 if(!masterFits(req.kind,m))return no('prerequisite');
 if(req.trigger==='grant'){
  if(sameKind>0)return no('already-has');
 }else{
  if(req.kind==='eidolon')return no('tame-eidolon');
  if(req.kind==='familiar')return no('tame-familiar');
  if(sameKind>=MAX_TAMED_PER_MASTER)return no('limit');
 }
 if((ctx.doneRecent??0)>=MAX_PER_HOUR)return no('rate');
 return {ok:true};
}

export const openRequests=(flagValue)=>Object.values(flagValue??{}).filter(r=>r?.state==='open');
export const canAddRequest=flagValue=>openRequests(flagValue).length<MAX_OPEN;

// Baut die Actor-Daten auf dem ausführenden Client. Besitzer = Meister-Besitzer (Spieler).
export function buildActorData(req,master,ownerUserId,{classItemName}){
 const own={default:0,[ownerUserId]:3};
 const flags={[ID]:{companion:{requestId:req.id,masterId:master.id,kind:req.kind,state:'creating'}}};
 // Vertrauter: eigener Actor-Typ, der Meister steht gleich im Datenfeld, das PF2e liest.
 if(req.kind==='familiar')return {name:req.name||classItemName,type:'familiar',ownership:own,system:{master:{id:master.id,ability:null}},flags};
 return {name:req.name||classItemName,type:'character',ownership:own,flags};
}

// Ausführung (Spieler-Client direkt oder GM-Client). Fortsetzen statt Löschen bei Abbruch.
// deps: findByRequest(id)->actor|null, createActor(data)->actor, embed(actor,uuid,choices)->Promise, setState(actor,state), log(entry)
export async function execute(req,master,ownerUserId,deps){
 let actor=deps.findByRequest(req.id);
 // prepare prüft Wahlen und lädt Quellen, bevor ein Actor entsteht; schlägt es fehl, bleibt nichts zurück.
 let prepared=null;
 try{if(deps.prepare)prepared=await deps.prepare(req);}catch(e){return {ok:false,actor,reason:String(e?.message??e)};}
 if(!actor)actor=await deps.createActor(buildActorData(req,master,ownerUserId,{classItemName:req.kind==='eidolon'?'Eidolon':req.kind==='familiar'?'Familiar':'Companion'}));
 if(actor.flags?.[ID]?.companion?.state==='ready')return {ok:true,actor,resumed:true};
 try{
  await deps.embed(actor,req.sourceUuid,prepared);
  await deps.setState(actor,'ready');
  deps.log?.({requestId:req.id,actorId:actor.id,masterId:master.id,kind:req.kind});
  return {ok:true,actor,resumed:false};
 }catch(e){return {ok:false,actor,reason:String(e?.message??e)};}
}

// Der aktive GM arbeitet alle offenen Anfragen seriell ab und trägt Ergebnis in das Flag des Absenders ein.
export async function processAll(users,deps,now=Date.now()){
 const out=[];
 for(const user of users){
  for(const req of openRequests(deps.readFlag(user))){
   const flag=deps.readFlag(user);
   const ctx=deps.context(user,req,now);const v=validateRequest(req,ctx,now);
   if(!v.ok){await deps.writeFlag(user,{...flag,[req.id]:{...req,state:'rejected',reason:v.reason}});out.push({id:req.id,state:'rejected',reason:v.reason});continue;}
   const r=await execute(req,ctx.master,user.id,deps);
   const state=r.ok?'done':'failed';
   await deps.writeFlag(user,{...flag,[req.id]:{...req,state,reason:r.reason??'',actorId:r.actor?.id}});out.push({id:req.id,state});
  }
 }
 return out;
}
export const GRANTS=GRANTING_FEATS;
