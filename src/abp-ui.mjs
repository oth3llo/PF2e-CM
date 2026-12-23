// Automatic Bonus Progression panels. Dependencies are passed in so this file stays free of main.mjs internals.
import {readAbpPlan,abpSkillOpen,abpSkillChoices,saveAbpSkill,saveAbpApex} from './abp-plan.mjs';
import {ABP_SKILL_STEPS,abpBenefits,abpSkillPotency,validApex,ABILITIES} from './variants.mjs';
// ctx: {el,button,line,act,t,skillName,attributeLabel,skills:[slug...], mod:(attr)=>number|null}
export function abpTiles(ctx,a,level,tileFn,openSheet){
 const tiles=[];
 let plan;try{plan=readAbpPlan(a);}catch{return tiles;}
 const {t}=ctx;
 if(ABP_SKILL_STEPS[level])tiles.push(tileFn(t('Skill potency'),abpSkillOpen(plan,level),()=>openSheet('abp-skills-'+level,t('Skill potency')+` · ${t('Character level')} ${level}`,(body,a2)=>skillPotencyPanel(ctx,body,a2,level))));
 if(level===17)tiles.push(tileFn(t('Attribute apex'),plan.apex?0:1,()=>openSheet('abp-apex',t('Attribute apex'),(body,a2)=>apexPanel(ctx,body,a2))));
 return tiles;
}
export function skillPotencyPanel(ctx,body,a,level){
 const {el,button,line,act,t,skillName}=ctx,plan=readAbpPlan(a),spec=ABP_SKILL_STEPS[level],entry=plan.skills[level]??{};
 const b=abpBenefits(level);
 line(body,t('Skill potency'),b.skills.map(x=>`+${x}`).join(' '));
 body.append(el('small','mp-muted',t('The PF2e character sheet does not apply skill potency. This list only plans which skills get it.')));
 const slot=(kind,i,label)=>{
  const current=entry[kind]?.[i]??null,choices=abpSkillChoices(plan,level,kind,i,ctx.skills);
  const row=el('div','mp-sheet-actions'),sel=el('select','mp-select');sel.setAttribute('aria-label',label);
  const none=el('option','',t('Not selected'));none.value='';sel.append(none);
  for(const s of new Set([...(current?[current]:[]),...choices])){const o=el('option','',skillName(a,s));o.value=s;o.selected=s===current;sel.append(o);}
  sel.addEventListener('change',()=>act(()=>saveAbpSkill(a,level,kind,i,sel.value||null,ctx.skills)));
  body.append(el('small','mp-muted',label),sel);
 };
 for(let i=0;i<spec.add;i++)slot('add',i,t('New skill at +1'));
 spec.raise.forEach((from,i)=>slot('raise',i,t('Raise a skill from +{from} to +{to}',{from,to:from+1})));
 const {errors}=abpSkillPotency(plan.skills,level);
 if(errors.some(e=>!['add-count','raise-count','table-mismatch'].includes(e.code)))body.append(el('small','mp-plan-review',t('An earlier choice no longer fits this step.')));
}
export function apexPanel(ctx,body,a){
 const {el,line,act,t,attributeLabel}=ctx,plan=readAbpPlan(a);
 body.append(el('small','mp-muted',t('Level 17: one attribute modifier rises by 1 or to +4, whichever is higher.')));
 const sel=el('select','mp-select');sel.setAttribute('aria-label',t('Attribute apex'));
 const none=el('option','',t('Not selected'));none.value='';sel.append(none);
 for(const k of ABILITIES){const m=ctx.mod?.(k),o=el('option','',attributeLabel(k)+(Number.isFinite(m)?` (${m>=0?'+':''}${m} → +${Math.max(m+1,4)})`:''));o.value=k;o.selected=k===plan.apex;sel.append(o);}
 sel.addEventListener('change',()=>act(()=>saveAbpApex(a,sel.value||null,17)));
 body.append(sel);
 const onSheet=a?.system?.build?.attributes?.apex;if(onSheet&&validApex(onSheet,17))line(body,t('On the sheet'),attributeLabel(onSheet));
}
