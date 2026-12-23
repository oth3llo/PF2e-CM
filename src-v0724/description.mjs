import {readableRuleText} from './compendium.mjs';
// Create a new allowlisted DOM tree. No original HTML, attributes, scripts, URLs or event handlers are mounted.
const tags=new Set(['P','BR','HR','H1','H2','H3','H4','H5','H6','STRONG','B','EM','I','U','S','SUB','SUP','UL','OL','LI','DL','DT','DD','TABLE','CAPTION','THEAD','TBODY','TFOOT','TR','TH','TD','BLOCKQUOTE','PRE','CODE','DIV','SPAN']);
const discard='script,style,iframe,object,embed,template,noscript,svg,math,form,button,input,select,textarea,video,audio,canvas,link,meta,.secret,[hidden],[aria-hidden="true"],[data-visibility="gm"],[data-visibility="owner"]';
export function structuredDescription(raw,doc=globalThis.document){
 const template=doc.createElement('template');template.innerHTML=String(raw??'');const parsed=template.content;
 for(const n of parsed.querySelectorAll(discard))n.remove();
 const out=doc.createDocumentFragment();
 function copy(node,parent){
  if(node.nodeType===3){const text=readableRuleText(node.textContent.replace(/\s+/g,' '));if(text.trim()||parent.nodeType===1&&!['TABLE','THEAD','TBODY','TFOOT','TR','UL','OL','DL'].includes(parent.tagName))parent.append(doc.createTextNode(text));return;}
  if(node.nodeType!==1)return;
  if(!tags.has(node.tagName)){for(const child of node.childNodes)copy(child,parent);return;}
  const safe=doc.createElement(node.tagName.toLowerCase());
  if(['TD','TH'].includes(node.tagName))for(const attr of ['colspan','rowspan']){const v=Number(node.getAttribute(attr));if(Number.isInteger(v)&&v>1&&v<=20)safe.setAttribute(attr,String(v));}
  for(const child of node.childNodes)copy(child,safe);
  if(['P','DIV','SPAN','H1','H2','H3','H4','H5','H6'].includes(node.tagName)&&!safe.textContent.trim()&&!safe.querySelector('table,ul,ol,hr'))return;
  if(node.tagName==='TABLE'){const wrap=doc.createElement('div');wrap.className='mp-rule-table';if(safe.rows?.[0]?.cells?.length===2&&[...safe.rows[0].cells].every(c=>c.colSpan===1))wrap.classList.add('mp-rule-table-two');wrap.append(safe);parent.append(wrap);}else parent.append(safe);
 }
 for(const n of parsed.childNodes)copy(n,out);
 return out;
}
