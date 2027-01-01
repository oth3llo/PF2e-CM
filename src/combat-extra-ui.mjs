// Kampf-Tab Teil 2 (Haltungen und Effekte, Rast) und Vorbereitungsfenster in der Zauberansicht.
import {t} from './i18n.mjs';
import {effectRows,selfEffectRows,useSelfEffect,removeEffect,stepEffect,restBlocker,restForTheNight,lastRestAt,canRefocus,refocus,canPrepare,prepCandidates,prepareSlot,isListCaster,isBookCaster,canAddFromList,entryTradition,listCandidates,addListSpell,addListSpellAndPrepare,sourceOf} from './combat-extra.mjs';
import {askConfirm} from './confirm.mjs';
import {readablePacks,packRows,getChoice,enrichedDescription} from './compendium.mjs';
import {structuredDescription} from './description.mjs';
import {askChoice} from './build-ui.mjs';

const DURATION_UNITS={rounds:'rounds',minutes:'minutes',hours:'hours',days:'days'};
const durationLabel=d=>!d?'':d==='encounter'?t('Until the encounter ends'):(()=>{const [n,u]=d.split(' ');return DURATION_UNITS[u]?`${n} ${t(DURATION_UNITS[u])}`:d;})();

export function stancesBlock(p,a,ctx,off){
  const {el,block,line,button,act,dialog}=ctx;
  const b=block(p,t('Stances and effects'));b.classList.add('mp-combat-stances');
  const rows=selfEffectRows(a);
  const effects=effectRows(a);
  if(rows.length){
    for(const r of rows){
      const row=line(b,r.name,r.uses?`${r.uses.value} / ${r.uses.max}`:r.stance?t('Stance'):'');
      if(!r.canUse){row.append(el('small','mp-muted',t('No effect to apply. Use the action in the chat.')));continue;}
      if(r.activeId){
        const x=button(t(r.stance?'End stance':'End effect'),()=>act(()=>removeEffect(a,r.activeId)));x.disabled=off;row.append(x);
      }else{
        const x=button(t(r.stance?'Enter stance':'Apply effect'),()=>act(async()=>{await useSelfEffect(a,r.id,{ask:info=>askChoice(info,{el,button,dialog})});}),'mp-primary');
        x.disabled=off||(r.uses&&!r.stance&&r.uses.value<=0);row.append(x);
      }
    }
  }
  if(!effects.length&&!rows.length){b.append(el('p','mp-muted',t('No active effects.')));return;}
  if(effects.length){
    b.append(el('h3','mp-subhead',t('Active effects')));
    for(const e of effects){
      const meta=[e.badgeValue!=null?String(e.badgeValue):'',e.expired?t('Expired'):durationLabel(e.duration)].filter(Boolean).join(' · ');
      const row=line(b,e.name,e.counter?String(e.counter.value):meta);
      if(e.counter){
        for(const d of [-1,1]){
          const x=el('button','mp-glyph-btn',d<0?'−':'+');x.type='button';
          x.setAttribute('aria-label',t(d<0?'Decrease {name}':'Increase {name}',{name:e.name}));
          x.disabled=off||(d<0?e.counter.value<=e.counter.min:(e.counter.value>=e.counter.max&&!e.counter.loop));
          x.addEventListener('click',()=>act(()=>stepEffect(a,e.id,d)));row.append(x);
        }
      }
      if(e.fromAura)row.append(el('small','mp-muted',t('Aura')));
      else{const x=button(t('Remove'),()=>act(()=>removeEffect(a,e.id)),'mp-danger');x.disabled=off;row.append(x);}
    }
  }
}

export function restBlock(p,a,ctx,off){
  const {el,block,line,button,act}=ctx;
  const b=block(p,t('Rest'));b.classList.add('mp-combat-rest');
  const focus=a.system.resources?.focus;
  if(focus?.max>0){
    const r=line(b,t('Focus points'),`${focus.value} / ${focus.max}`);
    const x=button(t('Refocus (10 minutes)'),()=>act(()=>refocus(a)));x.disabled=off||!canRefocus(a);r.append(x);
    b.append(el('small','mp-muted',t('Regains 1 focus point. Special features may give more: change the focus points in the Spells tab.')));
  }
  const blocker=restBlocker(a);
  const rest=button(t('Rest for the night'),async()=>{
    const when=lastRestAt(a);
    const lines=[t('Restores hit points, spell slots, focus points, daily uses and wand charges.'),t('Lowers doomed and drained by 1, removes fatigued, removes temporary items.'),t('Does not advance the world time. Effects, stances, hero points and prepared spells stay as they are.'),t('A backup of the character is made first. The rest has no undo button; restore the backup in the menu if needed (current HP and some resources stay as they are).')];
    if(when)lines.push(t('Last rest in this session: {time}',{time:new Date(when).toLocaleTimeString()}));
    if(!await askConfirm({title:t('Rest for the night'),message:t('Rest now? Ask your GM first if the group does not rest.'),lines,confirmLabel:t('Rest for the night'),danger:true}))return;
    act(()=>restForTheNight(a));
  },'mp-primary');
  rest.disabled=off||!!blocker;b.append(rest);
  if(blocker)b.append(el('small','mp-muted',t(blocker==='dying'?'Cannot rest while dying.':'Cannot rest during an encounter.')));
}

// Geöffnete Vorbereitungsgruppen bleiben nach dem Neuzeichnen offen.
const openGroups=new Set();

/** Vorbereitungsfenster für eine Gruppe vorbereiteter Plätze. data: Ergebnis von getSheetData({prepList:true}). */
export function prepareControls(panel,a,entryId,entry,group,prepList,ctx,off){
  if(!canPrepare(entry)||!Array.isArray(group.active)||!group.active.length)return;
  const {el,button,act,dialog}=ctx;
  const key=`${a.id}:${entryId}:${group.id}`;
  const d=el('details','mp-prepare');d.append(el('summary','',t('Prepare spells')));
  d.open=openGroups.has(key);
  d.addEventListener('toggle',()=>{if(d.open)openGroups.add(key);else openGroups.delete(key);});
  group.active.forEach((slot,index)=>{
    const row=el('div','mp-prepare-slot');
    const label=slot?.spell?`${slot.spell.name}${slot.expended?` (${t('Expended')})`:''}`:t('Empty');
    row.append(el('span','',`${index+1}. ${label}`));
    const x=button(t(slot?.spell?'Change':'Prepare'),()=>openPrep());x.disabled=off;row.append(x);
    if(slot?.spell){const y=button(t('Empty slot'),()=>act(()=>prepareSlot(a,entryId,group.id,index,null,slot.spell.id)));y.disabled=off;row.append(y);}
    function openPrep(){
      const list=prepCandidates(prepList,group.id);
      const dl=dialog(t('Prepare spells'));
      const listCaster=canAddFromList(a,entry);
      if(!list.length&&!listCaster)dl.append(el('p','mp-muted',t('No spell of this entry fits. Add spells on the PF2e sheet first.')));
      for(const spell of list){
        const rank=spell.isCantrip?'':t('Rank {rank}',{rank:spell.baseRank});
        dl.append(spellPickRow(ctx,{label:`${spell.name}${rank?` · ${rank}`:''}`,fetchDoc:async()=>spell,onPrepare:()=>{dl.close();act(()=>prepareSlot(a,entryId,group.id,index,spell.id,slot?.spell?.id??null));}}));
      }
      if(listCaster){const book=isBookCaster(a,entry);const jump=button(t('Jump to {name}',{name:t(book?'Add to spellbook':'Spell list')}),()=>target?.scrollIntoView({block:'start'}),'mp-jump');jump.type='button';if(list.length>3)dl.insertBefore(jump,dl.children[1]??null);var target=listSection(dl,a,entry,entryId,group,index,slot,ctx);}
      dl.append(button(t('Cancel'),()=>dl.close()));
    }
    d.append(row);
  });
  if(!canAddFromList(a,entry))d.append(el('small','mp-muted',t('Only spells that are already in this spellcasting entry are offered.')));
  panel.append(d);
}

/** Zeile einer Zauberauswahl: Tippen klappt die Beschreibung auf (mit Knopf "Vorbereiten"), optional Buchknopf links. */
function spellPickRow(ctx,{label,fetchDoc,onPrepare,onBook=null,bookName=''}){
  const {el,button}=ctx;
  const wrap=el('div','mp-spell-result');const head=el('div','mp-spell-result-head');
  if(onBook){const add=button('',async()=>{add.disabled=true;try{await onBook();}finally{add.disabled=false;}},'mp-book-add');add.title=t('Add to spellbook');add.setAttribute('aria-label',`${t('Add to spellbook')}: ${bookName}`);const ic=el('span','mp-relief');ic.dataset.relief='book';ic.setAttribute('aria-hidden','true');add.append(ic);head.append(add);}
  const row=el('div','mp-spell-result-row mp-row-tap');row.append(el('strong','',label));
  const detail=el('div','mp-inline-detail');detail.hidden=true;
  const prep=button(t('Prepare spell'),onPrepare,'mp-primary');
  let loaded=false;
  const toggle=async()=>{
    if(row.getAttribute('aria-expanded')==='true'){row.setAttribute('aria-expanded','false');detail.hidden=true;return;}
    row.setAttribute('aria-expanded','true');detail.hidden=false;
    if(loaded)return;loaded=true;detail.replaceChildren(el('p','mp-muted',t('Loading…')));
    try{const doc=await fetchDoc();const raw=await enrichedDescription(doc);const body=el('div','mp-description');if(raw)body.append(structuredDescription(raw));if(!body.textContent.trim())body.textContent=t('No description available.');detail.replaceChildren(body,prep);}
    catch(e){loaded=false;detail.replaceChildren(el('p','mp-muted',t('No description available.')),prep);}
  };
  row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-expanded','false');row.append(el('span','mp-row-chevron','›'));
  row.addEventListener('click',toggle);row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
  head.append(row);wrap.append(head,detail);return wrap;
}

/** Kleriker, Druide und Animist wählen aus der ganzen Traditionsliste: Suchfeld, Treffer legen den Zauber in den Eintrag und belegen den Platz. */
function listSection(dl,a,entry,entryId,group,index,slot,ctx){
  const {el,button,act}=ctx;
  const book=isBookCaster(a,entry);
  const heading=el('h3','',t(book?'Add to spellbook':'Spell list'));dl.append(heading);
  dl.append(el('small','mp-muted',t(book?'Add only spells your character has learned (scroll, teacher, book). The spell goes into your spellbook and is prepared in the slot.':'The spell is added to this spellcasting entry and prepared in the slot.')));
  const q=el('input','mp-input');q.type='search';q.placeholder=t('Search spells');q.setAttribute('aria-label',t('Search spells'));
  const out=el('div','');dl.append(q,out);
  const tradition=entryTradition(entry);
  const have=new Set(Array.from(a.items??[]).filter(i=>i.type==='spell'&&i.system?.location?.value===entryId).map(i=>sourceOf(i)).filter(Boolean));
  let timer=null,seq=0;
  const render=async()=>{
    const mine=++seq;out.replaceChildren(el('p','mp-muted',t('Loading…')));
    let pack,rows;
    try{pack=readablePacks().find(p=>p.collection==='pf2e.spells-srd');if(!pack)throw Error('Compendium unavailable.');rows=await packRows(pack);}
    catch(e){if(mine===seq)out.replaceChildren(el('p','mp-plan-blocked',t('Compendium unavailable.')));return;}
    if(mine!==seq)return;
    const list=listCandidates(rows,{tradition,groupId:group.id,query:q.value,have});
    if(!list.length){out.replaceChildren(el('p','mp-muted',t('No matching spell.')));return;}
    // Jede Zeile: Tippen klappt die Beschreibung auf, dort steht "Vorbereiten". Zauberbücher haben zusätzlich einen Buchknopf (nur ins Zauberbuch schreiben).
    out.replaceChildren(...list.map(r=>{
      const rank=Number(r.system?.level?.value);const label=`${r.name}${group.id==='cantrips'?'':` · ${t('Rank {rank}',{rank})}`}`;
      const fetchDoc=()=>getChoice(pack,r._id??r.id,['spell']);
      return spellPickRow(ctx,{label,fetchDoc,
        onPrepare:async()=>{
          if(book&&!await askConfirm({title:t('Unknown spell'),message:t('{name} is not in your spellbook. Tap the book icon next to the spell to add it. Prepare it anyway?',{name:r.name}),confirmLabel:t('Prepare anyway')}))return;
          dl.close();act(async()=>{const doc=await fetchDoc();return addListSpellAndPrepare(a,entryId,group.id,index,doc,slot?.spell?.id??null);});
        },
        onBook:book?()=>act(async()=>{await addListSpell(a,entryId,group.id,await fetchDoc());}):null,bookName:r.name});
    }));
  };
  q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(render,250);});
  render();
  return heading;
}
