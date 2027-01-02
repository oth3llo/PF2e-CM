// Ansicht für Ausrüstung und Münzen. Alle Bausteine (el, button, act, ...) kommen aus main.mjs (ctx).
import {t,loc} from './i18n.mjs';
import {askConfirm} from './confirm.mjs';
import {unidentified,sourceName,RUNE_MAX,DENOMS,coinText,copperToCoins,sellValue,removeProblem,receiveCoins,spendCoins,discardItem,sellItem,buyItem,costFor,priceOf,createCustomItem,renameItem,editRunes,editMaterial,runeState,propertySlots,RUNE_FIELDS,GRADES,changeShieldHp,shieldState,isRaised,raiseShield,lowerShield,activationsOf,activateItem,undoLast,undoSize,undoLabel} from './equipment.mjs';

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
export function gearExtras(detail,i,a,{el,button,act,busy,itemName,dialog,into}){
  const qty=Number(i.quantity??i.system?.quantity??1);
  for(const x of unidentified(i)?[]:activationsOf(i)){
    const b=button(t('Activate'),()=>act(()=>activateItem(a,i.id,x.id)),'mp-primary');b.disabled=busy;detail.append(b);
  }
  if(runeState(i)&&!unidentified(i))return;
  sellDiscard(detail,i,a,{el,button,act,busy,itemName,dialog,into});
  if(!unidentified(i))detail.append(editBlock(i,a,{el,button,act,busy}));
}

/** Kleines Fenster zur Mengenwahl mit Preisanzeige (Verkaufen, Wegwerfen bei mehreren Stück). */
function amountDialog({dialog,el,button,title,confirmLabel,danger=false,qty,price,onConfirm}){
  const d=dialog(title);const body=el('div','mp-amount-body');
  const input=numberInput(el,t('Number of items'),1,1);input.max=String(qty);input.required=true;
  const note=el('p','mp-amount-price');
  const n=()=>input.valueAsNumber;
  const valid=()=>Number.isInteger(n())&&n()>=1&&n()<=qty;
  const ok=button(confirmLabel,()=>{if(!valid()){input.reportValidity();return;}const c=n();d.close();onConfirm(c);},danger?'mp-danger':'mp-primary');
  const refresh=()=>{ok.disabled=!valid();note.textContent=valid()&&price?price(n()):'';};
  input.addEventListener('input',refresh);refresh();
  body.append(field(el,`${t('Number of items')} (1–${qty})`,input),note,ok);d.append(body);
  input.focus({preventScroll:true});input.select?.();
}

/** Verkaufen und Wegwerfen; bei mehreren Stück öffnet sich ein Fenster mit Mengenfeld und Erlös. Die Knöpfe hängen in `into` (Mengenzeile). */
export function sellDiscard(detail,i,a,{el,button,act,busy,itemName,dialog,into=null}){
  const qty=Number(i.quantity??i.system?.quantity??1);
  const why=removeProblem(a,i);
  if(why){detail.append(el('small','mp-muted',t(why)));return;}
  const host=into??el('div','mp-hp-form mp-sell-row');
  const priceOf1=n=>unidentified(i)?0:sellValue(i,n);
  const sell=button(t('Sell'),async()=>{
    if(qty>1&&dialog){amountDialog({dialog,el,button,title:t('Sell'),confirmLabel:t('Sell'),qty,price:n=>{const v=priceOf1(n);return v>0?t('Sells for {price}',{price:coinText(copperToCoins(v))}):'';},onConfirm:n=>act(()=>sellItem(a,i.id,n))});return;}
    const c=copperToCoins(priceOf1(undefined));
    if(await askConfirm({title:t('Sell'),message:t('Sell {name} for {price}?',{name:itemName(i),price:coinText(c)}),confirmLabel:t('Sell')}))act(()=>sellItem(a,i.id,undefined));
  });
  sell.type='button';sell.disabled=busy||!(priceOf1(qty>1?1:undefined)>0);
  const drop=button(t('Discard'),async()=>{
    if(qty>1&&dialog){amountDialog({dialog,el,button,title:t('Discard'),confirmLabel:t('Discard'),danger:true,qty,onConfirm:n=>act(()=>discardItem(a,i.id,n))});return;}
    if(await askConfirm({title:t('Discard'),message:t('Discard {name}?',{name:itemName(i)}),confirmLabel:t('Discard'),danger:true}))act(()=>discardItem(a,i.id,undefined));
  },'mp-danger');drop.type='button';drop.disabled=busy;
  host.append(sell,drop);
  if(!into)detail.append(host);
  const v=priceOf1(qty>1?1:undefined);
  if(v>0)detail.append(el('small','mp-muted',t(qty>1?'Sells for {price} each':'Sells for {price}',{price:coinText(copperToCoins(v))})));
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
const bilingual=n=>{const parts=String(n??'').split('/');if(parts.length<2)return parts[0];const lang=String(globalThis.game?.i18n?.lang??'en');return lang.startsWith('de')?parts[0].trim():parts[parts.length-1].trim();};
const kebab=k=>k.replace(/([A-Z])/g,'-$1').toLowerCase();
const human=k=>kebab(k).split('-').map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(' ');
// Eigene deutsche Bezeichnungen für Runen, die das deutsche PF2e-Paket nicht übersetzt (keine amtlichen Begriffe).
const DE_RUNES={bane:'Bann',deflecting:'Ablenkend',demolishing:'Zerstörend',energyVulnerability:'Energieanfälligkeit',greaterEnergyVulnerability:'Energieanfälligkeit, Stark',impactful:'Wuchtig',greaterImpactful:'Wuchtig, Stark'};
// Eigenschaftsrunen für Rüstungen, deren Schlüssel PF2e 8.7.2 sicher kennt (in Kompendiumsrüstungen belegt oder Muster der Energieresistenz). Deutsche Namen teils eigene Übersetzung.
const ARMOR_KEYS=['antimagic','assisting','deathless','fortification','greaterFortification','glamered','invisibility','greaterInvisibility','raiment','ready','greaterReady','shadow','greaterShadow','slick','greaterSlick','acidResistant','coldResistant','electricityResistant','fireResistant','greaterAcidResistant','greaterColdResistant','greaterElectricityResistant','greaterFireResistant'];
const DE_ARMOR={antimagic:'Antimagisch',assisting:'Helfend',deathless:'Todlos',fortification:'Befestigend',greaterFortification:'Befestigend, Stark',glamered:'Verschleiert',invisibility:'Unsichtbarkeit',greaterInvisibility:'Unsichtbarkeit, Stark',raiment:'Unscheinbar',ready:'Rüstend',greaterReady:'Rüstend, Stark',shadow:'Schatten',greaterShadow:'Schatten, Stark',slick:'Schmierig',greaterSlick:'Schmierig, Stark'};
const GRADE_PREFIX=/^(greater|major|true|supreme)([A-Z].*)$/;
const RESIST=/^(greater)?(acid|cold|electricity|fire|sonic)Resistant$/i;
/** Aus dem Kompendium: Eigenschaftsrunen (PF2e 8.7.2 hat keine Liste) mit Namen und erlaubte Materialgüten je Material.
 *  Schlüssel sind nur solche, die PF2e selbst in Waffen/Rüstungen oder Übersetzungen führt, plus Grundformen der Runen-Gegenstände. */
async function ruleData(){
  if(ruleCache)return ruleCache;
  const out={weaponProps:[],armorProps:[],grades:{}};
  try{
    const pk=globalThis.game?.packs?.get('pf2e.equipment-srd');
    const idx=pk?await pk.getIndex({fields:['system.slug','system.usage','system.runes','system.material']}):[];
    const names=new Map(),keys={weapon:new Set(),armor:new Set()},grades={};
    for(const x of idx){
      const u=x.system?.usage?.value;
      if(u==='etched-onto-armor'||u==='etched-onto-a-weapon')names.set(x.system.slug,bilingual(x.name));
      if((x.type==='armor'||x.type==='weapon')&&Array.isArray(x.system?.runes?.property))for(const k of x.system.runes.property)keys[x.type].add(k);
      const m=x.system?.material;if(m?.type&&m?.grade&&['weapon','armor','shield'].includes(x.type))(grades[m.type]??=new Set()).add(m.grade);
    }
    const i18n=globalThis.game?.i18n?.translations?.PF2E?.WeaponPropertyRune??{};
    for(const k of Object.keys(i18n))keys.weapon.add(k);
    const itemName=k=>{const g=k.match(GRADE_PREFIX);const slug=g?`${kebab(g[2][0].toLowerCase()+g[2].slice(1))}-${g[1]}`:kebab(k);return names.get(slug)??names.get(kebab(k));};
    const dmg=t=>loc(globalThis.CONFIG?.PF2E?.damageTypes?.[t]??t);
    const de=String(globalThis.game?.i18n?.lang).startsWith('de');
    const weaponLabel=k=>(de&&DE_RUNES[k])||(i18n[k]?.Name?loc(i18n[k].Name):(itemName(k)??human(k)));
    const armorLabel=k=>{const r=k.match(RESIST);if(r){const base=de?'Energieresistent':'Energy-Resistant';return `${base} (${dmg(r[2].toLowerCase())})${r[1]?', '+(de?'Stark':'Greater'):''}`;}return (de&&DE_ARMOR[k])||itemName(k)||human(k);};
    for(const k of ARMOR_KEYS)keys.armor.add(k);
    const sort=(arr)=>arr.sort((a,b)=>a[1].localeCompare(b[1],globalThis.game?.i18n?.lang));
    out.weaponProps=sort([...keys.weapon].map(k=>[k,weaponLabel(k)]));
    out.armorProps=sort([...keys.armor].map(k=>[k,armorLabel(k)]));
    out.grades=Object.fromEntries(Object.entries(grades).map(([k,v])=>[k,GRADES.filter(g=>v.has(g))]));
  }catch(e){console.warn('pf2e-mobile-player','Rune data unavailable',e);}
  return ruleCache=out;
}

/** Kurzwerte für die zugeklappte Inventarzeile: Waffe Schaden, Rüstung RK/GE/Malus, Schild RK/Härte/TP. */
export function itemStats(i){
  if(!i||!['weapon','armor','shield'].includes(i.type)||unidentified(i))return '';
  const src=i._source?.system??i.system??{};const de=String(globalThis.game?.i18n?.lang??'en').startsWith('de');
  const CF=globalThis.CONFIG?.PF2E??{};const sg=n=>`${n<0?'−':'+'}${Math.abs(n)}`;const out=[];
  if(i.type==='weapon'){
    const d=src.damage??{};const base=Number(d.dice)||0;if(!base||!d.die)return '';
    const striking=Number(src.runes?.striking)||0;const total=base+(striking>=4?3:striking);
    const type=loc(CF.damageTypes?.[d.damageType]??d.damageType??'');
    out.push(`${t('Damage')} ${total}${de?String(d.die).replace(/^d/,'W'):d.die}${type?' '+type:''}`);
    const bonus=Number(src.bonusDamage?.value)||0;if(bonus)out.push(sg(bonus));
  }else if(i.type==='armor'){
    const ac=(Number(src.acBonus)||0)+(Number(src.runes?.potency)||0);
    out.push(`${t('Armor class short')} ${sg(ac)}`);
    if(src.dexCap!=null)out.push(`${t('Dex cap')} ${sg(Number(src.dexCap))}`);
    if(Number(src.checkPenalty))out.push(`${t('Check penalty')} ${sg(Number(src.checkPenalty))}`);
  }else{
    out.push(`${t('Armor class short')} ${sg(Number(src.acBonus)||2)}`);
    out.push(`${t('Hardness')} ${Number(src.hardness)||0}`);
    if(Number.isFinite(src.hp?.max))out.push(`${t('Hit points')} ${src.hp.value??src.hp.max}/${src.hp.max}`);
  }
  return out.join(' · ');
}

/** Schadenswürfel und weitere Werte, nur lesend. */
function detailRows(i){
  const src=i._source?.system??i.system??{};const rows=[];const de=String(globalThis.game?.i18n?.lang??'en').startsWith('de');
  const die=d=>de?String(d).replace(/^d/,'W'):String(d);
  const CF=globalThis.CONFIG?.PF2E??{};
  if(i.type==='weapon'){
    const d=src.damage??{};const striking=Number(src.runes?.striking)||0;
    const base=Number(d.dice)||0;const total=base+(striking>=4?3:striking);
    const type=loc(CF.damageTypes?.[d.damageType]??d.damageType??'');
    if(base&&d.die)rows.push([t('Damage'),`${base}${die(d.die)} ${type}`.trim()+(total!==base?` (${t('with runes')}: ${total}${die(d.die)})`:'')]);
    if(Number(src.bonusDamage?.value))rows.push([t('Bonus damage'),`+${src.bonusDamage.value}`]);
    if(Number(src.splashDamage?.value))rows.push([t('Splash damage'),String(src.splashDamage.value)]);
    if(Number(src.range))rows.push([t('Range (ft)'),String(src.range)]);
    const rl=src.reload?.value;if(rl)rows.push([t('Reload'),loc(CF.weaponReload?.[rl]??rl)]);
  }else if(i.type==='armor'){
    rows.push([t('AC bonus'),String(Number(src.acBonus)||0)]);
    if(src.dexCap!=null)rows.push([t('Dex cap'),String(src.dexCap)]);
    if(Number(src.checkPenalty))rows.push([t('Check penalty'),String(src.checkPenalty)]);
    if(Number(src.speedPenalty))rows.push([t('Speed penalty'),String(src.speedPenalty)]);
  }else if(i.type==='shield'){
    rows.push([t('Hardness'),String(Number(src.hardness)||0)]);
    if(Number.isFinite(src.hp?.max))rows.push([t('Max HP'),String(src.hp.max)]);
  }
  return rows;
}
/** Inhalt des Fensters: Name, Menge/Verkauf, Runen, Eigenschaftsrunen, Material, SL-Felder. */
export function itemEditor(body,i,a,{el,button,act,busy,itemName,quantityForm,dialog}){
  const state=runeState(i);
  const sec=(title)=>{const w=el('section','mp-edit-section');w.append(el('h3','',title));body.append(w);return w;};
  // Name
  {const w=sec(t('Name'));const f=el('form','mp-hp-form');f.addEventListener('submit',e=>e.preventDefault());
   const name=el('input');name.type='text';name.maxLength=80;name.required=true;name.value=sourceName(i);name.setAttribute('aria-label',t('Name'));
   f.append(name,button(t('Rename'),()=>{if(f.reportValidity())act(()=>renameItem(a,i.id,name.value));}));w.append(f);}
  // Menge, Verkaufen, Wegwerfen
  {const w=sec(t('Quantity'));const q=quantityForm?.(i);if(q)w.append(q);sellDiscard(w,i,a,{el,button,act,busy,itemName,dialog,into:q});}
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
   const propBox=el('div','mp-prop-box');let table=[];const picks=[...state.property];const propSels=[];
   if(i.type!=='shield')form.append(propBox);
   const slotsNow=()=>propertySlots({...state,values:{...state.values,potency:Number(fields.potency.value)}},{abp:abpOn(a)});
   const drawProps=()=>{
     for(const s2 of propSels)if(s2.isConnected)picks[propSels.indexOf(s2)]=s2.value;
     propSels.length=0;propBox.replaceChildren();
     if(!table.length){propBox.append(el('small','mp-muted',t('Loading…')));return;}
     const n=Math.max(slotsNow(),state.property.length);
     propBox.append(el('small','mp-muted',t('Property runes ({count} slots)',{count:slotsNow()})));
     for(let k=0;k<n;k++){
       const sel=el('select');sel.setAttribute('aria-label',`${t('Property rune')} ${k+1}`);
       const none=el('option','',t('No property rune'));none.value='';sel.append(none);
       const known=new Set(table.map(x=>x[0]));
       for(const [key,label] of [...table,...(picks[k]&&!known.has(picks[k])?[[picks[k],human(picks[k])]]:[])]){const o=el('option','',label);o.value=key;o.selected=key===picks[k];sel.append(o);}
       propSels.push(sel);propBox.append(sel);
     }
   };
   const save=button(t('Save runes'),()=>{
     for(const s2 of propSels)picks[propSels.indexOf(s2)]=s2.value;
     const property=[...new Set(propSels.map(x=>x.value).filter(Boolean))];
     const input={...Object.fromEntries(Object.entries(fields).map(([k,x])=>[k,Number(x.value)]))};
     if(i.type!=='shield'&&table.length)input.property=property;
     act(()=>editRunes(a,i.id,input,{propertyKeys:i.type!=='shield'&&table.length?[...table.map(x=>x[0]),...state.property]:null,abp:abpOn(a)}));
   },'mp-primary');
   form.append(save);
   fields.potency?.addEventListener('change',()=>{if(table.length)drawProps();});
   if(i.type!=='shield'){drawProps();ruleData().then(d=>{table=i.type==='weapon'?d.weaponProps:d.armorProps;if(propBox.isConnected)drawProps();});}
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
  // Werte nur zum Lesen (Schaden, Rüstungs- und Schildwerte); geändert werden sie am Tisch nicht.
  {const rows=detailRows(i);if(rows.length){const w=sec(t('Details'));for(const [k,v] of rows){const r=el('div','mp-line');r.append(el('span','',k),el('strong','',v));w.append(r);}}}
}
