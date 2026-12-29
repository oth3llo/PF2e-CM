// Offene Zauberwahlen je Stufe, als Daten (Paket Zauber, Z-A). Kein Foundry-Aufruf.
// Regeln wie im Leveler-Port (MIT): Repertoire = neue Plätze je Rang minus Zauber, die die Unterklasse gewährt;
// Zauberbuch = 2 Zauber je Stufe plus 2 Zaubertricks je Cantrip Expansion; Signaturzauber je neuem Rang.
// Neu gegenüber Leveler: die Zählung ist je Rang aufgeschlüsselt (Gruppen), nicht nur eine Gesamtzahl.
import {CLASS_SPELLCASTING,SUBCLASS_GRANTED} from './spell-tables.mjs';
import {FOCUS_CHOICES} from './focus-choices.mjs';

export const SPELLBOOK_CLASSES=['wizard','witch','magus','necromancer','technomancer'];
export const CANTRIP_EXPANSION='cantrip-expansion';

// Magus und Beschwörer haben in der Neuauflage (Remaster) je Rang zwei Plätze, davor "gebundene" Plätze (Tabelle in spell-tables).
// Schlachtglaube des Klerikers (Battle Creed) bindet den Kleriker ebenfalls. Beides kommt vom Aufrufer als Option.
const BOUNDED={1:{0:5,1:1},2:{0:5,1:2},3:{0:5,1:2,2:1},4:{0:5,1:2,2:2}};
for(let n=5;n<=20;n++){const high=Math.min(9,Math.floor((n+1)/2)),low=high-1;BOUNDED[n]={0:5,[low]:2,[high]:2};}
BOUNDED[19]={0:5,8:2,9:2};BOUNDED[20]={0:5,8:2,9:2};
const REMASTER={};
for(let n=1;n<=20;n++){const row={0:5};for(let r=1;r<=Math.min(9,Math.ceil(n/2));r++)row[r]=n>=r*2?2:1;REMASTER[n]=row;}

export function classSpellcasting(slug,{remaster=false,battleCreed=false}={}){
 const base=CLASS_SPELLCASTING[slug];if(!base)return null;
 if(slug==='cleric'&&battleCreed)return {...base,bounded:true,slots:BOUNDED};
 if((slug==='magus'||slug==='summoner')&&remaster)return {...base,bounded:false,slots:REMASTER};
 return base;
}
export const spellKind=def=>!def?null:SPELLBOOK_CLASSES.includes(def.slug??'')?'spellbook':def.type==='spontaneous'?'repertoire':'prepared';
// Die Klassenzeile trägt ihren Slug nicht selbst; Aufrufer geben ihn mit.
export function maxRank(def,level){const row=def?.slots?.[level];if(!row)return 0;return Math.max(0,...Object.keys(row).map(Number).filter(r=>r>0));}
export const hasSpellbook=slug=>SPELLBOOK_CLASSES.includes(slug);

// Ränge (0 = Zaubertrick), die die Unterklasse selbst gewährt. `choice` ist der Wert der Auswahl (z. B. 'air').
export function grantedRanks(subclassSlug,choice=null){
 const e=SUBCLASS_GRANTED[subclassSlug];if(!e)return [];
 if(e.by){const key=typeof choice==='string'?choice.toLowerCase():null;if(key&&e.by[key])return e.by[key];if(e.ranks)return e.ranks;return [];}
 return e.ranks??[];
}

export function signatureRanks(slug,def,level){
 if(!def||def.type!=='spontaneous'||!def.signature||def.signature.key==='unlimited-signature-spells'||level<def.signature.level)return [];
 const row=def.slots?.[level];if(!row)return [];
 const ranks=Object.keys(row).map(Number).filter(r=>r>0).sort((a,b)=>a-b);
 if(level===def.signature.level)return ranks;
 const before=def.slots?.[level-1]??{};return ranks.filter(r=>before[r]==null);
}

// Offene Zauberwahlen einer Stufe.
// input: {classSlug, level, subclass:{slug,choice}|null, remaster, battleCreed, featSlugs:[Slugs der Talente dieser Stufe im Plan], known:{rank:count}|null}
// Rückgabe null, wenn die Klasse nichts wählt (kein Zauberwirker, vorbereitend ohne Zauberbuch, Stufe ohne Tabelle).
// Sonst {kind,level,maxRank,groups:[{id,rank,cantrip,need,source}],signature:[Rang],total}
export function spellNeeds({classSlug,level,subclass=null,remaster=false,battleCreed=false,featSlugs=[],known=null,curriculum=null}){
 if(!Number.isInteger(level)||level<1||level>20)return null;
 // Talente, die einen Fokuszauber zur Wahl stellen (Qi, Warden): ein Platz je Talent, bei jeder Klasse, auch ohne Zauberwirken.
 const focusGroups=featSlugs.filter(s=>FOCUS_CHOICES[s]).map(s=>({id:`focus:${s}`,rank:null,cantrip:false,need:1,source:'focus',options:FOCUS_CHOICES[s].options.map(o=>o.uuid)}));
 const def=classSpellcasting(classSlug,{remaster,battleCreed});
 if(!def)return focusGroups.length?{kind:'focus',level,maxRank:0,groups:focusGroups,signature:[],total:focusGroups.length}:null;
 const withSlug={...def,slug:classSlug},kind=spellKind(withSlug);
 const row=def.slots[level];if(!row)return focusGroups.length?{kind:'focus',level,maxRank:0,groups:focusGroups,signature:[],total:focusGroups.length}:null;
 const max=maxRank(def,level),groups=[];
 if(kind==='spellbook'){
  groups.push({id:'book',rank:null,cantrip:false,need:2,source:'spellbook'});
  const extra=featSlugs.filter(s=>s===CANTRIP_EXPANSION).length*2;
  if(extra)groups.push({id:'book-cantrip',rank:0,cantrip:true,need:extra,source:'expansion'});
  // Lehrplan der Schule: beim ersten Platz eines neuen Rangs ein Zauber aus der Liste dieses Rangs (Stufe 1 deckt der Neuanlage-Assistent ab).
  if(level>1&&curriculum){const prev=def.slots[level-1]??{};for(let r=1;r<=9;r++)if((row[r]??0)>0&&(prev[r]??0)===0&&curriculum[r]?.length)groups.push({id:'curriculum',rank:r,cantrip:false,need:1,source:'curriculum',options:[...curriculum[r]]});}
 }else if(kind==='repertoire'){
  const prev=def.slots[level-1]??known??{},granted=new Set(Array.isArray(subclass?.ranks)?subclass.ranks:subclass?.slug?grantedRanks(subclass.slug,subclass.choice):[]);
  for(const key of Object.keys(row).map(Number).sort((a,b)=>a-b)){
   const gain=Math.max(0,row[key]-(prev[key]??0));if(!gain)continue;
   // Die Unterklasse gewährt den Zauber eines Ranges nur, wenn der Rang neu geöffnet wird (Stufe 1 für Zaubertrick und Rang 1), nicht bei jedem weiteren Platz.
   const opens=(prev[key]??0)===0,need=Math.max(0,gain-(granted.has(key)&&opens?1:0)+(def.adjust?.[level]?.[key]??0));if(!need)continue;
   groups.push({id:key===0?'cantrip':`rank-${key}`,rank:key,cantrip:key===0,need,source:'repertoire'});
  }
 }else if(!focusGroups.length)return null;
 const signature=signatureRanks(classSlug,withSlug,level);
 groups.push(...focusGroups);
 const total=groups.reduce((n,g)=>n+g.need,0);
 if(!total&&!signature.length)return null;
 return {kind,level,maxRank:max,groups,signature,total};
}

// Gewählte Zauber gegen die Gruppen zählen. Eintrag: {slotRank, cantrip, signature?}. slotRank = Rang des Platzes (Zauberrang <= Platzrang).
// 'book' (Zauberbuch) nimmt jeden Rang 1..maxRank, 'book-cantrip' nur Zaubertricks.
export function spellProgress(needs,entries=[]){
 if(!needs)return {open:0,groups:[],signatureOpen:[]};
 const mine=entries.filter(e=>e&&!e.signatureOnly);
 const groups=needs.groups.map(g=>{
  const have=mine.filter(e=>g.source==='focus'?e.group===g.id:String(e.group??'').startsWith('focus:')?false:g.id==='curriculum'?e.group==='curriculum'&&e.slotRank===g.rank:e.group==='curriculum'?false:g.id==='book'?!e.cantrip&&e.slotRank>=1:g.id==='book-cantrip'?!!e.cantrip:g.cantrip?!!e.cantrip:!e.cantrip&&e.slotRank===g.rank).length;
  return {...g,have:Math.min(have,g.need),open:Math.max(0,g.need-have),extra:Math.max(0,have-g.need)};
 });
 const sig=new Set(entries.filter(e=>e?.signature).map(e=>e.slotRank));
 const signatureOpen=needs.signature.filter(r=>!sig.has(r));
 return {open:groups.reduce((n,g)=>n+g.open,0),groups,signatureOpen};
}
