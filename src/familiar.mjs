// Vertraute (PF2e-Actor-Typ `familiar`): Zuordnung zum Meister, Fähigkeiten, Attribut. Reine Logik ohne Foundry-Zugriffe.
// PF2e 8.7.2: `system.master.id` ist ein Einzelwert (ein Meister), `system.master.ability` das Attribut für Akrobatik,
// Heimlichkeit und Wahrnehmung, Fähigkeiten sind `action`-Items, die erlaubte Anzahl liefert PF2e am Meister
// (`attributes.familiarAbilities.value`, mit Talenten wie Enhanced Familiar). Die Zahl wird nicht nachgebaut.
export const ABILITY_PACK='pf2e.familiar-abilities';
export const ATTRIBUTES=Object.freeze(['str','dex','con','int','wis','cha']);
export const allowedAbilityUuid=u=>typeof u==='string'&&u.startsWith(`Compendium.${ABILITY_PACK}.Item.`);
const itemsOf=a=>Array.from(a?.items?.contents??a?.items??[]);
export const masterIdOf=f=>{const v=f?.system?.master?.id;return typeof v==='string'&&v?v:null;};
export const abilityItems=f=>itemsOf(f).filter(i=>i.type==='action');
export const isFamiliar=a=>a?.type==='familiar';

/** Vertraute, die diesem Charakter zugeordnet sind (es können mehrere sein, `character.familiar` kennt nur einen). */
export const familiarsOf=(actors,master)=>actors.filter(a=>isFamiliar(a)&&master&&masterIdOf(a)===master.id);

/** Vertraute ohne Meister oder mit einem Meister, den es nicht mehr gibt. */
export function freeFamiliars(actors){
 const ids=new Set(actors.map(a=>a?.id));
 return actors.filter(a=>isFamiliar(a)&&(!masterIdOf(a)||!ids.has(masterIdOf(a))));
}

/** Darf der Spieler diesen Vertrauten diesem Charakter zuordnen? owns(actor) -> bool (Besitz des Spielers). */
export function checkAssign(familiar,master,{actors,owns}){
 const no=reason=>({ok:false,reason});
 if(!isFamiliar(familiar))return no('kind');
 if(master?.type!=='character')return no('master');
 if(!owns(familiar)||!owns(master))return no('owner');
 const cur=masterIdOf(familiar);
 if(cur===master.id)return no('same');
 if(cur&&actors.some(a=>a.id===cur))return no('taken');
 return {ok:true};
}

/** Stand der Fähigkeiten. allowed = Zahl von PF2e; Überzählige werden angezeigt, nie gelöscht. */
export function abilityState(familiar,allowed){
 const list=abilityItems(familiar);const max=Number.isFinite(allowed)&&allowed>0?Math.floor(allowed):0;
 return {items:list,used:list.length,allowed:max,free:Math.max(0,max-list.length),over:list.length>max};
}

/** Entwurf {add:[uuid], remove:[itemId]} gegen den Stand prüfen. */
export function checkAbilityDraft(state,draft,{existingUuids=new Set()}={}){
 const add=[...new Set(draft?.add??[])],remove=[...new Set(draft?.remove??[])];
 if(!add.length&&!remove.length)return {ok:false,reason:'empty'};
 if(add.some(u=>!allowedAbilityUuid(u)))return {ok:false,reason:'source'};
 if(add.some(u=>existingUuids.has(u)))return {ok:false,reason:'duplicate'};
 const ids=new Set(state.items.map(i=>i.id));
 if(remove.some(id=>!ids.has(id)))return {ok:false,reason:'unknown'};
 const after=state.used-remove.length+add.length;
 // Wer überzählig ist, darf abbauen, aber nicht weiter aufbauen.
 if(after>state.allowed&&add.length>remove.length)return {ok:false,reason:'too-many'};
 return {ok:true,add,remove,after};
}

/** Attribut für Akrobatik, Heimlichkeit und Wahrnehmung (null = keines). */
export const checkMasterAbility=v=>v===null||v===''||ATTRIBUTES.includes(v)?{ok:true,value:v||null}:{ok:false,reason:'invalid'};
