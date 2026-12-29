// Companion development (draft, read only): compares what the master has with what the companion carries.
// PF2e 8.7.2 and PF2e Companion Compendia keep no link between the two and no automation across actors:
// the player drags the counterpart item onto the companion. Rules gathered from the packs (see
// plans/Begleiter-Eidolon-plan.md, section 12). Pure functions, no Foundry globals.
import {slugOf} from './access.mjs';
import {companionKind} from './companions.mjs';

const itemsOf=a=>Array.from(a?.items?.contents??a?.items??[]);
const feats=a=>itemsOf(a).filter(i=>i.type==='feat');
const traitsOf=i=>Array.from(i?.system?.traits?.value??[]);
const levelOf=a=>{const v=a?.level??a?.system?.details?.level?.value;return Number.isFinite(v)?v:null;};

// Summoner evolution feats that have a "(CC)" counterpart in AC-Evolution-Feats. Master slug -> companion slug.
const CC_EVOLUTION=['advanced-weaponry','alacritous-action','amphibious-form','blood-frenzy','bloodletting-claws','burrowing-form','constricting-hold','defend-summoner','dual-energy-heart','eidolons-retort','eidolons-wrath','energy-heart','energy-resistance','ever-vigilant-senses','expanded-senses','glider-form','grasping-limbs','hulking-size','magical-adept','magical-master','magical-understudy','miniaturize','nimble-form','phase-out','pushing-attack','ranged-combatant','resilient-shell','shrink-down','spell-repelling-form','steed-form','towering-size','vibration-sense','weighty-impact'];
export const EVOLUTION_COUNTERPART=Object.freeze({...Object.fromEntries(CC_EVOLUTION.map(s=>[s,`${s}-cc`])),'nimble-form':'nimble-form','eidolons-trample':'trample-cc','summoner-dedication':'summoner-dedication-adjustment-cc'});

// Eidolon class features that sit on the eidolon actor, with the level that grants them.
export const EIDOLON_FEATURES=Object.freeze([
 {slug:'shared-vigilance',level:3},{slug:'eidolon-unarmed-expertise',level:5},{slug:'eidolon-symbiosis',level:7},{slug:'eidolon-weapon-specialization',level:7},
 {slug:'shared-reflexes',level:9},{slug:'eidolon-defensive-expertise',level:11},{slug:'eidolon-unarmed-mastery',level:13},{slug:'greater-eidolon-specialization',level:15},
 {slug:'shared-resolve',level:15},{slug:'eidolon-transcendence',level:17},{slug:'eidolon-defensive-mastery',level:19}]);
export const EIDOLON_BOOSTS=Object.freeze([{level:5,slug:'eidolon-ability-boosts-5th'},{level:10,slug:'eidolon-ability-boosts-10th'},{level:15,slug:'eidolon-ability-boosts-15th'},{level:20,slug:'eidolon-ability-boosts-20th'}]);

// Animal companion advancement: master feat slugs -> counterpart(s) on the companion.
const MATURE=['mature-animal-companion-druid','mature-animal-companion-ranger'];
const INCREDIBLE=['incredible-companion-druid','incredible-companion-ranger'];
const SPECIALIZED=['specialized-companion-druid','specialized-companion-ranger'];
export const ANIMAL_MATURE='mature-animal-companion';
export const ANIMAL_INCREDIBLE=Object.freeze(['nimble-animal-companion','savage-animal-companion','indomitable-animal-companion']);
export const ANIMAL_SPECIALIZED='specialized-animal-companion';
export const ANIMAL_SPECIALIZATIONS=Object.freeze(['ambusher','auspice','auspicious-mount','billowing-wings','bully','daredevil','deep-diver','ferocious-charge','genie-touched-companion','heightened-instincts','natures-precision','peerless-mascot','racer','running-kick','shade','sinking-jaws','steadfast-strider','sweeping-tail','tracker','vicious-rend','wildfire-scorcher','wind-chaser','wrecker']);
// Master feats on animal companion chains without an automation counterpart: shown as a hint only.
export const ANIMAL_NO_COUNTERPART=Object.freeze(['apex-companion','masterful-companion','companions-cry','enlarge-companion','stealthy-companion']);

const row=(id,kind,state,extra={})=>({id,kind,state,...extra});
const has=(slugs,s)=>slugs.has(s);

// state: 'ok' (present), 'missing' (expected, absent), 'open' (present but a choice is missing), 'none' (no counterpart exists: rules text only), 'info'.
export function eidolonRows(master,comp){
 const rows=[];const cslugs=new Set(feats(comp).map(slugOf));const lvl=levelOf(comp);
 for(const f of EIDOLON_FEATURES)if(lvl!==null&&lvl>=f.level)rows.push(row(`feature:${f.slug}`,'feature',has(cslugs,f.slug)?'ok':'missing',{slug:f.slug,level:f.level}));
 for(const b of EIDOLON_BOOSTS){if(lvl===null||lvl<b.level)continue;
  const item=feats(comp).find(i=>slugOf(i)===b.slug);
  if(!item){rows.push(row(`boost:${b.level}`,'boost','missing',{slug:b.slug,level:b.level}));continue;}
  const kids=feats(comp).filter(i=>i.grantedBy?.id===item.id||i.flags?.pf2e?.grantedBy?.id===item.id).length;
  rows.push(row(`boost:${b.level}`,'boost',kids>=4?'ok':'open',{slug:b.slug,level:b.level,chosen:kids,needed:4}));}
 const mslugs=feats(master);
 const evolutions=mslugs.filter(i=>traitsOf(i).includes('evolution')||slugOf(i)==='summoner-dedication');
 for(const m of evolutions){const slug=slugOf(m);const cc=EVOLUTION_COUNTERPART[slug];
  rows.push(cc?row(`evolution:${slug}`,'evolution',has(cslugs,cc)?'ok':'missing',{master:slug,slug:cc,level:m.system?.level?.taken??m.system?.level?.value})
   :row(`evolution:${slug}`,'evolution','none',{master:slug,level:m.system?.level?.taken??m.system?.level?.value}));}
 return rows;
}

export function animalRows(master,comp){
 const rows=[];const mslugs=feats(master).map(slugOf);const cslugs=feats(comp).map(slugOf);const cset=new Set(cslugs);
 if(mslugs.some(s=>MATURE.includes(s)))rows.push(row('animal:mature','mature',cset.has(ANIMAL_MATURE)?'ok':'missing',{slug:ANIMAL_MATURE}));
 if(mslugs.some(s=>INCREDIBLE.includes(s))){const got=ANIMAL_INCREDIBLE.filter(s=>cset.has(s));rows.push(row('animal:incredible','incredible',got.length?'ok':'missing',{slug:ANIMAL_INCREDIBLE[0],choices:[...ANIMAL_INCREDIBLE],got}));}
 const n=mslugs.filter(s=>SPECIALIZED.includes(s)).length;
 if(n){rows.push(row('animal:specialized','specialized',cset.has(ANIMAL_SPECIALIZED)?'ok':'missing',{slug:ANIMAL_SPECIALIZED}));
  const have=cslugs.filter(s=>ANIMAL_SPECIALIZATIONS.includes(s)).length;
  rows.push(row('animal:specializations','specialization',have>=n?'ok':'missing',{expected:n,have}));}
 for(const s of new Set(mslugs.filter(s=>ANIMAL_NO_COUNTERPART.includes(s))))rows.push(row(`animal:hint:${s}`,'hint','none',{master:s}));
 return rows;
}

// Everything the Pets panel shows for one companion. Other companion kinds (constructs, steeds) get the level row only.
export function companionDevRows(master,comp){
 const rows=[];const ml=levelOf(master),cl=levelOf(comp);
 if(ml!==null&&cl!==null)rows.push(row('level','level',ml===cl?'ok':ml>cl?'missing':'info',{master:ml,companion:cl}));
 const kind=companionKind(comp);
 if(kind==='eidolon')rows.push(...eidolonRows(master,comp));
 else if(kind==='animal')rows.push(...animalRows(master,comp));
 return rows;
}
export const devSummary=rows=>({missing:rows.filter(r=>r.state==='missing').length,open:rows.filter(r=>r.state==='open').length,ok:rows.filter(r=>r.state==='ok').length,none:rows.filter(r=>r.state==='none').length});

// Readable name for a row's expected item: "alacritous-action-cc" -> "Alacritous Action (CC)".
export function devItemName(slug){
 const cc=/-cc$/.test(slug);const base=String(slug??'').replace(/-cc$/,'').split('-').map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(' ');
 return cc?`${base} (CC)`:base;
}
