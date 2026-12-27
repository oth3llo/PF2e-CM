// Zustand einer geplanten Stufe für den Zeitstrahl (nur Lesen). Antwortet je Stufe nach dem Stand des Plans:
//   done     alle Wahlen getroffen, nichts Ungültiges bekannt
//   open     Plan unvollständig (Plätze, Attribute, Fertigkeiten, Zauber, Fertigkeitswahl eines Talents)
//   invalid  etwas Gewähltes passt nicht mehr (Klassenwechsel, Platz weg, Attribut/Rang unzulässig, Talent-Voraussetzung)
//   none     auf dieser Stufe gibt es nichts zu planen
// `invalid` hat Vorrang vor `open`. Die Voraussetzungsprüfung der Talente ist asynchron und wird über
// `blockedFeatSlots` (Schlüssel der Plätze, deren Voraussetzungen nicht erfüllt sind) nachgereicht.
import {currentLevel,variantState,levelSlots,skillIncreaseCount,staleChoice} from './planner.mjs';
import {advancement,boostCount,boostChoices,validateBoosts,skillRanks} from './advancement.mjs';
import {intSkillOwed} from './historical-state.mjs';
import {choicesComplete,specAllows} from './feat-choices.mjs';
import {levelSpellState} from './spell-plan.mjs';

export const LEVEL_STATUS=Object.freeze({DONE:'done',OPEN:'open',INVALID:'invalid',NONE:'none'});

// Gibt {status, open:[Gründe], invalid:[Gründe], started} zurück. `started`: auf dieser Stufe wurde schon etwas geplant.
export function levelStatus(a,level,{plan=advancement(a),entries=[],spellEntries=[],variants=variantState(),blockedFeatSlots=new Set()}={}){
 const live=currentLevel(a),open=[],invalid=[];let started=false,needed=false;
 if(!Number.isInteger(live)||!Number.isInteger(level)||level<=live||level>20)return {status:LEVEL_STATUS.NONE,open,invalid,started};
 // Talentplätze
 const slots=levelSlots(a,level,variants),mine=entries.filter(e=>e.level===level);
 for(const e of mine){started=true;if(!slots.some(s=>s.key===e.slot)||staleChoice(a,e))invalid.push('feat-stale');}
 for(const s of slots){
  needed=true;const e=mine.find(x=>x.slot===s.key);
  if(!e){open.push('feat-open');continue;}
  if(blockedFeatSlots.has(s.key))invalid.push('feat-unmet');
  if(Array.isArray(e.skillSpecs)&&e.skillSpecs.length&&!choicesComplete(e.skillSpecs,e.choices??{}))open.push('feat-skill-open');
 }
 // Attributssteigerungen
 const count=boostCount(level,variants.gab);
 if(count){
  needed=true;const picks=Array.isArray(plan.boosts?.[level])?plan.boosts[level]:null;
  if(picks)started=true;
  const have=boostChoices(a,plan,level,variants);
  if(have.length<count)open.push('boosts-open');
  if(picks?.length){try{validateBoosts(a,plan,level,picks,variants);}catch{invalid.push('boosts-invalid');}}
 }
 // Fertigkeitssteigerungen
 const need=skillIncreaseCount(a,level)??0;
 if(need>0){
  needed=true;const picks=Array.isArray(plan.skills?.[level])?plan.skills[level]:[];
  if(picks.length)started=true;
  if(picks.length<need)open.push('skills-open');
  if(picks.length){try{if(skillRanks(a,plan,level).invalid.some(x=>x.level===level))invalid.push('skills-invalid');}catch{/* Rangberechnung nicht möglich: nicht als ungültig melden */}}
 }
 // Fertigkeiten durch Intelligenz
 let owed=null;try{owed=intSkillOwed(a,plan,level,variants);}catch{owed=null;}
 if(owed>0){needed=true;const picks=plan.intSkills?.[level]??[];if(picks.length)started=true;if(picks.length<owed)open.push('int-open');const langs=plan.intLanguages?.[level]??[];if(langs.length)started=true;if(langs.length<owed)open.push('languages-open');}
 // Zauber
 let spells=null;try{spells=levelSpellState(a,level,spellEntries);}catch{spells=null;}
 if(spells){
  needed=true;const n=spells.progress.open+spells.progress.signatureOpen.length;
  if(spellEntries.some(e=>e.level===level))started=true;
  if(n>0)open.push('spells-open');
 }
 if(!needed&&!invalid.length)return {status:LEVEL_STATUS.NONE,open,invalid,started};
 return {status:invalid.length?LEVEL_STATUS.INVALID:open.length?LEVEL_STATUS.OPEN:LEVEL_STATUS.DONE,open,invalid,started};
}

// Gesamtübersicht für den Zeitstrahl. `target`: Zielstufe der Figur (Plan bis hier soll vollständig sein).
// Eine Stufe ohne jede Planung zeigt nur dann "offen", wenn sie bis zur Zielstufe liegt; weiter vorne bleibt sie unmarkiert.
export function timelineStatus(a,opts={}){
 const live=currentLevel(a),target=opts.target??live,result={};
 if(!Number.isInteger(live))return result;
 for(let n=live+1;n<=20;n++){
  const s=levelStatus(a,n,opts);
  if(s.status===LEVEL_STATUS.OPEN&&!s.started&&n>target)result[n]={...s,status:LEVEL_STATUS.NONE};
  else result[n]=s;
 }
 return result;
}
