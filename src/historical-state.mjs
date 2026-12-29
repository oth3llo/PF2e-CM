// Read-only chronological replay. A draft can be incomplete: do not certify
// a historical modifier just because the current actor has that modifier.
import {currentLevel,skillIncreaseCount,variantState} from './planner.mjs';
import {abilities,boostCount,boostChoices,sourceBoostChoices,creationSlotChoices,normalizeBoostBucket,isManual,manualMod,bumpMod} from './advancement.mjs';
import {countSkillChoiceSets} from './feat-choices.mjs';
import {skillCap} from './skill-interval.mjs';
const emptyDraft=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const base=()=>Object.fromEntries(abilities.map(k=>[k,0]));
const bump=(n)=>n>=4?n+.5:n+1;
const attrData=a=>a?.system?.build?.attributes??a?._source?.system?.build?.attributes??{};
const stageChanged=(p,k)=>!!p.creation?.items?.[k]||!!p.creation?.boosts?.[k];
const exactList=(list,count)=>Array.isArray(list)&&list.length===count&&list.every(k=>abilities.includes(k))&&new Set(list).size===list.length;
function sourceStage(a,p,kind){
 const native=attrData(a).boosts??{};
 if(!stageChanged(p,kind)&&Object.hasOwn(native,kind)){
  const selected=normalizeBoostBucket(native[kind]);
  if(kind==='ancestry'&&selected.length>=2&&selected.length<=3||kind==='background'&&selected.length===2||kind==='class'&&selected.length===1)return selected;
 }
 const slots=creationSlotChoices(a,p,kind);
 if(!slots.length||slots.some(s=>!abilities.includes(s.selected))||new Set(slots.map(s=>s.selected)).size!==slots.length)return null;
 if(kind==='ancestry'&&![2,3].includes(slots.length)||kind==='background'&&slots.length!==2||kind==='class'&&slots.length!==1)return null;
 return slots.map(s=>s.selected);
}
function flaws(a,p){
 const saved=p.creation?.items?.ancestry;
 if(saved)return Array.isArray(saved.flaws)&&saved.flaws.every(k=>abilities.includes(k))?saved.flaws:null;
 const source=attrData(a).flaws?.ancestry;
 if(Array.isArray(source)&&source.every(k=>abilities.includes(k)))return source;
 // A document's fixed flaws alone omit voluntary/alternate ancestry selections.
 return null;
}
export function replayAbilityChoices(a,p,level,variants=variantState()){
 if(!Number.isInteger(level)||level<1||level>20||attrData(a).manual===true)return {raw:null,complete:false,reason:'manual-or-invalid'};
 const raw=base(),missing=[];
 for(const kind of ['ancestry','background','class']){
  const selected=sourceStage(a,p,kind);if(!selected)missing.push(kind);else for(const k of selected)raw[k]=bump(raw[k]);
  if(kind==='ancestry'){const f=flaws(a,p);if(!f)missing.push('ancestry-flaws');else for(const k of f)raw[k]-=1;}
 }
 const used=new Map();let inferred=false;
 for(let n=1;n<=level;n++){
  const count=boostCount(n,variants.gab);if(!count)continue;
  const source=sourceBoostChoices(a,n,variants),drafted=Array.isArray(p.boosts?.[n]),picked=boostChoices(a,p,n,variants);
  if(!exactList(picked,count))missing.push(`boost-${n}`);
  const group=n===1?1:Math.ceil(n/5)*5;const previous=used.get(group)??new Set();
  if(picked.some(k=>previous.has(k)))missing.push(`duplicate-${n}`);
  // Native gradual boosts are stored as grouped arrays. Their order is only
  // a proposed historical ordering until all four selections are in the group.
  if(!drafted&&source.inferred&&variants.gab&&level<group&&level<currentLevel(a))inferred=true;
  for(const k of picked){if(!abilities.includes(k)||previous.has(k))continue;raw[k]=bump(raw[k]);previous.add(k);}used.set(group,previous);
 }
 return {raw,complete:!missing.length&&!inferred,missing,inferred};
}
export function projectAbilities(a,p,level,variants=variantState()){
 const live=currentLevel(a),data=attrData(a);if(!Number.isInteger(live))return {raw:null,known:false,reason:'missing-level'};
 const projected=replayAbilityChoices(a,p,level,variants),original=replayAbilityChoices(a,emptyDraft(),live,variants);
 // Reconcile the original replay with PF2e's native base modifiers. Apex and
 // manual build modes are deliberately not reconstructed in this release.
 const verified=original.complete&&data.apex==null&&abilities.every(k=>{
  const stat=a?.system?.abilities?.[k]??a?.abilities?.[k];const actual=Number.isFinite(stat?.base)?stat.base:stat?.mod;
  return Number.isFinite(actual)&&Math.trunc(original.raw[k])===Math.trunc(actual)&&(!Number.isFinite(stat?.mod)||Math.trunc(stat.mod)===Math.trunc(original.raw[k]));
 });
 return {...projected,known:verified&&projected.complete,verified,reason:verified?(projected.complete?'known':'incomplete'):'unverified-source'};
}
function initialFixed(a,p,kind){
 const draft=p.creation?.items?.[kind],native=a?.[kind]?.system?.trainedSkills?.value;
 return draft?(Array.isArray(draft.trainedSkills)?draft.trainedSkills:[]):Array.isArray(native)?native:[];
}
// Explicit training and increases give a lower bound, not a reconstruction
// of every historical grant. Never substitute today's rank for a missing one.
export function historicalSkillProjection(a,p,level){
 const ranks={},invalid=[],missing=[];const changedClass=!!p.creation?.items?.class;
 const eligible=new Set(Object.keys(a.skills??{}));
 const train=k=>{if(eligible.has(k))ranks[k]=Math.max(1,ranks[k]??0);};
 for(const kind of ['ancestry','heritage','background','class'])for(const k of initialFixed(a,p,kind))train(k);
 const starting=p.creation?.skills;if(Array.isArray(starting))starting.forEach(train);else missing.push('initial-skills');
 for(let n=2;n<=level;n++){
  const owed=intSkillOwed(a,p,n),intPicked=p.intSkills?.[n];
  if(owed>0&&!(Array.isArray(intPicked)&&intPicked.length===owed))missing.push(`int-skills-${n}`);
  for(const k of owed>0&&Array.isArray(intPicked)?intPicked:[]){if(!eligible.has(k)||(ranks[k]??0)>=1){invalid.push({level:n,skill:k});continue;}ranks[k]=1;}
  const count=skillIncreaseCount(a,n);if(count==null){missing.push(`skill-count-${n}`);continue;}if(!count)continue;
  const picks=p.skills?.[n];if(!Array.isArray(picks)||picks.length!==count)missing.push(`skills-${n}`);
  for(const [i,k] of (Array.isArray(picks)?picks:[]).entries()){
   const cap=n>=15?4:n>=7?3:2;
   if(!eligible.has(k)||i>=count||(ranks[k]??0)>=cap){invalid.push({level:n,skill:k});continue;}ranks[k]=(ranks[k]??0)+1;
  }
 }
 // Grant rules and the initial INT-dependent training budget are not yet
 // simulated; these bounds are displayed as a draft, not used to certify a feat.
 return {ranks,invalid,missing,changedClass,known:false};
}
// How many skills the player may name at level 1: class skills + Intelligence modifier, plus one for every skill
// choice that class, ancestry, heritage or background make themselves. Fixed skills are listed apart and are not counted.
// The Intelligence modifier comes from the level-1 replay (drafts included), never from today's sheet. A value that
// cannot be determined is null, and then no limit is applied.
export function initialSkillBudget(a,p,variants=variantState()){
 const fixed=new Set();for(const kind of ['ancestry','heritage','background','class'])for(const k of initialFixed(a,p,kind))fixed.add(k);
 const info=kind=>{const draft=p.creation?.items?.[kind];if(draft)return {additional:Number.isInteger(draft.additionalSkills)?draft.additionalSkills:null,choices:Number.isInteger(draft.skillChoices)?draft.skillChoices:null};const doc=a?.[kind];if(!doc)return {additional:0,choices:0};return {additional:Number.isInteger(doc.system?.trainedSkills?.additional)?doc.system.trainedSkills.additional:0,choices:countSkillChoiceSets(doc.system?.rules)};};
 const parts=['ancestry','heritage','background','class'].map(info);
 const cls=info('class'),replay=replayAbilityChoices(a,p,1,variants);
 const int=replay.complete&&replay.raw&&Number.isFinite(replay.raw.int)?Math.trunc(replay.raw.int):null;
 const choices=parts.some(x=>x.choices===null)?null:parts.reduce((n,x)=>n+x.choices,0);
 const known=cls.additional!==null&&int!==null&&choices!==null;
 return {fixed:[...fixed],additional:cls.additional,int,choices,known,limit:known?Math.max(0,cls.additional+int)+choices:null};
}

// Skill ranks that the items on the sheet grant through rank rules (class features, heritage, background, feats),
// read from the documents themselves. Placeholders such as {item|flags.system.rulesSelections.skill} are resolved from the
// item's own stored selection. Anything that cannot be resolved with certainty (predicates, unknown value formulas, a
// feat without a known acquisition level at a past level) sets `unresolved`: then no exact claim may rest on it.
// Rank formulas: a number, or ternary(gte(@actor.level, N), A, B) where A and B may again be such a ternary (nesting as in Acrobat's Access).
const ternary=/^ternary\(gte\(@actor\.level,\s*(\d+)\),\s*(.+)\)$/;
function splitTop(text){let depth=0;for(let i=0;i<text.length;i++){const c=text[i];if(c==='(')depth++;else if(c===')')depth--;else if(c===','&&depth===0)return [text.slice(0,i).trim(),text.slice(i+1).trim()];}return null;}
export function rankFormula(value,level,depth=0){
 if(Number.isInteger(value))return value;
 if(typeof value!=='string'||depth>4)return null;
 const text=value.trim();if(/^\d+$/.test(text))return Number(text);
 const m=ternary.exec(text);if(!m)return null;
 const parts=splitTop(m[2]);if(!parts)return null;
 return rankFormula(level>=Number(m[1])?parts[0]:parts[1],level,depth+1);
}
// A rule predicate that the sheet itself answers: only "class:<slug>", "ancestry:<slug>", "heritage:<slug>", "background:<slug>".
function predicateHolds(a,predicate){
 const list=Array.isArray(predicate)?predicate:predicate?[predicate]:[];
 for(const term of list){
  const m=typeof term==='string'?/^(class|ancestry|heritage|background):([\w-]+)$/.exec(term):null;
  if(!m)return null;
  const doc=a?.[m[1]],slug=doc?.slug??doc?.system?.slug;
  if(!slug||slug!==m[2])return false;
 }
 return true;
}
// Creation items (ancestry, heritage, background, class) are taken at level 1.
const creationType=new Set(['ancestry','heritage','background','class']);
export function staticSkillGrants(a,level,live){
 const ranks={},names=new Set(Object.keys(a?.skills??{}));let unresolved=false;
 for(const i of (a?.items?.contents??a?.items??[])){
  if(!Array.isArray(i?.system?.rules))continue;
  const taken=i.system?.level?.taken,v=i.system?.level?.value,feature=String(i.system?.category??'').includes('feature');
  const at=Number.isInteger(taken)?taken:creationType.has(i.type)?1:feature&&Number.isInteger(v)?v:null;
  const rules=i.system.rules.filter(r=>r?.key==='ActiveEffectLike'&&/^system\.skills\./.test(String(r.path??'')));
  if(!rules.length)continue;
  if(at!==null&&at>level)continue;
  if(at===null&&Number.isInteger(live)&&level<live){unresolved=true;continue;}
  for(const r of rules){
   const m=/^system\.skills\.(.+)\.rank$/.exec(String(r.path));
   if(!m||r.mode!=='upgrade'){unresolved=true;continue;}
   const holds=predicateHolds(a,r.predicate);if(holds===null){unresolved=true;continue;}if(!holds)continue;
   let skill=m[1];
   const ph=/^\{item\|flags\.system\.rulesSelections\.(.+)\}$/.exec(skill);
   if(ph){const sel=ph[1].split('.').reduce((o,k)=>o?.[k],i.flags?.system?.rulesSelections);skill=typeof sel==='string'?sel:null;}
   const rank=rankFormula(r.value,level);
   if(!skill||!names.has(skill)||!Number.isInteger(rank)){unresolved=true;continue;}
   ranks[skill]=Math.max(ranks[skill]??0,rank);
  }
 }
 return {ranks,unresolved};
}
// Exact ranks at a level, or null. Only when the plan leaves no gap: starting skills complete (budget known and filled),
// every skill increase up to the level chosen, no Intelligence boost after level 1 (it would add free trainings), no
// retraining or creation item drafts, and every rank rule on the sheet resolved. Then a skill nobody trained is untrained.
// Free trainings from Intelligence: every point the modifier gains after level 1 trains one more skill (and one language).
// Count of such trainings at level n, from the replay of the boosts (drafts included). null when the replay is incomplete.
export function intSkillOwed(a,p,n,variants=variantState()){
 if(!Number.isInteger(n)||n<2||n>20)return null;
 // Manueller Bogen: keine Rekonstruktion erreichter Stufen. Für Stufen über der aktuellen: Int-Mod der Quelle durch die Wahlen ab live+1 spielen.
 if(isManual(a)){
  const live=currentLevel(a);if(!Number.isInteger(live)||n<=live)return null;
  let mod=manualMod(a,'int'),owed=0;
  for(let m=live+1;m<=n;m++){
   const count=boostCount(m,variants.gab);if(!count)continue;
   const picked=boostChoices(a,p,m,variants);if(!exactList(picked,count))return null;
   const was=mod;if(picked.includes('int'))mod=bumpMod(mod);if(m===n)owed=Math.max(0,Math.trunc(mod)-Math.trunc(was));
  }
  return owed;
 }
 const before=replayAbilityChoices(a,p,n-1,variants),now=replayAbilityChoices(a,p,n,variants);
 if(!before.complete||!now.complete||!before.raw||!now.raw)return null;
 return Math.max(0,Math.trunc(now.raw.int)-Math.trunc(before.raw.int));
}
export function exactSkillRanks(a,p,level,{live=currentLevel(a),planned=false,grantsAt=null}={}){
 if(planned||!Number.isInteger(level)||level<1)return null;
 if(Object.values(p.creation?.items??{}).some(Boolean)||Object.values(p.retraining??{}).some(Boolean))return null;
 const budget=initialSkillBudget(a,p);
 if(!Array.isArray(p.creation?.skills)||!budget.known||p.creation.skills.length!==budget.limit)return null;
 const intPicks={};
 for(let n=2;n<=Math.min(level,20);n++){const owed=intSkillOwed(a,p,n);const picks=owed?(p.intSkills?.[n]??[]):[];if(owed===null||picks.length!==owed)return null;intPicks[n]=picks;}
 if(historicalSkillProjection(a,p,level).missing.length)return null;
 // Level by level: what a level grants comes before the increase taken on that level (a feat that trains a skill on
 // level 2 and an increase on level 3 give Expert, not Trained).
 const ranks={...historicalSkillProjection(a,p,1).ranks},eligible=new Set(Object.keys(a?.skills??{}));
 for(let n=1;n<=Math.min(level,20);n++){
  const g=staticSkillGrants(a,n,live);if(g.unresolved)return null;
  for(const [k,v] of Object.entries(g.ranks))ranks[k]=Math.max(ranks[k]??0,v);
  grantsAt?.(ranks,n);
  if(n<2)continue;
  for(const k of intPicks[n]??[]){if(!eligible.has(k)||(ranks[k]??0)>=1)return null;ranks[k]=1;}
  const cap=n>=15?4:n>=7?3:2;
  for(const k of p.skills?.[n]??[]){if(!eligible.has(k)||(ranks[k]??0)>=cap)return null;ranks[k]=(ranks[k]??0)+1;}
 }
 const out={};for(const k of Object.keys(a?.skills??{}))out[k]=Math.min(ranks[k]??0,skillCap(level));
 return out;
}
