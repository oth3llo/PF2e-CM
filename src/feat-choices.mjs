// Skill choices of planned feats (ChoiceSet on skills, e.g. Skill Training, Natural Skill, Assurance).
// Pure rules: no Foundry globals, no storage. The plan stores the specs and the chosen skills; this file
// reads feat rule data, checks a pick against the skill ranks it is given and applies granted ranks.
export const SKILLS=['acrobatics','arcana','athletics','crafting','deception','diplomacy','intimidation','medicine','nature','occultism','performance','religion','society','stealth','survival','thievery'];
// Rank grants in PF2e feat data: system.skills.{item|flags.system.rulesSelections.<flag>}.rank
const FLAG_PATH=/^system\.skills\.\{item\|flags\.(?:system|pf2e)\.rulesSelections\.([\w-]+)\}\.rank$/;
// {eq:n} | {gte:n} | {} (no restriction) | null (predicate we cannot evaluate)
function constraintOf(pred){
 if(pred==null)return {};
 if(!Array.isArray(pred))return null;
 if(!pred.length)return {};
 if(pred.length>1)return null;
 const p=pred[0];
 if(typeof p==='string'){const m=p.match(/^skill:(?:\{choice\|value\}|[a-z]+):rank:(\d)$/);return m?{eq:Number(m[1])}:null;}
 if(p&&typeof p==='object'&&Array.isArray(p.gte)&&p.gte.length===2&&typeof p.gte[0]==='string'&&Number.isInteger(p.gte[1])){const m=p.gte[0].match(/^skill:(?:\{choice\|value\}|[a-z]+):rank$/);return m?{gte:p.gte[1]}:null;}
 return null;
}
function isSkillSet(r){
 if(r?.key!=='ChoiceSet'||typeof r.flag!=='string')return false;
 const c=r.choices;
 if(c&&typeof c==='object'&&!Array.isArray(c))return c.config==='skills';
 return Array.isArray(c)&&c.length>0&&c.every(x=>x&&typeof x==='object'&&SKILLS.includes(x.value));
}
// Number of skill choices an item (class, background, heritage ...) lets the player make.
export function countSkillChoiceSets(rules){return Array.isArray(rules)?rules.filter(isSkillSet).length:0;}
// One spec per skill ChoiceSet of the feat. A ChoiceSet that depends on a rule predicate is not read (stays unknown).
export function skillChoiceSpecs(doc){
 const rules=Array.isArray(doc?.system?.rules)?doc.system.rules:[];
 const specs=[];
 for(const r of rules){
  if(!isSkillSet(r)||r.predicate)continue;
  const c=r.choices;let allowed=null,constraint;
  if(Array.isArray(c)){
   allowed=c.map(x=>x.value);
   const parts=c.map(x=>constraintOf(x.predicate));
   constraint=parts.every(x=>x&&JSON.stringify(x)===JSON.stringify(parts[0]))?parts[0]:null;
  }else constraint=constraintOf(c.predicate);
  let rank=null;
  for(const e of rules){
   const m=e?.key==='ActiveEffectLike'&&typeof e.path==='string'?e.path.match(FLAG_PATH):null;
   if(!m||m[1]!==r.flag||e.mode!=='upgrade'||e.predicate||!Number.isInteger(e.value)||e.value<1||e.value>4)continue;
   rank=Math.max(rank??0,e.value);
  }
  specs.push({flag:r.flag,allowed,...(constraint??{}),unchecked:constraint===null,rank});
 }
 return specs;
}
// Non-skill choices of a feat: a ChoiceSet with a fixed list of values (resistance type, sense, ...) without a rule
// predicate. Saving throws are fixed too. Choices that open a compendium, owned items or other config lists are not read.
const SAVES=[{value:'fortitude',label:'PF2E.SavesFortitude'},{value:'reflex',label:'PF2E.SavesReflex'},{value:'will',label:'PF2E.SavesWill'}];
// Lists that PF2e keeps in its configuration (CONFIG.PF2E.<name>): the values are read when the choice is shown.
const CONFIG_LISTS=['weaponGroups','baseWeaponTypes'];
// Options of a spec; config lists are resolved from the PF2e configuration object that the caller passes in.
export function specOptions(spec,pf2eConfig=null){
 if(!spec?.config)return Array.isArray(spec?.options)?spec.options:[];
 const list=pf2eConfig?.[spec.config];
 if(!list||typeof list!=='object')return [];
 return Object.entries(list).map(([value,label])=>({value,label:typeof label==='string'?label:String(label?.label??value)}));
}
export function optionChoiceSpecs(doc){
 const rules=Array.isArray(doc?.system?.rules)?doc.system.rules:[];
 const specs=[];
 rules.forEach((r,i)=>{
  if(r?.key!=='ChoiceSet'||r.predicate||isSkillSet(r))return;
  const c=r.choices;let options=null;
  if(Array.isArray(c))options=c.filter(x=>x&&typeof x.value==='string'&&x.value&&!x.predicate).map(x=>({value:x.value,label:String(x.label??x.value)}));
  else if(c?.config==='saves'&&!c.predicate)options=SAVES;
  else if(CONFIG_LISTS.includes(c?.config)&&!c.predicate)options=[];
  if(!options||(!options.length&&!CONFIG_LISTS.includes(c?.config))||(Array.isArray(c)&&options.length!==c.length))return;
  const flag=typeof r.flag==='string'&&r.flag?r.flag:typeof r.rollOption==='string'&&r.rollOption?r.rollOption:`choice${i}`;
  if(specs.some(x=>x.flag===flag))return;
  specs.push({flag,prompt:typeof r.prompt==='string'?r.prompt:'',options,...(CONFIG_LISTS.includes(c?.config)?{config:c.config}:{})});
 });
 return specs;
}
export function optionsComplete(specs,choices){
 return Array.isArray(specs)&&specs.length>0&&specs.every(s=>typeof choices?.[s.flag]==='string'&&choices[s.flag]&&(s.config||s.options.some(o=>o.value===choices[s.flag])));
}
// ranks===null: ranks are not known, so a pick cannot be refused for its current rank.
export function specAllows(spec,skill,ranks=null){
 if(!SKILLS.includes(skill)||Array.isArray(spec?.allowed)&&!spec.allowed.includes(skill))return false;
 if(spec.unchecked||!ranks)return true;
 const r=Number.isFinite(ranks[skill])?ranks[skill]:0;
 if(Number.isInteger(spec.eq))return r===spec.eq;
 if(Number.isInteger(spec.gte))return r>=spec.gte;
 return true;
}
export function choicesComplete(specs,choices){
 return Array.isArray(specs)&&specs.length>0&&specs.every(s=>typeof choices?.[s.flag]==='string'&&SKILLS.includes(choices[s.flag])&&(!Array.isArray(s.allowed)||s.allowed.includes(choices[s.flag])));
}
// True when every skill or proficiency rule of the feat is a rank upgrade whose skill the player has chosen.
export function skillRulesCovered(doc,choices){
 const rules=Array.isArray(doc?.system?.rules)?doc.system.rules:[];
 const specs=skillChoiceSpecs(doc);
 for(const r of rules){
  const path=String(r?.path??'');
  if(!/skill|proficienc/i.test(path))continue;
  const m=r.key==='ActiveEffectLike'?path.match(FLAG_PATH):null;
  const spec=m?specs.find(s=>s.flag===m[1]):null;
  if(!m||!spec||r.mode!=='upgrade'||r.predicate||!Number.isInteger(r.value)||!choicesComplete([spec],choices))return false;
 }
 return true;
}
// Rank grants of the planned feats of exactly one level, applied in place. Called by skillRanks at the start of each
// level, before that level's skill increases, so a later increase builds on the granted rank instead of being
// swallowed by it. A grant is skipped when its chosen skill no longer fits the feat (e.g. already trained by then).
export function grantRanksAt(ranks,entries,level,skip=()=>false){
 for(const e of (entries??[]).filter(e=>e&&e.level===level&&Array.isArray(e.skillSpecs)&&!skip(e)))for(const spec of e.skillSpecs){
  const skill=e.choices?.[spec.flag];
  if(spec.rank==null||typeof skill!=='string'||!specAllows(spec,skill,ranks))continue;
  ranks[skill]=Math.max(ranks[skill]??0,spec.rank);
 }
 return ranks;
}
