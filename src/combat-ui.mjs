// Kampf-Tab: Initiative, Reihenfolge, TP mit Rückgängig, sterbend/verwundet, Zustände.
// Alle Helfer kommen aus main.mjs (ctx), damit die Ansicht dieselben Bausteine wie die übrigen Tabs nutzt.
import {t,conditionLabel} from './i18n.mjs';
import {currentCombat,combatInfo,vitalState,isDown,snapshot,TRACKED,VALUED,changeHp,fallUnconscious,applyRecovery,rollAndApplyRecovery,applyRecoveryReroll,avoidDeath,heroPoints,stepCondition,undoLast,undoSize,undoLabel,rollInitiative,endTurn} from './combat.mjs';
import {staminaOn,staminaOf} from './adapter.mjs';
import {askConfirm} from './confirm.mjs';
import {stancesBlock,restBlock} from './combat-extra-ui.mjs';

// Hinweis zum zuletzt angewendeten Wurf, kurz sichtbar (60 s).
let rollNote=null;
export function setCombatNote(actorId,text){rollNote=text?{actorId,text,at:Date.now()}:null;}
const noteFor=a=>rollNote&&rollNote.actorId===a.id&&Date.now()-rollNote.at<60000?rollNote.text:'';
const DEGREE_TEXT={2:'Recovery check: critical failure. Dying rises by 2.',1:'Recovery check: failure. Dying rises by 1.','-1':'Recovery check: success. Dying is lowered by 1.','-2':'Recovery check: critical success. Dying is lowered by 2.'};
/** Text für das Ergebnis von rollAndApplyRecovery / applyRecoveryReroll. */
export function recoveryNote(res){
  if(!res||res.reason==='no-roll'||res.reason==='ignored')return '';
  const prefix=res.reroll?t('The recovery check was rerolled: the first result was undone.')+' ':'';
  if(res.reason==='no-degree')return t('Could not read the degree of success. Apply the result by hand.');
  if(res.reason==='changed')return t('The character changed in the meantime. Apply the result by hand.');
  if(res.reason==='no-previous')return '';
  if(res.reason==='undo-failed')return t('The reroll could not be applied automatically. Check dying by hand.');
  let text=prefix+t(DEGREE_TEXT[res.delta]);
  if(res.plan?.dead)text+=' '+t('Dead. Tell your GM.');
  else if(res.plan?.dying===0)text+=' '+t('Stabilized: dying ends, wounded rises by 1.');
  return text;
}
export async function recoveryRerollFromMessage(a,message){
  const res=await applyRecoveryReroll(a,message);
  const text=recoveryNote(res);
  if(text)setCombatNote(a.id,text);
  return res;
}

const GENERAL = TRACKED.filter(s=>!['dying','wounded','doomed','unconscious'].includes(s));

export function combatView(p,a,ctx){
  const {el,block,line,button,act,runNative,busy,quickRoll}=ctx;
  const off = busy();
  encounterBlock(p,a,ctx,off);
  hpBlock(p,a,ctx,off);
  dyingBlock(p,a,ctx,off);
  conditionBlock(p,a,ctx,off);
  stancesBlock(p,a,ctx,off);
  restBlock(p,a,ctx,off);
}

function encounterBlock(p,a,{el,block,line,button,act,runNative,quickRoll},off){
  const b=block(p,t('Encounter'));b.classList.add('mp-combat-encounter');
  const info=combatInfo(currentCombat(),a);
  if(info.state==='none'){b.append(el('p','mp-muted',t('No encounter is running.')));return;}
  const head=el('div','mp-combat-status');
  if(info.myTurn)head.classList.add('mp-your-turn');
  if(info.started){
    head.append(el('strong','',info.myTurn?t('Your turn'):info.currentFriend&&info.currentName?t('Active: {name}',{name:info.currentName}):t('Active: opponent')));
    head.append(el('small','mp-muted',t('Round {round}',{round:info.round})));
  }else head.append(el('strong','',t(info.state==='notIn'?'The encounter is set up but has not started. Roll initiative to join.':'The encounter has not started.')));
  b.append(head);
  if(info.state==='notIn'&&info.started){
    b.append(el('p','mp-muted',t('You are not in the encounter yet.')));
  }
  if(info.initiative!==null)line(b,t('Initiative'),String(info.initiative));
  const row=el('div','mp-menu-actions');
  if(info.state==='notIn'||info.initiative===null){
    const roll=button(t('Roll initiative'),()=>act(()=>runNative(()=>rollInitiative(a,{skipDialog:quickRoll()}))),'mp-primary');roll.disabled=off;row.append(roll);
  }
  if(info.myTurn){const end=button(t('End turn'),()=>act(()=>endTurn(a)),'mp-primary');end.disabled=off;row.append(end);}
  if(row.childNodes.length)b.append(row);
  if(info.tracker.length){
    b.append(el('small','mp-muted mp-turn-heading',t(info.state==='notIn'?'Already in the encounter:':'Turn order')));
    const list=el('ol','mp-turn-order');list.setAttribute('aria-label',t('Turn order'));
    for(const c of info.tracker){
      const li=el('li','mp-turn'+(c.active?' active':'')+(c.mine?' mine':'')+(c.defeated?' defeated':''));
      li.append(el('span','mp-turn-name',c.name||t('Opponent')),el('strong','',c.initiative===null?'–':String(c.initiative)));
      if(c.active)li.setAttribute('aria-current','true');
      list.append(li);
    }
    b.append(list);
  }
}

function hpBlock(p,a,{el,block,line,button,act},off){
  const s=vitalState(a.system.attributes);
  const b=block(p,t('Hit points'));b.classList.add('mp-combat-hp');b.firstChild.classList.add('mp-sr-only');b.setAttribute('aria-label',t('Hit points'));
  const big=el('div','mp-combat-hp-big');
  big.append(el('strong','',`${s.hp} / ${s.max}`));
  if(s.temp>0)big.append(el('small','mp-temp',`${t('Temp. HP')}: ${s.temp}`));
  const sp=staminaOf(a);if(sp)big.append(el('small','mp-temp',`${t('Stamina')}: ${sp.value} / ${sp.max}`));
  const bar=el('div','mp-health-bar');const fill=el('div','');fill.style.width=`${s.max>0?Math.max(0,Math.min(100,s.hp/s.max*100)):0}%`;bar.append(fill);
  const n=undoSize(a);
  const undoFull=n?t('Undo: {label}',{label:t(undoLabel(a))}):t('Undo');
  const undo=button(t('Undo'),()=>act(()=>undoLast(a)),'mp-undo');
  undo.title=undoFull;undo.setAttribute('aria-label',undoFull);undo.disabled=off||!n;
  const head=el('div','mp-combat-hp-head');head.append(big,undo);
  b.append(head,bar);
  const stamina=staminaOn();
  const form=el('form','mp-hp-form mp-combat-amount');
  const input=el('input');input.type='number';input.inputMode='numeric';input.step='1';input.min='1';input.max='9999';input.required=true;input.setAttribute('aria-label',t('Amount'));input.placeholder=t('Amount');
  const mk=(mode,text,cls)=>{const x=button(text,()=>{if(!form.reportValidity())return;act(()=>changeHp(a,input.valueAsNumber,mode));},cls);x.disabled=off||!(s.max>0);return x;};
  form.addEventListener('submit',e=>e.preventDefault());
  form.append(input,mk('damage',t('Damage'),'mp-damage'),mk('heal',t('Healing'),'mp-heal'));
  b.append(form);
  if(stamina)b.append(el('small','mp-muted',t('Stamina variant: damage reduces temporary HP, then Stamina, then HP.')));
}

function dyingBlock(p,a,{el,block,line,button,act,runNative,quickRoll},off){
  const s=vitalState(a.system.attributes);
  const dyingNow=s.dying>0;
  const down=isDown(s);
  if(!down&&!dyingNow&&s.wounded===0&&s.doomed===0)return;
  const b=block(p,t('Dying and wounded'));b.classList.add('mp-combat-dying');
  const note=noteFor(a);if(note){const n=el('p','mp-roll-note',note);n.setAttribute('role','status');b.append(n);}
  if(dyingNow){
    b.append(el('strong','mp-dying-value',t('Dying {value} of {max}',{value:s.dying,max:s.dyingMax})));
    if(s.dying>=s.dyingMax)b.append(el('p','mp-danger-text',t('Dead. Tell your GM.')));
    avoidDeathButton(b,a,{el,button,act},off);
    if(s.dying<s.dyingMax){
      const r=button(t('Recovery check'),()=>act(async()=>{const res=await runNative(()=>rollAndApplyRecovery(a));setCombatNote(a.id,recoveryNote(res));}),'mp-primary');r.disabled=off;b.append(r);
      b.append(el('p','mp-muted',t('The result is applied automatically.')));
      const manual=el('details','mp-recovery-manual');manual.append(el('summary','',t('Apply the result by hand')));
      manual.append(el('p','mp-muted',t('Apply the result of the recovery check:')));
      const grid=el('div','mp-gear-actions');
      for(const [delta,key] of [[-2,'Critical success: dying -2'],[-1,'Success: dying -1'],[1,'Failure: dying +1'],[2,'Critical failure: dying +2']]){
        const x=button(t(key),()=>act(()=>applyRecovery(a,delta)));x.disabled=off;grid.append(x);
      }
      manual.append(grid);b.append(manual);
    }
  }else if(down){
    const unconscious=!!a.getCondition?.('unconscious');
    if(unconscious)b.append(el('p','mp-muted',t('Unconscious at 0 HP, stable.')));
    else{
      b.append(el('strong','',t('Fell to 0 HP')));
      avoidDeathButton(b,a,{el,button,act},off);
      const grid=el('div','mp-gear-actions');
      for(const [crit,key] of [[false,'Dying (normal hit)'],[true,'Dying (critical hit)']]){
        const x=button(t(key),()=>act(async()=>{const plan=await fallUnconscious(a,crit);if(plan.dead)throw Error('Dead. Tell your GM.');}),'mp-danger');x.disabled=off;grid.append(x);
      }
      b.append(grid);
    }
  }
  stepper(b,a,'wounded',s.wounded,s.woundedMax,{el,line,act,off});
  stepper(b,a,'doomed',s.doomed,4,{el,line,act,off});
}

function stepper(parent,a,slug,value,max,{el,line,act,off}){
  const r=line(parent,conditionLabel(slug),String(value));
  for(const d of [-1,1]){
    const x=el('button','mp-glyph-btn',d<0?'−':'+');x.type='button';
    x.setAttribute('aria-label',t(d<0?'Decrease {name}':'Increase {name}',{name:conditionLabel(slug)}));
    x.disabled=off||(d<0?value<=0:value>=max);
    x.addEventListener('click',()=>act(()=>stepCondition(a,slug,d)));
    r.append(x);
  }
}

function conditionBlock(p,a,{el,block,line,button,act,runNative},off){
  const c=block(p,t('Conditions'));c.classList.add('mp-combat-conditions');
  const snap=snapshot(a).conditions;
  const active=GENERAL.filter(s=>snap[s]>0);
  if(!active.length)c.append(el('p','mp-muted',t('No conditions.')));
  for(const slug of active){
    const item=a.getCondition?.(slug);
    const r=line(c,conditionLabel(slug),VALUED.includes(slug)||Number.isFinite(item?.value)?String(snap[slug]):t('Active'));
    const locked=!!item?.isLocked;
    const minus=el('button','mp-glyph-btn','−');minus.type='button';minus.setAttribute('aria-label',t('Decrease {name}',{name:conditionLabel(slug)}));minus.disabled=off||locked;
    minus.addEventListener('click',()=>act(()=>stepCondition(a,slug,-1)));r.append(minus);
    if(Number.isFinite(item?.value)){const plus=el('button','mp-glyph-btn','+');plus.type='button';plus.setAttribute('aria-label',t('Increase {name}',{name:conditionLabel(slug)}));plus.disabled=off||locked;plus.addEventListener('click',()=>act(()=>stepCondition(a,slug,1)));r.append(plus);}
  }
  persistentBlock(c,a,{el,line,button,act,runNative},off);
  const row=el('div','mp-hp-form');
  const sel=el('select');sel.setAttribute('aria-label',t('Condition to add'));
  for(const slug of GENERAL){const o=el('option','',conditionLabel(slug));o.value=slug;sel.append(o);}
  const add=button(t('Add / +1'),()=>act(()=>stepCondition(a,sel.value,1)));add.disabled=off;
  row.append(sel,add);c.append(row);
}

// Anhaltender Schaden: PF2e würfelt den Flat Check selbst und entfernt den Zustand bei Erfolg. Das Modul stößt nur den Wurf an.
function persistentBlock(parent,a,{el,line,button,act,runNative},off){
  const items=(a.itemTypes?.condition??[]).filter(i=>i.system?.persistent&&typeof i.rollRecovery==='function');
  for(const item of items){
    const r=line(parent,item.name,`${t('DC')} ${item.system.persistent.dc??15}`);
    const x=button(t('Recovery check'),()=>act(()=>runNative(()=>item.rollRecovery())));
    x.disabled=off||!a.isOwner;r.append(x);
  }
}

function avoidDeathButton(parent,a,{el,button,act},off){
  const n=heroPoints(a);
  const x=button(t('Avoid death'),async()=>{if(!await askConfirm({title:t('Avoid death'),message:t('Spend all {count} hero points to avoid death?',{count:n}),confirmLabel:t('Avoid death'),danger:true}))return;act(async()=>{await avoidDeath(a);setCombatNote(a.id,t('Avoided death with hero points. Dying ends, the character is stable at 0 HP.'));});},'mp-hero-avoid');
  x.disabled=off||n<1;parent.append(x);
  parent.append(el('small','mp-muted',n<1?t('No hero points left.'):t('Spends all hero points ({count}). Dying ends, wounded does not change.',{count:n})));
}
