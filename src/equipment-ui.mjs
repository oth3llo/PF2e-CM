// Ansicht für Ausrüstung und Münzen. Alle Bausteine (el, button, act, ...) kommen aus main.mjs (ctx).
import {t,loc} from './i18n.mjs';
import {askConfirm} from './confirm.mjs';
import {unidentified,sourceName,RUNE_MAX,DENOMS,coinText,copperToCoins,sellValue,removeProblem,receiveCoins,spendCoins,discardItem,sellItem,buyItem,costFor,priceOf,createCustomItem,renameItem,editRunes,editMaterial,editFields,GM_FIELDS,runeState,propertySlots,RUNE_FIELDS,GRADES,changeShieldHp,shieldState,isRaised,raiseShield,lowerShield,activationsOf,activateItem,undoLast,undoSize,undoLabel} from './equipment.mjs';

const tableOf=v=>Object.entries(v&&typeof v==='object'?v:{}).map(([k,x])=>[k,loc(typeof x==='string'?x:x?.label??x?.name??k)]).sort((a,b)=>a[1].localeCompare(b[1]));
const propertyTable=type=>tableOf(globalThis.CONFIG?.PF2E?.runes?.[type==='armor'?'armor':'weapon']?.property);
const materialTable=()=>tableOf(globalThis.CONFIG?.PF2E?.preciousMaterials);
const abpOn=a=>!!globalThis.game?.pf2e?.variantRules?.AutomaticBonusProgression?.isEnabled?.(a);
const RUNE_LABEL={potency:'Potency rune',striking:'Striking rune',resilient:'Resilient rune',reinforcing:'Reinforcing rune'};
const GRADE_LABEL={low:'Low grade',standard:'Standard grade',high:'High grade'};

function numberInput(el,label,value,min=0){const i=el('input');i.type='number';i.inputMode='numeric';i.min=String(min);i.step='1';if(value!==undefined)i.value=String(value);i.setAttribute('aria-label',label);i.placeholder=label;return i;}

/** Eingabefeld mit dauerhaft sichtbarer Beschriftung (Platzhalter verschwinden nach der Eingabe). */
function field(el,label,input,full=false){const w=el('label','mp-field'+(full?' mp-field-full':''));w.append(el('small','mp-muted',label),input);return w;}

/** Münzen ändern und Rückgängig. Wird unter der Münzanzeige eingehängt. */
export function coinControls(parent,a,{el,button,act}){
  const wrap=el('details','mp-defense-options');wrap.append(el('summary','',t('Change coins')));
  const form=el('form','mp-hp-form mp-coin-form');form.addEventListener('submit',e=>e.preventDefault());
  const inputs=Object.fromEntries(DENOMS.map(d=>[d,numberInput(el,d.toUpperCase(),undefined)]));
  const read=()=>Object.fromEntries(DENOMS.map(d=>[d,inputs[d].value]));
  form.append(...DENOMS.map(d=>field(el,d.toUpperCase(),inputs[d])),button(t('Receive'),()=>{if(form.reportValidity())act(()=>receiveCoins(a,read()));},'mp-primary'),button(t('Spend'),()=>{if(form.reportValidity())act(()=>spendCoins(a,read()));}));
  wrap.append(form);parent.append(wrap);
  undoButton(parent,a,{button,act});
}
export function undoButton(parent,a,{button,act}){
  if(!undoSize(a))return;
  const b=button(t('Undo: {label}',{label:t(undoLabel(a))}),()=>act(()=>undoLast(a)),'mp-undo');parent.append(b);
}

/** Formular für einen eigenen Gegenstand. */
export function customItemForm(parent,a,{el,button,act}){
  const wrap=el('details','mp-defense-options');wrap.append(el('summary','',t('Create custom item')));
  const form=el('form','mp-hp-form mp-custom-item');
  const name=el('input');name.type='text';name.maxLength=80;name.required=true;name.placeholder=t('Name');name.setAttribute('aria-label',t('Name'));
  const price=Object.fromEntries(['gp','sp','cp'].map(d=>[d,numberInput(el,d.toUpperCase(),undefined)]));
  const qty=numberInput(el,t('Quantity'),1,1);
  const bulk=el('input');bulk.type='text';bulk.inputMode='text';bulk.placeholder=t('Bulk (L, 0, 1, 2 …)');bulk.setAttribute('aria-label',t('Bulk'));
  const text=el('textarea');text.rows=2;text.maxLength=2000;text.placeholder=t('Description');text.setAttribute('aria-label',t('Description'));
  const submit=button(t('Create'),()=>{if(!form.reportValidity())return;act(()=>createCustomItem(a,{name:name.value,price:Object.fromEntries(Object.entries(price).map(([k,v])=>[k,v.value])),bulk:bulk.value.trim().toUpperCase(),quantity:qty.valueAsNumber||1,description:text.value}));},'mp-primary');
  form.addEventListener('submit',e=>e.preventDefault());
  form.append(field(el,t('Name'),name,true),...Object.entries(price).map(([k,v])=>field(el,`${t('Price')} ${k.toUpperCase()}`,v)),field(el,t('Quantity'),qty),field(el,t('Bulk'),bulk),field(el,t('Description'),text,true),submit);wrap.append(form);parent.append(wrap);
}

/** Kaufen-Knopf für eine Zeile im Compendium. getDoc liefert das Dokument. */
export function buyButton(a,getDoc,{button,act,itemLabel,onDone}){
  return button(t('Buy'),async()=>{
    let doc;try{doc=await getDoc();}catch(e){return act(()=>{throw e;});}
    let per,cost;try{per=priceOf(doc).per;cost=costFor(doc,per);}catch(e){return act(()=>{throw e;});}
    const label=itemLabel(doc);
    if(!await askConfirm({title:t('Buy'),message:t('Buy {count} × {name} for {price}?',{count:per,name:label,price:cost?coinText(copperToCoins(cost)):t('free')}),confirmLabel:t('Buy')}))return;
    const ok=await act(()=>buyItem(a,doc,per));
    if(ok===true)onDone?.({count:per,cost,label});
  });
}

/** Zusätzliche Knöpfe im geöffneten Gegenstand (Gear-Tab). */
export function gearExtras(detail,i,a,{el,button,act,busy,itemName}){
  const qty=Number(i.quantity??i.system?.quantity??1);
  for(const x of unidentified(i)?[]:activationsOf(i)){
    const b=button(t('Activate'),()=>act(()=>activateItem(a,i.id,x.id)),'mp-primary');b.disabled=busy;detail.append(b);
  }
  if(runeState(i)&&!unidentified(i))return;
  sellDiscard(detail,i,a,{el,button,act,busy,itemName});
  if(!unidentified(i))detail.append(editBlock(i,a,{el,button,act,busy}));
}

/** Menge, Verkaufen, Wegwerfen. */
export function sellDiscard(detail,i,a,{el,button,act,busy,itemName}){
  const qty=Number(i.quantity??i.system?.quantity??1);
  const why=removeProblem(a,i);
  if(!why){
    const row=el('form','mp-hp-form');row.addEventListener('submit',e=>e.preventDefault());
    const amount=qty>1?numberInput(el,t('Amount'),1,1):null;if(amount){amount.max=String(qty);amount.required=true;row.append(field(el,`${t('Amount')} (1–${qty})`,amount));}
    const n=()=>amount?amount.valueAsNumber:undefined;
    const valueNow=()=>unidentified(i)?0:sellValue(i,n());const value=valueNow();const priceNote=el('small','mp-muted');
    const sell=button(t('Sell'),async()=>{if(amount&&!row.reportValidity())return;const c=copperToCoins(sellValue(i,n()));if(await askConfirm({title:t('Sell'),message:amount?t('Sell {count}× {name} for {price}?',{count:n(),name:itemName(i),price:coinText(c)}):t('Sell {name} for {price}?',{name:itemName(i),price:coinText(c)}),confirmLabel:t('Sell')}))act(()=>sellItem(a,i.id,n()));});
    const refresh=()=>{const v=Number.isFinite(n())||!amount?valueNow():0;sell.disabled=busy||!(v>0);priceNote.textContent=v>0?t('Sells for {price}',{price:coinText(copperToCoins(v))}):'';};refresh();if(amount)amount.addEventListener('input',refresh);
    const drop=button(t('Discard'),async()=>{if(amount&&!row.reportValidity())return;if(await askConfirm({title:t('Discard'),message:amount?t('Discard {count}× {name}?',{count:n(),name:itemName(i)}):t('Discard {name}?',{name:itemName(i)}),confirmLabel:t('Discard'),danger:true}))act(()=>discardItem(a,i.id,n()));},'mp-danger');drop.disabled=busy;
    row.append(sell,drop);detail.append(row,priceNote);
  }else detail.append(el('small','mp-muted',t(why)));
}


function editBlock(i,a,{el,button,act,busy}){
  const wrap=el('details','mp-defense-options');wrap.append(el('summary','',t('Edit item')));
  const nameForm=el('form','mp-hp-form');nameForm.addEventListener('submit',e=>e.preventDefault());
  const name=el('input');name.type='text';name.maxLength=80;name.required=true;name.value=sourceName(i);name.setAttribute('aria-label',t('Name'));
  nameForm.append(name,button(t('Rename'),()=>{if(nameForm.reportValidity())act(()=>renameItem(a,i.id,name.value));}));wrap.append(nameForm);
  const state=runeState(i);
  if(!state)return wrap;
  if(state.specific){wrap.append(el('small','mp-muted',t('This is a specific magic item. Its runes are fixed.')));return wrap;}
  const form=el('form','mp-gear-runes');form.addEventListener('submit',e=>e.preventDefault());
  const fields={};
  for(const f of RUNE_FIELDS[i.type]){
    const sel=el('select');sel.setAttribute('aria-label',t(RUNE_LABEL[f]));const max=RUNE_MAX[f];
    for(let n=0;n<=max;n++){const o=el('option','',n?`${t(RUNE_LABEL[f])} ${n}`:t('No {rune}',{rune:t(RUNE_LABEL[f])}));o.value=String(n);o.selected=n===state.values[f];sel.append(o);}
    fields[f]=sel;form.append(sel);
  }
  let props=[];
  if(i.type!=='shield'){
    const table=propertyTable(i.type);
    if(table.length){
      const slots=propertySlots({...state,values:{...state.values,potency:Number(fields.potency.value)}},{abp:abpOn(a)});
      const box=el('fieldset','mp-rune-list');box.append(el('legend','',t('Property runes ({count} slots)',{count:slots})));
      for(const [k,label] of table){const l=el('label','mp-rune-choice');const c=el('input');c.type='checkbox';c.value=k;c.checked=state.property.includes(k);l.append(c,el('span','',label));box.append(l);props.push(c);}
      form.append(box);
    }
  }
  form.append(button(t('Save runes'),()=>act(()=>editRunes(a,i.id,{...Object.fromEntries(Object.entries(fields).map(([k,s])=>[k,Number(s.value)])),...(props.length?{property:props.filter(c=>c.checked).map(c=>c.value)}:{})},{propertyKeys:props.length?props.map(c=>c.value):null,abp:abpOn(a)})),'mp-primary'));
  wrap.append(form);
  const mats=materialTable();
  if(mats.length){
    const mf=el('form','mp-hp-form');mf.addEventListener('submit',e=>e.preventDefault());
    const type=el('select');type.setAttribute('aria-label',t('Material'));const none=el('option','',t('No special material'));none.value='';type.append(none);
    for(const [k,label] of mats){const o=el('option','',label);o.value=k;o.selected=k===state.material.type;type.append(o);}
    const grade=el('select');grade.setAttribute('aria-label',t('Grade'));for(const g of GRADES){const o=el('option','',t(GRADE_LABEL[g]));o.value=g;o.selected=g===(state.material.grade??'standard');grade.append(o);}
    mf.append(type,grade,button(t('Save material'),()=>act(()=>editMaterial(a,i.id,{type:type.value,grade:grade.value},{types:mats.map(m=>m[0])})),'mp-primary'));wrap.append(mf);
  }
  return wrap;
}

/** Schild heben und Schild-TP in der Zeile des Schildes (Verteidigung). */
export function shieldControls(row,i,a,{el,button,act,busy}){
  const held=a.heldShield?.id===i.id||shieldState(a)?.itemId===i.id;
  const s=shieldState(a);
  if(held&&s){
    const on=isRaised(a);const b=button(t(on?'Lower shield':'Raise a Shield'),()=>act(()=>on?lowerShield(a):raiseShield(a)),on?'':'mp-primary');
    b.setAttribute('aria-pressed',String(on));b.disabled=busy||(!on&&(s.broken||s.destroyed));row.append(b);
  }
  if(Number.isFinite(i.system?.hp?.max)&&i.system.hp.max>0&&i.isIdentified!==false){
    const form=el('form','mp-hp-form mp-combat-amount');form.addEventListener('submit',e=>e.preventDefault());
    const amount=numberInput(el,t('Amount'),undefined,1);amount.required=true;
    const go=sign=>()=>{if(form.reportValidity())act(()=>changeShieldHp(a,i.id,sign*amount.valueAsNumber));};
    const dmg=button(t('Shield damage'),go(-1),'mp-danger'),rep=button(t('Repair'),go(1),'mp-primary');dmg.disabled=!!busy;rep.disabled=!!busy;form.append(amount,dmg,rep);row.append(form);
  }
  undoButton(row,a,{button,act});
}

// ------------------------------------------------------------------ Bearbeiten-Fenster (Waffen, Rüstungen, Schilde)

/** Hat der Gegenstand ein Bearbeiten-Fenster (Runen möglich, gültig identifiziert)? */
export const editable=i=>!!runeState(i)&&!unidentified(i);

let ruleCache=null;
const bilingual=n=>{const parts=String(loc(n)??'').split('/');if(parts.length<2)return parts[0];const lang=String(globalThis.game?.i18n?.lang??'en');return lang.startsWith('de')?parts[0].trim():parts[parts.length-1].trim();};
const kebab=k=>k.replace(/([A-Z])/g,'-$1').toLowerCase();
/** Aus dem Kompendium: Eigenschaftsrunen der Rüstung (PF2e 8.7.2 hat keine Liste) und erlaubte Materialgüten je Material. */
async function ruleData(){
  if(ruleCache)return ruleCache;
  const out={armorProps:[],grades:{}};
  try{
    const pk=globalThis.game?.packs?.get('pf2e.equipment-srd');
    const idx=pk?await pk.getIndex({fields:['system.slug','system.usage','system.runes','system.material']}):[];
    const names=new Map(),keys=new Set(),grades={};
    for(const x of idx){
      if(x.system?.usage?.value==='etched-onto-armor')names.set(x.system.slug,bilingual(x.name));
      if(x.type==='armor'&&Array.isArray(x.system?.runes?.property))for(const k of x.system.runes.property)keys.add(k);
      const m=x.system?.material;if(m?.type&&m?.grade&&['weapon','armor','shield'].includes(x.type))(grades[m.type]??=new Set()).add(m.grade);
    }
    const label=k=>{const g=k.match(/^(greater|major|true|supreme)(.+)$/);const base=g?kebab(g[2][0].toLowerCase()+g[2].slice(1)):kebab(k);const slug=g?`${base}-${g[1]}`:base;const nm=names.get(g?slug:base)??names.get(slug);return nm??kebab(k).split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');};
    out.armorProps=[...keys].map(k=>[k,label(k)]).sort((a,b)=>a[1].localeCompare(b[1]));
    out.grades=Object.fromEntries(Object.entries(grades).map(([k,v])=>[k,GRADES.filter(g=>v.has(g))]));
  }catch(e){console.warn('pf2e-mobile-player','Rune data unavailable',e);}
  return ruleCache=out;
}
const weaponProps=()=>{const w=globalThis.game?.i18n?.translations?.PF2E?.WeaponPropertyRune??{};return Object.entries(w).map(([k,v])=>[k,v?.Name??k]).sort((a,b)=>a[1].localeCompare(b[1]));};

/** Inhalt des Fensters: Name, Menge/Verkauf, Runen, Eigenschaftsrunen, Material, SL-Felder. */
export function itemEditor(body,i,a,{el,button,act,busy,itemName,quantityForm}){
  const state=runeState(i);
  const sec=(title)=>{const w=el('section','mp-edit-section');w.append(el('h3','',title));body.append(w);return w;};
  // Name
  {const w=sec(t('Name'));const f=el('form','mp-hp-form');f.addEventListener('submit',e=>e.preventDefault());
   const name=el('input');name.type='text';name.maxLength=80;name.required=true;name.value=sourceName(i);name.setAttribute('aria-label',t('Name'));
   f.append(name,button(t('Rename'),()=>{if(f.reportValidity())act(()=>renameItem(a,i.id,name.value));}));w.append(f);}
  // Menge, Verkaufen, Wegwerfen
  {const w=sec(t('Quantity'));const q=quantityForm?.(i);if(q)w.append(q);sellDiscard(w,i,a,{el,button,act,busy,itemName});}
  if(state.specific){body.append(el('small','mp-muted',t('This is a specific magic item. Its runes are fixed.')));}
  else{
   // Runen
   const w=sec(t('Runes'));const form=el('form','mp-gear-runes');form.addEventListener('submit',e=>e.preventDefault());w.append(form);
   const fields={};
   for(const f of RUNE_FIELDS[i.type]){
     const sel=el('select');sel.setAttribute('aria-label',t(RUNE_LABEL[f]));const max=RUNE_MAX[f];
     for(let n=0;n<=max;n++){const o=el('option','',n?`${t(RUNE_LABEL[f])} ${n}`:t('No {rune}',{rune:t(RUNE_LABEL[f])}));o.value=String(n);o.selected=n===state.values[f];sel.append(o);}
     fields[f]=sel;form.append(sel);
   }
   const props=[];const propBox=el('div','mp-prop-box');
   if(i.type!=='shield')form.append(propBox);
   const save=button(t('Save runes'),()=>act(()=>editRunes(a,i.id,{...Object.fromEntries(Object.entries(fields).map(([k,s])=>[k,Number(s.value)])),...(props.length?{property:props.filter(c=>c.checked).map(c=>c.value)}:{})},{propertyKeys:props.length?props.map(c=>c.value):null,abp:abpOn(a)})),'mp-primary');
   form.append(save);
   const fillProps=(table)=>{
     if(!table.length)return;
     const slotsNow=()=>propertySlots({...state,values:{...state.values,potency:Number(fields.potency.value)}},{abp:abpOn(a)});
     const box=el('fieldset','mp-rune-list');const legend=el('legend','',t('Property runes ({count} slots)',{count:slotsNow()}));box.append(legend);
     for(const [k,label] of table){const l=el('label','mp-rune-choice');const c=el('input');c.type='checkbox';c.value=k;c.checked=state.property.includes(k);l.append(c,el('span','',label));box.append(l);props.push(c);}
     const limit=()=>{const n=slotsNow(),used=props.filter(c=>c.checked).length;legend.textContent=t('Property runes ({count} slots)',{count:n});for(const c of props)c.disabled=!c.checked&&used>=n;};
     fields.potency.addEventListener('change',limit);for(const c of props)c.addEventListener('change',limit);limit();
     propBox.append(box);
   };
   if(i.type==='weapon')fillProps(weaponProps());
   else if(i.type==='armor')ruleData().then(d=>fillProps(d.armorProps));
   // Material
   const mats=materialTable();
   if(mats.length){
     const m=sec(t('Material'));const mf=el('form','mp-hp-form');mf.addEventListener('submit',e=>e.preventDefault());m.append(mf);
     const type=el('select');type.setAttribute('aria-label',t('Material'));const none=el('option','',t('No special material'));none.value='';type.append(none);
     for(const [k,label] of mats){const o=el('option','',label);o.value=k;o.selected=k===state.material.type;type.append(o);}
     const grade=el('select');grade.setAttribute('aria-label',t('Grade'));
     let gradeMap={};
     const fillGrades=()=>{const allowed=gradeMap[type.value];const keep=grade.value||state.material.grade||'standard';grade.replaceChildren();for(const g of GRADES){if(allowed?.length&&!allowed.includes(g))continue;const o=el('option','',t(GRADE_LABEL[g]));o.value=g;o.selected=g===keep;grade.append(o);}if([...grade.options].some(o=>o.value===keep))grade.value=keep;else if(grade.options.length)grade.selectedIndex=0;};
     fillGrades();type.addEventListener('change',fillGrades);
     ruleData().then(d=>{gradeMap=d.grades;fillGrades();});
     mf.append(type,grade,button(t('Save material'),()=>act(()=>editMaterial(a,i.id,{type:type.value,grade:grade.value},{types:mats.map(x=>x[0]),grades:gradeMap})),'mp-primary'));
   }
  }
  // SL-Felder
  if(globalThis.game?.user?.isGM&&GM_FIELDS[i.type]){
   const w=sec(t('Values (GM only)'));const f=el('form','mp-gm-fields');f.addEventListener('submit',e=>e.preventDefault());w.append(f);
   const src=i._source?.system??i.system??{};const CF=globalThis.CONFIG?.PF2E??{};
   const val=(path)=>path.replace(/^system\./,'').split('.').reduce((o,k)=>o?.[k],src);
   const enums={damageType:Object.keys(CF.damageTypes??{}),reload:Object.keys(CF.weaponReload??{})};
   const inputs={};
   for(const d of GM_FIELDS[i.type]){
     let inp;const cur=val(d.path);
     if(d.kind==='int'){inp=numberInput(el,t(GM_LABEL[d.key]),cur??'',d.min);inp.min=String(d.min);inp.max=String(d.max);if(d.min<0)inp.inputMode='text';}
     else{inp=el('select');const vals=d.values??enums[d.key];if(d.nullable){const o=el('option','','—');o.value='';inp.append(o);}
       for(const v of vals){const o=el('option','',d.key==='damageType'?loc(CF.damageTypes?.[v]??v):d.key==='reload'?loc(CF.weaponReload?.[v]??v):v);o.value=v;o.selected=v===cur;inp.append(o);}}
     inputs[d.key]=inp;f.append(field(el,t(GM_LABEL[d.key]),inp));
   }
   f.append(button(t('Save values'),()=>{if(!f.reportValidity())return;act(()=>editFields(a,i.id,Object.fromEntries(Object.entries(inputs).map(([k,x])=>[k,x.value])),{enums}));},'mp-primary'));
  }
}
const GM_LABEL={damageDice:'Damage dice',damageDie:'Damage die',damageType:'Damage type',bonusDamage:'Bonus damage',splashDamage:'Splash damage',range:'Range (ft)',reload:'Reload',acBonus:'AC bonus',dexCap:'Dex cap',checkPenalty:'Check penalty',speedPenalty:'Speed penalty',hardness:'Hardness',hpMax:'Max HP'};
