// Gemeinsame Zeile für Zustände: Name, Wert mit −/+ (nur bei Zuständen mit Wert), Schalter ganz rechts.
// Schalter aus oder Wert 0 entfernt den Zustand. Die Schreibvorgänge kommen als Funktionen von außen (onStep, onRemove, onAdd).
import {t} from './i18n.mjs';

export function conditionRow(parent,{el,label,value=null,valued=false,max=Infinity,locked=false,off=false,onStep,onRemove,onAdd}){
  const r=el('div','mp-line mp-cond-row');
  const name=el('span','mp-cond-name',label);r.append(name);
  const steps=el('span','mp-cond-steps');
  if(valued){
    const mk=(d)=>{const b=el('button','mp-glyph-btn',d<0?'−':'+');b.type='button';
      b.setAttribute('aria-label',t(d<0?'Decrease {name}':'Increase {name}',{name:label}));
      b.disabled=off||locked||(d<0?!(value>0):value>=max);
      b.addEventListener('click',()=>onStep?.(d));return b;};
    steps.append(mk(-1),el('strong','mp-cond-value',String(value??0)),mk(1));
  }
  r.append(steps);
  const on=valued?value>0:true;
  const sw=el('button','mp-switch');sw.type='button';sw.setAttribute('role','switch');sw.setAttribute('aria-checked',String(on));
  sw.setAttribute('aria-label',label);sw.disabled=off||locked;sw.append(el('span','mp-switch-knob'));
  sw.addEventListener('click',()=>{if(on)onRemove?.();else onAdd?.();});
  r.append(sw);
  parent.append(r);
  return r;
}
