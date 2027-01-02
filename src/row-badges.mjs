// Gemeinsame Zeilenbausteine: Aktionssymbol links, Stufe/Grad als Zahl rechts (Farbe = Seltenheit).
// Die Symbole kommen aus der Schrift des PF2e-Systems (Pathfinder2eActions); ohne diese Schrift gibt es eigene SVG-Formen in Textfarbe.
import {t} from './i18n.mjs';
import {rarityMarker} from './rarity.mjs';

/** Aktionskosten aus Gegenstand oder Indexzeile: {kind:'n',n,range?} | 'free' | 'reaction' | 'time' | null. */
export function costOf(item){
  const s=item?.system??{};
  if(item?.type==='spell'){
    const v=String(s.time?.value??'').trim().toLowerCase();
    if(!v)return null;
    if(/^[123]$/.test(v))return {kind:'n',n:Number(v)};
    if(/^(reaction|reaktion)$/.test(v))return {kind:'reaction'};
    if(/^(free|frei|kostenlos|freie aktion)$/.test(v))return {kind:'free'};
    const m=v.match(/^([123])\s*(?:to|or|-|–)\s*([123])$/);
    if(m)return {kind:'n',n:Number(m[1]),range:`${m[1]}–${m[2]}`};
    return {kind:'time',text:v.replace(/\s*minutes?/,' min').replace(/\s*hours?/,' h').replace(/\s*rounds?/,' rd')};
  }
  const type=s.actionType?.value;
  if(type==='reaction')return {kind:'reaction'};
  if(type==='free')return {kind:'free'};
  if(type==='action'){const n=Number(s.actions?.value);return {kind:'n',n:n>=1&&n<=3?n:1};}
  return null;
}
export function costLabel(c){
  if(!c)return '';
  if(c.kind==='reaction')return t('Reaction');
  if(c.kind==='free')return t('Free action');
  if(c.kind==='time')return c.text;
  if(c.range)return t('{count} actions',{count:c.range});
  return c.n===1?t('1 action'):t('{count} actions',{count:c.n});
}
const NS='http://www.w3.org/2000/svg';
function pf2eFontReady(){try{return !!globalThis.document?.fonts?.check?.('12px Pathfinder2eActions','1');}catch{return false;}}
function svg(tag,attrs){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
/** Aktionssymbol als span (leer, wenn es keine Kosten gibt). */
export function actionGlyph(el,item){
  const c=costOf(item);if(!c)return null;
  const box=el('span','mp-act');box.dataset.cost=c.kind==='n'?String(c.n):c.kind;box.setAttribute('role','img');box.setAttribute('aria-label',costLabel(c));
  if(c.kind==='time'){box.classList.add('mp-act-text');box.textContent=c.text;return box;}
  const n=c.kind==='n'?c.n:1;
  // Bevorzugt die Schrift des PF2e-Systems (Pathfinder2eActions: 1/2/3 Aktionen, F frei, R Reaktion, 1/3 Bereich).
  if(pf2eFontReady()){
    const ch=c.kind==='reaction'?'R':c.kind==='free'?'F':c.range?c.range.replace('–','/'):String(n);
    const g=el('span','mp-act-glyph',ch);g.setAttribute('aria-hidden','true');box.append(g);box.classList.add('mp-act-font');return box;
  }
  const s=svg('svg',{viewBox:`0 0 ${n*11+1} 12`,width:String(n*11+1),height:'12','aria-hidden':'true',focusable:'false'});
  if(c.kind==='reaction'){
    s.append(svg('path',{d:'M9 3.2A4.6 4.6 0 1 0 10 7',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round'}),svg('path',{d:'M6.6 1.2 10.4 3.4 7.4 6.4Z',fill:'currentColor'}));
  }else{
    for(let i=0;i<n;i++){
      const x=i*11+0.5;
      s.append(svg('path',{d:`M${x+5.5} 0.8 L${x+10.2} 6 L${x+5.5} 11.2 L${x+0.8} 6Z`,fill:c.kind==='free'?'none':'currentColor',stroke:'currentColor','stroke-width':c.kind==='free'?'1.6':'0.6','stroke-linejoin':'round'}));
    }
  }
  box.append(s);
  if(c.range){const r=el('small','',c.range);r.setAttribute('aria-hidden','true');box.append(r);}
  return box;
}
/** Stufe/Grad als Zahl, Kasten nach Seltenheit gefärbt (nur Farbe; gewöhnlich = neutral). */
export function levelBadge(el,item,{rank=null}={}){
  const lv=rank??item?.system?.level?.value;
  if(!Number.isFinite(Number(lv))||lv===null||lv==='')return null;
  const b=el('span','mp-feat-level',String(Number(lv)));
  const mark=rarityMarker(item);
  const word=item?.type==='spell'?t('Rank {rank}',{rank:Number(lv)}):`${t('Level')} ${Number(lv)}`;
  if(mark){b.dataset.rarity=mark.rarity;}
  b.setAttribute('aria-label',mark?`${word} · ${t(mark.rarity)}`:word);
  return b;
}
