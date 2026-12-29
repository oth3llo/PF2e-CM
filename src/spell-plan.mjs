// Zauberplan (Paket Zauber, Z-B): Speicherformat, Auswahlregeln und Zuordnung der Wahlen zu den Plätzen einer Stufe.
// Liegt in einem eigenen Benutzer-Flag `spells-<actorId>` (nicht im Plan der Talente), schreibt nie auf den Bogen.
import {ID,owned} from './adapter.mjs';
import {currentLevel,readPlan,classIdentity} from './planner.mjs';
import {slugOf} from './access.mjs';
import {rarityOf} from './rarity.mjs';
import {spellNeeds,spellProgress,classSpellcasting,spellKind,hasSpellbook,maxRank} from './spell-needs.mjs';
import {SUBCLASS_GRANTED} from './spell-tables.mjs';
import {parseGranted,parseCurriculumRanks} from './focus-spells.mjs';

const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]+$/.test(s);
const lower=v=>String(v??'').toLowerCase();
export const spellFlagKey=a=>{if(!owned(a)||!safeId(a.id))throw Error('Character is not editable.');return `spells-${a.id}`;};

export function readSpellPlan(a,user=globalThis.game?.user){
 const stored=user?.getFlag?.(ID,spellFlagKey(a));
 return Array.isArray(stored)?stored.filter(e=>e&&typeof e.key==='string'&&Number.isInteger(e.level)&&typeof e.group==='string'&&typeof e.pack==='string'&&safeId(e.id)&&typeof e.name==='string').map(e=>({...e})):[];
}

// Aufbau des Zauberwirkers aus dem Bogen: Klasse, Unterklasse mit Wahl, Ausgabe, Traditionen, bekannte Zauber.
export function spellFacts(a){
 const items=a?.items?.contents??[];
 const classSlug=a?.class?.slug??a?.class?.system?.slug??null;
 const pub=a?.class?.system?.publication;
 const slug=i=>slugOf(i);
 let subclass=null;
 for(const i of items){if(!['feat','classfeature'].includes(i.type))continue;const s=slug(i);if(SUBCLASS_GRANTED[s]){const flag=SUBCLASS_GRANTED[s].flag;const sel=flag?(i.flags?.pf2e?.rulesSelections?.[flag]??i.flags?.system?.rulesSelections?.[flag]):null;subclass={slug:s,choice:typeof sel==='string'?sel.split('.').pop().toLowerCase():null};if(classSlug==='sorcerer'){const d=i.system?.description?.value;if(typeof d==='string'){const g=parseGranted(d);subclass.ranks=Object.entries(g).filter(([r,u])=>Number(r)<=9&&u.length===1).map(([r])=>Number(r));}}break;}}
 const entries=items.filter(i=>i.type==='spellcastingEntry');
 const kind=spellKind(classSpellcasting(classSlug)?{...classSpellcasting(classSlug),slug:classSlug}:null);
 const wantedType=kind==='repertoire'?['spontaneous','flexible']:['prepared'];
 const main=entries.filter(e=>wantedType.includes(e.system?.prepared?.value));
 const traditions=new Set(main.map(e=>lower(e.system?.tradition?.value)).filter(Boolean));
 const known=new Set(items.filter(i=>i.type==='spell').map(slug));
 const school=classSlug==='wizard'?items.find(i=>(i.system?.traits?.otherTags??[]).includes('wizard-arcane-school')):null;
 const curriculum=school?parseCurriculumRanks(school.system?.description?.value):{};
 return {curriculum,entryId:main.length===1?main[0].id:null,classSlug,remaster:pub?.remaster===true,battleCreed:items.some(i=>slug(i)==='battle-creed'),subclass,traditions,known,entryCount:main.length,kind};
}

// Offene Zauberwahlen der Stufe, mit den Talenten, die der Plan auf dieser Stufe schon hat (Cantrip Expansion).
export function levelNeeds(a,level,{facts=spellFacts(a),feats=safePlan(a)}={}){
 if(!facts.classSlug)return null;
 const featSlugs=feats.filter(e=>e.level===level).map(e=>e.identity);
 return spellNeeds({classSlug:facts.classSlug,level,subclass:facts.subclass,remaster:facts.remaster,battleCreed:facts.battleCreed,featSlugs,curriculum:facts.curriculum});
}
function safePlan(a){try{return readPlan(a);}catch{return [];}}

// Plätze einer Stufe für die Oberfläche: je Gruppe `need` Plätze, belegt in der Reihenfolge der gespeicherten Wahlen.
export function levelSlotsFor(needs,entries,level){
 const slots=[],used=new Set();
 for(const g of needs?.groups??[]){
  const mine=entries.filter(e=>e.level===level&&e.group===g.id);
  for(let i=0;i<g.need;i++){const key=`${level}:${g.id}:${i}`;const entry=mine.find(e=>e.key===key)??null;if(entry)used.add(entry.key);slots.push({key,level,group:g.id,groupRank:g.rank,cantrip:g.cantrip,source:g.source,options:g.options,entry});}
 }
 const orphans=entries.filter(e=>e.level===level&&e.group!=='sig'&&!used.has(e.key));
 return {slots,orphans};
}

const categoryOf=x=>lower(x?.system?.category?.value??x?.system?.category??'spell');
const traitsOf=x=>(x?.system?.traits?.value??[]).map(lower);
export const spellRankOf=x=>Number(x?.system?.level?.value??0);
export const isCantripRow=x=>traitsOf(x).includes('cantrip');

// Darf dieser Zauber in diesen Platz? Ja oder nein, mit Grund (englischer Textschlüssel).
// ctx: {slot:{group,groupRank,cantrip}, traditions:Set, known:Set(Slugs), maxRank}
// Lehrplan-Liste: UUIDs auf dem Server mit Id, in den Daten mit Namen; beides wird gegen Id und Namen des Zaubers geprüft.
const inCurriculum=(row,options=[])=>{const id=row?._id??row?.id,name=lower(row?.name);return options.some(u=>{const tail=String(u).split('.').pop();return (id&&tail===id)||lower(tail)===name;});};
export function spellVerdict(row,ctx){
 // Fokuszauber, den ein Talent zur Wahl stellt: nur die Liste des Talents, ohne Tradition und Rang des Hauptzaubereintrags.
 if(String(ctx.slot.group??'').startsWith('focus:')){
  if(!row||categoryOf(row)!=='spell'||!inCurriculum(row,ctx.slot.options))return {state:'blocked',reason:'Spell is not on the list of this feat.'};
  if(ctx.known?.has(slugOf(row)))return {state:'blocked',reason:'Spell already known or planned.'};
  return {state:'met',reason:''};
 }
 if(!row||categoryOf(row)!=='spell'||traitsOf(row).includes('focus'))return {state:'blocked',reason:'Spell does not fit this slot.'};
 if(ctx.slot.group==='curriculum'&&!inCurriculum(row,ctx.slot.options))return {state:'blocked',reason:'Spell is not in the curriculum for this rank.'};
 const cantrip=isCantripRow(row),rank=spellRankOf(row);
 if(ctx.slot.cantrip!==cantrip&&ctx.slot.group!=='book')return {state:'blocked',reason:cantrip?'This slot takes a ranked spell.':'This slot takes a cantrip.'};
 if(ctx.slot.group==='book'&&cantrip)return {state:'blocked',reason:'This slot takes a ranked spell.'};
 if(!ctx.traditions?.size)return {state:'blocked',reason:'Spellcasting entry not found. Tradition unknown.'};
 const trad=(row.system?.traits?.traditions??[]).map(lower);
 if(!trad.some(x=>ctx.traditions.has(x)))return {state:'blocked',reason:'Spell is not on the tradition list.'};
 if(!cantrip){
  if(rank<1||rank>ctx.maxRank)return {state:'blocked',reason:'Spell rank is above what the class can cast at this level.'};
  if(ctx.slot.groupRank!=null&&rank>ctx.slot.groupRank)return {state:'blocked',reason:'Spell rank is above this slot.'};
 }
 if(ctx.known?.has(slugOf(row)))return {state:'blocked',reason:'Spell already known or planned.'};
 return {state:'met',reason:''};
}

export function spellContext(a,slot,level,entries,facts=spellFacts(a),needs=levelNeeds(a,level,{facts})){
 const known=new Set(facts.known);for(const e of entries)if(e.key!==slot.key&&e.slug)known.add(e.slug);
 return {slot,traditions:facts.traditions,known,maxRank:needs?.maxRank??maxRank(classSpellcasting(facts.classSlug),level)};
}

export async function saveSpell(a,slot,doc,pack,user=globalThis.game?.user){
 const id=doc?.id??doc?._id;if(!safeId(id)||typeof pack!=='string'||!pack||typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const level=slot.level,live=currentLevel(a);
 if(!owned(a)||!Number.isInteger(live)||level<=live)throw Error('Slot unavailable.');
 const facts=spellFacts(a),needs=levelNeeds(a,level,{facts}),entries=readSpellPlan(a,user);
 const {slots}=levelSlotsFor(needs,entries,level),target=slots.find(s=>s.key===slot.key);
 if(!target)throw Error('Slot unavailable.');
 const verdict=spellVerdict(doc,spellContext(a,target,level,entries,facts,needs));
 if(verdict.state==='blocked')throw Error(verdict.reason);
 const rank=spellRankOf(doc),cantrip=isCantripRow(doc);
 const value=entries.filter(e=>e.key!==slot.key);
 value.push({key:slot.key,level,group:slot.group,slotRank:cantrip?0:(slot.groupRank??rank),spellRank:rank,cantrip,pack,id,slug:slugOf(doc),name:String(doc.name??''),...(rarityOf(doc)!=='common'?{rarity:rarityOf(doc)}:{}),classKey:classIdentity(a)});
 await user.setFlag(ID,spellFlagKey(a),value);return value;
}
export async function removeSpell(a,key,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const value=readSpellPlan(a,user).filter(e=>e.key!==key);await user.setFlag(ID,spellFlagKey(a),value);return value;
}

// Übersicht je Stufe für Kachel und Prüfung: offene Wahlen und Hinweise (zu viele Wahlen, Klassenwechsel).
export function levelSpellState(a,level,entries,opts={}){
 const needs=opts.needs??levelNeeds(a,level,opts);if(!needs)return null;
 const mine=entries.filter(e=>e.level===level&&e.classKey===classIdentity(a));
 const progress=spellProgress(needs,mine.map(e=>e.group==='sig'?{slotRank:e.slotRank,signature:true,signatureOnly:true}:{slotRank:e.slotRank,cantrip:e.cantrip,group:e.group}));
 return {needs,progress};
}
export const spellStale=(a,e)=>e.classKey!=null&&e.classKey!==classIdentity(a)||e.level<=(currentLevel(a)??20);

// Signaturzauber (Spontanzauberer): je neuem Rang ein Zauber aus dem Repertoire, höchstens vom Rang des Platzes, jeder Zauber nur einmal.
// Kandidaten: Zauber am Bogen (im Hauptzaubereintrag) und geplante Zauber bis zu dieser Stufe. Gespeichert als Eintrag {group:'sig'}.
export function signatureCandidates(a,level,rank,entries,facts=spellFacts(a)){
 const taken=new Set(entries.filter(e=>e.group==='sig'&&e.key!==`${level}:sig:${rank}`).map(e=>e.slug));
 const out=[];
 for(const i of a?.items?.contents??[]){
  if(i.type!=='spell'||!facts.entryId||(i._source??i).system?.location?.value!==facts.entryId)continue;
  const src=i._source??i;if((src.system?.traits?.value??[]).includes('cantrip'))continue;
  const slug=slugOf(i),r=Number(src.system?.level?.value??0);
  if(r<1||r>rank||src.system?.location?.signature===true||taken.has(slug))continue;
  out.push({slug,name:String(i.name??''),spellRank:r,source:'actor',itemId:i.id});
 }
 for(const e of entries){
  if(e.group==='sig'||e.cantrip||e.level>level||e.spellRank>rank||taken.has(e.slug))continue;
  out.push({slug:e.slug,name:e.name,spellRank:e.spellRank,source:'plan',pack:e.pack,id:e.id,planKey:e.key});
 }
 const seen=new Set();return out.filter(c=>!seen.has(c.slug)&&seen.add(c.slug)).sort((x,y)=>x.spellRank-y.spellRank||x.name.localeCompare(y.name));
}
export async function saveSignature(a,level,rank,slug,user=globalThis.game?.user){
 if(typeof user?.setFlag!=='function')throw Error('Plan storage unavailable.');
 const live=currentLevel(a);if(!owned(a)||!Number.isInteger(live)||level<=live)throw Error('Slot unavailable.');
 const facts=spellFacts(a),needs=levelNeeds(a,level,{facts});
 if(!needs?.signature.includes(rank))throw Error('Slot unavailable.');
 const entries=readSpellPlan(a,user),cand=signatureCandidates(a,level,rank,entries,facts).find(c=>c.slug===slug);
 if(!cand)throw Error('Spell does not fit this slot.');
 const key=`${level}:sig:${rank}`,value=entries.filter(e=>e.key!==key);
 value.push({key,level,group:'sig',slotRank:rank,spellRank:cand.spellRank,cantrip:false,slug:cand.slug,name:cand.name,pack:cand.pack??'',id:cand.id??cand.itemId??'sig',source:cand.source,...(cand.itemId?{itemId:cand.itemId}:{}),classKey:classIdentity(a)});
 await user.setFlag(ID,spellFlagKey(a),value);return value;
}
