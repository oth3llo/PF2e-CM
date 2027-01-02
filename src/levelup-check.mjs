// Stufenaufstieg, Prüfung und Vorschau (ADR-005 Paket 6, S3a). Nur Lesen: schreibt weder auf den Bogen noch ins Plan-Flag.
// Beantwortet: Darf dieser Charakter jetzt auf Stufe N+1? Was würde geschrieben? Was fehlt?
import {currentLevel,variantState,levelSlots,skillIncreaseCount,readPlan,classIdentity} from './planner.mjs';
import {advancement,gradualGroupBefore,boostCount,boostChoices,validateBoosts,gradualIndex,gradualKey,sourceBoostBucket,isManual,manualMod,manualBoostWrites} from './advancement.mjs';
import {choicesComplete,optionsComplete} from './feat-choices.mjs';
import {skillCap} from './skill-interval.mjs';
import {intSkillOwed} from './historical-state.mjs';
import {languageOptions,languagePicksProblem,languageContext,knownLanguages,plannedLanguages} from './languages.mjs';
import {levelsPending,readTarget} from './target-level.mjs';
import {readClassChoices,classFeatureStatus} from './class-choices.mjs';

// Gründe (reason) je blockierendem Punkt:
//   target      keine offene Zielstufe          boosts-open / boosts-invalid / boosts-int / boosts-gap
//   skills-open / skills-invalid                 feat-open / feat-stale / feat-unmet / feat-unknown / feat-choice
//   class-choice (Klassenmerkmal mit Wahl, die der Plan nicht trägt)   class-unreadable
// Jede Wahl, die dieser Prüfung nicht sicher bekannt ist, blockiert (Regel: nur vollständig und regelgültig schreiben).
const choiceSetRules=doc=>(Array.isArray(doc?.system?.rules)?doc.system.rules:[]).filter(r=>r?.key==='ChoiceSet');
// ChoiceSet-Regeln, die weder vorbelegt sind (`selection`) noch durch die gespeicherten Fertigkeitswahlen des Plans gedeckt.
export function openChoiceSets(doc,entry=null){
 const covered=new Set(Array.isArray(entry?.skillSpecs)&&choicesComplete(entry.skillSpecs,entry.choices??{})?entry.skillSpecs.map(s=>s.flag):[]);
 if(Array.isArray(entry?.optionSpecs))for(const s of entry.optionSpecs)if(optionsComplete([s],entry.choices??{}))covered.add(s.flag);
 return choiceSetRules(doc).filter(r=>(r.selection===undefined||r.selection===null)&&!(covered.has(typeof r.flag==='string'&&r.flag?r.flag:r.rollOption)));
}

const abilityMod=(a,k)=>isManual(a)?Math.trunc(manualMod(a,k)):a?.system?.abilities?.[k]?.mod??0;
// Rohe Schätzung für die Vorschau: Klassen-TP je Stufe plus Konstitutionsmodifikator (nach den geplanten Boosts, falls Con dabei).
export function hpGainPreview(a,boosts=[],manual=null){
 const classHp=a?.class?.system?.hp;if(!Number.isInteger(classHp))return null;
 const con=manual?.find(w=>w.key==='con');
 return classHp+abilityMod(a,'con')+(con?Math.trunc(con.after)-Math.trunc(con.before):boosts.includes('con')?1:0);
}

// deps (für Tests und Foundry): resolveDoc(entry)→Item|null, inspect(actor)→Zeilen aus inspectPlanPrerequisites,
// pendingFeatures(actor,level)→Klassenmerkmale, die PF2e für die Stufe anlegen würde.
export async function checkLevelUp(actor,{user=globalThis.game?.user,target=readTarget(),deps={}}={}){
 const live=currentLevel(actor);
 const none={status:'none',level:null,blocked:[],preview:null};
 if(!Number.isInteger(live)||live>=20||!actor?.class?.system||!levelsPending(actor,target))return none;
 const level=live+1,variants=variantState(),plan=advancement(actor,user),blocked=[];
 const preview={level,boosts:null,skills:[],feats:[],classFeatures:[],hpGain:null};
 // Attributsplätze
 const count=boostCount(level,variants.gab);
 if(count){
  const picks=boostChoices(actor,plan,level,variants);preview.boosts=picks;if(isManual(actor)&&picks.length===count)preview.manualBoosts=manualBoostWrites(actor,picks);
  // Gradual boosts are written one per level into the group bucket; the earlier boosts of the group must already be on the sheet (no holes).
  if(variants.gab&&level>1&&gradualGroupBefore(actor,plan,level,variants)===null)blocked.push({kind:'boosts',reason:isManual(actor)?'boosts-gap-manual':'boosts-gap'});
  else if(picks.length!==count)blocked.push({kind:'boosts',reason:'boosts-open',open:count-picks.length});
  else {
   let valid=true;
   try{validateBoosts(actor,plan,level,picks,variants);}catch{valid=false;blocked.push({kind:'boosts',reason:'boosts-invalid'});}
   // Intelligence: jeder gewonnene Modifikatorpunkt übt eine weitere Fertigkeit, die der Plan benennen muss. Sprachen gibt PF2e ebenfalls, sie bleiben Handarbeit (Hinweis).
   if(valid&&picks.includes('int')){
    const owed=intSkillOwed(actor,plan,level,variants);
    if(owed===null)blocked.push({kind:'boosts',reason:'boosts-int'});
    else if(owed>0){
     const chosen=Array.isArray(plan.intSkills?.[level])?plan.intSkills[level]:[];preview.intSkills=[...chosen];preview.languages=owed;
     const increased=new Set(plan.skills?.[level]??[]);
     if(chosen.length!==owed)blocked.push({kind:'intskills',reason:'intskills-open',open:Math.max(0,owed-chosen.length)});
     else if(new Set(chosen).size!==chosen.length||chosen.some(k=>!Number.isInteger(actor.skills?.[k]?.rank)||actor.skills[k].rank!==0||increased.has(k)))blocked.push({kind:'intskills',reason:'intskills-invalid'});
     // Sprachen: so viele wie Fertigkeiten, aus den wählbaren der Kampagne, keine schon bekannte, keine doppelte.
     const langs=Array.isArray(plan.intLanguages?.[level])?plan.intLanguages[level]:[];preview.intLanguages=[...langs];
     const ctx=(deps.languageContext??languageContext)();
     if(ctx.rarities){
      const known=knownLanguages(actor),others=plannedLanguages(plan,level);
      const opts=languageOptions({rarities:ctx.rarities,labels:ctx.labels,known,planned:others});
      const problem=languagePicksProblem({picks:langs,owed,options:opts,known,others});
      if(problem==='languages-open')blocked.push({kind:'languages',reason:'languages-open',open:owed-langs.length});
      else if(problem)blocked.push({kind:'languages',reason:'languages-invalid'});
     } else blocked.push({kind:'languages',reason:'languages-unreadable'});
    }
   }
  }
 }
 // Fertigkeitssteigerungen
 const need=skillIncreaseCount(actor,level)??0;
 if(need){
  const picks=Array.isArray(plan.skills?.[level])?plan.skills[level]:[];preview.skills=[...picks];
  if(picks.length!==need)blocked.push({kind:'skills',reason:'skills-open',open:need-picks.length});
  else {
   const cap=skillCap(level);
   for(const k of picks){const have=actor.skills?.[k]?.rank;if(!Number.isInteger(have)||have+1>cap){blocked.push({kind:'skills',reason:'skills-invalid',skill:k});break;}}
  }
 }
 // Talente (nur Plätze dieser Stufe)
 const entries=readPlan(actor,user).filter(e=>e.level===level);
 const rows=entries.length||levelSlots(actor,level,variants).length?(await (deps.inspect??defaultInspect)(actor)):[];
 const slots=levelSlots(actor,level,variants);
 for(const e of entries)if(!slots.some(s=>s.key===e.slot))blocked.push({kind:'feat',reason:'feat-stale',slot:e.slot,name:e.name});
 for(const slot of slots){
  const entry=entries.find(e=>e.slot===slot.key);
  if(!entry){blocked.push({kind:'feat',reason:'feat-open',slot:slot.key,featKind:slot.kind});continue;}
  preview.feats.push({slot:slot.key,name:entry.name});
  if(entry.classKey!=null&&entry.classKey!==classIdentity(actor)){blocked.push({kind:'feat',reason:'feat-stale',slot:slot.key,name:entry.name});continue;}
  const row=rows.find(r=>r.key===entry.slot);
  // row.passes comes from the prerequisite policy (world setting); rows without it keep the strict reading.
  const passes=row?.passes??row?.eligibility==='met';
  if(!row||row.unavailable||(!passes&&row.eligibility!=='blocked')){blocked.push({kind:'feat',reason:row?.unavailable?'feat-unreadable':'feat-unknown',slot:slot.key,name:entry.name});continue;}
  if(!passes){blocked.push({kind:'feat',reason:'feat-unmet',slot:slot.key,name:entry.name});continue;}
  const doc=await (deps.resolveDoc??defaultResolve)(entry);
  if(!doc){blocked.push({kind:'feat',reason:'feat-unreadable',slot:slot.key,name:entry.name});continue;}
  const open=openChoiceSets(doc,entry);
  if(open.length){
   // Offene Wahlen, die der Plan nicht trägt: lösbar am Handy, wenn PF2e Optionen liefert. Das Modul stellt die Frage dann beim Anlegen
   // (Frage in seiner Maske); nur wirklich nicht beantwortbare Wahlen (Ablegen per Drag and Drop ohne Liste, Fehler) sperren.
   let mode='desktop';
   try{const cls=await (deps.classifyFeat??defaultClassifyFeat)(actor,`Compendium.${entry.pack}.Item.${entry.id}`);mode=cls?.mode??'desktop';}catch{mode='desktop';}
   if(mode==='desktop')blocked.push({kind:'feat',reason:'feat-choice',slot:slot.key,name:entry.name,open:open.length});
   else (preview.liveChoices??=[]).push(entry.name);
  }
 }
 // Klassenmerkmale der Stufe: ohne Wahl legt PF2e sie selbst an, mit offener Wahl brauchen wir sie vorab (S2), sonst gesperrt.
 let features=[];
 try{features=await (deps.pendingFeatures??defaultPending)(actor,level);}catch{blocked.push({kind:'class',reason:'class-unreadable'});}
 const stored=deps.classChoices??(()=>{try{return readClassChoices(actor,user);}catch{return {};}})();
 const creates=[];
 for(const f of features){
  const sourceId=f.sourceId??f._stats?.compendiumSource??null;
  preview.classFeatures.push({name:f.name,sourceId});
  if(!sourceId||(!deps.classify&&!globalThis.fromUuid&&!deps.classFeatureStatus)){
   // ohne Quelle nur die Regeln des Merkmals selbst lesen
   if(openChoiceSets(f).length)blocked.push({kind:'class',reason:'class-choice',name:f.name});
   continue;
  }
  let st;
  try{st=await (deps.classFeatureStatus??((a,u)=>classFeatureStatus(a,u,{classify:deps.classify??defaultClassify,valid:deps.valid??defaultValid,stored:stored[u]??null})))(actor,sourceId);}
  catch{blocked.push({kind:'class',reason:'class-unreadable',name:f.name});continue;}
  if(st.status==='desktop')blocked.push({kind:'class',reason:'class-desktop',name:f.name});
  else if(st.status==='open')blocked.push({kind:'class',reason:'class-choice',name:f.name,uuid:sourceId});
  else if(st.status==='stale')blocked.push({kind:'class',reason:'class-stale',name:f.name,uuid:sourceId});
  else if(st.status==='ready')creates.push({feature:f,stored:st.stored??stored[sourceId]});
 }
 try{
  const sp=await (deps.prepareSpell??defaultSpell)(actor,level,{user});
  if(sp.status==='blocked')blocked.push({kind:'spells',reason:sp.reason??'spells-open',...(sp.open!=null?{open:sp.open}:{}),...(sp.spell?{name:sp.spell}:{})});
  else if(sp.status==='ok')preview.spells=sp.preview;
  if(sp.notes?.length)preview.spellNotes=sp.notes;
 }catch{blocked.push({kind:'spells',reason:'spells-unreadable'});}
 preview.hpGain=hpGainPreview(actor,preview.boosts??[],preview.manualBoosts);
 return {status:blocked.length?'blocked':'ready',level,blocked,preview,featureCreates:creates};
}

async function defaultInspect(actor){const {inspectPlanPrerequisites}=await import('./leveler-adapter.mjs');return inspectPlanPrerequisites(actor);}
async function defaultResolve(entry){const {readablePacks,getChoice}=await import('./compendium.mjs');const pack=readablePacks().find(p=>p.collection===entry.pack);if(!pack)return null;try{return await getChoice(pack,entry.id,['feat'],true);}catch{return null;}}
// Klassenmerkmale, die PF2e für die Stufe anlegen würde (wie CharacterPF2e._preUpdate: über der Stufe des Bogens, noch nicht per sourceId am Bogen).
async function defaultPending(actor,level){
 if(typeof actor?.class?.createGrantedItems!=='function')return [];
 const have=(actor.itemTypes?.feat??[]).filter(f=>f.category==='classfeature');
 const granted=await actor.class.createGrantedItems({level});
 return granted.filter(f=>Number(f.system?.level?.value)>level-1&&!have.some(h=>h.sourceId===f.sourceId));
}
async function defaultClassifyFeat(actor,uuid){const {inspectFeatChoices}=await import('./choice-options.mjs');return inspectFeatChoices(actor,uuid);}
async function defaultClassify(actor,uuid){const {inspectFeatChoices}=await import('./choice-options.mjs');return inspectFeatChoices(actor,uuid);}
async function defaultValid(actor,uuid,stored){const {storedChoicesStillValid}=await import('./choice-options.mjs');return storedChoicesStillValid(actor,uuid,stored);}
async function defaultSpell(actor,level,opts){const {prepareSpellStep}=await import('./spell-write.mjs');return prepareSpellStep(actor,level,opts);}
