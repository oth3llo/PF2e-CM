// Pets-Tab: Vertraute anzeigen, Fähigkeiten und Attribut ändern, freie Vertraute zuordnen.
// Die Bausteine kommen aus main.mjs (ctx), damit die Ansicht wie die übrigen Tabs aussieht.
import {t,attributeLabel} from './i18n.mjs';
import {askConfirm} from './confirm.mjs';
import {ATTRIBUTES} from './familiar.mjs';
import {familiarsFor,stateFor,abilityChoices,existingUuids,applyAbilities,setMasterAbility,assignFamiliar,releaseFamiliar,writeEnabled} from './familiar-wire.mjs';
import {checkAbilityDraft} from './familiar.mjs';

const drafts=new Map();      // familiar id -> {add:Set(uuid), remove:Set(itemId)}
const open=new Set();
let choiceCache=null;
const draftOf=f=>{let d=drafts.get(f.id);if(!d){d={add:new Set(),remove:new Set()};drafts.set(f.id,d);}return d;};

export function familiarView(p,a,ctx){
 const {el,block,line,button,act,busy}=ctx;
 const {mine,free}=familiarsFor(a);
 const off=busy();
 if(!mine.length&&!free.length){const b=block(p,t('Familiar'));b.append(el('p','mp-muted',t('No familiar assigned.')));return;}
 for(const f of mine)panel(p,a,f,ctx,off);
 if(free.length){
  const b=block(p,t('Unassigned familiars'));
  b.append(el('p','mp-muted',t(writeEnabled()?'These familiars have no master. Assign one to this character.':'These familiars have no master. Writing is switched off, so they cannot be assigned.')));
  for(const f of free){const r=line(b,f.name,'');if(writeEnabled()){const bt=button(t('Assign to this character'),()=>act(async()=>{await assignFamiliar(f,a);}),'mp-primary');bt.disabled=off;r.append(bt);}}
 }
}

function panel(p,a,f,ctx,off){
 const {el,block,line,button,act,statRow,resource,changeResource,glyphBtn,rowActions,descriptionButton,itemName}=ctx;
 const card=el('details','mp-panel mp-companion');card.open=open.has(f.id);
 const sum=el('summary','mp-health-summary');sum.append(el('strong','',f.name),el('small','mp-muted',` ${t('Familiar')}`));card.append(sum);
 card.addEventListener('toggle',()=>{if(!card.isConnected)return;if(card.open)open.add(f.id);else open.delete(f.id);});
 const can=writeEnabled()&&f.isOwner;
 const v=el('div','mp-companion-vitals');line(v,t('Armor class'),f.system?.attributes?.ac?.value??'—');
 const hp=resource(f,'hp');const hr=line(v,t('Hit points'),`${hp.value} / ${hp.max}`);
 for(const d of [-1,1]){const bt=glyphBtn(d<0?'minus':'plus',()=>act(()=>changeResource(f,'hp',d)));bt.setAttribute('aria-label',t(d<0?'{label} decrease':'{label} increase',{label:t('Hit points')}));bt.disabled=off||!Number.isFinite(hp.value)||!Number.isFinite(hp.max)||(d<0?hp.value<=0:hp.value>=hp.max);hr.append(bt);}
 card.append(v);
 // Werte rechnet PF2e aus dem Meister; hier nur ansehen und würfeln.
 const st=block(card,t('Statistics'));
 const per=f.getStatistic?.('perception');if(per)statRow(st,f,{slug:'perception',label:per.label,mod:per.mod,rank:per.rank});
 for(const s of ctx.statistics(f,'saves'))statRow(st,f,s);
 for(const s of ctx.statistics(f,'skills').filter(x=>['acrobatics','stealth'].includes(x.slug)))statRow(st,f,s);
 // Attribut für Akrobatik, Heimlichkeit und Wahrnehmung.
 const ab=block(card,t('Master attribute'));
 const cur=f.system?.master?.ability??'';
 if(can){
  const sel=el('select','mp-select');sel.setAttribute('aria-label',t('Master attribute'));
  const none=el('option','',t('None'));none.value='';sel.append(none);
  for(const k of ATTRIBUTES){const o=el('option','',attributeLabel(k));o.value=k;o.selected=k===cur;sel.append(o);}
  sel.disabled=off;sel.addEventListener('change',()=>act(()=>setMasterAbility(f,sel.value)));ab.append(sel);
  ab.append(el('p','mp-muted',t('Used for Perception, Acrobatics and Stealth. PF2e uses at least +3.')));
 }else line(ab,t('Attribute'),cur?attributeLabel(cur):t('None'));
 // Fähigkeiten
 const state=stateFor(f,a);const draft=draftOf(f);
 const fb=block(card,t('Familiar abilities'));
 line(fb,t('Chosen'),`${state.used} / ${state.allowed}`);
 if(state.over)fb.append(el('p','mp-muted',t('More abilities than allowed. Nothing is deleted automatically.')));
 if(!state.items.length)fb.append(el('p','mp-muted',t('No entries.')));
 for(const i of state.items){const r=line(fb,itemName(i),'');r.classList.add('mp-document-row');const gone=draft.remove.has(i.id);if(gone)r.classList.add('mp-removed');
  const group=rowActions(r,descriptionButton(i));
  if(can){const x=button(gone?t('Keep'):t('Remove'),()=>{if(gone)draft.remove.delete(i.id);else draft.remove.add(i.id);ctx.render();});x.disabled=off;group.append(x);}}
 if(can){
  for(const u of draft.add){const nm=choiceCache?.find(c=>c.uuid===u)?.name??u;const r=line(fb,nm,t('New'));r.classList.add('mp-document-row');
   rowActions(r,button(t('Cancel'),()=>{draft.add.delete(u);ctx.render();}));}
  const sel=el('select','mp-select');sel.setAttribute('aria-label',t('Add familiar ability'));
  const fill=()=>{sel.replaceChildren();const none=el('option','',t('Add familiar ability…'));none.value='';sel.append(none);
   const have=existingUuids(f);for(const c of choiceCache){if(have.has(c.uuid)||draft.add.has(c.uuid))continue;const o=el('option','',c.name);o.value=c.uuid;sel.append(o);}};
  const load=choiceCache?Promise.resolve():abilityChoices().then(c=>{choiceCache=c;});
  load.then(fill).catch(e=>console.warn('familiar abilities',e));
  sel.addEventListener('change',()=>{if(sel.value){draft.add.add(sel.value);ctx.render();}});sel.disabled=off;
  fb.append(sel);
  const res=checkAbilityDraft(state,{add:[...draft.add],remove:[...draft.remove]},{existingUuids:existingUuids(f)});
  if(!res.ok&&res.reason==='too-many')fb.append(el('p','mp-plan-blocked',t('More abilities chosen than allowed.')));
  const go=button(t('Apply'),()=>act(async()=>{await applyAbilities(f,a,{add:[...draft.add],remove:[...draft.remove]});drafts.delete(f.id);}),'mp-primary');
  go.disabled=off||!res.ok;fb.append(go);
  const rel=button(t('Release familiar'),async()=>{if(!await askConfirm({title:t('Release familiar'),message:t('{name} is no longer this character\'s familiar. The familiar stays in the world.',{name:f.name}),confirmLabel:t('Release familiar'),danger:true}))return;act(()=>releaseFamiliar(f,a));});
  rel.disabled=off||!a.isOwner;card.append(rel);
 }else if(!writeEnabled())fb.append(el('p','mp-muted',t('Writing is switched off.')));
 p.append(card);
}
