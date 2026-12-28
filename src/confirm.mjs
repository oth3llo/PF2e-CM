// Bestätigungsfenster im Moduldesign. Ersetzt window.confirm in der Modulansicht (Blatt am Handy, zentriert am Tablet).
// Gibt ein Promise<boolean> zurück. Alle Texte kommen als bereits übersetzte Strings herein.
import {t} from './i18n.mjs';

function make(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}

/**
 * @param {{title:string,message?:string,lines?:string[],confirmLabel:string,cancelLabel?:string,danger?:boolean,host?:Element}} o
 */
export function askConfirm(o){
  const host=o.host??document.getElementById('pf2e-mobile-player')??document.body;
  return new Promise(resolve=>{
    const d=make('dialog','mp-picker mp-confirm');
    d.setAttribute('aria-label',o.title);d.setAttribute('role','alertdialog');
    if(o.danger)d.classList.add('is-danger');
    const h=make('h2','mp-confirm-title',o.title);h.tabIndex=-1;
    d.append(h);
    if(o.message)d.append(make('p','mp-confirm-text',o.message));
    if(o.lines?.length){const ul=make('ul','mp-confirm-lines');for(const l of o.lines)ul.append(make('li','',l));d.append(ul);}
    const row=make('div','mp-confirm-actions');
    let answer=false;
    const cancel=make('button','mp-confirm-cancel',o.cancelLabel??t('Cancel'));cancel.type='button';
    const ok=make('button','mp-primary mp-confirm-ok',o.confirmLabel);ok.type='button';
    cancel.addEventListener('click',()=>d.close());
    ok.addEventListener('click',()=>{answer=true;d.close();});
    row.append(cancel,ok);d.append(row);
    d.addEventListener('close',()=>{d.remove();resolve(answer);},{once:true});
    host.append(d);
    d.showModal();
    // Fokus auf Abbrechen: ein versehentliches Enter bestätigt nichts.
    cancel.focus({preventScroll:true});
  });
}
