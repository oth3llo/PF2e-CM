// Read-only Mobile Player adapter for the vendored PF2e Leveler 3.13.9 parser/checker.
// This is not a complete historical character simulator. In particular, never feed today's
// skill ranks or attributes to checks for an earlier level and call that a verified result.
import {checkPrerequisites} from './leveler-prerequisites-prerequisite-checker.mjs';
import {parseAllPrerequisiteNodes} from './leveler-prerequisites-parsers.mjs';
import {slugify} from './leveler-utils-pf2e-api.mjs';
import {normalizeSkillSlug} from './leveler-utils-skill-slugs.mjs';
import {currentBuildState,buildBounds} from './build-state.mjs';
import {passesRules,dedicationRuleEnabled} from './prerequisite-policy.mjs';
import {archetypeInfo,dedicationVerdict} from './dedication.mjs';
import {t} from './i18n.mjs';
import {projectSide,prefetchProjection,PROJECTED_TYPES,PROJECTED_EXT,PROVEN_EXT} from './build-projection.mjs';
import {currentLevel,readPlan,staleChoice,variantState} from './planner.mjs';
import {advancement,abilities,boostChoices,boostCount,hasHistoricalDrafts,draftImpact,skillRanks,isManual,manualMod} from './advancement.mjs';
import {englishPrerequisiteView} from './english-prerequisites.mjs';
import {accessVerdict} from './access.mjs';
import {boundsFor,skillCap,expertGrantsPossible} from './skill-interval.mjs';
import {projectAbilities,historicalSkillProjection,exactSkillRanks} from './historical-state.mjs';
import {skillRulesCovered,grantRanksAt} from './feat-choices.mjs';
import {readablePacks,getChoice,packMayHold,packRows} from './compendium.mjs';
import {whenBabeleReady,translatePackIndex} from './babele.mjs';
const slug=o=>typeof o?.slug==='string'?o.slug:typeof o?.system?.slug==='string'?o.system.slug:null;
// Subclass choices are named "Enigma" in the pack but required as "enigma muse" in prerequisite texts.
const SUBCLASS_SUFFIXES=['muse','order','instinct','racket','cause','hybrid-study','methodology','fatal-method','doctrine','research-field','bloodline','patron','mystery','school','style','way','innovation','conscious-mind','subconscious-mind','thesis'];
function addAliases(set,item){
 // The canonical slug is preferred. Recognize the stored bilingual label as well as
 // Babele's originalName; do not infer a translated name from a different document.
 const feature=item?.system?.category==='classfeature';
 for(const val of [slug(item),item?.name,item?.originalName,item?.flags?.babele?.originalName]){
  if(typeof val!=='string')continue;for(const label of val.split('/')){const k=slugify(label.trim());if(!k)continue;set.add(k);if(feature)for(const suffix of SUBCLASS_SUFFIXES)set.add(`${k}-${suffix}`);}
 }
}
function levelTaken(item){const n=item?.system?.level?.taken;return Number.isInteger(n)&&n>=1&&n<=20?n:null;}
// Does `feat` rest on a source that a creation draft replaces? (granted by it, or a class/ancestry feat of its kind)
export function dependsOnReplaced(actor,feat,creation){
 const roots=new Set(['ancestry','heritage','background','class'].filter(k=>creation?.[k]).map(k=>actor?.[k]?.id).filter(Boolean));
 // follow the grantedBy chain (feat <- class feature <- class)
 let node=feat;for(let i=0;i<6&&node;i++){
  const by=node.flags?.pf2e?.grantedBy?.id??node.flags?.system?.grantedBy?.id??null;
  if(!by)break;if(roots.has(by))return true;
  node=actor?.items?.get?.(by)??(actor?.items?.contents??[]).find(x=>x.id===by);
 }
 const category=String(feat?.system?.category??'');
 if(creation?.class&&(category==='class'||category==='classfeature'))return true;
 if((creation?.ancestry||creation?.heritage)&&(category==='ancestry'||category==='ancestryfeature'))return true;
 return false;
}
function leafTypes(node,map,aliases){if(!node)return;if(node.children){for(const c of node.children)leafTypes(c,map,aliases);}else if(node.child)leafTypes(node.child,map,aliases);else if(typeof node.text==='string'){if(!map.has(node.text))map.set(node.text,new Set());map.get(node.text).add(node.type??'unknown');if(typeof node.slug==='string'){if(!aliases.has(node.text))aliases.set(node.text,new Set());aliases.get(node.text).add(node.slug);}}}
export function prerequisiteContext(actor,level,{excludeSlot=null,excludeFeat=null,plan=null,adv=null,invalidKeys=new Set(),uncertainKeys=new Set(),catalogue=new Set(),unmodeledGrants=false,grantedFeats=new Set(),skillGrantsUnknown=false,retrainingSkillSafe=false,projection=null,plannedArch=null,removedIds=new Set(),user=globalThis.game?.user}={}){
 // `user` names whose plan is checked: a GM client reviewing a player's plan must pass the player, not itself.
 const live=currentLevel(actor);const draft=adv??advancement(actor,user);const entries=plan??readPlan(actor,user);
 // A retraining draft that swaps feats without skill or proficiency rules cannot change skill ranks, so it does not
 // make the skill state unknown (caller proves it from the feat documents).
 const retrainingOnly=hasHistoricalDrafts(actor,draft)&&!hasHistoricalDrafts(actor,{...draft,retraining:{}});
 const historic=level<live,changed=hasHistoricalDrafts(actor,draft)&&!(retrainingOnly&&retrainingSkillSafe),creation=draft.creation?.items??{};
 const baseKnown=!historic&&!changed&&Number.isInteger(live);
 // Per area: a stored draft only puts in doubt what it can change (draftImpact), so one boost draft no longer
 // turns every skill, language and proficiency check unknown. `baseKnown` stays as the all-areas value.
 const impact=draftImpact(actor,draft,{retrainingSkillSafe}),sheetBased=!historic&&Number.isInteger(live);
 const known={attributes:sheetBased&&!impact.attributes,skills:sheetBased&&!impact.skills,languages:sheetBased&&!impact.languages,proficiencies:sheetBased&&!impact.proficiencies};
 const feats=new Set(),classFeatures=new Set(),removedFeats=new Set(),possibleFeats=new Set();
 const track=(key,item,feature=false)=>{if(invalidKeys.has(key)){addAliases(removedFeats,item);return;}if(uncertainKeys.has(key)){addAliases(possibleFeats,item);return;}addAliases(feats,item);if(feature)addAliases(classFeatures,item);};
 const actual=(actor.items?.contents??[]);
 for(const feat of actual){
  if(feat.type!=='feat'&&feat.type!=='action')continue;
  if(feat.id===excludeFeat)continue;
  if(removedIds.has(feat.id)){addAliases(removedFeats,feat);continue;}
  const taken=levelTaken(feat);
  if(taken===null&&historic){addAliases(possibleFeats,feat);continue;}if(taken!==null&&taken>level){addAliases(removedFeats,feat);continue;}
  const replacement=draft.retraining?.[feat.id];
  if(replacement&&replacement.level<=level){addAliases(removedFeats,feat);track(feat.id,replacement);continue;}
  // A drafted ancestry, heritage, class or background only puts in doubt what depends on the replaced source:
  // feats it granted and the feats of its own kind. A skill or general feat stays certain.
  if(dependsOnReplaced(actor,feat,creation)){addAliases(possibleFeats,feat);continue;}
  track(feat.id,feat,String(feat.system?.category??'').includes('feature'));
 }
 for(const e of entries){if(e.slot===excludeSlot||e.level>level||staleChoice(actor,e))continue;track(e.slot,{name:e.name,slug:e.identity?.includes(':')?null:e.identity});}
 for(const k of grantedFeats)feats.add(k);
 // Native future class grants may supply a prerequisite, but are not yet simulated.
 if(!creation.class)for(const grant of Object.values(actor.class?.system?.items??{}))if(Number.isInteger(grant?.level)&&grant.level<=level)addAliases(possibleFeats,grant);
 for(const k of [...feats,...possibleFeats])removedFeats.delete(k);
 // A drafted class/ancestry may change the validity of all grants. No historical ranks are
 // invented; the state below intentionally contains only information that we can derive.
 const classSlug=creation.class?creation.class.slug:slug(actor.class);
 const ancestrySlug=creation.ancestry?creation.ancestry.slug:slug(actor.ancestry);
 const heritageSlug=creation.heritage?creation.heritage.slug:slug(actor.heritage);
 const backgroundSlug=creation.background?creation.background.slug:slug(actor.background);
 for(const k of [ancestrySlug,heritageSlug,backgroundSlug])if(k)feats.add(k);
 const classState=classSlug?{slug:classSlug,hp:creation.class?null:actor.class?.system?.hp}:null;
 const ancestryTraits=new Set(),heritageAliases=new Set();
 if(ancestrySlug)ancestryTraits.add(ancestrySlug);if(heritageSlug)heritageAliases.add(heritageSlug);
 if(!creation.ancestry)for(const tr of actor.ancestry?.system?.traits?.value??[])ancestryTraits.add(tr);
 const attributes={},skills={};const replay=projectAbilities(actor,draft,level);
 if(known.skills){
  const projected=skillRanks(actor,draft,level,(r,n)=>grantRanksAt(r,entries,n,e=>e.slot===excludeSlot||invalidKeys.has(e.slot)||uncertainKeys.has(e.slot)||staleChoice(actor,e)));const granted=projected.ranks;for(const [k,v] of Object.entries(granted))skills[normalizeSkillSlug(k)]=v;
  }
 if(known.attributes)for(const k of abilities){
  const source=actor.abilities?.[k]??actor.system?.abilities?.[k];
  const mod=isManual(actor)?manualMod(actor,k):source?.mod;if(!Number.isFinite(mod))continue;
  let value=mod;for(let n=live+1;n<=level;n++)if(boostChoices(actor,draft,n).includes(k))value+=value>=4?0.5:1;
  attributes[k]=Math.trunc(value);
 }
 // Past level of an unedited character: bound each skill rank instead of treating it as unknown.
 let skillBounds=null;
 if(historic&&!impact.skills&&Number.isInteger(live)){
  const fixed=new Set();for(const doc of [actor.class,actor.ancestry,actor.background])for(const k of doc?.system?.trainedSkills?.value??[])if(typeof k==='string')fixed.add(k);
  const gab=variantState().gab,boostLevels=[];for(let n=2;n<=20;n++)if(boostCount(n,gab)>0)boostLevels.push(n);
  const b=boundsFor(actor,level,live,{fixedTrained:fixed,increaseLevels:actor.class?.system?.skillIncreaseLevels?.value??[],boostLevels,plannedGrants:skillGrantsUnknown||unmodeledGrants});
  const norm=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[normalizeSkillSlug(k),v]));
  if(Object.keys(b.lo).length)skillBounds={lo:norm(b.lo),hi:norm(b.hi)};
 }
 // A skill draft (starting skills, earlier increases) or a past level without sheet bounds: the choices the draft
 // names are a lower bound (they were trained), the rank cap of the level is the upper bound. Never invented beyond that.
 if(!skillBounds&&Number.isInteger(live)&&(historic||impact.skills)){
  const proj=historicalSkillProjection(actor,draft,level),lo={},hi={};
  const skipEntry=e=>e.slot===excludeSlot||invalidKeys.has(e.slot)||uncertainKeys.has(e.slot)||staleChoice(actor,e);
  const items=actor.items?.contents??actor.items;
  const cap=skillCap(level,{expertGrants:expertGrantsPossible(items,level,{planned:skillGrantsUnknown||unmodeledGrants}),adept:slug(actor.class)==='thaumaturge'});
  // A complete plan (see exactSkillRanks) states every rank: what nobody trained is untrained.
  const exact=exactSkillRanks(actor,draft,level,{live,planned:skillGrantsUnknown||unmodeledGrants,grantsAt:(r,n)=>{grantRanksAt(r,entries,n,skipEntry);}});
  if(exact){for(const [k,rank] of Object.entries(exact)){const sl=normalizeSkillSlug(k);lo[sl]=rank;hi[sl]=rank;}}
  else{
   for(let n=1;n<=level;n++)grantRanksAt(proj.ranks,entries,n,skipEntry);
   for(const k of Object.keys(actor.skills??{})){const sl=normalizeSkillSlug(k),rank=Math.min(proj.ranks[k]??0,cap);lo[sl]=rank;hi[sl]=Math.max(cap,rank);}
  }
  if(Object.keys(lo).length)skillBounds={lo,hi};
 }
 if(replay.known)for(const k of abilities)attributes[k]=Math.trunc(replay.raw[k]);
 const attributesKnown=replay.known||(known.attributes&&level===live&&Object.keys(attributes).length===abilities.length);
 const languages=new Set();if(known.languages)for(const v of actor.system?.details?.languages?.value??[])if(typeof v==='string')languages.add(v);
 const buildKnown=known.proficiencies&&level===live&&!creation.class;let build={};if(buildKnown){try{build=currentBuildState(actor,classFeatures);}catch{build={};}}
 let buildBoundsState=null;if(!buildKnown&&!impact.proficiencies&&Number.isInteger(live)&&!creation.class){try{buildBoundsState=buildBounds(actor,level,live,classFeatures,{projection,unmodeled:unmodeledGrants||skillGrantsUnknown,project:projectSide});}catch{buildBoundsState=null;}}
 // Archetype dedication rule: the feats taken before this level (own and planned), see dedication.mjs.
 let archetypes=null;
 if(dedicationRuleEnabled()){
  const priors=[];let unreadable=false;
  const info=doc=>{try{return archetypeInfo(englishPrerequisiteView(doc).feat);}catch{return archetypeInfo(doc);}};
  for(const feat of actual){
   if(feat.type!=='feat'||feat.id===excludeFeat)continue;
   const taken=levelTaken(feat);
   const i=info(feat);
   // Class features, granted feats and the like carry no `level.taken`; only an archetype feat of unknown level is a gap.
   if(taken===null){if(i?.archetype)unreadable=true;continue;}
   if(taken>level||!i?.archetype)continue;
   if(draft.retraining?.[feat.id]||dependsOnReplaced(actor,feat,creation)){unreadable=true;continue;}
   priors.push(i);
  }
  for(const e of entries){
   if(e.slot===excludeSlot||e.level>level||staleChoice(actor,e)||invalidKeys.has(e.slot))continue;
   const i=plannedArch?.get?.(e.slot);if(i)priors.push(i);else unreadable=true;
   if(uncertainKeys.has(e.slot))unreadable=true;
  }
  archetypes={priors,unreadable};
 }
 return {archetypes,skillGrantsUnknown,buildBounds:buildBoundsState,buildKnown:buildKnown&&Object.keys(build).length>0,state:{level,classSlug,class:classState,classes:classState?[classState]:[],ancestrySlug,heritageSlug,backgroundSlug,ancestryTraits,ancestryFeatTraits:ancestryTraits,heritageAliases,feats,classFeatures,skills,attributes,languages,...build},actor,baseKnown,known,skillBounds,attributesKnown,historic,changed,removedFeats,possibleFeats,catalogue,unmodeledGrants,creationChanged:Object.values(creation).some(Boolean)};
}
// Do not use the upstream top-level `met` boolean as a complete certification: upstream
// explicitly treats some unknown leaves as non-blocking. Unknown or absent state must
// remain unknown here, and incomplete drafts must remain editable.
export function reviewPrerequisites(item,context){
 const report=reviewBase(item,context),ctx=context?.archetypes;
 if(!ctx||report.status==='missing')return report;
 let v;try{v=dedicationVerdict(archetypeInfo(item),ctx.priors,{unreadable:ctx.unreadable});}catch{return report;}
 if(!v.applies||v.status==='met')return report;
 const status=v.status==='unmet'?'unmet':'unknown';
 const check={text:'dedication rule',label:t('Archetype rule: take two other feats of your current archetype before a new dedication.'),type:'dedicationRule',status,...(status==='unknown'?{cause:'data'}:{})};
 const summary={met:0,unmet:0,unknown:0,...report.summary};summary[status]++;
 const eligibility=status==='unmet'?'blocked':report.eligibility==='blocked'?'blocked':'unknown';
 return {...report,status:'review',checks:[...report.checks,check],summary,eligibility};
}
function reviewBase(item,context){
 if(item?.isIdentified===false||(item?.system?.identification?.status&&item.system.identification.status!=='identified'))return {status:'missing',checks:[],summary:{met:0,unmet:0,unknown:1}};
 const raw=item?._source?.system?.prerequisites?.value;
 const entries=Array.isArray(raw)&&raw.length?raw:item?.system?.prerequisites?.value??raw;
 if(!Array.isArray(entries))return {status:'missing',checks:[],summary:{met:0,unmet:0,unknown:1}};
 if(entries.length===0)return {status:'none',checks:[],summary:{met:0,unmet:0,unknown:0}};
 try{
  // German texts parse worse: use the English originals where the table knows the feat. Everything
  // is evaluated on the English texts; check.label carries the translated text for display.
  const view=englishPrerequisiteView(item),subject=view.feat;
  const nodes=parseAllPrerequisiteNodes(subject),types=new Map(),aliases=new Map();for(const n of nodes)leafTypes(n,types,aliases);
  const upstream=checkPrerequisites(subject,context.state),checks=[];
  const bounds=context.skillBounds;const buildRuns=new Map();
  const lowRun=bounds?new Map(checkPrerequisites(subject,{...context.state,skills:bounds.lo}).results.map(r=>[r.text,r.met])):null;
  const highRun=bounds?new Map(checkPrerequisites(subject,{...context.state,skills:bounds.hi}).results.map(r=>[r.text,r.met])):null;
  // Retain every leaf the original checker evaluated, including unsupported/unknown leaves.
  for(const r of upstream.results??[]){
   const typeSet=types.get(r.text)??[...types].find(([text])=>String(r.text).startsWith(text+' (via '))?.[1]??new Set(['unknown']);
   const type=typeSet.size===1?[...typeSet][0]:'unknown';
   let usable=type==='level'&&Number.isInteger(context.state.level);
   if(type==='feat'||type==='classFeature'){const ids=aliases.get(r.text)??new Set([slugify(String(r.text??''))]);const exact=[...ids].length===1&&[...ids].every(k=>!context.possibleFeats?.has(k)&&(context.removedFeats?.has(k)||type==='feat'&&context.catalogue?.has(k)&&!context.unmodeledGrants));usable=r.met===true?![...ids].some(k=>context.possibleFeats?.has(k)):!context.creationChanged&&exact;} // Only an explicitly removed known source proves absence
   if(type==='classIdentity')usable=!!context.state.classSlug;
   if(type==='ancestry')usable=!!context.state.ancestrySlug;
   if(type==='heritage')usable=!!context.state.heritageSlug;
   if(type==='background')usable=!!context.state.backgroundSlug;
   const skillType=['skill','anySkill','recallKnowledgeSkill','assuranceRecallKnowledgeSkill'].includes(type);
   if(skillType)usable=context.known.skills&&Object.keys(context.state.skills).length>0&&(r.met===true||context.state.level===currentLevel(context.actor)||(context.state.level>currentLevel(context.actor)&&!context.skillGrantsUnknown&&!context.unmodeledGrants));
   // Past level: the lower bound proves, the upper bound refutes, in between stays unknown (see skill-interval.mjs).
   if(skillType&&bounds){const lo=lowRun.get(r.text)===true,hi=highRun.get(r.text)===false;checks.push({text:String(r.text??''),label:view.display(String(r.text??'')),type,status:lo?'met':hi?'unmet':'unknown',...(lo||hi?{}:{cause:'history'})});continue;}
   // Build state at another level: the lower bound proves (ranks and spellcasting only grow, see build-state.mjs), the upper bound refutes.
   const extKind=type==='extension'?nodeExt(nodes,r.text):null;
   const projectedExt=extKind!=null&&(PROJECTED_EXT.has(extKind)||PROVEN_EXT.has(extKind))&&context.buildBounds?.kind==='future';
   const boundType=projectedExt||(['proficiency','weaponFamilyProficiency','lore','sense','spellcastingState','divineFont','deityState','sanctificationState','subclassSpell','companionState'].includes(type)&&!(type==='spellcastingState'&&/innate|ancestry/i.test(String(r.text??''))));
   if(boundType&&!context.buildKnown&&context.buildBounds){
    const bb=context.buildBounds,proof=['proficiency','weaponFamilyProficiency'].includes(type)||bb.kind==='future';
    const run=side=>{if(!side)return null;if(!buildRuns.has(side))buildRuns.set(side,new Map(checkPrerequisites(subject,{...context.state,...side}).results.map(x=>[x.text,x.met])));return buildRuns.get(side);};
    // Future level: only what the projection models can be refuted (and only when the plan grants nothing unnamed).
    const hiSide=bb.kind==='future'?((PROJECTED_TYPES.has(type)||PROJECTED_EXT.has(extKind))?bb.projected:null):bb.hi;
    const lo=(proof||projectedExt)&&run(bb.lo)?.get(r.text)===true,hi=run(hiSide)?.get(r.text)===false;
    checks.push({text:String(r.text??''),label:view.display(String(r.text??'')),type,status:lo?'met':hi?'unmet':'unknown',...(lo||hi?{}:{cause:bb.kind==='future'?'future':'history'})});continue;
   }
   if(['proficiency','weaponFamilyProficiency','lore','deityState','sanctificationState','sense','divineFont','subclassSpell','companionState'].includes(type))usable=!!context.buildKnown;
   if(type==='spellcastingState')usable=!!context.buildKnown&&!/innate|ancestry/i.test(String(r.text??''));
   if(type==='classHp')usable=!!context.buildKnown&&Number.isFinite(context.state.class?.hp);
   // Own phrasings (prerequisite-extensions.mjs) read the build state of today: decided at the current level, and a
   // met result stays proven later (ranks, speeds, languages and slots only grow in a plan). Never refuted for a future level.
   if(type==='extension'){const ext=extKind;usable=ext==='languageCount'?!!context.known.languages&&(r.met===true||context.state.level===currentLevel(context.actor)):!!context.buildKnown;}
   if(type==='language')usable=!!context.known.languages&&(r.met===true||context.state.level===currentLevel(context.actor));
   if(type==='ability')usable=context.attributesKnown&&Object.keys(context.state.attributes).length===abilities.length;
   // Missing data, historical attributes/skills, subclass/equipment/spellcasting etc.
   // cannot be treated as false just because a default was used by an upstream matcher.
   const status=!usable||r.met==null?'unknown':r.met?'met':'unmet';
   checks.push({text:String(r.text??''),label:view.display(String(r.text??'')),type,status,...(status==='unknown'?{cause:r.met==null||!usable?(['skill','anySkill','recallKnowledgeSkill','assuranceRecallKnowledgeSkill'].includes(type)?(Number.isInteger(context.state.level)&&context.state.level>currentLevel(context.actor)?'future':'history'):type==='unknown'?'parser':(type==='feat'||type==='classFeature')&&![...(aliases.get(r.text)??[])].some(k=>context.catalogue?.has(k))?'catalogue':'data'):'data'}:{})});
  }
  if(!checks.length)return {status:'missing',checks:[],summary:{met:0,unmet:0,unknown:1}};
  const summary={met:0,unmet:0,unknown:0};for(const c of checks)summary[c.status]++;
  return {status:'review',checks,summary,upstreamTree:upstream.tree,eligibility:requirementVerdict(upstream.tree,checks)};
 }catch(error){console.warn('PF2e Mobile Player: Leveler preview unavailable',error);return {status:'missing',checks:[],summary:{met:0,unmet:0,unknown:1}};}
}
export function createLevelerEvaluator(actor,level,options={}){
 const context=prerequisiteContext(actor,level,options);const cache=new WeakMap();
 return item=>{if(!item||typeof item!=='object')return reviewPrerequisites(item,context);if(!cache.has(item))cache.set(item,reviewPrerequisites(item,context));return cache.get(item);};
}
const catalogueCache=new WeakMap();
const selectable=new Set(['class','general','skill','ancestry','classfeature']);
export async function knownFeatCatalogue(){
 await whenBabeleReady();
 const result=new Set();await Promise.all(readablePacks().filter(pack=>packMayHold(pack,['feat','action','heritage'])).map(async pack=>{
  try{let pending=catalogueCache.get(pack);if(!pending){pending=(async()=>{const rows=await packRows(pack);const names=new Set();for(const item of rows)if((item.type==='feat'&&selectable.has(item.system?.category)||item.type==='action'||item.type==='heritage')&&item.isIdentified!==false&&(!item.system?.identification?.status||item.system.identification.status==='identified'))addAliases(names,item);return names;})();catalogueCache.set(pack,pending);}
   const names=await pending;if(readablePacks().includes(pack))for(const k of names)result.add(k);
  }catch{catalogueCache.delete(pack);}
 }));return result;
}
// What a feat grants besides itself. A GrantItem with a literal compendium uuid grants a known item. A GrantItem whose
// target is not literal (chosen via ChoiceSet, templated) can add feats we cannot name, so absence stays unprovable then.
// A ChoiceSet alone only selects a value and grants nothing.
export function grantInfo(doc,choices=null){
 const slugs=new Set();if(!doc||!Array.isArray(doc.system?.rules))return {slugs,unknown:true,skills:true};
 let unknown=false,skills=false;
 // Skill rules count as unknown unless every one is a rank upgrade on a skill the player chose for this planned feat.
 if(doc.system.rules.some(r=>/skill|proficienc/i.test(String(r?.path??'')))&&!skillRulesCovered(doc,choices))skills=true;
 for(const r of doc.system.rules){
  if(r?.key!=='GrantItem')continue;
  const uuid=typeof r.uuid==='string'&&r.uuid.startsWith('Compendium.')?r.uuid:null;
  let target=null;try{target=uuid?globalThis.fromUuidSync?.(uuid):null;}catch{}
  const name=target?.slug??target?.system?.slug??(target?.name?slugify(String(target.name).split('/').pop()):null);
  if(!name){unknown=true;continue;}
  slugs.add(slugify(name));if(target?.name)for(const part of String(target.name).split('/')){const k=slugify(part.trim());if(k)slugs.add(k);}
 }
 return {slugs,unknown,skills};
}
function mayGrantUnknown(doc){return grantInfo(doc).unknown;}
// Resolve the stored documents once; replay checks in level order so that
// an invalid prerequisite cannot incorrectly validate a dependent later feat.
// Same-level planned dependencies are not assigned an invented acquisition order.
export async function inspectPlanPrerequisites(actor,knownNames=null,user=globalThis.game?.user,{removedIds=new Set()}={}){
 const entries=readPlan(actor,user),adv=advancement(actor,user),packs=new Map(readablePacks().map(p=>[p.collection,p])),jobs=[];
 const resolve=async e=>{try{return await getChoice(packs.get(e.pack),e.id,['feat']);}catch{return null;}};
 const missing=()=>({status:'missing',checks:[],summary:{met:0,unmet:0,unknown:1}});
 for(const feat of actor.items?.contents??[]){
  if(feat.type!=='feat'||removedIds.has(feat.id))continue;const level=levelTaken(feat);
  if(level===null||level>currentLevel(actor)){jobs.push(Promise.resolve({key:feat.id,level:null,name:feat.name,doc:null,report:missing()}));continue;}
  const replacement=adv.retraining?.[feat.id];jobs.push((async()=>({key:feat.id,level,name:replacement?.name??feat.name,doc:replacement?await resolve(replacement):feat,planned:!!replacement,excludeFeat:feat.id}))());
 }
 for(const e of entries)jobs.push((async()=>({key:e.slot,level:e.level,name:e.name,choices:e.choices,doc:staleChoice(actor,e)?null:await resolve(e),stale:staleChoice(actor,e),planned:true,excludeSlot:e.slot}))());
 const catalogue=knownNames??await knownFeatCatalogue();
 const candidates=(await Promise.all(jobs)).sort((a,b)=>(a.level??99)-(b.level??99)||String(a.name).localeCompare(String(b.name)));
 const invalidKeys=new Set(),uncertainKeys=new Set(),result=[];
 const plannedArch=new Map(candidates.filter(r=>r.planned&&r.doc).map(r=>[r.key,archInfoOf(r.doc,r.level)]));
 for(let level=1;level<=20;level++){
  const retrainSafe=Object.keys(adv.retraining??{}).every(key=>{const row=candidates.find(r=>r.key===key);const orig=(actor.items?.contents??[]).find(i=>i.id===key);const g=grantInfo(row?.doc),og=grantInfo(orig);return row&&row.doc&&!g.unknown&&!g.skills&&!og.unknown&&!og.skills;});
  const group=candidates.filter(r=>r.level===level);const sameLevel=new Set([...uncertainKeys,...group.filter(r=>r.planned).map(r=>r.key)]);const evaluated=[];
  for(const row of group){
   const priors=candidates.filter(r=>r.planned&&r.key!==row.key&&r.level<=level&&!invalidKeys.has(r.key)).map(r=>({r,g:grantInfo(r.doc,r.choices)}));
   const unmodeledGrants=priors.some(x=>x.g.unknown),skillGrantsUnknown=priors.some(x=>x.g.skills),grantedFeats=new Set(priors.flatMap(x=>[...x.g.slugs]));
   const context=prerequisiteContext(actor,level,{plan:entries,adv,excludeSlot:row.excludeSlot,excludeFeat:row.excludeFeat,invalidKeys,uncertainKeys:sameLevel,catalogue,unmodeledGrants,grantedFeats,skillGrantsUnknown,retrainingSkillSafe:retrainSafe,plannedArch,removedIds});
   const report=row.doc?reviewPrerequisites(row.doc,context):missing();
   // Missing/rare/unresolved plan entries must not serve as confirmed prior feats.
   const eligibility=row.stale||report.eligibility==='blocked'?'blocked':row.doc&&(report.status==='none'||report.eligibility==='met')&&(!row.planned||accessVerdict(row.doc).granted)?'met':'unknown';
   // passes: selectable under the world setting (unreadable checks stay open, a clear no blocks only while enforced); access and a missing document still block.
   const passes=!!row.doc&&!row.stale&&(!row.planned||accessVerdict(row.doc).granted)&&(report.status==='none'||passesRules(report.eligibility));
   const grants=grantInfo(row.doc,row.choices);
   evaluated.push({...row,arch:plannedArch.get(row.key)??null,passes,grantUnknown:grants.unknown,grantSkills:grants.skills,grantSlugs:[...grants.slugs],report,eligibility,access:row.doc?accessVerdict(row.doc):null,unavailable:!row.doc});
  }
  for(const row of evaluated){if(row.eligibility==='blocked')invalidKeys.add(row.key);else if(row.eligibility==='unknown')uncertainKeys.add(row.key);result.push(row);}
 }
 for(const row of candidates.filter(r=>r.level==null||r.level<1||r.level>20))result.push({...row,eligibility:'unknown',report:row.report??missing(),unavailable:!row.doc});
 return result.map(({doc,excludeFeat,excludeSlot,...row})=>row);
}
// Candidate checks use only the results of preceding levels (or definite
// same-level choices), not a manually triggered review dialog.
export async function timelineOptions(actor,level,options={}){
 const catalogue=await knownFeatCatalogue(),rows=await inspectPlanPrerequisites(actor,catalogue,options.user);const invalidKeys=new Set(),uncertainKeys=new Set();
 for(const row of rows){if(row.key===options.excludeSlot||row.key===options.excludeFeat||row.level==null||row.level>level)continue;if(row.eligibility==='blocked'&&row.level<level)invalidKeys.add(row.key);else if(row.eligibility!=='met'||row.level===level&&row.planned)uncertainKeys.add(row.key);}
 // A planned feat that may grant unnamed feats (ChoiceSet, non-literal GrantItem) makes absence unprovable; literal grants count as owned.
 const priors=rows.filter(r=>r.planned&&r.key!==options.excludeSlot&&r.key!==options.excludeFeat&&r.level!=null&&r.level<=level&&!invalidKeys.has(r.key));
 const unmodeledGrants=priors.some(r=>r.grantUnknown!==false),skillGrantsUnknown=priors.some(r=>r.grantSkills!==false),grantedFeats=new Set(priors.flatMap(r=>r.grantSlugs??[]));
 const draft=advancement(actor,options.user);const retrainingSkillSafe=Object.keys(draft.retraining??{}).every(key=>{const row=rows.find(r=>r.key===key);const orig=actor.items?.get?.(key)??(actor.items?.contents??[]).find(i=>i.id===key);const og=grantInfo(orig);return row&&row.grantUnknown===false&&row.grantSkills===false&&!og.unknown&&!og.skills;});
 let projection=null;try{projection=await prefetchProjection(actor,level,currentLevel(actor),rows.filter(r=>r.key!==options.excludeSlot&&r.key!==options.excludeFeat&&!invalidKeys.has(r.key)));}catch(error){console.warn('PF2e Mobile Player: build projection unavailable',error);}
 const plannedArch=new Map(rows.filter(r=>r.planned&&r.arch&&!invalidKeys.has(r.key)&&r.key!==options.excludeSlot&&r.key!==options.excludeFeat).map(r=>[r.key,r.arch]));
 return {...options,plannedArch,invalidKeys,uncertainKeys,catalogue,unmodeledGrants,grantedFeats,skillGrantsUnknown,retrainingSkillSafe,projection};
}

function archInfoOf(doc,level){try{return archetypeInfo(englishPrerequisiteView(doc).feat,{level});}catch{return archetypeInfo(doc,{level});}}
function nodeExt(nodes,text){let found=null;const walk=n=>{if(!n||found)return;if(n.children)n.children.forEach(walk);else if(n.child)walk(n.child);else if((n.result?.text??n.text)===text&&n.ext)found=n.ext;};nodes.forEach(walk);return found;}
export function requirementVerdict(tree,checks){
 const visit=n=>{if(!n)return null;if(n.kind==='leaf'){const matching=checks.filter(c=>c.text===(n.result?.text??n.text));return matching.length&&matching.every(c=>c.status==='met')?true:matching.length&&matching.every(c=>c.status==='unmet')?false:null;}if(n.kind==='not'){const x=visit(n.child);return x===null?null:!x;}const vals=(n.children??[]).map(visit);if(!vals.length)return null;if(n.kind==='all')return vals.includes(false)?false:vals.every(x=>x===true)?true:null;if(n.kind==='any')return vals.includes(true)?true:vals.every(x=>x===false)?false:null;return null;};
 const result=visit(tree);return result===false?'blocked':result===true?'met':'unknown';
}
