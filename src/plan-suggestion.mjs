// Planvorschlag aus dem Bogen (nur Lesen): zerlegt die Fertigkeitsränge eines bestehenden Charakters in
// Startfertigkeiten und Steigerungen je Stufe. Der Vorschlag ist kein Plan, bis der Spieler ihn bestätigt.
// Nichts hier schreibt auf den Bogen, `acceptSuggestion` speichert nur den Plan im Benutzer-Flag.
import {currentLevel,skillIncreaseCount} from './planner.mjs';
import {initialSkillBudget,historicalSkillProjection,staticSkillGrants,intSkillOwed} from './historical-state.mjs';
import {skillCap} from './skill-interval.mjs';
import {saveInitialSkills,saveAdvancement,saveIntSkills} from './advancement.mjs';

const capAt=n=>n>=15?4:n>=7?3:2;

// Rückgabe: {ok:true, initial:[slug], openInitial:n, skills:{level:[slug]}, openIncreases:[{level,count}]}
// oder {ok:false, reason}. Gründe: level, exists, draft, budget, grants, int (Rechnung unvollständig), inconsistent, unexplained. Lores zählen wie Fertigkeiten.
export function suggestFromSheet(a,plan){
 const live=currentLevel(a);
 if(!Number.isInteger(live)||!a?.class?.system)return {ok:false,reason:'level'};
 if(Array.isArray(plan?.creation?.skills)&&plan.creation.skills.length||Object.values(plan?.skills??{}).some(v=>Array.isArray(v)&&v.length))return {ok:false,reason:'exists'};
 const empty={boosts:plan?.boosts??{},skills:{},creation:{items:{},boosts:{},skills:[]},retraining:{}};
 if(Object.values(plan?.creation?.items??{}).some(Boolean)||Object.values(plan?.retraining??{}).some(Boolean))return {ok:false,reason:'draft'};
 const budget=initialSkillBudget(a,empty);
 if(!budget.known)return {ok:false,reason:'budget'};
 // Intelligence gained after level 1 trains one more skill per point of the modifier (one pick each).
 const owedAt={};
 for(let n=2;n<=live;n++){const o=intSkillOwed(a,empty,n);if(o===null)return {ok:false,reason:'int'};if(o>0)owedAt[n]=o;}
 const names=Object.keys(a.skills??{}),sheet=Object.fromEntries(names.map(k=>[k,a.skills[k]?.rank]));
 if(names.some(k=>!Number.isInteger(sheet[k])))return {ok:false,reason:'level'};
 // Ränge, die Items und Zuweisungen (Klasse, Erbe, Hintergrund) auch ohne Wahl liefern.
 const base=historicalSkillProjection(a,empty,1).ranks;
 const grants={};
 for(let n=1;n<=live;n++){const g=staticSkillGrants(a,n,live);if(g.unresolved)return {ok:false,reason:'grants'};for(const [k,v] of Object.entries(g.ranks))grants[k]=Math.max(grants[k]??0,v);}
 const floor=k=>Math.max(base[k]??0,grants[k]??0);
 const basic=names;
 const need={};let units=0;
 for(const k of basic){const d=sheet[k]-floor(k);if(d<0)return {ok:false,reason:'inconsistent'};if(d>0){need[k]=d;units+=d;}}
 // Startfertigkeiten: zuerst Fertigkeiten ohne Grant, die der Bogen trainiert zeigt.
 const candidates=Object.keys(need).filter(k=>floor(k)===0).sort((x,y)=>need[y]-need[x]||x.localeCompare(y));
 const initial=candidates.slice(0,budget.limit);
 for(const k of initial)need[k]-=1;
 const slotsAt=n=>skillIncreaseCount(a,n)??0;
 const pending={...need};
 const ranks={...base};for(const k of initial)ranks[k]=Math.max(1,ranks[k]??0);
 const skills={},open=[],intSkills={},openInt=[];
 for(let n=1;n<=live;n++){
  for(const [k,v] of Object.entries(staticSkillGrants(a,n,live).ranks))ranks[k]=Math.max(ranks[k]??0,v);
  if(n<2)continue;
  // Intelligence trainings come first: a skill the sheet shows trained that no grant or starting skill explains.
  for(let i=0;i<(owedAt[n]??0);i++){
   const k=Object.keys(pending).filter(x=>pending[x]>0&&floor(x)===0&&(ranks[x]??0)===0).sort((x,y)=>pending[y]-pending[x]||x.localeCompare(y))[0];
   if(!k){openInt.push({level:n,count:owedAt[n]-i});break;}
   (intSkills[n]??=[]).push(k);pending[k]--;ranks[k]=1;
  }
  const picks=[];
  for(let i=0;i<slotsAt(n);i++){
   const k=Object.keys(pending).filter(x=>pending[x]>0&&(ranks[x]??0)<capAt(n)).sort((x,y)=>pending[y]-pending[x]||x.localeCompare(y))[0];
   if(!k)continue;
   picks.push(k);pending[k]--;ranks[k]=(ranks[k]??0)+1;
  }
  const count=slotsAt(n);
  if(picks.length)skills[n]=picks;
  if(picks.length<count)open.push({level:n,count:count-picks.length});
 }
 if(Object.values(pending).some(v=>v>0))return {ok:false,reason:'unexplained'};
 for(const k of basic)if(Math.min(ranks[k]??0,skillCap(live))!==Math.min(sheet[k],skillCap(live)))return {ok:false,reason:'inconsistent'};
 return {ok:true,initial,openInitial:Math.max(0,budget.limit-initial.length),skills,intSkills,openInt,openIncreases:open,limit:budget.limit};
}

// Speichert den Vorschlag als Plan (Benutzer-Flag), erst nach Bestätigung durch den Spieler. Schreibt nicht auf den Bogen.
export async function acceptSuggestion(a,plan,user=globalThis.game?.user){
 const s=suggestFromSheet(a,plan);
 if(!s.ok)throw Error('Plan suggestion unavailable.');
 const budget=initialSkillBudget(a,{...plan,creation:{...plan.creation,skills:[]}});
 await saveInitialSkills(a,s.initial,user,budget);
 for(const [level,values] of Object.entries(s.skills))await saveAdvancement(a,'skills',Number(level),values,user);
 for(const [level,values] of Object.entries(s.intSkills))await saveIntSkills(a,Number(level),values,intSkillOwed(a,{...plan,creation:{...plan.creation,skills:[]}},Number(level)),user);
 return s;
}
