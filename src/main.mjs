// Optional rules engine: never make ordinary startup depend on Leveler.
import {loadLeveler, safeLevelerEvaluator} from './leveler-loader.mjs';
import {rarityMarker} from './rarity.mjs';
import {actionGlyph,levelBadge,costOf} from './row-badges.mjs';
import {openPastSlots,validatePastFeat,writePastFeat} from './past-feat.mjs';
import {checkSwap,swapFeat,dropDraft} from './swap-feat.mjs';
import {archetypeGate,ownedFacts} from './archetype-gate.mjs';
import {writeEnabled as pastWriteEnabled} from './build-write.mjs';
import {enforcePrerequisites,passesRules,ENFORCE_KEY,DEDICATION_KEY} from './prerequisite-policy.mjs';
import {ANCESTRY_FILTER_KEY} from './ancestry-access.mjs';
import {projectAbilities,historicalSkillProjection,initialSkillBudget,intSkillOwed} from './historical-state.mjs';
import {saveIntLanguages,abilities,boostCount,boostChoices,sourceBoostChoices,hasHistoricalDrafts,advancement,skillRanks,saveAdvancement,resetAdvancement,creationTypes,creationCandidateMatches,saveCreationItem,resetCreationItem,creationSlotChoices,saveCreationBoost,resetCreationBoosts,saveInitialSkills,saveIntSkills,retrainingMatches,retrainingCandidateMatches,saveRetraining,removeRetraining} from './advancement.mjs';
import {currentLevel,variantState,levelSlots,levelFeatures,skillIncreaseCount,candidateMatches,validateCandidate,readPlan,saveChoice,removeChoice,staleChoice,saveSkillChoice,saveOptionChoice,featsWithoutLevel} from './planner.mjs';
import {SKILLS,skillChoiceSpecs,specAllows,choicesComplete,optionsComplete,specOptions,grantRanksAt} from './feat-choices.mjs';
import {structuredDescription} from './description.mjs';
import {setPlayerLanguage} from './language.mjs';
import {THEME_KEY,THEMES,readTheme,applyTheme,saveTheme} from './theme.mjs';
import {packMayHold,equipmentTypes,bilingualIndexNames,shouldAutoOpen,readablePacks,searchIndex,getChoice,addEquipment,descriptionText,enrichedDescription,readableRuleText,filterChoices,rankFeats,indexDisplayNames,matchesSearch} from './compendium.mjs';
import {takeSnapshot,listSnapshots,unpack,diffSummary,restoreSnapshot,dailyIfDue,downloadName,canBackup} from './backup.mjs';
import {createTargetApp} from './target-ui.mjs';
import {createXpApproveApp,showXpNotice} from './xp-ui.mjs';
import {xpState,xpEnabled,addXp,parseGain} from './xp.mjs';
import {abpTiles} from './abp-ui.mjs';
import {readSecondClass,saveSecondClass} from './dual-plan.mjs';
import {createGmOverviewApp,showOverviewOnLogin} from './gm-overview-ui.mjs';
import {setupComplete,DONE_KEY} from './setup-gate.mjs';
import {createSetupApp,showSetupOnLogin} from './setup-ui.mjs';
import {levelsPending,readTarget,targetLevelFor} from './target-level.mjs';
import {timelineStatus} from './level-status.mjs';
import {FOCUS_CHOICES} from './focus-choices.mjs';
import {spellNoteText} from './spell-notes.mjs';
import {checkLevelUp} from './levelup-check.mjs';
import {mountClassChoice} from './class-choice-ui.mjs';
import {languageOptions,languageContext,knownLanguages,plannedLanguages} from './languages.mjs';
import {applyLevelUp,recoverLevelUp,levelUpEnabled,markerOf,setLiveAsk} from './levelup.mjs';
import {backupActors,openBackupSheet,createBackupApp} from './backup-ui.mjs';
import {suggestFromSheet,acceptSuggestion} from './plan-suggestion.mjs';
import {planBuildWrites,writeEnabled,applyBuild,undoLast,ledgerOf} from './build-write.mjs';
import {mobileDevice} from './mobile-warning.mjs';
import {cleanupWanted,applyNoCanvas,promotableWindow} from './mobile-cleanup.mjs';
import {spellEntries,spellRank,canCastRow,castRow} from './spells.mjs';
import {spellFacts,levelNeeds,levelSlotsFor,spellVerdict,spellContext,saveSpell,removeSpell,readSpellPlan,levelSpellState,spellStale,signatureCandidates,saveSignature} from './spell-plan.mjs';
import {itemName,itemNames,primeItemNameIndexes} from './item-names.mjs';
import {installResolutionFilter} from './mobile-warning.mjs';
import {inventoryItems,carryOptions,carryItem,containers,stowItem,unstowItem,consumeItem,canInvest,investItem,quantityItem,postItem,inventorySummary} from './inventory.mjs';
import {compactAttackLabel,isRollDialog,nativeElement,ownActorRoll,visibleRollTotals} from './roll-ui.mjs';
import {askConfirm} from './confirm.mjs';
import {coinControls,customItemForm,buyButton,gearExtras,shieldControls,itemEditor,editable,itemStats} from './equipment-ui.mjs';
import {coinCounts,coinText,copperToCoins} from './equipment.mjs';
import {addLore,setLoreRank,removeLore,loreGranted,LORE_MAX_LENGTH} from './lore.mjs';
import {portraitSrc,parkedPortrait,parkPortrait,discardPortrait,shrinkToDataUrl} from './portrait.mjs';
import {createPortraitApp} from './portrait-ui.mjs';
import {t,loc,conditionLabel,typeLabel,attributeLabel,rankLabel,rankName,statisticLabel,iwrLabel,armorClassShort} from './i18n.mjs';
import {pairCompanions,companionKind,isCompanion} from './companions.mjs';
import {openCreateWizard,openChangeWizard,openLevelOne,askChoice} from './build-ui.mjs';
import {registerGmWorker as registerCharacterWorker} from './character-create-wire.mjs';
import {chooseActor,loginState,informGm,FLAG as LAST_FLAG} from './login-assign.mjs';
import {orderCharacters,startOptions,resumeActorId} from './start-menu.mjs';
import {canCreateDirectly,gmSweep as gmSweepCharacters} from './character-create-wire.mjs';
import {planPermission} from './permission-sync.mjs';
import {partyGiveRow,partyTakeRow,partyCoinMove,loadMeter,readOnlyNote,hasGroupTab,groupLoadMeter,groupLoadLine} from './party-ui.mjs';
import {registerGroupLoadSync} from './party-load.mjs';
import {partyOf,partyAccess} from './party-stash.mjs';
import {registerPartyAccessSync} from './party-wire.mjs';
import {requestCompanion,sourceChoices,registerGmWorker,eidolonForm,gmSweep as gmSweepCompanions} from './companion-create-wire.mjs';
import {FLAG as REQ_FLAG} from './companion-create.mjs';
import {masterFits as masterFitsKind} from './companions.mjs';
import {companionDevRows,devSummary,devItemName} from './companion-dev.mjs';
import {conditionRow} from './condition-row.mjs';
import {combatView,recoveryRerollFromMessage} from './combat-ui.mjs';
import {prepareControls} from './combat-extra-ui.mjs';
import {landSpeed} from './build-state.mjs';
import {familiarView} from './familiar-ui.mjs';
import {familiarsFor} from './familiar-wire.mjs';
import {addPlan,checkAdd,specializationPlan,evolutionPlan} from './companion-add.mjs';
import {addCounterpart,addSpecialization,specializationChoices,addEvolution,evolutionInfo} from './companion-add-wire.mjs';
import {canHeroReroll,heroReroll,heroPoints} from './combat.mjs';
import {raiseEnabled,raisePlan,raiseEidolon} from './eidolon-levelup-wire.mjs';
import {stepKey,checkPicks,ABILITIES,boostCount as BOOST_N} from './eidolon-levelup.mjs';
import {ID,characters,resource,changeResource,changeTempHP,setTempHP,tempHP,applyHpChange,staminaOn,staminaOf,setStamina,statistics,roll,conditionChoices,adjustCondition,removeCondition,modifiers,setHP,strikes,executeStrike,postAction,useBasicAction,basicActions} from './adapter.mjs';
const translateTab=key=>game.i18n?.lang?.startsWith('de')&&key==='Gear'?'Ausrüstung':t(key);
const tabs=['Build','About','Combat','Defense','Offense','Gear','Group','Skills','Spells','Pets','Feats','Actions','Menu'];
let root, actorId, screen='start', tab='About', busy=false, notice='', pending=false;
let skillQuery='', expanded='', quickRoll=true;
let gearQuery='', gearType='', gearOpen='';
let exclusive=false;
const hpExpanded=new Set(), planLevels=new Map();
let nativeBusy=false, lastRoll=null, spellQuery='';
const raised=new Set();
const viewPositions=new Map();
function rememberView(p){
 if(!p||!p.dataset.viewKey)return;
 if(p.dataset.loading==='true')return;
 const top=p.getBoundingClientRect().top;
 const anchor=[...p.querySelectorAll('[data-scroll-key]')].find(n=>n.getBoundingClientRect().bottom>top);
 viewPositions.set(p.dataset.viewKey,{top:p.scrollTop,anchor:anchor?.dataset.scrollKey,offset:anchor?anchor.getBoundingClientRect().top-top:0});
}
function restoreView(p){
 if(!p.isConnected)return;
 const saved=viewPositions.get(p.dataset.viewKey);if(!saved)return;
 const anchor=saved.anchor&&[...p.querySelectorAll('[data-scroll-key]')].find(n=>n.dataset.scrollKey===saved.anchor);
 p.scrollTop=anchor?p.scrollTop+anchor.getBoundingClientRect().top-p.getBoundingClientRect().top-saved.offset:saved.top;
}
const sectionIcons={Menu:'M4 6h16M4 12h16M4 18h16',Build:'M4 20h16M6 16l5-5 3 3 5-7M15 7h4v4',Combat:'M13 2 3 14h8l-1 8 11-13h-9z',About:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-2a8 8 0 0 1 16 0v2',Defense:'M12 3l8 3v6c0 5-5 8-8 9-3-1-8-4-8-9V6z',Offense:'M4 4l16 16M20 4L4 20M4 4v5M4 4h5M20 4v5M20 4h-5M4 16l4 4M16 20l4-4',Group:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M17 11a2.5 2.5 0 1 0 0-5M3 20v-1a6 6 0 0 1 12 0v1M15 14a5 5 0 0 1 6 5v1',Gear:'M7 8V6a5 5 0 0 1 10 0v2M5 8h14l2 13H3zM8 13h8v4H8z',Skills:'M4 5h16M4 12h16M4 19h16M8 3v4M15 10v4M10 17v4',Spells:'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',Pets:'M5 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 18c0-3 4-7 7-7s7 4 7 7-4 3-7 2-7 1-7-2z',Feats:'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',Actions:'M13 2L4 14h7l-1 8 10-12h-8z'};
function sectionIcon(key){const ns='http://www.w3.org/2000/svg';const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','mp-nav-icon');const path=document.createElementNS(ns,'path');path.setAttribute('d',sectionIcons[key]);svg.append(path);return svg;}
const uiIcons={
 edit:'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z M15 5l4 4',
 d20:'M12 2 22 8v8l-10 6-10-6V8z M12 2 6 16h12z M2 8l4 8 6 6 6-6 4-8',
 info:'M12 10v7 M12 6.5v.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 chat:'M3 4h18v13H9l-6 4z',
 trash:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
 undo:'M9 4 3 10l6 6 M3 10h11a6 6 0 0 1 0 12',
 filter:'M3 4h18l-7 8v7l-4 2v-9z',
 check:'M4 12l5 5L20 6',
 hand:'M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v8-4a1.5 1.5 0 0 1 3 0v6c0 5-3 7-7 7-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-2z',
 worn:'M8 3 3 6l3 5 3-2v12h6V9l3 2 3-5-5-3a4 4 0 0 1-8 0z',
 equip:'M12 2 21 6v6c0 5-5 8-9 10-4-2-9-5-9-10V6z M8 12l3 3 5-6',
 stow:'M3 8l3-5h12l3 5v13H3z M3 8h18 M12 11v7 M9 15l3 3 3-3',
 unstow:'M3 8l3-5h12l3 5v13H3z M3 8h18 M12 18v-7 M9 14l3-3 3 3',
 'plus':'M12 4v16M4 12h16',
 'minus':'M4 12h16',
 'close':'M5 5l14 14M19 5 5 19',
 'chevron-left':'M15 5l-7 7 7 7',
 'chevron-right':'M9 5l7 7-7 7',
 'chevron-up':'M5 15l7-7 7 7',
 'chevron-down':'M5 9l7 7 7-7',
 'lightning':'M13 2 3 14h8l-1 8 11-13h-9z',
 'ellipsis':'M5 12h.1 M12 12h.1 M19 12h.1'
};
function uiIcon(name){const ns='http://www.w3.org/2000/svg';const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','mp-ui-icon');const path=document.createElementNS(ns,'path');path.setAttribute('d',uiIcons[name]);svg.append(path);return svg;}
function uiSubmit(icon,key){const label=t(key);const b=el('button','mp-icon-btn mp-relief-btn');b.type='submit';b.append(relief(icon));b.setAttribute('aria-label',label);b.title=label;return b;}
function iconBtn(icon,key,fn,cls='',badge=''){const label=t(key);const b=button('',fn,('mp-icon-btn '+cls).trim());b.classList.add('mp-relief-btn');b.append(relief(icon));if(badge)b.append(el('span','mp-icon-badge',badge));b.setAttribute('aria-label',label);b.title=label;return b;}

function promoteDialog(app,html){
 if(!root)return;
 const node=nativeElement(app,html);
 if(!node||root.contains(node))return;
 if(isRollDialog(app,node,nativeBusy)){node.classList.add('mp-native-roll');raised.add(node);return;}
 // Phone view without Foundry's interface: every other window (journal, shared image, PF2e choice) is brought above the shell too.
 if(document.body.classList.contains('mp-clean')&&promotableWindow(node,root)){node.classList.add('mp-native-window');raised.add(node);}
}
function clearRaised(){for(const node of raised)node.classList.remove('mp-native-roll','mp-native-window');raised.clear();}
function pruneRaised(){for(const node of raised)if(!node.isConnected)raised.delete(node);}

const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
function relief(name){const s=el('span','mp-relief');s.dataset.relief=name;s.setAttribute('aria-hidden','true');return s;}
function glyphBtn(icon,fn,cls=''){const b=button('',fn,('mp-glyph-btn '+cls).trim());b.append(uiIcon(icon));return b;}
function button(text,fn,cls=''){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
function block(parent,title){const s=el('section','mp-panel');s.append(el('h2','',title));parent.append(s);return s;}
function line(parent,label,value){const r=el('div','mp-line');r.append(el('span','',label),el('strong','',value??'—'));parent.append(r);return r;}
// Tablet landscape (>=1024 px): the nav becomes a left sidebar. This block only shows there (styles/tablet.css), it is display:none elsewhere.
function sideIdentity(a){const d=el('div','mp-side-id');if(portraitSrc(a)){const img=el('img','mp-side-portrait');img.src=portraitSrc(a);img.alt='';img.addEventListener('click',()=>openPortrait(a));img.style.cursor='pointer';d.append(img);}const txt=el('div','mp-side-text');txt.append(el('strong','',a.name),el('small','',t('Level {level} · {class}',{level:a.level??a.system?.details?.level?.value,class:a.class?itemName(a.class):t('Character')})));d.append(txt);return d;}
const signed=n=>Number.isFinite(n)?`${n>=0?'+':''}${n}`:'—';
function ownerIds(a){return Object.entries(a.ownership??{}).filter(([id,l])=>id!=='default'&&l>=3&&!game.users?.get(id)?.isGM).map(([id])=>id);}
function companionLinks(){try{return game.user?.getFlag?.(ID,'companionLinks')??{};}catch{return {};}}
// Actor-IDs, deren Würfe die Ergebnisleiste zeigt: der Charakter, seine Begleiter und sein Vertrauter.
function rollActorIds(){const a=actor();if(!a)return actorId?[actorId]:[];const ids=[a.id];try{for(const c of pairing().byMaster.get(a.id)??[])if(c?.actor?.id)ids.push(c.actor.id);for(const f of familiarsFor(a).mine??[])if(f?.id)ids.push(f.id);}catch(e){console.warn(ID,'roll actors',e);}return ids;}
function pairing(){return pairCompanions(characters(),{owners:ownerIds,links:companionLinks()});}
function selectable(){const all=characters();const pr=pairCompanions(all,{owners:ownerIds,links:companionLinks()});const hidden=new Set([...pr.byMaster.values()].flat().map(x=>x.actor.id));const list=all.filter(a=>!hidden.has(a.id));return list.length?list:all;}
// Die Zuordnung steht am Begleiter (companionLink), wenn der Spieler ihn besitzt, und zusätzlich im eigenen User-Flag.
// Löschen braucht "-=": setFlag führt Objekte zusammen, ein fehlender Schlüssel würde nichts entfernen.
async function linkCompanion(companion,masterId){
 if(companion.isOwner)await companion.update(masterId?{[`flags.${ID}.companionLink`]:{masterId}}:{[`flags.${ID}.-=companionLink`]:null});
 await game.user.update(masterId?{[`flags.${ID}.companionLinks.${companion.id}`]:masterId}:{[`flags.${ID}.companionLinks.-=${companion.id}`]:null});
}
function actor(){return selectable().find(a=>a.id===actorId);}
// Aktion ausführen. Zwei Eingaben gleichzeitig: Zähler-Schritte (queue) werden nacheinander ausgeführt, alles andere wird sichtbar abgewiesen statt still verworfen.
// fn darf ACT_CANCEL zurückgeben (z. B. Bestätigung abgelehnt): dann steht keine Erfolgsmeldung da.
const ACT_CANCEL=Symbol('cancelled');const actQueue=[];let busyNotice='';
async function act(fn,{queue=false}={}){
 if(busy){if(queue){actQueue.push(fn);return;}notice=t('Another change is still running. Wait a moment.');busyNotice=notice;render();return;}
 if(globalThis.game?.socket?.connected===false){actQueue.length=0;notice=t('No connection to the server. Nothing was changed.');render();return;}
 busy=true;notice='';busyNotice='';root?.classList.add('mp-busy');
 try{const r=await fn();if(notice&&notice===busyNotice)notice='';busyNotice='';notice=r===ACT_CANCEL?'':(notice||t("Updated"));}catch(e){notice=t(e?.message??'Operation failed.');console.error(ID,e);actQueue.length=0;}finally{busy=false;root?.classList.remove('mp-busy');render();const next=actQueue.shift();if(next)act(next,{queue:true});}
}
function counter(parent,a,key,label){const r=resource(a,key);const box=el('div','mp-counter');box.append(el('small','',label),el('strong','',`${r.value} / ${r.max}`));if(key==='hp'){const tmp=tempHP(a);if(tmp>0)box.append(el('small','mp-temp',`${t('Temp. HP')}: ${tmp}`));}const controls=el('div','mp-controls');for(const d of [-1,1]){const b=glyphBtn(d<0?'minus':'plus',()=>act(()=>changeResource(a,key,d),{queue:true}),'mp-queue');b.setAttribute('aria-label',t(d<0?'{label} decrease':'{label} increase',{label}));b.disabled=!Number.isFinite(r.value)||!Number.isFinite(r.max)||(d<0?r.value<=0:r.value>=r.max);controls.append(b);}box.append(controls);parent.append(box);}
function profLabel(rank){return `${t('Proficiency rank')} ${rankName(rank)}`;}
// Alle Fertigkeitszeilen bleiben einzeilig: eine einheitliche Schriftgröße für alle Zeilen, gerade so klein, dass der längste Name samt Wert passt (nie gekürzt, nie umbrochen).
// Reicht selbst die Mindestgröße nicht, ersetzt ein einzelnes Rangzeichen die vier Kreise.
function syncPartColumns(box){
 const main=box.closest('.mp-main')||box;let max=0;
 for(const e of main.querySelectorAll('.mp-skill-row>.mp-stat-parts'))max=Math.max(max,e.children.length);
 main.style.setProperty('--np',String(max||3));
}
function fitSkillRows(box){
 if(!box?.isConnected)return;syncPartColumns(box);
 const names=[...box.querySelectorAll('.mp-skill-row>.mp-skill-name')];if(!names.length)return;
 const BASE=14,MIN=10.5,LONG=24;
 const std=names.filter(n=>n.textContent.length<=LONG);const ref=std.length?std:names;
 const need=list=>Math.max(...list.map(n=>n.scrollWidth/Math.max(1,n.clientWidth)));
 const apply=px=>box.style.setProperty('--mp-skill-fs',px+'px');
 const shrink=list=>{let r=need(list);if(r<=1)return;let px=Math.max(Math.floor(BASE/r*10)/10,MIN);apply(px);while(need(list)>1&&px>MIN){px=Math.max(MIN,Math.round((px-0.2)*10)/10);apply(px);}};
 box.classList.remove('mp-skills-compact');for(const n of names)n.style.fontSize='';apply(BASE);
 shrink(ref);
 if(need(ref)>1){box.classList.add('mp-skills-compact');apply(BASE);shrink(ref);}
 // Sehr lange Kenntnis-Namen (frei vom SL vergeben): nur diese Zeile geht bis zur Mindestgröße, danach bricht allein der Name um, der Wert bleibt in der Zeile.
 for(const n of names){if(n.scrollWidth<=n.clientWidth+0.5)continue;const base=parseFloat(getComputedStyle(n).fontSize)||BASE;let px=base;
  while(n.scrollWidth>n.clientWidth+0.5&&px>MIN){px=Math.max(MIN,Math.round((px-0.5)*10)/10);n.style.fontSize=px+'px';}
  if(n.scrollWidth>n.clientWidth+0.5)n.classList.add('mp-skill-name-wrap');}
}
function watchSkillRows(box){if(typeof ResizeObserver!=='function')return;let last=0;const ro=new ResizeObserver(()=>{const w=box.clientWidth;if(w===last||!w)return;last=w;fitSkillRows(box);});ro.observe(box);}
const watchedRows=new WeakSet();
function watchRows(box){if(watchedRows.has(box))return;watchedRows.add(box);watchSkillRows(box);requestAnimationFrame(()=>fitSkillRows(box));}
function skillLine(p,a,s){const mods=modifiers(a,s.slug,s.statistic).filter(m=>m.enabled!==false);const sum=f=>mods.filter(f).reduce((n,m)=>n+(Number(m.value)||0),0);
 const ab=mods.find(m=>m.type==='ability');const abilityName=ab?String(ab.slug?attributeLabel(ab.slug):t(loc(ab.label))).slice(0,3):t('Attribute').slice(0,4);
 const parts=[[abilityName,sum(m=>m.type==='ability')],[t('Prof'),sum(m=>m.type==='proficiency')],[t('Item'),sum(m=>m.type==='item')]];
 const other=sum(m=>!['ability','proficiency','item'].includes(m.type));if(other)parts.push([t('Other'),other]);
 const r=el('div','mp-line mp-skill-row');const name=el('span','mp-skill-name',s.text??statisticLabel(s.slug,s.label));name.append(' ',el('strong','',s.plain?String(s.mod):signed(s.mod)));r.append(name);const chip=el('span','mp-rank-chip',Number.isFinite(s.rank)&&s.rank>0?rankLabel(s.rank):'U');chip.setAttribute('aria-hidden','true');
 const pips=el('span','mp-rank-pips');pips.setAttribute('role','img');pips.setAttribute('aria-label',rankName(s.rank));
 for(let i=1;i<=4;i++){const pip=el('span','mp-rank-pip',rankLabel(i));if(Number.isFinite(s.rank)&&s.rank>=i)pip.dataset.on='1';pips.append(pip);}
 r.append(pips,chip);if(s.statistic&&!mods.length){p.append(r);return r;}const box=el('span','mp-stat-parts');for(const [label,value] of parts){const c=el('span','mp-stat-part');c.append(el('small','',label),el('strong','',signed(value)));box.append(c);}r.append(box);
 p.append(r);return r;}
function openPortrait(a){
 const d=dialog(a.name);d.classList.add('mp-portrait-dialog');
 const frame=el('div','mp-portrait-large');const img=el('img','');img.alt=a.name;img.src=portraitSrc(a)||'';frame.append(img);
 const note=el('small','mp-muted','');const refresh=()=>{const parked=parkedPortrait(a);img.src=portraitSrc(a)||'';note.textContent=parked?t('Waiting for the GM: the picture is shown in the module, but not yet written to the sheet and tokens.'):'';drop.hidden=!parked;};
 const input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;
 const msg=el('p','mp-plan-blocked');msg.hidden=true;
 input.addEventListener('change',async()=>{const file=input.files?.[0];input.value='';if(!file)return;msg.hidden=true;
  try{const data=await shrinkToDataUrl(file);await parkPortrait(game.user,a,data,{name:file.name});refresh();}catch(e){msg.textContent=t(e?.message??'Operation failed.');msg.hidden=false;console.error(ID,e);}});
 const edit=button(t('Edit'),()=>input.click(),'mp-primary');edit.disabled=!a.isOwner;
 const drop=button(t('Discard picture'),async()=>{try{await discardPortrait(game.user,a);refresh();}catch(e){msg.textContent=t(e?.message??'Operation failed.');msg.hidden=false;}});
 const bar=el('div','mp-portrait-actions');bar.append(edit,drop,input);
 d.append(frame,note,msg,bar);refresh();}
function loreForm(parent,a){
 const d=el('details','mp-defense-options mp-lore-form');d.append(el('summary','',t('Manage Lore skills')));
 const input=el('input','mp-search');input.type='text';input.maxLength=LORE_MAX_LENGTH;input.placeholder=t('Topic, for example Alcohol');input.setAttribute('aria-label',t('Lore topic'));
 const add=button(t('Add Lore'),()=>act(async()=>{await addLore(a,input.value,{prefix:t('Lore')});}),'mp-primary');
 d.append(input,add);
 const lores=Array.from(a.items?.contents??[]).filter(i=>i.type==='lore');
 for(const i of lores){
  const row=el('div','mp-line mp-lore-row');row.append(el('span','mp-lore-name',itemName(i)));
  const sel=el('select');sel.setAttribute('aria-label',`${itemName(i)}: ${t('Proficiency rank')}`);
  for(let r=0;r<=4;r++){const o=el('option','',rankName(r));o.value=String(r);if(Number(i.system?.proficient?.value)===r)o.selected=true;sel.append(o);}
  sel.addEventListener('change',()=>act(()=>setLoreRank(a,i.id,Number(sel.value))));
  row.append(sel);
  if(!loreGranted(i)){const del=button(t('Remove'),async()=>{const ok=await askConfirm({title:t('Remove Lore skill?'),message:t('The Lore skill and its rank are removed from the character. A backup is made first.'),lines:[itemName(i),rankName(Number(i.system?.proficient?.value)||0)],confirmLabel:t('Remove'),danger:true});if(ok)act(()=>removeLore(a,i.id));});del.setAttribute('aria-label',`${t('Remove')}: ${itemName(i)}`);row.append(del);}
  d.append(row);}
 d.append(el('small','mp-muted',t('New Lore skills start trained. You can change the rank at any time (house rule).')));parent.append(d);}
function statRow(p,a,s,opts={}){const r=opts.detail===false?line(p,statisticLabel(s.slug,s.label),signed(s.mod)):skillLine(p,a,s);if(opts.detail!==false)watchRows(p);tapRow(r,()=>{expanded=expanded===s.slug?'':s.slug;render();},expanded===s.slug);const b=iconBtn('d20','Roll',()=>act(async()=>{return runNative(()=>roll(a,s.slug,quickRoll));}),'mp-roll');b.disabled=busy;r.append(b);if(expanded===s.slug){const txt=skillInfo(a,s);const extras=modifiers(a,s.slug).filter(x=>x.enabled&&!['ability','proficiency','item'].includes(x.type)&&Number(x.value)!==0);
  if(txt||extras.length){const d=el('div','mp-breakdown mp-skill-info');if(txt){const box=el('div','mp-skill-text');box.innerHTML=txt;d.append(box);}for(const m of extras)line(d,m.slug&&globalThis.CONFIG?.PF2E?.conditionTypes?.[m.slug]?conditionLabel(m.slug):t(loc(m.label)),signed(m.value));p.append(d);}}}
function skillInfo(a,s){const it=(a.items?.contents??[]).find(i=>i.type==='lore'&&(i.slug===s.slug||i.id===s.item?.id||itemName(i)===s.label));const raw=it?.system?.description?.value;if(!raw)return '';const div=document.createElement('div');div.innerHTML=raw;div.querySelectorAll('script,style,iframe,object').forEach(n=>n.remove());div.querySelectorAll('*').forEach(n=>{for(const at of [...n.attributes])if(/^on/i.test(at.name))n.removeAttribute(at.name);});const plain=div.textContent.trim();return plain?div.innerHTML:'';}
function statRows(p,a,kind,opts={}){for(const s of statistics(a,kind)){if(kind==='skills'&&!statisticLabel(s.slug,s.label).toLocaleLowerCase().includes(skillQuery.toLocaleLowerCase()))continue;statRow(p,a,s,opts);}}
function rollPreference(p){const label=el('label','mp-option');const c=el('input');c.type='checkbox';c.checked=quickRoll;c.addEventListener('change',()=>{quickRoll=c.checked;});label.append(c,document.createTextNode(t("Quick roll (skip modifier dialog)")));p.append(label);}
function amountRow(a,hp,{note=true}={}){
 const stamina=staminaOn();const row=el('div','mp-hp-row mp-hp-amount');row.append(el('small','mp-muted',t('Amount')));
 const form=el('form','mp-hp-form');const input=el('input');input.type='number';input.inputMode='numeric';input.step='1';input.min='1';input.max='9999';input.required=true;input.setAttribute('aria-label',t('Amount'));
 const mk=(mode,text,cls)=>{const b=el('button',cls,text);b.type='button';b.disabled=busy||!Number.isFinite(hp.value)||!Number.isFinite(hp.max)||hp.max<=0;b.addEventListener('click',()=>{if(!form.reportValidity())return;act(()=>applyHpChange(a,input.valueAsNumber,mode));});return b;};
 form.append(input,mk('damage',t('Damage'),'mp-damage'),mk('heal',t('Heal'),'mp-heal'));form.addEventListener('submit',e=>e.preventDefault());
 row.append(form);if(stamina&&note)row.append(el('small','mp-muted',t('Stamina variant: damage reduces temporary HP, then Stamina, then HP.')));if(note&&hp.value===0)row.append(el('small','mp-muted',t('At 0 HP: dying and wounded are handled in the Combat tab.')));return row;
}
function hpRow(a,o){
 const row=el('div','mp-hp-row'+(o.temp?' mp-hp-row-temp':''));row.append(el('small','mp-muted',o.label));
 const form=el('form','mp-hp-form');const input=el('input');input.type='number';input.inputMode='numeric';input.step='1';input.required=true;input.min=String(o.min);input.max=String(o.max);input.value=String(o.value);input.setAttribute('aria-label',o.aria);
 const steps=[-1,1].map(d=>{const b=glyphBtn(d<0?'minus':'plus',()=>act(()=>o.delta(d),{queue:true}),'mp-step mp-queue');b.type='button';b.setAttribute('aria-label',t(d<0?'{label} decrease':'{label} increase',{label:o.label}));b.disabled=!o.valid||(d<0?o.value<=o.min:o.value>=o.max);return b;});
 const submit=el('button','mp-set',t('Set'));submit.type='submit';submit.setAttribute('aria-label',o.setLabel);submit.disabled=busy;
 form.append(steps[0],input,steps[1],submit);form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())act(()=>o.set(input.valueAsNumber));});
 row.append(form);return row;
}
function defense(p,a){
 p.classList.add('mp-defense');
 const vitals=el('section','mp-defense-vitals');
 const ac=el('div','mp-defense-ac');ac.append(el('small','mp-muted',armorClassShort()),el('strong','',a.system.attributes.ac?.value??'—'));ac.title=t('Armor class');ac.setAttribute('aria-label',`${t('Armor class')}: ${a.system.attributes.ac?.value??'—'}`);
 const hp=resource(a,'hp'),temp=tempHP(a);
 const hpCard=el('details','mp-health');hpCard.open=hpExpanded.has(a.id);
 const summary=el('summary','mp-health-summary');const label=el('small','mp-muted mp-health-label',t('Hit points'));const numbers=el('div','mp-health-numbers');
 const tempBox=el('div','mp-temp');tempBox.setAttribute('aria-label',`${t('Temporary HP')}: ${temp}`);const tempFull=el('small','mp-temp-full',t('Temporary HP')),tempShort=el('small','mp-temp-short',t('Temp. HP'));tempFull.setAttribute('aria-hidden','true');tempShort.setAttribute('aria-hidden','true');tempBox.append(tempFull,tempShort,el('strong','',String(temp)));
 numbers.append(el('strong','',`${hp.value} / ${hp.max}`),...(staminaOf(a)?[el('small','mp-temp',`${t('Stamina')}: ${staminaOf(a).value} / ${staminaOf(a).max}`)]:[]),tempBox);
 const bar=el('div','mp-health-bar');const fill=el('div','');fill.style.width=`${Number.isFinite(hp.value/hp.max)?Math.max(0,Math.min(100,hp.value/hp.max*100)):0}%`;bar.append(fill);
 summary.append(ac,label,numbers,bar);hpCard.append(summary);vitals.append(hpCard);p.append(vitals);
 const h=el('div','mp-health-edit');
 h.append(amountRow(a,hp),hpRow(a,{label:t('Hit points'),value:hp.value,min:0,max:hp.max,valid:Number.isFinite(hp.value)&&Number.isFinite(hp.max),aria:t('New current hit points'),setLabel:t('Set HP'),delta:d=>changeResource(a,'hp',d),set:v=>setHP(a,v)}),...(staminaOf(a)?[hpRow(a,{label:t('Stamina'),value:staminaOf(a).value,min:0,max:staminaOf(a).max,valid:true,aria:t('New Stamina'),setLabel:t('Set Stamina'),delta:d=>setStamina(a,staminaOf(a).value+d),set:v=>setStamina(a,v)})]:[]),hpRow(a,{label:t('Temp. HP'),value:temp,min:0,max:999,valid:Number.isFinite(temp),aria:t('New temporary hit points'),setLabel:t('Set temporary HP'),delta:d=>changeTempHP(a,d),set:v=>setTempHP(a,v),temp:true}));{const kids=[...h.children];const g1=el('fieldset','mp-health-group');g1.append(el('legend','',t('Damage or healing')),kids[0]);const g2=el('fieldset','mp-health-group');g2.append(el('legend','',t('Set values directly')),...kids.slice(1));h.replaceChildren(g1,g2);}hpCard.append(h);hpCard.addEventListener('toggle',()=>{if(!hpCard.isConnected)return;if(hpCard.open)hpExpanded.add(a.id);else hpExpanded.delete(a.id);});
 const saves=block(p,t('Saving throws'));saves.classList.add('mp-defense-saves');
 for(const slug of ['fortitude','reflex','will']){const stat=statistics(a,'saves').find(s=>s.slug===slug);if(stat)statRow(saves,a,stat);}
 const other=statistics(a,'saves').filter(s=>!['fortitude','reflex','will'].includes(s.slug));for(const stat of other)statRow(saves,a,stat);
 const ranks=el('div','mp-armor-ranks');ranks.setAttribute('aria-label',t('Armor proficiencies'));for(const [key,fallback] of [['light','Light armor'],['medium','Medium armor'],['heavy','Heavy armor'],['unarmored','Unarmored']]){const rank=a.system.proficiencies?.defenses?.[key]?.rank;const name=loc(globalThis.CONFIG?.PF2E?.armorCategories?.[key]??'');const cell=el('div','mp-armor-rank');cell.append(el('small','',name&&!name.startsWith('PF2E.')?name:t(fallback)),el('strong','mp-rank',rankLabel(rank)));cell.title=rankName(rank);ranks.append(cell);}saves.append(ranks);
 const prefs=el('details','mp-defense-options');prefs.append(el('summary','',t('Roll options')));rollPreference(prefs);saves.append(prefs);
 const c=block(p,t('Conditions'));c.classList.add('mp-conditions');const select=el('select');select.setAttribute('aria-label',t('Condition to add'));for(const [slug,label] of [...conditionChoices].map(x=>[x,conditionLabel(x)]).sort((x,y)=>x[1].localeCompare(y[1],game.i18n?.lang??undefined))){const o=el('option','',label);o.value=slug;select.append(o);}const row=el('div','mp-hp-form');row.append(select,button(t('Add / +1'),()=>act(()=>adjustCondition(a,select.value,1))));c.append(row);const condName=i=>(conditionChoices.includes(i.slug)||['dying','wounded','doomed'].includes(i.slug)||globalThis.CONFIG?.PF2E?.conditionTypes?.[i.slug])?conditionLabel(i.slug):itemName(i);for(const i of (a.items?.contents??[]).filter(i=>i.type==='condition'&&i.active!==false).sort((x,y)=>condName(x).localeCompare(condName(y),game.i18n?.lang??undefined))){const known=conditionChoices.includes(i.slug);const valued=Number.isFinite(i.value);const lockedRow=!known||i.isLocked||i.readonly;
  conditionRow(c,{el,label:known||['dying','wounded','doomed'].includes(i.slug)||globalThis.CONFIG?.PF2E?.conditionTypes?.[i.slug]?conditionLabel(i.slug):itemName(i),value:valued?i.value:null,valued,locked:lockedRow,off:busy,
   onStep:d=>act(()=>adjustCondition(a,i.slug,d)),onRemove:()=>act(()=>removeCondition(a,i.slug)),onAdd:()=>act(()=>adjustCondition(a,i.slug,1))});}
 const effects=el('details','mp-panel mp-defense-options');effects.append(el('summary','',t('Effects')));items(effects,a,['effect']);p.append(effects);
 const gearCol=el('div','mp-defense-gear');p.append(gearCol);
 for(const [type,label,choose] of [['armor','Armor','Select armor'],['shield','Shield','Select shield']]){
  const panel=block(gearCol,t(label));panel.classList.add('mp-defense-equipment');const relevant=inventoryItems(a).filter(i=>i.type===type);if(!relevant.length)panel.append(el('p','mp-muted',t('No entries.')));
  for(const i of relevant){const row=el('div','mp-defense-item');row.dataset.scrollKey=JSON.stringify(['defense',i.id]);const name=el('div','mp-choice-heading');if(i.img){const img=el('img');img.src=i.img;img.alt='';name.append(img);}const text=el('div');text.append(el('strong','',itemName(i)),el('small','mp-muted',i.isEquipped?t('Equipped'):t('Carried')));name.append(text);row.append(name);
   if(type==='shield'&&i.isIdentified!==false&&(!i.system?.identification?.status||i.system.identification.status==='identified')){const parts=[];if(Number.isFinite(i.system?.hardness))parts.push(`${t('Hardness')} ${i.system.hardness}`);if(Number.isFinite(i.system?.hp?.value)&&Number.isFinite(i.system?.hp?.max))parts.push(`${t('Hit points')} ${i.system.hp.value}/${i.system.hp.max}`);if(Number.isFinite(i.system?.hp?.brokenThreshold))parts.push(`${t('Broken threshold')} ${i.system.hp.brokenThreshold}`);if(parts.length)row.append(el('small','mp-muted',parts.join(' · ')));}
   const actions=el('div','mp-defense-actions');if(typeof a.changeCarryType==='function')for(const o of carryOptions(i).filter(o=>['worn','held1','equip'].includes(o.id))){const b=button(t(o.label),()=>act(()=>carryItem(a,i.id,o.id)));b.disabled=busy;actions.append(b);}actions.append(descriptionButton(i));row.append(actions);if(type==='shield')shieldControls(row,i,a,{el,button,act,busy});panel.append(row);
  }
  browserButton(panel,a,[type],true,choose);
 }
 const iw=el('details','mp-panel mp-defense-options');iw.append(el('summary','',t('Immunities, weaknesses and resistances')));for(const k of ['immunities','weaknesses','resistances']){const values=a.system.attributes?.[k];line(iw,t(k),Array.isArray(values)?values.map(v=>`${iwrLabel(k,v)}${v.value!=null?' '+v.value:''}`).join(', ')||t('None'):t('Unavailable'));}p.append(iw);
}

function items(p,a,types){const list=(a.items?.contents??[]).filter(i=>types.includes(i.type));if(!list.length)p.append(el('p','mp-muted',t("No entries.")));for(const i of list){const r=line(p,itemName(i),types.length===1?'':typeLabel(i.type));if(types.length===1)r.querySelector('strong').remove();r.classList.add('mp-document-row');if(i.system?.quantity!==undefined)r.append(el('small','',`×${i.system.quantity}`));decorateRow(r,i);expandRow(r,i);}}
function nameGlyph(strong,item){const g=item&&actionGlyph(el,item);if(g){g.classList.add('mp-act-after');strong.append(' ',g);}return strong;}
function nameGlyphAsync(strong,entry){const pk=entry&&readablePacks().find(x=>x.collection===entry.pack);if(!pk||!entry.id)return strong;getChoice(pk,entry.id,['feat']).then(doc=>{if(strong.isConnected&&!strong.querySelector('.mp-act'))nameGlyph(strong,doc);}).catch(()=>{});return strong;}
function decorateRow(r,i){const g=actionGlyph(el,i);if(g){g.classList.add('mp-act-inline');(r.firstElementChild??r).prepend(g);}if(i.type==='feat'||i.type==='spell'){const b=levelBadge(el,i);if(b)r.append(b);}}
async function runNative(fn){nativeBusy=true;try{return await fn();}finally{nativeBusy=false;pruneRaised();}}
function nativeRoll(fn){return act(()=>runNative(fn));}
function offense(p,a){
 const b=block(p,t('Strikes'));const list=strikes(a);headingBrowse(b,a,['weapon'],true,'Select weapon');
 
 if(!list.length)b.append(el('p','mp-muted',t('No entries.')));
 strikeCards(b,a,list);
 const per=a.getStatistic?.('perception');if(per){const panel=block(p,t('Perception'));rollPreference(panel);statRow(panel,a,{slug:'perception',label:per.label,mod:per.mod,rank:per.rank});}
}
function strikeCards(b,a,list){
 for(const strike of list){const card=el('article','mp-strike');const h=el('h3','',loc(strike.item && strike.label===strike.item.name ? itemName(strike.item) : strike.label??(strike.item?itemName(strike.item):t('Weapons'))));h.classList.add('mp-with-relief');{const src=strike.item?.img||strike.imageUrl;if(src){const im=el('img','mp-strike-icon');im.src=src;im.alt='';h.prepend(im);}}card.append(h);
 const ready=strike.ready!==false&&strike.canAttack!==false;
 if(!ready)card.append(el('p','mp-muted',t('Strike unavailable.')));
 const attacks=el('div','mp-strike-grid');for(const [i,v] of (strike.variants??[]).entries()){if(i>2)break;const fullLabel=loc(v.label??'');const btn=button('',e=>nativeRoll(()=>executeStrike(a,strike,'attack',i,e)),'mp-strike-variant');const cap=el('small','mp-strike-caption');cap.append(uiIcon('d20'),document.createTextNode(`${i+1}. ${t('Attack')}`));btn.append(cap,el('strong','mp-strike-value',compactAttackLabel(strike,v,i,fullLabel)));btn.disabled=busy||!ready||typeof v.roll!=='function';btn.title=fullLabel;btn.setAttribute('aria-label',`${h.textContent}: ${t('Attack')} ${i+1}, ${fullLabel||btn.textContent}`);attacks.append(btn);}card.append(attacks);
 const dmg=el('div','mp-damage-grid');for(const [mode,label] of [['damage','Damage'],['critical','Critical damage']]){const btn=button(t(label),e=>nativeRoll(()=>executeStrike(a,strike,mode,0,e)));btn.disabled=busy||!ready||typeof strike[mode]!=='function';dmg.append(btn);}card.append(dmg);b.append(card);}
}
const basicDocs=new Map();
async function basicActionDoc(slug){
 if(basicDocs.has(slug))return basicDocs.get(slug);
 const pack=game.packs?.get?.('pf2e.actionspf2e');if(!pack)return null;
 const index=await pack.getIndex({fields:['system.slug']});const entry=index.find(e=>e.system?.slug===slug);
 const doc=entry?await pack.getDocument(entry._id):null;basicDocs.set(slug,doc);return doc;
}
function actions(p,a){const b=block(p,t('Basic actions'));for(const slug of basicActions){const action=game.pf2e?.actions?.get?.(slug);if(typeof action?.use!=='function')continue;const r=line(b,loc(action.name??action.label??t(slug)),'');{const g=actionGlyph(el,{type:'action',system:{actionType:{value:'action'},actions:{value:1}}});if(g){g.classList.add('mp-act-inline');r.firstElementChild.prepend(g);}}r.append(iconBtn('d20','Roll',e=>nativeRoll(()=>useBasicAction(a,slug,e)),'mp-roll'));expandRow(r,()=>basicActionDoc(slug),'basic-'+slug);}
 const panel=block(p,t('Character actions'));const list=(a.items?.contents??[]).filter(i=>i.type==='action'||(i.type==='feat'&&['action','reaction','free'].includes(i.system?.actionType?.value)));if(!list.length)panel.append(el('p','mp-muted',t('No entries.')));for(const i of list){const r=line(panel,itemName(i),'');r.classList.add('mp-document-row');const btn=iconBtn('chat','Post to chat',()=>act(()=>postAction(a,i.id)));btn.disabled=busy||typeof i.toMessage!=='function';rowActions(r,btn);decorateRow(r,i);expandRow(r,i);}}
function quantityForm(i,holder){if(!(typeof i.update==='function'&&!i.parentItem&&!i.isCoinage&&i.type!=='treasure'&&Number.isSafeInteger(i.quantity??i.system?.quantity)))return null;const form=el('form','mp-hp-form mp-qty-form');const q=el('input');q.type='number';q.min='1';q.step='1';q.required=true;q.value=String(i.quantity??i.system.quantity);const ql=el('label','mp-qty-label');ql.append(el('span','',t('Quantity')),q);const b=el('button','mp-set',t('Set quantity'));b.type='submit';form.append(ql,b);form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())act(()=>quantityItem(holder??actor(),i.id,q.valueAsNumber));});return form;}
function inventoryView(p,a,vw={}){
 const group=!!vw.group,ro=group&&partyAccess(a)!=='write';if(gearType&&!inventoryItems(a).some(x=>x.type===gearType))gearType='';const summary=inventorySummary(a), top=block(p,t(group?'Group inventory':'Inventory'));if(group&&ro)readOnlyNote(top,{el});headingBrowse(top,a,equipmentTypes,!ro);const coins=el('div','mp-coins');for(const k of ['pp','gp','sp','cp']){const c=el('div','mp-coin');c.append(el('small','',t(k.toUpperCase())),el('strong','',summary.coins?.[k]??'—'));coins.append(c);}top.append(coins);if(!ro){coinControls(top,a,{el,button,act});if(group)partyCoinMove(top,a,vw.character,{el,button,act,busy});customItemForm(top,a,{el,button,act});}loadMeter(top,a,{el,label:group?'Bulk of the group inventory':'Load'});if(group)groupLoadMeter(top,a,{el});else groupLoadLine(top,a,{el});
 const search=el('input','mp-search');search.type='search';search.placeholder=t('Search inventory');search.setAttribute('aria-label',t('Search inventory'));search.value=gearQuery;
 const filter=el('select','mp-gear-filter');filter.setAttribute('aria-label',t('Item category'));for(const k of ['',...new Set(inventoryItems(a).map(i=>i.type))]){const o=el('option','',k?typeLabel(k):t('All items'));o.value=k;o.selected=k===gearType;filter.append(o);}const results=el('div','mp-gear-list');top.append(search,filter,results);
 function draw(){results.replaceChildren();const list=inventoryItems(a).filter(i=>(!gearType||i.type===gearType)&&itemNames(i).search.toLocaleLowerCase().includes(gearQuery.toLocaleLowerCase()));if(!list.length)results.append(el('p','mp-muted',t('No entries.')));for(const i of list){const card=el('article','mp-gear-card');card.dataset.scrollKey=JSON.stringify(['gear',i.id]);const header=button('',()=>{gearOpen=gearOpen===i.id?'':i.id;draw();},'mp-gear-header');header.setAttribute('aria-expanded',String(gearOpen===i.id));if(i.img){const img=el('img','mp-item-icon');img.src=i.img;img.alt='';header.append(img);}const text=el('div','mp-gear-name');text.append(el('strong','',itemName(i)),el('small','',`${typeLabel(i.type)} · ${i.isEquipped?t('Equipped'):t('Carried')}${i.container?.name?' · '+itemName(i.container):''}`));{const st=itemStats(i);if(st)text.append(el('small','mp-gear-stats',st));}if(canInvest(a,i))text.append(el('small','mp-invest-status',t(i.isInvested?'Invested':'Not invested')));header.append(text,el('span','mp-gear-count',`×${i.quantity??i.system?.quantity??1}`));card.append(header);if(gearOpen===i.id){const detail=el('div','mp-gear-detail');const actions=el('div','mp-gear-actions');const opts=carryOptions(i);if(!group&&typeof a.changeCarryType==='function'&&opts.length){const eq=i.system?.equipped??{};const group=el('div','mp-carry');group.setAttribute('role','group');group.setAttribute('aria-label',t('Carry'));for(const o of opts){const active=o.id==='held1'?eq.carryType==='held'&&eq.handsHeld===1:o.id==='held2'?eq.carryType==='held'&&eq.handsHeld===2:o.id==='equip'?eq.carryType==='worn'&&!!eq.inSlot:eq.carryType==='worn'&&!eq.inSlot;const go=()=>{if(!active)act(()=>carryItem(a,i.id,o.id));};const b=o.id==='worn'?iconBtn('worn',o.label,go,'mp-carry-btn'):o.id==='equip'?iconBtn('equip',o.label,go,'mp-carry-btn'):iconBtn('hand',o.label,go,'mp-carry-btn',o.id==='held1'?'1':'2');b.setAttribute('aria-pressed',String(active));b.classList.toggle('is-active',active);b.append(el('span','mp-carry-text',t(o.label)));b.disabled=busy;group.append(b);}actions.append(group);}if(!group&&i.type==='consumable'&&typeof i.consume==='function'){const b=button(t('Consume'),async()=>{if(await askConfirm({title:t('Consume'),message:t('Consume {name}?',{name:itemName(i)}),confirmLabel:t('Consume')}))nativeRoll(()=>consumeItem(a,i.id));},'mp-with-relief');b.prepend(relief('flask'));b.disabled=busy;actions.append(b);}if(canInvest(a,i)){const b=button(t(i.isInvested?'Remove investment':'Invest'),()=>act(()=>investItem(a,i.id)),'mp-invest-button');b.disabled=busy;actions.prepend(b);}if(editable(i)){const eb=button('',()=>openSheet('edit-'+i.id,itemName(i),(body,act2)=>{const cur=(act2.items?.contents??[]).find(x=>x.id===i.id);if(!cur){body.append(el('p','mp-muted',t('No entries.')));return;}itemEditor(body,cur,act2,{el,button,act,busy,itemName,quantityForm:x=>quantityForm(x,act2),dialog});},group?a.id:undefined),'mp-icon-btn mp-relief-btn mp-edit-btn');eb.append(uiIcon('edit'));eb.setAttribute('aria-label',t('Edit item'));eb.title=t('Edit item');actions.append(eb);}if(typeof i.toMessage==='function')actions.append(iconBtn('chat','Post to chat',()=>act(()=>postItem(a,i.id))));if(i.system?.containerId&&opts.length&&!group&&typeof a.stowOrUnstow==='function')actions.append(iconBtn('unstow','Unstow',()=>act(()=>unstowItem(a,i.id))));detail.append(actions);
 const cs=containers(a,i);if(opts.length&&cs.length&&!group&&typeof a.stowOrUnstow==='function'){const sel=el('select');sel.setAttribute('aria-label',t('Container'));for(const c of cs){const o=el('option','',itemName(c));o.value=c.id;sel.append(o);}const row=el('div','mp-hp-form');row.append(sel,iconBtn('stow','Stow',()=>act(()=>stowItem(a,i.id,sel.value))));detail.append(row);}
 const qf=editable(i)?null:quantityForm(i,a);if(qf&&!ro)detail.append(qf);if(editable(i)){const desc=el('div','mp-inline-detail mp-description mp-gear-desc');desc.textContent=t('Loading…');detail.append(desc);(async()=>{try{const raw=await enrichedDescription(i);const frag=raw?structuredDescription(raw):null;desc.replaceChildren();if(frag)desc.append(frag);if(!desc.textContent.trim())desc.textContent=t('No description available.');}catch(e){desc.textContent=t('No description available.');}})();}if(!ro){if(group)partyTakeRow(detail,i,a,vw.character,{el,button,act,busy});gearExtras(detail,i,a,{el,button,act,busy,itemName,dialog,into:qf});if(!group)partyGiveRow(detail,i,a,{el,button,act,busy});}const infoBtn=descriptionButton(i);infoBtn.classList.add('mp-detail-info');actions.prepend(infoBtn);card.append(detail);}results.append(card);}}
 search.addEventListener('input',()=>{gearQuery=search.value;draw();});filter.addEventListener('change',()=>{gearType=filter.value;draw();});draw();
}

// Wirkzeit kurz lesbar: Zahl = Aktionen, sonst Text aus dem Zauber.
function castTime(spell){const v=String(spell?.system?.time?.value??'').trim();if(!v)return '';if(v==='1')return t('1 action');if(/^[23]$/.test(v))return t('{count} actions',{count:v});if(v==='reaction')return t('Reaction');if(v==='free')return t('Free action');return v;}
async function spellView(p,a){
 const top=block(p,t('Spellcasting'));const focus=a.system.resources?.focus;
 if(focus?.max>0){const fr=line(top,t('Focus points'),`${focus.value} / ${focus.max}`);for(const d of [-1,1]){const bt=glyphBtn(d<0?'minus':'plus',()=>act(()=>changeResource(a,'focus',d),{queue:true}),'mp-queue');bt.setAttribute('aria-label',t(d<0?'{label} decrease':'{label} increase',{label:t('Focus points')}));bt.disabled=(d<0?focus.value<=0:focus.value>=focus.max);fr.append(bt);}}
 const search=el('input','mp-search');search.type='search';search.placeholder=t('Search spells');search.setAttribute('aria-label',t('Search spells'));search.value=spellQuery;top.append(search);
 const results=el('div','mp-spell-results');p.append(results);results.append(el('p','mp-muted',t('Loading spells…')));
 const entries=await spellEntries(a);if(!p.isConnected)return;
 const draw=()=>{results.replaceChildren();if(!entries.length){results.append(el('p','mp-muted',t('No spellcasting entries.')));return;}
 for(const {id,entry,data} of entries){if(entry?.isRitual&&data&&!spellQuery&&!(data?.groups??[]).some(g=>(g.active??[]).some(r=>r?.spell)))continue;const panel=block(results,itemName(entry)||data?.name||t('Spellcasting'));if(!data){panel.append(el('p','mp-muted',t('Spell data unavailable.')));continue;}
 const stat=data.statistic; const castRank=Number.isFinite(stat?.rank)?stat.rank:undefined;if(Number.isFinite(stat?.dc?.value)){skillLine(panel,a,{slug:'',text:t('Spell DC'),mod:stat.dc.value,plain:true,rank:castRank,statistic:stat.dc});watchRows(panel);}if(Number.isFinite(stat?.check?.mod)){skillLine(panel,a,{slug:'',text:t('Spell attack'),mod:stat.check.mod,rank:castRank,statistic:stat.check});watchRows(panel);}
 for(const group of data.groups??[]){const active=Array.isArray(group.active)?group.active:[];const filtered=active.map((row,index)=>({row,index})).filter(({row})=>row?.spell&&itemNames(row.spell).search.toLocaleLowerCase().includes(spellQuery.toLocaleLowerCase()));if(spellQuery&&!filtered.length)continue;if(!active.length&&!group.uses?.max)continue;
 const header=el('div','mp-spell-group');header.append(el('h3','',loc(group.label??String(group.id))));let uses=group.uses;if(Number.isFinite(uses?.value)&&Number.isFinite(uses?.max))header.append(el('strong','',`${uses.value} / ${uses.max}`));else if(data.isPrepared&&!data.isFlexible&&group.id!=='cantrips'&&Number.isFinite(uses?.max))header.append(el('strong','',`${active.filter(r=>r?.spell&&!r.expended).length} / ${uses.max}`));panel.append(header);
 for(const {row,index} of filtered){const spell=row.spell, rank=spellRank(row,group);const card=el('article','mp-spell-card');card.dataset.scrollKey=JSON.stringify([id,group.id,index,spell.id,rank]);const identity=el('div','mp-spell-identity');if(spell.img){const img=el('img');img.src=spell.img;img.alt='';identity.append(img);}const text=el('div','mp-spell-name');const nameLine=el('div','mp-name-line');{const g=actionGlyph(el,spell);if(g)nameLine.append(g);}nameLine.append(el('strong','',itemName(spell)));text.append(nameLine);const meta=[costOf(spell)?.kind==='time'?castTime(spell):'',row.signature?t('Signature spell'):'',row.expended&&!spell.atWill?t('Expended'):'',row.uses?`${row.uses.value} / ${row.uses.max}`:''].filter(Boolean);text.append(el('small','mp-muted',meta.join(' · ')));identity.append(text);{const b=levelBadge(el,spell,{rank:rank||null});if(b)identity.append(b);}card.append(identity);
 const controls=el('div','mp-spell-controls');const cast=button(t('Cast spell'),()=>nativeRoll(()=>castRow(a,id,group.id,index,spell.id,rank)));cast.classList.add('mp-cast','mp-with-relief');cast.prepend(relief('spark'));cast.disabled=busy||!canCastRow(a,entry,group,row);card.classList.toggle('mp-expended',!canCastRow(a,entry,group,row));const info=iconBtn('chat','Post to chat',()=>act(()=>spell.toMessage()));info.disabled=busy||typeof spell.toMessage!=='function';controls.append(cast,info);tapRow(identity,()=>showDescription(spell));card.append(controls);panel.append(card);}
 if(!spellQuery&&data.isPrepared&&!data.isFlexible){const empty=active.filter(r=>!r).length;if(empty)panel.append(el('p','mp-muted',t('Empty prepared slots: {count}',{count:empty})));}
 prepareControls(panel,a,id,entry,group,data.prepList,{el,button,act,dialog},busy);
 }
 }
 };search.addEventListener('input',()=>{spellQuery=search.value;draw();});draw();
}

function menuView(p){const b=block(p,t('Menu'));line(b,t('Version'),game.modules.get(ID)?.version??'0.7.7.1');const lang=el('select');lang.setAttribute('aria-label',t('Language'));for(const [v,label] of [['de','Deutsch'],['en','English']]){const o=el('option','',label);o.value=v;o.selected=game.i18n.lang===v;lang.append(o);}const l=el('label','mp-language');l.append(el('span','',t('Language')),lang);const acts=el('div','mp-menu-actions');const th=el('select');th.setAttribute('aria-label',t('Appearance'));for(const v of THEMES){const o=el('option','',t(v==='eisen'?'Theme iron':'Theme parchment'));o.value=v;o.selected=readTheme()===v;th.append(o);}th.addEventListener('change',()=>{applyTheme(th.value);saveTheme(th.value).catch(e=>globalThis.ui?.notifications?.error?.(String(e.message??e)));});const tl=el('label','mp-language');tl.append(el('span','',t('Appearance')),th,el('small','mp-muted',t('Theme hint')));b.append(l,tl,acts);acts.append(button(t('Apply language'),async()=>{try{await setPlayerLanguage(lang.value);location.reload();}catch(e){globalThis.ui?.notifications?.error?.(String(e.message??e));}},'mp-primary'));acts.append(button(t('Back to start menu'),()=>{screen='start';render();},'mp-primary'));acts.append(button(t('Log out'),async()=>{if(await askConfirm({title:t('Log out'),message:t('Log out?'),confirmLabel:t('Log out')}))game.logOut();},'mp-primary'));if(!exclusive)acts.append(button(t('Return to Foundry'),close,'mp-primary'));acts.append(button(t('Character backup'),()=>openBackupSheet(root,actorId),'mp-primary'));buildChangeBlock(p);}
const dailyChecked=new Set();
// Tagessicherung für alle eigenen Charaktere und Begleiter (Eidolon, Tiergefährte, Vertrauter), einmal je Sitzung, nacheinander.
let dailyRunning=false;
async function dailyBackup(){if(dailyRunning||game.user?.isGM)return;dailyRunning=true;try{for(const a of backupActors()){if(dailyChecked.has(a.id)||!a.isOwner)continue;dailyChecked.add(a.id);try{await dailyIfDue(a);}catch(e){console.warn(ID,'daily backup failed',e);notice=t('The daily backup failed. Create a manual backup in the menu.');schedule();}}}finally{dailyRunning=false;}}

// One button group per list row so that one or two buttons always sit on one line with the same size.
const companionOpen=new Set();
const companionKindLabel={eidolon:'Eidolon',animal:'Animal companion',minion:'Companion'};
const createDraft=new Map();
function createBlock(p,a){
 const flag=game.user?.getFlag?.(ID,REQ_FLAG)??{};const pending=Object.values(flag).some(r=>r.state==='open'&&(!r.masterId||r.masterId===a.id));
 const b=block(p,t('Create companion'));b.classList.add('mp-create-companion');
 if(pending){b.append(el('p','mp-muted',t('Companion request is waiting for a GM.')));return;}
 const kinds=[...(masterFitsKind('animal',a)?[['animal','Animal companion']]:[]),...(masterFitsKind('eidolon',a)?[['eidolon','Eidolon']]:[]),...(masterFitsKind('familiar',a)&&!familiarsFor(a).mine.length?[['familiar','Familiar']]:[])];
 if(!kinds.length){b.append(el('p','mp-muted',t('This character has no class feature or feat that grants a companion, so none can be created.')));return;}
 const draft=createDraft.get(a.id)??{kind:kinds[0][0],species:'',name:'',picks:{}};createDraft.set(a.id,draft);
 if(!kinds.some(([v])=>v===draft.kind))draft.kind=kinds[0][0];
 const kindSel=el('select','mp-select');for(const [v,l] of kinds){const o=el('option','',t(l));o.value=v;o.selected=v===draft.kind;kindSel.append(o);}
 const speciesSel=el('select','mp-select');const nameIn=el('input','mp-input');nameIn.placeholder=t('Name');nameIn.maxLength=60;nameIn.value=draft.name;
 nameIn.addEventListener('input',()=>{draft.name=nameIn.value;});
 const form=el('div','mp-eidolon-form');let specs=[];
 const go=button(t('Create companion'),()=>act(async()=>{
  const eid=draft.kind==='eidolon';
  const r=await requestCompanion(a,{kind:draft.kind,trigger:eid?'grant':'grant',sourceUuid:speciesSel.value,name:nameIn.value,choices:eid?visiblePicks():{}});
  if(!r.ok)console.warn(ID,'companion request refused',r.reason);
  if(!r.ok)throw new Error(r.reason==='setup'?'Setup not finished.':r.reason==='pending'?'Companion request is waiting for a GM.':r.reason==='prerequisite'?'This character has no class feature or feat that grants a companion, so none can be created.':t('Companion could not be created ({reason}).',{reason:r.reason??'?'}));
  createDraft.delete(a.id);
  notice=t(r.direct?'Companion created.':'Companion request sent. A GM will create it when online.');}));
 const visible=sp=>!sp.requires||draft.picks[sp.requires.flag]===sp.requires.key;
 const visiblePicks=()=>Object.fromEntries(specs.filter(visible).map(sp=>[sp.flag,draft.picks[sp.flag]]));
 const refreshGo=()=>{go.disabled=busy||(draft.kind==='eidolon'&&(!specs.length||specs.some(sp=>visible(sp)&&!draft.picks[sp.flag])));};
 const drawForm=()=>{form.replaceChildren();if(draft.kind!=='eidolon')return;for(const sp of specs){if(!visible(sp))continue;const row=el('label','mp-filter');row.append(el('span','',t(sp.label)));const sel=el('select','mp-select');const none=el('option','',t('Choose…'));none.value='';sel.append(none);for(const o of sp.options){if(o.trait&&o.trait!==draft.picks.dragonTradition)continue;const op=el('option','',o.text);op.value=o.key;op.selected=draft.picks[sp.flag]===o.key;sel.append(op);}sel.addEventListener('change',()=>{if(sel.value)draft.picks[sp.flag]=sel.value;else delete draft.picks[sp.flag];for(const q of specs){const cur=q.options.find(o=>o.key===draft.picks[q.flag]);if(cur?.trait&&cur.trait!==draft.picks.dragonTradition)delete draft.picks[q.flag];}drawForm();refreshGo();});row.append(sel);form.append(row);}
  form.append(el('p','mp-muted',t('The eidolon is created at level 1. Its level is raised to the summoner level afterwards.')));};
 const loadSpecs=async()=>{specs=[];form.replaceChildren();refreshGo();if(draft.kind!=='eidolon')return;
  try{specs=(await eidolonForm(speciesSel.value)).specs;}catch(e){console.warn(ID,'eidolon form',e);form.append(el('p','mp-plan-blocked',t('Companion could not be created.')));return;}
  for(const k of Object.keys(draft.picks))if(!specs.some(sp=>sp.flag===k))delete draft.picks[k];drawForm();refreshGo();};
 const fill=async()=>{speciesSel.replaceChildren();for(const c of await sourceChoices(draft.kind)){const o=el('option','',c.name);o.value=c.uuid;o.selected=c.uuid===draft.species;speciesSel.append(o);}draft.species=speciesSel.value;speciesSel.hidden=draft.kind==='familiar';await loadSpecs();};
 kindSel.addEventListener('change',()=>{draft.kind=kindSel.value;draft.species='';draft.picks={};fill();});
 speciesSel.addEventListener('change',()=>{draft.species=speciesSel.value;draft.picks={};loadSpecs();});
 fill();refreshGo();kindSel.setAttribute('aria-label',t('Companion type'));speciesSel.setAttribute('aria-label',t('Species'));nameIn.setAttribute('aria-label',t('Companion name'));b.append(kindSel,speciesSel,form,nameIn,go);
}
function petsView(p,a){
 const pr=pairing();const own=companionKind(a);
 if(own){const b=block(p,t('Companions'));const ch=pr.choose.find(x=>x.actor.id===a.id);
  b.append(el('p','mp-muted',t(ch?'Several of your characters fit this companion. Open the Pets tab of the character it belongs to and tick it there.':'No character of yours fits this companion.')));return;}
 const mine=pr.byMaster.get(a.id)??[];
 const pick=[...pr.choose.filter(x=>x.candidates.some(m=>m.id===a.id)).map(x=>({actor:x.actor,on:false})),...mine.filter(x=>x.source==='manual').map(x=>({actor:x.actor,on:true}))];
 if(pick.length){const c=block(p,t('Choose companions'));c.append(el('p','mp-muted',t('Tick the companions that belong to this character.')));
  for(const x of pick){const label=el('label','mp-option');const box=el('input');box.type='checkbox';box.checked=x.on;box.disabled=busy;box.addEventListener('change',()=>act(()=>linkCompanion(x.actor,box.checked?a.id:null)));label.append(box,document.createTextNode(`${x.actor.name} · ${t(companionKindLabel[companionKind(x.actor)]??'Companion')}`));c.append(label);}}
 const b=block(p,t('Companions'));
 if(!mine.length)b.append(el('p','mp-muted',t('No companion assigned.')));
 for(const c of mine)companionPanel(p,a,c.actor,c.source,mine.length===1);
 createBlock(p,a);
 familiarView(p,a,{el,block,line,button,act,busy:()=>busy,statRow,resource,changeResource,glyphBtn,rowActions,descriptionButton,itemName,statistics,render});
}
function devBlock(card,master,c){
 const rows=companionDevRows(master,c);if(!rows.length)return;const sum=devSummary(rows);
 const b=block(card,t('Comparison with the master'));
 b.append(el('p','mp-muted',sum.missing||sum.open?`${t('{missing} missing, {open} choices open.',{missing:sum.missing,open:sum.open})} ${t(companionKind(c)==='animal'&&raiseEnabled()&&c.isOwner?'Use the buttons on the rows marked Missing.':'The GM adds the rest.')}`:t('Everything the master has is on the companion.')));
 const word={ok:'Present',missing:'Missing',open:'Choice open',none:'Not automated',info:'Note'};
 for(const r of rows){let label;
  if(r.kind==='level')label=t('Level');else if(r.kind==='specialization')label=t('Specializations');else if(r.kind==='boost')label=`${t('Attribute boosts')} ${r.level}`;else if(r.kind==='incredible')label=t('Nimble or savage');else label=devItemName(r.slug??r.master);
  let value=t(word[r.state]);
  if(r.kind==='level')value=`${r.master} / ${r.companion}`;else if(r.kind==='specialization')value=`${r.have} / ${r.expected}`;else if(r.kind==='boost'&&r.state==='open')value=`${r.chosen} / ${r.needed}`;
  const row=line(b,label,value);row.dataset.state=r.state;
  addButtons(row,c,r);}
}
const specPick=new Map();
function specializationButtons(row,c,r,have){
 specializationChoices().then(list=>{
  const plan=specializationPlan(r,have,list.map(x=>x.slug));if(!plan||plan.blocked||!row.isConnected||!plan.options.length)return;
  const sel=el('select','mp-select');sel.setAttribute('aria-label',t('Specialization'));
  const none=el('option','',t('Choose…'));none.value='';sel.append(none);
  for(const x of list.filter(x=>plan.options.includes(x.slug))){const o=el('option','',x.name);o.value=x.slug;o.selected=specPick.get(c.id)===x.slug;sel.append(o);}
  const go=button(t('Add specialization'),()=>act(async()=>{const slug=sel.value;specPick.delete(c.id);await addSpecialization(c,slug,plan.mode);notice=t('Counterpart added.');}));
  go.disabled=busy||!sel.value;sel.addEventListener('change',()=>{specPick.set(c.id,sel.value);go.disabled=busy||!sel.value;});
  const group=el('div','mp-row-actions');group.append(sel,go);row.append(group);
 }).catch(e=>{console.warn(ID,'specializations',e);if(row.isConnected)row.append(el('small','mp-plan-review',t('Specializations could not be loaded.')));});
}
// Fehlendes Gegenstück des Meisters auf den Tiergefährten legen (Einstellung writeCompanion).
const evoPick=new Map();
// Entwicklungstalent des Eidolons: Wahlen (Schadensart, Angriff) als Auswahlfelder, dann Hinzufügen.
function evolutionButtons(row,c,r,have){
 const plan=evolutionPlan(r,have);if(!plan)return;
 if(plan.blocked){row.append(el('p','mp-muted',t('Needs {name} first.',{name:devItemName(plan.prereq)})));return;}
 evolutionInfo(c,r.slug).then(info=>{
  if(!row.isConnected)return;
  const group=el('div','mp-row-actions');const sels=[];row.classList.add('mp-line-wrap');
  for(const sp of info.specs){
   const sel=el('select','mp-select');sel.setAttribute('aria-label',t(sp.flag==='strike'?'Unarmed attack':'Damage type'));
   const none=el('option','',t('Choose…'));none.value='';sel.append(none);
   for(const o of sp.options){if(r.slug==='dual-energy-heart-cc'&&o.key===info.taken)continue;const op=el('option','',o.label&&!/^PF2E\./.test(o.label)?o.label:(globalThis.game?.i18n?.localize?.(o.label)??o.key));op.value=o.key;op.selected=evoPick.get(`${c.id}:${r.slug}:${sp.flag}`)===o.key;sel.append(op);}
   sel.dataset.flag=sp.flag;sels.push(sel);group.append(sel);}
  const picks=()=>Object.fromEntries(sels.map(s=>[s.dataset.flag,s.value]));
  const go=button(t('Add {name}',{name:info.name}),()=>act(async()=>{const p=picks();for(const s of sels)evoPick.delete(`${c.id}:${r.slug}:${s.dataset.flag}`);await addEvolution(c,r.slug,p);notice=t('Counterpart added.');}));
  const sync=()=>{go.disabled=busy||sels.some(s=>!s.value);};sync();
  for(const s of sels)s.addEventListener('change',()=>{evoPick.set(`${c.id}:${r.slug}:${s.dataset.flag}`,s.value);sync();});
  group.append(go);row.append(group);
 }).catch(e=>{console.warn(ID,'evolution',e);if(row.isConnected)row.append(el('p','mp-muted',t('This evolution feat needs a choice that cannot be offered here.')));});
}
function addButtons(row,c,r){
 if(!raiseEnabled()||!c.isOwner)return;
 const have=new Set(c.items.map(i=>String(i.slug??i.system?.slug??'')));
 if(companionKind(c)==='eidolon'){if(r.kind==='evolution')evolutionButtons(row,c,r,have);return;}
 if(companionKind(c)!=='animal')return;
 if(['specialized','specialization'].includes(r.kind))return specializationButtons(row,c,r,have);
 const plan=addPlan(r,have);if(!plan||plan.blocked)return;
 const group=el('div','mp-row-actions');
 for(const slug of plan.options){if(!checkAdd(plan,slug,have).ok)continue;
  const bt=button(t('Add {name}',{name:devItemName(slug)}),()=>act(async()=>{await addCounterpart(c,slug);notice=t('Counterpart added.');}));bt.disabled=busy;group.append(bt);}
 if(group.children.length)row.append(group);
}
const raiseDraft=new Map();
// Eidolon auf die Stufe des Beschwörers heben (Einstellung writeCompanion). Die Wahlen laufen im Modul, PF2e öffnet keine Dialoge.
function raiseBlock(card,master,c){
 const kind=companionKind(c);if(!['eidolon','animal'].includes(kind)||!raiseEnabled()||!c.isOwner)return;
 const animal=kind==='animal';
 const b=block(card,t(animal?'Raise companion level':'Raise eidolon level'));
 raisePlan(c,master).then(plan=>{
  if(!plan||!b.isConnected){if(!plan)b.remove();return;}
  const picks=raiseDraft.get(c.id)??{};raiseDraft.set(c.id,picks);
  b.append(el('p','mp-muted',t(animal?"The companion is level {from}, its master is level {to}. Raise it to the master's level. A backup is made first.":plan.steps.length?'The eidolon is level {from}, its summoner is level {to}. Choose the attributes for the levels in between, then raise it. A backup is made first.':"The eidolon is level {from}, its summoner is level {to}. Raise it to the summoner's level. A backup is made first.",{from:plan.from,to:plan.to})));
  const go=button(t('Raise to level {level}',{level:plan.to}),()=>act(async()=>{await raiseEidolon(c,master,picks);raiseDraft.delete(c.id);notice=t(animal?'Companion level raised.':'Eidolon level raised.');}),'mp-primary');
  const refresh=()=>{go.disabled=busy||!checkPicks(plan.steps,picks).ok;};
  for(const s of plan.steps){
   const k=stepKey(s);const row=el('div','mp-eidolon-form');
   row.append(el('strong','',s.kind==='boosts'?t('Four attribute boosts at level {level}',{level:s.level}):t('One attribute increase at level {level}',{level:s.level})));
   const n=s.kind==='boosts'?BOOST_N:1;const cur=s.kind==='boosts'?(picks[k]??=Array(n).fill('')):null;
   const selects=[];
   const fill=()=>{selects.forEach((sel,i)=>{const mine=s.kind==='boosts'?cur[i]:picks[k]??'';sel.replaceChildren();const none=el('option','',t('Choose…'));none.value='';sel.append(none);
     for(const a of ABILITIES){if(s.kind==='boosts'&&cur.some((v,j)=>j!==i&&v===a))continue;const o=el('option','',attributeLabel(a));o.value=a;o.selected=a===mine;sel.append(o);}});};
   for(let i=0;i<n;i++){const label=el('label','mp-filter');const sel=el('select','mp-select');sel.setAttribute('aria-label',s.kind==='boosts'?t('Boost {n}',{n:i+1}):t('Attributes'));
    sel.addEventListener('change',()=>{if(s.kind==='boosts')cur[i]=sel.value;else if(sel.value)picks[k]=sel.value;else delete picks[k];fill();refresh();});
    selects.push(sel);label.append(el('span','',s.kind==='boosts'?t('Boost {n}',{n:i+1}):t('Attributes')),sel);row.append(label);}
   fill();b.append(row);}
  refresh();b.append(go);
 }).catch(e=>{console.warn(ID,'eidolon level plan',e);if(b.isConnected)b.append(el('p','mp-plan-review',t('The level plan of the companion could not be calculated.')));});
}
function companionPanel(p,master,c,source,openByDefault){
 const card=el('details','mp-panel mp-companion');card.open=companionOpen.has(c.id)||(openByDefault&&!companionOpen.has('closed:'+c.id));
 const sum=el('summary','mp-health-summary');const kind=companionKind(c);
 sum.append(el('strong','',c.name),el('small','mp-muted',` ${t(companionKindLabel[kind]??'Companion')} · ${t('Level')} ${c.level??c.system?.details?.level?.value??'?'}`));card.append(sum);
 card.addEventListener('toggle',()=>{if(!card.isConnected)return;if(card.open){companionOpen.add(c.id);companionOpen.delete('closed:'+c.id);}else{companionOpen.delete(c.id);companionOpen.add('closed:'+c.id);}});
 const v=el('div','mp-companion-vitals');line(v,t('Armor class'),c.system.attributes.ac?.value??'—');
 const hp=resource(c,'hp');const hr=line(v,t('Hit points'),`${hp.value} / ${hp.max}`);
 for(const d of [-1,1]){const bt=glyphBtn(d<0?'minus':'plus',()=>act(()=>changeResource(c,'hp',d),{queue:true}),'mp-queue');bt.setAttribute('aria-label',t(d<0?'{label} decrease':'{label} increase',{label:t('Hit points')}));bt.disabled=!Number.isFinite(hp.value)||!Number.isFinite(hp.max)||(d<0?hp.value<=0:hp.value>=hp.max);hr.append(bt);}
 if(c.isOwner)v.append(amountRow(c,hp,{note:false}));
 card.append(v);
 const at=block(card,t('Attributes'));for(const k of ['str','dex','con','int','wis','cha'])line(at,attributeLabel(k),signed(c.system.abilities?.[k]?.mod??0));
 const def=block(card,t('Defense'));def.classList.add('mp-defense-saves');rollPreference(def);const per=c.getStatistic?.('perception');if(per)statRow(def,c,{slug:'perception',label:per.label,mod:per.mod,rank:per.rank});for(const s of statistics(c,'saves'))statRow(def,c,s);
 const st=block(card,t('Strikes'));const list=strikes(c);if(!list.length)st.append(el('p','mp-muted',t('No entries.')));strikeCards(st,c,list);
 items(block(card,t('Feats')),c,['feat']);
 items(block(card,t('Actions')),c,['action']);
 devBlock(card,master,c);
 raiseBlock(card,master,c);
 p.append(card);
}
function rowActions(row,...buttons){const group=el('div','mp-row-actions');group.append(...buttons);row.append(group);return group;}
/** Ganze Zeile antippbar statt eigenem (i)-Knopf. Klicks auf Knöpfe, Felder und Links in der Zeile zählen nicht. */
const openDetails=new Set();
function expandRow(r,item,keyOverride){const key=String(keyOverride??item.uuid??item.id);let detail=null;
 const load=async()=>{detail.replaceChildren(t('Loading…'));try{const doc=typeof item==='function'?await item():item;const raw=doc?await enrichedDescription(doc):null;if(!detail.isConnected)return;const frag=raw?structuredDescription(raw):null;detail.replaceChildren();if(frag)detail.append(frag);if(!detail.textContent.trim())detail.textContent=t('No description available.');}catch(e){if(detail.isConnected)detail.textContent=t('No description available.');console.error(ID,e);}};
 const show=()=>{if(!detail){detail=el('div','mp-inline-detail mp-description');r.after(detail);load();}detail.hidden=false;r.setAttribute('aria-expanded','true');openDetails.add(key);};
 const hide=()=>{if(detail)detail.hidden=true;r.setAttribute('aria-expanded','false');openDetails.delete(key);};
 tapRow(r,()=>{if(r.getAttribute('aria-expanded')==='true')hide();else show();},false);
 if(openDetails.has(key))show();}
function tapRow(r,fn,expanded){r.classList.add('mp-row-tap');r.tabIndex=0;r.setAttribute('role','button');if(expanded!==undefined)r.setAttribute('aria-expanded',String(expanded));r.append(el('span','mp-row-chevron','›'));
 r.addEventListener('click',e=>{if(e.target.closest('button:not(.mp-row-tap),a,input,select,textarea,label'))return;fn();});
 r.addEventListener('keydown',e=>{if(e.target!==r)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}});return r;}
function descriptionButton(item){return iconBtn('info','Description',()=>showDescription(item));}
function dialog(title){const d=el('dialog','mp-picker');d.setAttribute('aria-label',title);const heading=el('div','mp-picker-heading');const x=glyphBtn('close',()=>d.close(),'mp-dialog-close');x.setAttribute('aria-label',t('Close'));x.title=t('Close');const h=el('h2','',title);h.tabIndex=-1;heading.append(h,x);d.append(heading);root.append(d);d.addEventListener('close',()=>{d.remove();if(!root?.querySelector('dialog[open]'))schedule();},{once:true});d.showModal();h.focus({preventScroll:true});return d;}
let activeSheet=null,sheetScroll=0;
// A sheet is a dialog whose content is rebuilt from live data after every write (render() removes dialogs).
function openSheet(id,title,build,target){activeSheet={id,title,build,target};sheetScroll=0;showSheet();}
function showSheet(){if(!activeSheet||!root)return;const {title,build,target}=activeSheet;const a=target?game.actors?.get(target):actor();if(!a){activeSheet=null;return;}const d=dialog(title);d.classList.add('mp-sheet');const body=el('div','mp-sheet-body');d.append(body);build(body,a,d);d.addEventListener('close',()=>{activeSheet=null;},{once:true});d.scrollTop=sheetScroll;return d;}
function pickRow(options,onPick){const row=el('div','mp-pick-row');for(const o of options){const b=el('button','mp-pick',o.label);b.type='button';b.setAttribute('role','checkbox');b.setAttribute('aria-checked',String(!!o.on));b.setAttribute('aria-label',o.aria??o.label);b.classList.toggle('is-on',!!o.on);b.disabled=!!o.disabled;b.addEventListener('click',()=>onPick(o));row.append(b);}return row;}
function tile(label,open,onClick,detail='',neutral){const b=el('button','mp-tile');b.type='button';b.dataset.open=String(open>0);b.append(el('small','',label),el('strong','',neutral!==undefined?String(neutral):open>0?String(open):'✓'));if(detail)b.append(el('small','mp-muted',detail));b.setAttribute('aria-label',`${label}: ${neutral!==undefined?neutral:open>0?t('{count} open',{count:open}):t('Complete')}`);b.addEventListener('click',onClick);return b;}
async function showDescription(item){const d=dialog(itemName(item));d.classList.add('mp-description-dialog');const content=el('div','mp-description',t('Loading…'));d.append(content);try{const raw=await enrichedDescription(item);if(!d.isConnected)return;if(!raw){content.textContent=t('No description available.');return;}const fragment=structuredDescription(raw);content.replaceChildren(fragment);if(!content.textContent.trim())content.textContent=t('No description available.');}catch(e){if(d.isConnected)content.textContent=t('No description available.');console.error(ID,e);}}

function headingBrowse(panel,a,types,allowAdd=false,label='Browse compendium'){const h=panel.querySelector(':scope>h2');if(!h)return browserButton(panel,a,types,allowAdd,label);h.classList.add('mp-heading-row');const b=button('',()=>browse(a,types,allowAdd),'mp-heading-browse');b.title=t(label);b.setAttribute('aria-label',t(label));b.append(relief('book'),el('span','',t('Compendium')));h.append(b);}
function browserButton(p,a,types,allowAdd=false,label='Browse compendium'){const b=button(t(label),()=>browse(a,types,allowAdd),'mp-primary mp-with-relief');b.prepend(relief('book'));p.append(b);}
async function browse(a,types,allowAdd,context={}){
 const d=dialog(context.title??t('Browse compendium')),packs=readablePacks();if(context.leveler)d.classList.add('mp-feat-picker');
 let levelerEval=null;let engine=null;let levelerUnavailable=false;
 async function freshEvaluator(){if(!engine)return ()=>({status:'missing'});try{const options=await engine.timelineOptions(a,context.leveler.level,context.leveler);return safeLevelerEvaluator(engine,a,context.leveler.level,options);}catch(e){console.warn(ID,'Rule context unavailable',e);return ()=>({status:'missing'});}}
 if(context.leveler){const loading=el('p','mp-muted',t('Loading…'));d.append(loading);try{engine=await loadLeveler();levelerEval=await freshEvaluator();}catch(e){console.warn(ID,'Leveler unavailable',e);levelerUnavailable=true;levelerEval=()=>({status:'missing'});}finally{loading.remove();}if(!d.isConnected)return;}
 const sel=el('select');sel.setAttribute('aria-label',t('Compendium'));
 const option=(select,value,label)=>{const o=el('option','',label);o.value=value;select.append(o);};
 option(sel,'',t('All compendiums'));for(const pack of packs)option(sel,pack.collection,pack.title??pack.collection);
 const q=el('input');q.type='search';q.placeholder=t('Search German or English');q.setAttribute('aria-label',q.placeholder);
 const filters=el('div','mp-picker-filters');
 const NEUTRAL={'Item category':'All categories',Subcategory:'All subcategories',Rarity:'Any rarity',Trait:'Any trait',Tradition:'Any tradition','Maximum level':'Any level'};
 const makeFilter=(label,choices=[])=>{const box=el('label','mp-filter');box.append(el('span','',t(label)));const select=el('select');select.setAttribute('aria-label',t(label));select.dataset.neutral=t(NEUTRAL[label]??'All items');option(select,'',select.dataset.neutral);for(const [v,l] of choices)option(select,v,l);box.append(select);filters.append(box);return select;};
 const kind=makeFilter('Item category',types.map(v=>[v,typeLabel(v)])),category=makeFilter('Subcategory'),rarity=makeFilter('Rarity',['common','uncommon','rare','unique'].map(v=>[v,t(v)])),trait=makeFilter('Trait'),tradition=makeFilter('Tradition'),max=makeFilter('Maximum level',Array.from({length:26},(_,i)=>[String(i),String(i)])),sort=makeFilter('Sort by',[['name',t('Name')],['level',t('Level')]]);sort.value='name';if(types.includes('feat'))sort.closest('label').hidden=true;if(types.length===1){kind.value=types[0];kind.disabled=true;}if(context.maxLevel!=null&&!context.leveler){max.value=String(context.maxLevel);max.disabled=true;}
 let selected=null;const footer=el('div','mp-picker-footer');footer.hidden=true;
 const results=el('div','mp-picker-results');let visibleLimit=100;const advanced=el('details','mp-picker-advanced');advanced.append(el('summary','',t('More filters')),filters,sel);const basic=el('div','mp-picker-filters');const toolbar=el('div','mp-feat-toolbar');if(context.leveler){toolbar.append(q,advanced);d.append(toolbar,results);}else{basic.append(kind.closest('label'),max.closest('label'));d.append(q,basic,advanced,results);}d.append(footer);if(levelerUnavailable){const warning=el('p','mp-plan-blocked',t('Rule checks unavailable. Selection disabled.'));warning.setAttribute('role','status');if(context.leveler)toolbar.prepend(warning);else d.insertBefore(warning,q);}let generation=0,allRows=[],timer,picking=false;const blocked=el('input');blocked.type='checkbox';blocked.checked=!!context.leveler;if(context.evaluate&&!context.leveler){const l=el('label','mp-option');l.append(blocked,document.createTextNode(t(context.unavailableLabel??'Show unavailable feats')));advanced.append(l);blocked.addEventListener('change',()=>renderRows());}
 function priceTag(row){const v=row?.system?.price?.value;if(!v||typeof v!=='object')return '';const parts=['pp','gp','sp','cp'].filter(k=>Number(v[k])>0).map(k=>`${v[k]} ${t(k.toUpperCase())}`);const per=Number(row.system.price.per);return parts.join(' ')+(per>1?` / ${per}`:'');}
 function facets(select,values,labeler=v=>t(v)){const old=select.value;select.replaceChildren();option(select,'',select.dataset.neutral||t('All items'));for(const v of [...new Set(values.filter(Boolean))].sort())option(select,v,labeler(v));if([...select.options].some(o=>o.value===old))select.value=old;}

 let footerNote=null;
 // Kaufen/Hinzufügen im offenen Kompendium: kein render() (das würde das Fenster schließen), Ergebnis steht als Hinweis in der Fußleiste.
 const keepAct=async fn=>{
  if(busy){footerNote={error:true,text:t('Another change is still running. Wait a moment.')};fillFooter();return false;}
  busy=true;root?.classList.add('mp-busy');let ok=false;
  try{await fn();ok=true;}catch(e){footerNote={error:true,text:t(e?.message??'Operation failed.')};console.error(ID,e);}
  finally{busy=false;root?.classList.remove('mp-busy');}
  fillFooter();return ok;};
 function fillFooter(){footer.replaceChildren();if(!selected){footer.hidden=true;return;}footer.hidden=false;const {row,pack,names}=selected;const price=priceTag(row);
  if(footerNote){const note=el('p','mp-footer-note'+(footerNote.error?' mp-plan-blocked':''),footerNote.text);note.setAttribute('role',footerNote.error?'alert':'status');footer.append(note);}
  const head=el('div','mp-picker-footer-head');head.append(el('strong','',names.primary));if(price)head.append(el('small','mp-muted',price));footer.append(head);
  if(allowAdd){const cc=coinCounts(a);const coins=el('div','mp-footer-coins');for(const k of ['pp','gp','sp','cp']){const c=el('span','mp-footer-coin');c.append(el('small','',t(k.toUpperCase())),el('strong','',String(cc[k])));coins.append(c);}footer.append(coins);}
  const acts=el('div','mp-result-actions');
  if(context.onChoose){const verdict=context.evaluate?.(row);const choose=button(t(context.chooseLabel??'Plan feat'),async()=>{if(picking)return;picking=true;choose.disabled=true;try{const doc=await getChoice(pack,row._id,types);if(!d.isConnected)return;if(context.predicate&&!context.predicate(doc))throw Error('Feat does not fit this slot.');if(context.evaluate?.(doc)?.state==='blocked')throw Error('Feat does not fit this slot.');if(engine)safeLevelerEvaluator(engine,a,context.leveler.level,context.leveler)(doc);await context.onChoose(doc,pack);if(d.isConnected)d.close();}catch(e){if(d.isConnected){results.prepend(el('p','mp-plan-blocked',t(e.message)));choose.disabled=false;}}finally{picking=false;}},'mp-primary');choose.disabled=verdict?.state==='blocked';acts.append(choose);}
  if(allowAdd&&pack)acts.append(buyButton(a,()=>getChoice(pack,row._id,types),{button,act:keepAct,itemLabel:d=>itemName(d),onDone:({count,cost,label})=>{footerNote={text:t('Bought {count} × {name} for {price}. Coins now: {coins}.',{count,name:label,price:cost?coinText(copperToCoins(cost)):t('free'),coins:coinText(coinCounts(a))})};fillFooter();}}));
  if(allowAdd)acts.append(button(t('Add to inventory'),async()=>{if(!await askConfirm({title:t('Add to inventory'),message:names.primary+'?',confirmLabel:t('Add to inventory')}))return;if(await keepAct(()=>addEquipment(a,pack,row._id,types))){footerNote={text:t('Added to the inventory: {name}.',{name:names.primary})};fillFooter();}}));
  if(acts.childNodes.length)footer.append(acts);else footer.hidden=true;}
 function renderRows(){if(!d.isConnected)return;const search=q.value.trim().toLocaleLowerCase();const allowed=new Set(readablePacks().map(p=>p.collection));const found=filterChoices(allRows.filter(i=>allowed.has(i.mpPack)&&(!context.predicate||context.predicate(i))&&matchesSearch(i,search)&&(!context.evaluate||blocked.checked||context.evaluate(i).state!=='blocked')),{type:kind.value,category:category.value,rarity:rarity.value,trait:trait.value,tradition:tradition.value,maxLevel:max.value,sort:sort.value});if(context.leveler){renderFeatRows(found);return;}results.replaceChildren(el('p','mp-muted',t('{count} results',{count:found.length})));const shown=types.includes('feat')?rankFeats(found,row=>context.evaluate?.(row)?.state??'met').map(x=>x.row):found;selected=null;footer.hidden=true;footer.replaceChildren();
  for(const row of shown.slice(0,100)){
   const card=el('article','mp-feat-option mp-gear-option');const names=indexDisplayNames(row);const pack=packs.find(x=>x.collection===row.mpPack);
   const verdict=context.onChoose?context.evaluate?.(row):null;if(verdict)card.dataset.eligibility=verdict.state;
   const title=el('div','mp-feat-title');title.append(el('strong','',names.primary));if(names.secondary)title.append(el('small','mp-muted',names.secondary));
   const metaLine=[typeLabel(row.type),priceTag(row)].filter(Boolean).join(' · ');if(metaLine)title.append(el('small','mp-muted',metaLine));
   const mark=rarityMarker(row);const lv=row.system?.level?.value;const lvl=el('span','mp-feat-level',Number.isFinite(lv)?String(lv):'–');if(mark){lvl.dataset.rarity=mark.rarity;lvl.title=t(mark.rarity);}
   const detail=el('div','mp-feat-detail');detail.hidden=true;
   const toggle=button('',async()=>{
    const open=toggle.getAttribute('aria-expanded')==='true';
    if(open){toggle.setAttribute('aria-expanded','false');detail.hidden=true;if(selected?.row===row){selected=null;footerNote=null;footer.hidden=true;footer.replaceChildren();}return;}
    for(const other of results.querySelectorAll('.mp-gear-option .mp-feat-detail')){other.hidden=true;other.previousElementSibling.setAttribute('aria-expanded','false');}
    toggle.setAttribute('aria-expanded','true');detail.hidden=false;selected={row,pack,names};footerNote=null;fillFooter();
    if(detail.dataset.loaded)return;detail.replaceChildren(el('p','mp-muted',t('Loading…')));
    try{const doc=await getChoice(pack,row._id,types);if(!detail.isConnected)return;detail.replaceChildren();
     if(verdict)detail.append(el('small',verdict.state==='blocked'?'mp-plan-blocked':'mp-plan-review',t(verdict.reason)));
     const raw=await enrichedDescription(doc);if(!detail.isConnected)return;const desc=el('div','mp-description');desc.append(structuredDescription(raw));if(!desc.textContent.trim())desc.textContent=t('No description available.');detail.append(desc);detail.dataset.loaded='1';
    }catch(e){if(detail.isConnected)detail.replaceChildren(el('p','mp-muted',t('Compendium unavailable.')));}
   },'mp-feat-toggle');
   toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',names.primary+(mark?` · ${t(mark.rarity)}`:'')+(verdict?.state==='blocked'?` · ${t('Not selectable')}`:''));
   {const g=actionGlyph(el,row);if(g){g.classList.add('mp-act-after');title.firstElementChild.append(' ',g);}}toggle.append(...[title,lvl].filter(Boolean));card.append(toggle,detail);results.append(card);
  }if(found.length>100)results.append(el('p','mp-muted',t('Refine search to see more results.')));}

 const verdictMemo=new Map();
 function verdictFor(row,evalFn=levelerEval){
  if(evalFn!==levelerEval)return computeVerdict(row,evalFn);
  let v=verdictMemo.get(row);if(!v){v=computeVerdict(row,evalFn);verdictMemo.set(row,v);}return v;
 }
 function computeVerdict(row,evalFn){
  if(Number.isFinite(row.system?.level?.value)&&row.system.level.value>context.maxLevel)return {state:'blocked',reason:t('Requires character level {level}.',{level:row.system.level.value})};
  const base=context.evaluate?.(row);if(base?.state==='blocked')return {state:'blocked',reason:t(base.reason)};
  {const gate=context.leveler&&!context.loreOnly?archetypeGate(row,ownedFacts(a)):null;if(gate?.state==='blocked')return {state:'blocked',reason:t(gate.reason,{item:gate.item})};}
  const report=evalFn?.(row);if(report?.eligibility==='blocked'&&enforcePrerequisites()){const unmet=[...new Set((report.checks??[]).filter(c=>c.status==='unmet').map(c=>c.label??c.text))];return {state:'blocked',reason:unmet.length?t('Prerequisites not met: {list}.',{list:unmet.join('; ')}):t('Prerequisites not met.'),report};}
  // Rarity does not block feats for players (it is shown as marker). A skipped check names what could not be verified.
  const known=report?.status==='none'||passesRules(report?.eligibility);
  if(known)return {state:'met',reason:ruleAdvice(report),report};
  return {state:'blocked',reason:unverifiedReason(report),report};
 }
 function renderFeatRows(found){
  const verdicts=new Map(found.map(row=>[row,verdictFor(row)]));const ranked=rankFeats(found,row=>verdicts.get(row).state).map(({row})=>({row,verdict:verdicts.get(row)}));
  results.replaceChildren(el('p','mp-muted',t('{count} results',{count:ranked.length})));results.classList.add('mp-feat-list');
  for(const {row,verdict} of ranked.slice(0,visibleLimit)){
   const card=el('article','mp-feat-option');card.dataset.eligibility=verdict.state;const names=indexDisplayNames(row);const pack=packs.find(x=>x.collection===row.mpPack);
   const title=el('div','mp-feat-title');title.append(el('strong','',names.primary));if(names.secondary)title.append(el('small','mp-muted',names.secondary));
   const toggle=button('',async()=>{const open=toggle.getAttribute('aria-expanded')==='true';if(open){toggle.setAttribute('aria-expanded','false');detail.hidden=true;return;}for(const other of results.querySelectorAll('.mp-feat-detail')){other.hidden=true;other.previousElementSibling.setAttribute('aria-expanded','false');}toggle.setAttribute('aria-expanded','true');detail.hidden=false;if(detail.dataset.loaded)return;detail.replaceChildren(el('p','mp-muted',t('Loading…')));try{
    const doc=await getChoice(pack,row._id,types);if(!detail.isConnected)return;const evalNow=await freshEvaluator();if(!detail.isConnected)return;const v=verdictFor(doc,evalNow);card.dataset.eligibility=v.state;toggle.setAttribute('aria-label',names.primary+(v.state==='blocked'?` · ${t('Not selectable')}`:''));detail.replaceChildren();detail.append(el('small','mp-muted',[t(planKind[doc.system?.category]??typeLabel(doc.type)),doc.system?.traits?.rarity?t(doc.system.traits.rarity):'',...(doc.system?.traits?.value??[]).map(k=>loc(globalThis.CONFIG?.PF2E?.featTraits?.[k]??k))].filter(Boolean).join(' · ')));if(v.reason)detail.append(el('p',v.state==='blocked'?'mp-plan-blocked':'mp-plan-review',v.reason));appendPrerequisiteReport(detail,v.report,false);
    const raw=await enrichedDescription(doc);if(!detail.isConnected)return;const desc=el('div','mp-description');desc.append(structuredDescription(raw));if(!desc.textContent.trim())desc.textContent=t('No description available.');detail.append(desc);
    if(v.state==='met'){const choose=button(t(context.chooseLabel??'Plan feat'),async()=>{if(picking)return;picking=true;choose.disabled=true;try{const fresh=await getChoice(pack,row._id,types);if(!d.isConnected)return;if(context.predicate&&!context.predicate(fresh))throw Error('Feat does not fit this slot.');const evalNow=await freshEvaluator();if(!d.isConnected)return;const check=verdictFor(fresh,evalNow);if(check.state!=='met')throw Error('Prerequisites not met.');await context.onChoose(fresh,pack);if(d.isConnected)d.close();}catch(e){if(detail.isConnected)detail.prepend(el('p','mp-plan-blocked',t(e.message)));choose.disabled=false;}finally{picking=false;}});detail.append(choose);}
    else detail.append(el('p','mp-plan-blocked',t('Not selectable')));detail.dataset.loaded='1';
   }catch(e){if(detail.isConnected)detail.replaceChildren(el('p','mp-muted',t('Compendium unavailable.')));}},'mp-feat-toggle');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',names.primary+(verdict.state==='blocked'?` · ${t('Not selectable')}`:''));const mark=rarityMarker(row);if(mark)toggle.setAttribute('aria-label',toggle.getAttribute('aria-label')+` · ${t(mark.rarity)}`);const lvl=el('span','mp-feat-level',String(row.system?.level?.value??'?'));if(mark){lvl.dataset.rarity=mark.rarity;lvl.title=t(mark.rarity);}toggle.append(...[actionGlyph(el,row),title,lvl].filter(Boolean));
   const detail=el('div','mp-feat-detail');detail.hidden=true;card.append(toggle,detail);results.append(card);
  }if(ranked.length>visibleLimit)results.append(button(t('Show more'),()=>{const scroll=results.scrollTop;visibleLimit+=100;renderRows();results.scrollTop=scroll;}));
 }
 async function load(){const token=++generation;verdictMemo.clear();results.replaceChildren(el('p','mp-muted',t('Loading…')));const selected=sel.value?packs.filter(p=>p.collection===sel.value):packs;const batches=await Promise.allSettled(selected.map(async pack=>(await searchIndex(pack,types,'')).filter(row=>!context.predicate||context.predicate(row)).map(row=>({...row,mpPack:pack.collection}))));if(token!==generation||!d.isConnected)return;allRows=batches.flatMap(b=>b.status==='fulfilled'?b.value:[]);facets(category,allRows.map(i=>i.system?.category),v=>loc(globalThis.CONFIG?.PF2E?.featCategories?.[v]??globalThis.CONFIG?.PF2E?.weaponCategories?.[v]??globalThis.CONFIG?.PF2E?.armorCategories?.[v]??v));facets(trait,allRows.flatMap(i=>i.system?.traits?.value??[]),v=>loc(globalThis.CONFIG?.PF2E?.featTraits?.[v]??globalThis.CONFIG?.PF2E?.equipmentTraits?.[v]??v));facets(tradition,allRows.flatMap(i=>i.system?.traits?.traditions??[]),v=>loc(globalThis.CONFIG?.PF2E?.magicTraditions?.[v]??v));renderRows();if(batches.some(b=>b.status==='rejected'))results.prepend(el('p','mp-muted',t('Some compendiums could not be loaded.')));}
 advanced.append(iconBtn('filter','Reset filters',()=>{for(const f of [kind,category,rarity,trait,tradition,max])f.value='';if(types.length===1)kind.value=types[0];if(context.maxLevel!=null&&!context.leveler)max.value=String(context.maxLevel);blocked.checked=!!context.leveler;sort.value='name';q.value='';if(sel.value){sel.value='';load();}else renderRows();}));sel.addEventListener('change',load);q.addEventListener('input',()=>{visibleLimit=100;clearTimeout(timer);timer=setTimeout(renderRows,120);});for(const f of [kind,category,rarity,trait,tradition,max,sort])f.addEventListener('change',()=>{visibleLimit=100;renderRows();});load();}

// Hint on a feat that passes although a prerequisite is not met (rule check off) or not verifiable.
function ruleAdvice(report){
 if(!report||report.status!=='review')return '';
 const list=status=>[...new Set((report.checks??[]).filter(c=>c.status===status).map(c=>c.label??c.text))].join('; ');
 if(report.eligibility==='blocked'){const unmet=list('unmet');return t('Not met, selectable because the GM switched off prerequisite enforcement: {list}.',{list:unmet});}
 if(report.eligibility==='unknown'){const open=list('unknown');return open?t('Not verifiable by the app, please check: {list}.',{list:open}):'';}
 return '';
}
function unverifiedReason(report){
 const open=(report?.checks??[]).filter(c=>c.status==='unknown');
 if(!open.length)return t(report?.status==='missing'?'Prerequisites unavailable.':'Prerequisites not confirmed.');
 const skillTypes=['skill','anySkill','recallKnowledgeSkill','assuranceRecallKnowledgeSkill'],isSkill=c=>skillTypes.includes(c.type);
 const pick=f=>[...new Set(open.filter(f).map(c=>c.label??c.text))],history=pick(c=>c.cause==='history'&&isSkill(c)),historyBuild=pick(c=>c.cause==='history'&&!isSkill(c)),future=pick(c=>c.cause==='future'&&isSkill(c)),futureBuild=pick(c=>c.cause==='future'&&!isSkill(c)),catalogue=pick(c=>c.cause==='catalogue'),rest=pick(c=>!['history','future','catalogue'].includes(c.cause));
 return [future.length?t('Skill requirement not met yet (current rank plus planned increases): {list}.',{list:future.join('; ')}):'',futureBuild.length?t('Not met yet (current character, planned choices not counted): {list}.',{list:futureBuild.join('; ')}):'',history.length?t('Earlier skill rank not determinable: {list}.',{list:history.join('; ')}):'',historyBuild.length?t('Earlier state not determinable: {list}.',{list:historyBuild.join('; ')}):'',catalogue.length?t('Feat not found in the catalogue: {list}.',{list:catalogue.join('; ')}):'',rest.length?t('Cannot be checked automatically: {list}.',{list:rest.join('; ')}):''].filter(Boolean).join(' ');
}
function appendPrerequisiteReport(parent,report){
 if(!report||report.status==='none')return;
 const seen=new Set();for(const c of report.checks??[]){const key=(c.label??c.text)+'|'+c.status;if(seen.has(key))continue;seen.add(key);const r=el('div','mp-prereq-line');r.append(el('span','',(c.label??c.text)+(c.status==='met'?' ✓':c.status==='unmet'?' ✗':' ?')));parent.append(r);}
}

// Zeitstrahl: Zustand je Stufe. Drei Zustände, jeweils mit eigenem Zeichen und eigener Randform (nicht nur Farbe).
const levelMark={done:'✓',open:'+',invalid:'!'};
const levelMarkLabel=()=>({done:t('Level complete'),open:t('Level incomplete'),invalid:t('Not rule-compliant')});
function levelMarkText(s){return s&&levelMark[s.status]?' '+(s.status==='invalid'?'⚠':levelMark[s.status]):'';}
function levelAriaText(s){return s&&levelMark[s.status]?' · '+levelMarkLabel()[s.status]:'';}
function markNode(node,s){
 node.querySelector('.mp-level-flag')?.remove();
 if(!s||!levelMark[s.status]){delete node.dataset.status;return;}
 node.dataset.status=s.status;const f=el('span','mp-level-flag',levelMark[s.status]);f.setAttribute('aria-hidden','true');node.append(f);
}
function statusLegend(status){
 const used=new Set(Object.values(status).map(s=>s.status).filter(k=>levelMark[k]));if(!used.size)return null;
 const box=el('div','mp-level-legend');box.setAttribute('aria-hidden','true');const labels=levelMarkLabel();
 for(const k of ['done','open','invalid']){const i=el('span','mp-level-legend-item');i.dataset.status=k;i.append(el('span','mp-level-flag',levelMark[k]),document.createTextNode(labels[k]));box.append(i);}
 return box;
}
async function refreshPlanChecks(a,section,levelSelect,rail=null){
 try{const engine=await loadLeveler();const rows=await engine.inspectPlanPrerequisites(a);if(!section.isConnected)return;for(const row of rows){if(!row.key)continue;const state=(row.passes??row.eligibility==='met')?'met':'blocked';for(const el of section.querySelectorAll('[data-rule-key]'))if(el.dataset.ruleKey===row.key){el.dataset.eligibility=state;const note=el.querySelector('.mp-auto-rule');if(note){note.className='mp-auto-rule '+(state==='blocked'?'mp-plan-blocked':'mp-plan-review');const unmet=(row.report?.checks??[]).filter(c=>c.status==='unmet').map(c=>c.label??c.text).join('; ');note.textContent=state==='blocked'?(row.eligibility==='blocked'?t('Prerequisites not met.')+(unmet?' '+unmet:''):row.access&&!row.access.granted?t('Access by GM required: {rarity}.',{rarity:t(row.access.rarity)}):unverifiedReason(row.report)):'';}}if(state==='blocked'){const opt=[...levelSelect.options].find(o=>Number(o.value)===row.level);if(opt)opt.textContent=opt.textContent.replace(/ [✓+]$/,'').replace(/ ⚠$/,'')+' ⚠';const nd=rail?.querySelectorAll('.mp-level-node')[row.level-1];if(nd&&row.level>(currentLevel(a)??20)){markNode(nd,{status:'invalid',invalid:['feat-unmet']});if(!nd.getAttribute('aria-label').includes(t('Not rule-compliant')))nd.setAttribute('aria-label',nd.getAttribute('aria-label')+levelAriaText({status:'invalid'}));}}}}
 catch(e){console.warn(ID,'Automatic rule checks unavailable',e);if(section.isConnected){section.prepend(el('small','mp-plan-blocked',t('Rule checks unavailable. Selection disabled.')));for(const row of section.querySelectorAll('[data-rule-key]'))row.dataset.eligibility='blocked';}}
}
const attrAbbr=ab=>({de:{str:'ST',dex:'GE',con:'KO',int:'IN',wis:'WE',cha:'CH'}}[globalThis.game?.i18n?.lang]??{})[ab]??ab.toUpperCase();
function boostGrid(a,plan,kind,slots){
 const g=el('div','mp-boost-grid');
 for(const [i,slot] of slots.entries()){const row=el('div','mp-boost-slot');row.append(el('span','mp-slot-label',`${i+1}.\u00a0${t('Ability boost')}`));
  row.append(pickRow(abilities.map(ab=>({v:ab,label:attrAbbr(ab),aria:`${typeLabel(kind)} ${t('Ability boost')} ${i+1}: ${attributeLabel(ab)}`,on:slot.selected===ab,disabled:slot.allowed.length===1||!slot.allowed.includes(ab)||slots.some(s=>s.key!==slot.key&&s.selected===ab)})),o=>act(()=>saveCreationBoost(a,kind,slot.key,slot.selected===o.v?null:o.v))));g.append(row);}
 if(plan.creation.boosts[kind])g.append(iconBtn('undo','Reset draft',()=>act(()=>resetCreationBoosts(a,kind))));
 return g;
}
function changeAction(body,a,kind,dlg){
 if(!a.isOwner)return;
 if(!buildWriteEnabled()){body.append(el('small','mp-plan-review',t('Changing class, ancestry, heritage and background is switched off by the GM.')));return;}
 const sw=el('div','mp-sheet-actions');sw.append(button(t('Change {kind}',{kind:typeLabel(kind)}),()=>{dlg?.close?.();openChangeWizard(a,kind,wizardDeps(),{onDone:wizardDone});}));body.append(sw);
}
function currentBuildRows(parent,a){
 for(const k of ['ancestry','heritage','background','class']){
  const r=el('button','mp-line mp-build-row');r.type='button';r.append(el('span','',typeLabel(k)),el('strong','',a[k]?itemName(a[k]):'—'),el('span','mp-row-chevron'));
  r.addEventListener('click',()=>openSheet('cur-'+k,typeLabel(k),(body,a2,d)=>{body.append(el('strong','mp-sheet-name',a2[k]?itemName(a2[k]):'—'));const c=el('div','mp-sheet-actions');if(a2[k])c.append(descriptionButton(a2[k]));if(c.childElementCount)body.append(c);changeAction(body,a2,k,d);}));
  parent.append(r);
 }
}
function identitySheet(body,a,kind,dlg){
 const plan=advancement(a);const saved=plan.creation.items[kind];const actual=a[kind];
 const name=saved?itemName({name:saved.name,sourceId:`Compendium.${saved.pack}.Item.${saved.id}`}):actual?itemName(actual):'—';
 body.append(el('strong','mp-sheet-name',name));
 const controls=el('div','mp-sheet-actions');
 controls.append(button(t('Change selection'),()=>browse(a,[kind],false,{title:typeLabel(kind),chooseLabel:'Plan selection',predicate:item=>creationCandidateMatches(a,advancement(a),kind,item),onChoose:(item,pack)=>saveCreationItem(a,kind,item,pack.collection)}),'mp-primary'));
 if(saved)controls.append(button(t('Reset to character'),()=>act(()=>resetCreationItem(a,kind))));
 if(actual)controls.append(descriptionButton(actual));
 body.append(controls);
 changeAction(body,a,kind,dlg);
 const slots=creationSlotChoices(a,plan,kind);if(slots.length){body.append(el('small','mp-muted',t('Source ability boosts')),boostGrid(a,plan,kind,slots));}
}
function creationOpenBoosts(a,plan){let n=0;for(const kind of ['ancestry','background','class'])n+=creationSlotChoices(a,plan,kind).filter(s=>!s.selected).length;return n;}
function creationView(p,a,plan){
 const b=block(p,t('Level 1 creation draft'));b.classList.add('mp-identity');
 for(const kind of creationTypes){
  const saved=plan.creation.items[kind];const actual=a[kind];const name=saved?itemName({name:saved.name,sourceId:`Compendium.${saved.pack}.Item.${saved.id}`}):actual?itemName(actual):'—';
  const open=creationSlotChoices(a,plan,kind).filter(s=>!s.selected).length;
  const row=el('button','mp-identity-row');row.type='button';row.dataset.open=String(open>0);
  const hasImg=!!actual?.img&&!saved;if(!hasImg)row.classList.add('no-img');const img=el(hasImg?'img':'span','mp-identity-img');if(hasImg){img.src=actual.img;img.alt='';}
  const text=el('span','mp-identity-text');text.append(el('small','',typeLabel(kind)),el('strong','',name));if(hasImg)row.append(img);row.append(text);
  if(open)row.append(el('span','mp-open-badge',t('{count} open',{count:open})));row.append(el('span','mp-row-chevron'));
  row.setAttribute('aria-label',`${typeLabel(kind)}: ${name}${open?' · '+t('{count} open',{count:open}):''}`);
  row.addEventListener('click',()=>openSheet('id-'+kind,typeLabel(kind),(body,a2,d)=>identitySheet(body,a2,kind,d)));
  b.append(row);
 }
}
const writeReason={draft:'A draft for creation or retraining is open, nothing is written.',manual:'The sheet uses manual attributes.',gradual:'Gradual boosts are not written yet.',int:'An Intelligence change is only written when the plan names every free skill it brings (and all ranks replay exactly).',lore:'A Lore rank cannot be written yet.',swap:'These boosts replace chosen ones. Not written yet.',incomplete:'The plan is not complete for this level.',invalid:'The selection is not valid.',deviation:'The sheet has a higher rank than the plan. Not lowered.'};
function suggestionBlock(p,a,plan){
 if(!a.isOwner)return;
 const s=suggestFromSheet(a,plan);
 if(!s.ok){if(!['exists','draft','level'].includes(s.reason)){const b=block(p,t('Plan suggestion from the sheet'));b.append(el('small','mp-muted',t('No suggestion possible: the ranks on the sheet cannot be fully traced back.')));}return;}
 const b=block(p,t('Plan suggestion from the sheet'));
 b.append(el('small','mp-muted',t('This is a suggestion derived from the ranks on the sheet. It is not your plan yet. Nothing is written to the character.')));
 line(b,t('Starting skills'),s.initial.map(k=>skillName(a,k)).join(', ')||'—');
 if(s.openInitial)b.append(el('small','mp-plan-review',t('{count} starting skills still open',{count:s.openInitial})));
 for(const [level,list] of Object.entries(s.skills))line(b,`${t('Character level')} ${level}`,list.map(k=>skillName(a,k)).join(', '));
 for(const [level,list] of Object.entries(s.intSkills??{}))line(b,`${t('Character level')} ${level} · ${t('Intelligence skills')}`,list.map(k=>skillName(a,k)).join(', '));
 const openInt=(s.openInt??[]).reduce((n,x)=>n+x.count,0);if(openInt)b.append(el('small','mp-plan-review',t('{count} Intelligence skills still open',{count:openInt})));
 const open=s.openIncreases.reduce((n,x)=>n+x.count,0);if(open)b.append(el('small','mp-plan-review',t('{count} skill increases still open',{count:open})));
 b.append(button(t('Use as plan'),()=>act(()=>acceptSuggestion(a,plan)),'mp-primary'));
}
const levelUpReason={'boosts-open':'Ability boosts are not chosen yet.','boosts-invalid':'The ability boost selection is not valid.','boosts-int':'The Intelligence skills of this level cannot be determined.','languages-open':'The languages gained through Intelligence are not chosen yet.','languages-invalid':'The languages gained through Intelligence are not allowed (already known or chosen twice).','languages-unreadable':'The language list cannot be read.','intskills-open':'The skills gained through Intelligence are not chosen yet.','intskills-invalid':'The skills gained through Intelligence are not allowed (already trained or chosen twice).','boosts-gradual':'Gradual ability boosts are not applied yet.','boosts-gap':'An earlier gradual boost of this group is missing on the sheet.','boosts-manual':'The sheet uses manual attributes.','boosts-gap-manual':'This sheet uses manual attributes. A gradual boost cannot be entered in the middle of a boost group. The next level at the start of a group works again.','skills-open':'Skill increase is not chosen yet.','skills-invalid':'The skill increase is not allowed.','feat-open':'A feat is not chosen yet.','feat-stale':'A stored feat does not fit this level any more.','feat-unmet':'A prerequisite of a chosen feat is not met.','feat-unknown':'A prerequisite of a chosen feat cannot be checked.','feat-unreadable':'A chosen feat cannot be read.','feat-choice':'A chosen feat has a choice that is still open.','class-choice':'A class feature has a choice that is still open.','class-unreadable':'The class features of this level cannot be read.','class-desktop':'A class feature has a choice that must be made on the desktop sheet.','class-stale':'A stored class feature choice no longer fits. Choose again.','spells-open':'Spell choices for this level are not complete yet.','spells-extra':'More spells are planned than this level allows.','signature-open':'A signature spell is not chosen yet.','spells-mismatch':'The planned spells do not fit the spell slots of this level.','spell-known':'A planned spell is already known.','spell-missing':'A planned spell cannot be read.','signature-unresolved':'A signature spell is not in the spell list of the character.','spells-unreadable':'The spells of this level cannot be read.','spell-entry-missing':'The character has no matching spellcasting entry. Add spells by hand on the PF2e sheet.','spell-entry-ambiguous':'Several spellcasting entries fit. Add spells by hand on the PF2e sheet.'};
function xpLine(parent,a){
 const x=xpState(a);line(parent,t('XP'),x.max?`${x.value} / ${x.max}`:x.value);
 if(x.pending>0)parent.append(el('small','mp-plan-review',t('XP for level {level} reached. The GM approves the level.',{level:x.derived})));
 if(!a.isOwner)return;
 if(!xpEnabled()){parent.append(el('small','mp-plan-review',t('XP entry is switched off by the GM.')));return;}
 const form=el('form','mp-hp-form');const input=el('input');input.type='number';input.inputMode='numeric';input.step='1';input.required=true;input.setAttribute('aria-label',t('XP to add'));input.placeholder=t('XP to add');
 const go=button(t('Add XP'),()=>{},'mp-primary');go.type='submit';form.append(input,go);
 form.addEventListener('submit',e=>{e.preventDefault();const gain=parseGain(input.value);if(gain===null){notice=t('Enter a whole number of XP.');render();return;}act(()=>addXp(a,gain));});
 parent.append(form);
}
function levelReadyBlock(p,a){
 const n=levelsPending(a);if(!a.isOwner||(!n&&!markerOf(a)))return;
 const b=block(p,t('Level up ready'));
 b.append(el('p','',t('The GM raised the target level. Next level: {level}.',{level:(currentLevel(a)??0)+1})));
 const out=el('div');b.append(out);
 if(markerOf(a))b.append(el('p','mp-plan-review',t('A level up is already running or was interrupted.')),button(t('Clean up interrupted level up'),()=>act(()=>recoverLevelUp(a))));
 void checkLevelUp(a).then(r=>{
  if(r.status==='ready'){out.append(el('p','mp-muted',t(levelUpEnabled()?'The plan for this level is complete.':'The plan for this level is complete. Nothing is written yet.')));if(Number.isInteger(r.preview.hpGain))line(out,t('Hit points'),`+${r.preview.hpGain}`);if(r.preview.manualBoosts?.length){const fmt=n=>String(n).replace('.',',');for(const w of r.preview.manualBoosts)line(out,attributeLabel(w.key),`${fmt(w.before)} → ${fmt(w.after)}`);out.append(el('p','mp-plan-review',t('Manual attributes: the modifiers above are written directly. If a sheet shows 4 but the real value is 19, enter 4,5 on the PF2e sheet first.')));}for(const n of r.preview.spellNotes??[]){const nt=spellNoteText(n);out.append(el('p','mp-plan-review',t(nt.text,nt.params)));};
   if(levelUpEnabled())out.append(button(t('Apply level'),async()=>{if(!await askConfirm({title:t('Apply level'),message:t('Apply this level to the character sheet? A backup is made first.'),confirmLabel:t('Apply level')}))return;return act(()=>applyLevelUp(a,{ask:info=>askChoice(info,{el,button,dialog})}));},'mp-primary'));}
  else for(const x of r.blocked){line(out,x.name??x.featKind??t({boosts:'Ability boosts',skills:'Skill increases',intskills:'Intelligence skills',languages:'Languages'}[x.kind]??'—'),t(levelUpReason[x.reason]??'Operation failed.'));if(x.kind==='class'&&x.uuid&&(x.reason==='class-choice'||x.reason==='class-stale'))mountClassChoice(out,a,{uuid:x.uuid,name:x.name},{el,pickRow,act});}
 }).catch(e=>{console.warn(ID,'level up check',e);out.append(el('p','mp-muted',t('Operation failed.')));});
}
function applyBlock(p,a,plan){
 if(!writeEnabled()||!a.isOwner)return;
 const {writes,blocked}=planBuildWrites(a,plan);const ledger=ledgerOf(a);
 if(!writes.length&&!blocked.length&&!ledger.length)return;
 const b=block(p,t('Apply to character'));
 for(const w of writes)line(b,w.kind==='rank'?skillName(a,w.skill):`${t('Ability boosts')} · ${t('Character level')} ${w.level}`,w.kind==='rank'?`${rankName(w.before)} → ${rankName(w.after)}`:w.after.map(k=>attributeLabel(k)).join(', '));
 for(const x of blocked)line(b,x.kind==='rank'?(x.skill?skillName(a,x.skill):t('Skill increases')):`${t('Ability boosts')} · ${t('Character level')} ${x.level}`,t(writeReason[x.reason]??'Operation failed.'));
 if(writes.length)b.append(button(t('Apply'),async()=>{if(!await askConfirm({title:t('Apply'),message:t('Apply these changes to the character sheet? A backup is made first.'),confirmLabel:t('Apply')}))return;return act(()=>applyBuild(a,{label:k=>skillName(a,k)}));},'mp-primary'));
 if(ledger.length)b.append(button(t('Undo last change'),()=>act(()=>undoLast(a))));
}

function skillName(a,slug){const stat=statistics(a,'skills').find(x=>x.slug===slug);return statisticLabel(slug,stat?.label??slug);}
// Skill ranks at the feat's level: current sheet, planned skill increases, rank grants of other planned feats.
function featSkillRanks(a,entry){const entries=readPlan(a);return skillRanks(a,advancement(a),entry.level,(r,n)=>grantRanksAt(r,entries,n,e=>e.slot===entry.slot||staleChoice(a,e))).ranks;}
function skillChoiceSection(body,a,slot,entry){
 if(!Array.isArray(entry.skillSpecs)||!entry.skillSpecs.length)return;
 const ranks=featSkillRanks(a,entry),stats=statistics(a,'skills');
 for(const spec of entry.skillSpecs){
  const cur=entry.choices?.[spec.flag],sec=el('section','mp-boost-source');
  sec.append(el('strong','',t('Skill choice')));
  if(!cur)sec.append(el('small','mp-plan-review',t('Skill choice open')));
  else if(!specAllows(spec,cur,ranks))sec.append(el('p','mp-plan-blocked',t('This skill no longer fits the feat (rank changed by other choices). Choose again.')));
  if(spec.unchecked)sec.append(el('small','mp-muted',t('The feat limits the choice by a rule that is not checked here.')));
  const list=stats.filter(x=>SKILLS.includes(x.slug)&&(!Array.isArray(spec.allowed)||spec.allowed.includes(x.slug)));
  sec.append(pickRow(list.map(x=>({v:x.slug,label:statisticLabel(x.slug,x.label),on:cur===x.slug,disabled:cur!==x.slug&&!specAllows(spec,x.slug,ranks)})),o=>act(()=>saveSkillChoice(a,slot.key,spec.flag,cur===o.v?null:o.v,ranks))));
  body.append(sec);
 }
}
function optionLabel(o){if(o.plain)return o.label;const l=globalThis.game?.i18n?.localize?.(o.label);return l&&l!==o.label?l:o.value;}
// Non-skill choices of a planned feat (resistance type, sense, saving throw ...): one pick row per ChoiceSet.
function optionChoiceSection(body,a,slot,entry){
 if(!Array.isArray(entry.optionSpecs)||!entry.optionSpecs.length)return;
 for(const spec of entry.optionSpecs){
  const cur=entry.choices?.[spec.flag],sec=el('section','mp-boost-source');
  sec.append(el('strong','',t('Feat choice')));
  if(spec.prompt&&spec.plainPrompt)sec.append(el('small','mp-muted',spec.prompt));else if(spec.prompt){const p=globalThis.game?.i18n?.localize?.(spec.prompt);if(p&&p!==spec.prompt)sec.append(el('small','mp-muted',p));}
  if(!cur)sec.append(el('small','mp-plan-review',t('Feat choice open')));
  sec.append(pickRow(specOptions(spec,globalThis.CONFIG?.PF2E).map(o=>({v:o.value,label:optionLabel(o),on:cur===o.value})),o=>act(()=>saveOptionChoice(a,slot.key,spec.flag,cur===o.v?null:o.v))));
  body.append(sec);
 }
}
function intSkillsPanel(b,a,plan,level){
 const owed=intSkillOwed(a,plan,level)??0,picks=plan.intSkills?.[level]??[];
 b.append(el('small','mp-muted',t('Selected: {count} of {limit}',{count:picks.length,limit:owed})));
 b.append(el('small','mp-muted',t('Each point of Intelligence gained trains one more skill. Pick skills that are still untrained.')));
 const trained=new Set(Object.entries(historicalSkillProjection(a,plan,level-1).ranks).filter(([,v])=>v>=1).map(([k])=>k));
 const list=statistics(a,'skills').filter(x=>Object.hasOwn(a.skills??{},x.slug));
 const row=pickRow(list.map(stat=>{const on=picks.includes(stat.slug);return {v:stat.slug,label:statisticLabel(stat.slug,stat.label),on,disabled:!on&&(trained.has(stat.slug)||picks.length>=owed)};}),o=>act(()=>saveIntSkills(a,level,picks.includes(o.v)?picks.filter(x=>x!==o.v):[...picks,o.v],owed)));row.classList.add('is-wide');b.append(row);
 // Sprachen: je Punkt eine, als Dropdown aus den wählbaren Sprachen der Kampagne.
 {const ctx=languageContext(),picksL=plan.intLanguages?.[level]??[],known=knownLanguages(a),others=plannedLanguages(plan,level);
  const sec=el('section','mp-boost-source');sec.append(el('strong','',t('Languages')));
  sec.append(el('small','mp-muted',t('Each point of Intelligence gained adds one language. Pick from the languages your campaign allows.')));
  if(!ctx.rarities)sec.append(el('p','mp-plan-blocked',t('The language list cannot be read.')));
  else for(let i=0;i<owed;i++){
   const cur=picksL[i]??'',sel=el('select');sel.setAttribute('aria-label',`${t('Language')} ${i+1}`);
   const none=el('option','','–');none.value='';sel.append(none);
   const opts=languageOptions({rarities:ctx.rarities,labels:ctx.labels,known,planned:[...others,...picksL.filter((x,k)=>k!==i)],keep:cur?[cur]:[]});
   for(const o of opts){const op=el('option','',o.label);op.value=o.value;op.selected=o.value===cur;sel.append(op);}
   sel.addEventListener('change',()=>{const next=[...picksL];if(sel.value)next[i]=sel.value;else next.splice(i,1);act(()=>saveIntLanguages(a,level,next.filter(Boolean),owed,{options:languageOptions({rarities:ctx.rarities,labels:ctx.labels,known,planned:others,keep:next}).map(o=>o.value),others:[...known,...others]}));});
   sec.append(sel);
  }
  b.append(sec);}
}
function initialSkillsPanel(b,a,plan){
 const budget=initialSkillBudget(a,plan),limit=budget.limit,selected=plan.creation.skills??[];
 const full=limit!==null&&selected.length>=limit;
 b.append(el('small','mp-muted',limit!==null?t('Selected: {count} of {limit}',{count:selected.length,limit}):`${t('Selected')}: ${selected.length}`));
 b.append(el('small','mp-muted',budget.known?t('Class {additional} + Intelligence {int} + own choices {choices}. Skills fixed by class, ancestry or background are marked and not counted.',{additional:budget.additional,int:budget.int,choices:budget.choices}):t('Limit not determinable: the class, the Intelligence modifier at level 1 or the level-1 choices are incomplete.')));
 if(limit!==null&&selected.length>limit)b.append(el('p','mp-plan-blocked',t('More skills selected than allowed: {count} of {limit}. Remove some.',{count:selected.length,limit})));
 const list=statistics(a,'skills').filter(x=>Object.hasOwn(a.skills??{},x.slug));
 const row=pickRow(list.map(stat=>{const fixed=budget.fixed.includes(stat.slug)&&!selected.includes(stat.slug),on=selected.includes(stat.slug)||fixed,label=statisticLabel(stat.slug,stat.label);return {v:stat.slug,label,on,disabled:fixed||(full&&!on),aria:fixed?`${label} (${t('Trained by class, ancestry or background')})`:label};}),o=>act(()=>saveInitialSkills(a,selected.includes(o.v)?selected.filter(x=>x!==o.v):[...selected,o.v],game.user,budget)));row.classList.add('is-wide');b.append(row);
 if(Array.isArray(plan.creation.skills))b.append(iconBtn('undo','Reset draft',()=>act(()=>saveInitialSkills(a,null))));
}
function boostPanel(b,a,plan,selected,live,variants,count){
 const chosen=boostChoices(a,plan,selected,variants),source=sourceBoostChoices(a,selected,variants);
 if(selected<=live){const note=Array.isArray(plan.boosts[selected])?'Historical boost draft':source.inferred?'Grouped historical boosts mapped by order; verify.':source.known?null:'Original boost choices not recorded; enter a draft.';if(note)b.append(el('small','mp-muted',t(note)));}
 if(selected===1)for(const kind of ['ancestry','background','class']){const slots=creationSlotChoices(a,plan,kind);if(!slots.length)continue;const sec=el('section','mp-boost-source');sec.append(el('h3','',typeLabel(kind)),boostGrid(a,plan,kind,slots));b.append(sec);}
 const free=el('section','mp-boost-source');free.append(el('h3','',t(selected===1?'Free starting ability boosts':'Ability boosts')),el('small','mp-muted',`${chosen.length}/${count}`));
 free.append(pickRow(abilities.map(ab=>({v:ab,label:attrAbbr(ab),aria:attributeLabel(ab),on:chosen.includes(ab),disabled:!chosen.includes(ab)&&chosen.length>=count})),o=>act(()=>saveAdvancement(a,'boosts',selected,chosen.includes(o.v)?chosen.filter(x=>x!==o.v):[...chosen,o.v]))));b.append(free);
 const projection=projectAbilities(a,plan,selected,variants);
 if(projection.known){const summary=el('div','mp-boost-result');summary.setAttribute('aria-label',t('Projected attribute modifiers'));for(const k of abilities){const v=projection.raw[k],whole=Math.trunc(v),text=(whole>=0?'+':'')+String(whole)+(v%1!==0?' ½':'');const chip=el('span','mp-result-chip');chip.append(el('b','',attrAbbr(k)),document.createTextNode(text));chip.title=attributeLabel(k);summary.append(chip);}b.append(summary);}else b.append(el('small','mp-plan-review',t('Attribute history is incomplete. Modifiers cannot yet be verified.')));
 if(Array.isArray(plan.boosts[selected]))b.append(iconBtn('undo','Reset draft',()=>act(()=>resetAdvancement(a,'boosts',selected))));
}
function skillPanel(b,a,plan,selected,live,skill){
 const chosen=plan.skills[selected]??[];const history=selected<=live||hasHistoricalDrafts(a,plan);const projection=history?historicalSkillProjection(a,plan,selected):skillRanks(a,plan,selected);const {ranks,invalid}=projection;line(b,t('Selected'),`${chosen.length}/${skill}`);
 if(invalid.length)b.append(el('small','mp-plan-review',t('Some planned skill increases need review.')));
 for(const stat of statistics(a,'skills').filter(x=>Object.hasOwn(a.skills??{},x.slug))){
  const rank=ranks[stat.slug];const picks=chosen.filter(x=>x===stat.slug).length;const row=line(b,statisticLabel(stat.slug,stat.label)+(picks?` (${picks} ✓)`:''),Number.isInteger(rank)?(history?'≈ ':'')+rankName(rank):'—');const cap=selected>=15?4:selected>=7?3:2;
  const add=glyphBtn('plus',()=>act(()=>saveAdvancement(a,'skills',selected,[...chosen,stat.slug])));add.setAttribute('aria-label',`${statisticLabel(stat.slug,stat.label)} +`);add.disabled=chosen.length>=skill||(!projection.changedClass&&Number.isInteger(rank)&&rank>=cap);const remove=glyphBtn('minus',()=>act(()=>saveAdvancement(a,'skills',selected,chosen.filter((x,i)=>i!==chosen.lastIndexOf(stat.slug)))));remove.setAttribute('aria-label',`${statisticLabel(stat.slug,stat.label)} −`);remove.disabled=!chosen.includes(stat.slug);row.append(remove,add);
 }
 if(Array.isArray(plan.skills[selected]))b.append(iconBtn('undo','Reset draft',()=>act(()=>resetAdvancement(a,'skills',selected))));
}
const planKind={class:'Class feat',skill:'Skill feat',general:'General feat',ancestry:'Ancestry feat',archetype:'Free archetype feat',mythic:'Mythic feat','mythic-calling':'Mythic calling'};
// Zauberwahl einer geplanten Stufe (Paket Zauber, Z-B): je offener Platz eine Zeile, Auswahl im Zauber-Picker.
function spellPanel(body,a,selected){
 const facts=spellFacts(a),needs=levelNeeds(a,selected,{facts});
 if(!needs){body.append(el('p','mp-muted',t('No spell choices at this level.')));return;}
 let entries=[];try{entries=readSpellPlan(a);}catch(e){body.append(el('p','mp-plan-blocked',t(e.message)));return;}
 if(!facts.traditions.size&&needs.kind!=='focus')body.append(el('p','mp-plan-blocked',t('Spellcasting entry not found. Tradition unknown.')));
 const {slots,orphans}=levelSlotsFor(needs,entries,selected),live=currentLevel(a);
 const label=s=>s.cantrip?t('Cantrip'):String(s.group).startsWith('focus:')?t('Focus spell'):s.group==='curriculum'?t('Curriculum spell'):s.group==='book'?t('Spellbook spell'):t('Rank {rank}',{rank:s.groupRank});
 const verdict=(s,row)=>spellVerdict(row,spellContext(a,s,selected,readSpellPlan(a),facts,needs));
 for(const s of slots){
  const row=el('article','mp-plan-slot');row.dataset.state=s.entry?'filled':'empty';row.dataset.ruleKey=s.key;
  const pickFocus=()=>{const d=dialog(t('Choose a focus spell'));const feat=String(s.group).slice(6);
   for(const o of FOCUS_CHOICES[feat]?.options??[]){const b=button('',async()=>{const doc=await fromUuid(o.uuid);if(!doc){d.close();notice=t('This spell could not be found in the compendium.');render();return;}d.close();act(()=>saveSpell(a,s,doc,doc.pack??'pf2e.spells-srd'));},'mp-slot-row');const txt=el('span','mp-identity-text');txt.append(el('strong','',o.name));b.append(txt);d.append(b);}};
  const pick=String(s.group).startsWith('focus:')?pickFocus:()=>browse(a,['spell'],false,{title:`${label(s)} · ${t('Character level')} ${selected}`,maxLevel:s.cantrip?1:(s.groupRank??needs.maxRank),predicate:i=>i?.type==='spell',evaluate:i=>verdict(s,i),chooseLabel:'Plan spell',unavailableLabel:'Show unavailable spells',onChoose:(doc,pack)=>saveSpell(a,s,doc,pack.collection)});
  const open=button('',pick,'mp-slot-row');open.disabled=typeof game.user?.setFlag!=='function'||typeof game.user?.getFlag!=='function'||(!facts.traditions.size&&!String(s.group).startsWith('focus:'));
  const txt=el('span','mp-identity-text');txt.append(el('small','mp-slot-kind',label(s)));
  if(s.entry){const known=readablePacks().some(x=>x.collection===s.entry.pack);txt.append(el('strong','',known?itemName({name:s.entry.name,sourceId:`Compendium.${s.entry.pack}.Item.${s.entry.id}`}):t('Compendium unavailable.')));const sm=rarityMarker({rarity:s.entry.rarity});if(sm){const b=el('small','mp-rarity','');b.dataset.rarity=sm.rarity;b.title=t(sm.rarity);b.setAttribute('role','img');b.setAttribute('aria-label',t(sm.rarity));txt.append(b);}}else txt.append(el('strong','mp-not-selected',t('Not selected')));
  open.append(txt,el('span','mp-row-chevron'));row.append(open);
  if(s.entry)row.append(iconBtn('trash','Remove',()=>act(()=>removeSpell(a,s.key)),'mp-danger'));
  body.append(row);
 }
 for(const e of orphans.filter(x=>x.group!=='sig')){const row=el('div','mp-plan-slot');row.append(el('small','mp-plan-review',t(spellStale(a,e)?'Stored plan no longer matches an open slot.':'{count} spell(s) more than needed are planned.',{count:1})),el('strong','',itemName({name:e.name,sourceId:`Compendium.${e.pack}.Item.${e.id}`})),iconBtn('trash','Remove',()=>act(()=>removeSpell(a,e.key))));body.append(row);}
 for(const rank of needs.signature){
  const key=`${selected}:sig:${rank}`,cur=entries.find(e=>e.key===key),row=el('article','mp-plan-slot');row.dataset.state=cur?'filled':'empty';row.dataset.ruleKey=key;
  const choose=button('',()=>{const d=dialog(`${t('Signature spell')} · ${t('Rank {rank}',{rank})}`);const list=signatureCandidates(a,selected,rank,readSpellPlan(a),facts);
   if(!list.length)d.append(el('p','mp-muted',t('No spell available for this slot.')));
   for(const c of list){const b=button('',()=>{d.close();act(()=>saveSignature(a,selected,rank,c.slug));},'mp-slot-row');const txt=el('span','mp-identity-text');txt.append(el('small','mp-slot-kind',t('Rank {rank}',{rank:c.spellRank})),el('strong','',c.name));b.append(txt);d.append(b);}},'mp-slot-row');
  choose.disabled=typeof game.user?.setFlag!=='function';
  const txt=el('span','mp-identity-text');txt.append(el('small','mp-slot-kind',`${t('Signature spell')} · ${t('Rank {rank}',{rank})}`),cur?el('strong','',cur.name):el('strong','mp-not-selected',t('Not selected')));
  choose.append(txt,el('span','mp-row-chevron'));row.append(choose);if(cur)row.append(iconBtn('trash','Remove',()=>act(()=>removeSpell(a,key)),'mp-danger'));body.append(row);
 }
}
function plannerView(p,a){
 p.classList.add('mp-planner');const live=currentLevel(a),variants=variantState();
 const heading=block(p,t('Character planner'));heading.classList.add('mp-plan-heading');line(heading,t('Current level'),live??'—');
 if(!Number.isInteger(live)||live<1||live>20||!a.class?.system){heading.append(el('p','mp-muted',t('Class progression unavailable.')));browserButton(heading,a,['ancestry','heritage','background','class','feat']);const b=block(p,t('Current build'));for(const k of ['ancestry','heritage','background','class'])line(b,typeLabel(k),a[k]?itemName(a[k]):'—');items(block(p,t('Acquired feats')),a,['feat']);return;}
 const variantLabels=[];if(variants.fa)variantLabels.push(t('Free archetype'));if(variants.gab)variantLabels.push(t('Gradual ability boosts'));if(variants.abp&&variants.abp!=='noABP')variantLabels.push(t('Automatic bonus progression'));if(variants.paragon)variantLabels.push(t('Ancestry paragon'));if(variants.dual)variantLabels.push(t('Dual class'));if(variants.mythic&&variants.mythic!=='disabled')variantLabels.push(t('Mythic'));if(variantLabels.length)heading.append(el('small','mp-muted',variantLabels.join(' · ')));
 let entries=[];try{entries=readPlan(a);}catch(e){heading.append(el('p','mp-plan-blocked',t(e.message)));}
 if(typeof game.user?.setFlag!=='function'||typeof game.user?.getFlag!=='function')heading.append(el('p','mp-plan-blocked',t('Plan storage unavailable.')));

 {const unclean=el('div','mp-plan-unclean');heading.append(unclean);
  const spellEntriesNow=(()=>{try{return readSpellPlan(a);}catch{return [];}})();
  const paint=(blocked=new Set())=>{const st=timelineStatus(a,{target:targetLevelFor(readTarget(),a.id,live),plan:advancement(a),entries,spellEntries:spellEntriesNow,variants,blockedFeatSlots:blocked});unclean.replaceChildren();
   for(let n=1;n<=20;n++){const x=st[n];if(!x||(x.status!=='open'&&x.status!=='invalid'))continue;const r=el('button','mp-line mp-unclean-row');r.type='button';r.dataset.status=x.status;r.append(el('span','',`${t('Character level')} ${n}`),el('strong','',x.status==='invalid'?t('Not rule-compliant'):t('Incomplete')));r.addEventListener('click',()=>document.querySelector(`.mp-level-section[data-level="${n}"]`)?.scrollIntoView({block:'start',behavior:'smooth'}));unclean.append(r);}};
  paint();
  (async()=>{const blocked=new Set();try{const engine=await loadLeveler();const rows=await engine.inspectPlanPrerequisites(a);for(const row of rows){if(row.key&&!(row.passes??row.eligibility==='met'))blocked.add(row.key);}}catch(e){console.warn(ID,'Automatic rule checks unavailable',e);}
   try{const facts=ownedFacts(a);for(const e of entries){if(blocked.has(e.slot)||e.level<=live)continue;const pk=readablePacks().find(x=>x.collection===e.pack);if(!pk)continue;const doc=await getChoice(pk,e.id,['feat']);if(archetypeGate(doc,facts)?.state==='blocked')blocked.add(e.slot);}}catch(e){console.warn(ID,'Archetype check unavailable',e);}
   if(unclean.isConnected)paint(blocked);})();}
 const plan=advancement(a);const levelsBox=el('div','mp-level-list');p.append(levelsBox);const renderLevel=(selected)=>{const p=el('section','mp-level-section');p.dataset.level=String(selected);levelsBox.append(p);{const ban=el('h2','mp-level-banner');ban.append(el('span','',`${t('Character level')} ${selected}`));p.append(ban);}if(selected===1)creationView(p,a,plan);
 const slots=levelSlots(a,selected,variants);const section=block(p,`${t('Character level')} ${selected}`);section.classList.add('mp-plan-slots');section.querySelector(':scope>h2')?.remove();
 if(selected<=live){
  
  const locOf=i=>String(i.system?.location??'');const actual=(a.items?.contents??[]).filter(i=>i.type==='feat'&&(i.system?.level?.taken===selected||slots.some(sl=>locOf(i)===`${sl.kind}-${selected}`)));
  for(const i of actual){
   const row=el('article','mp-plan-slot mp-historical-feat');row.dataset.ruleKey=i.id;const draft=plan.retraining[i.id];row.dataset.hasDraft=String(!!draft);
   const lk=locOf(i).split('-')[0],kindText=planKind[lk]?t(planKind[lk]):typeLabel(i.type);
   const txt=el('span','mp-identity-text');
   if(draft){txt.append(el('small','mp-slot-kind',`${kindText} · ${t('Retraining draft')}`),nameGlyphAsync(el('strong','',itemName(draft)),draft));}
   else txt.append(el('small','mp-slot-kind',kindText),nameGlyph(el('strong','',itemName(i)),i));
   if(retrainingMatches(i,i)){
    // Tap the chosen feat: the list opens, picking another one swaps it on the character (backup first).
    // Without write permission the pick stays a retraining draft.
    const canSwap=a.isOwner&&pastWriteEnabled()&&!String(i.flags?.pf2e?.grantedBy?.id??'');
    const swapOnChoose=async(f,pack)=>{
     const doc=await getChoice(pack,f._id??f.id,['feat']);const res=await checkSwap(a,i.id,doc,pack.collection);
     const lines=k=>k.map(x=>t(x.key,x.vars??{}));
     if(res.state==='blocked'){await askConfirm({title:t('Swap not possible'),lines:lines(res.reasons),confirmLabel:t('Back'),danger:true});return;}
     if(!await askConfirm({title:t('Swap feat?'),message:t('{old} will be replaced by {new} on the character. A backup is made first.',{old:itemName(i),new:itemName(doc)}),lines:lines(res.warnings),confirmLabel:t('Swap feat'),danger:res.warnings.length>0}))return;
     await act(async()=>{await swapFeat(a,i.id,doc,pack.collection,{confirmed:res});await dropDraft(a,i.id);});
    };
    const open=button('',()=>browse(a,['feat'],false,{title:`${t(canSwap?'Swap feat':'Plan retraining')} · ${t('Character level')} ${selected}`,maxLevel:selected,predicate:f=>retrainingCandidateMatches(a,advancement(a),i,f,{ignoreLevel:true}),leveler:{level:selected,excludeFeat:i.id},evaluate:()=>({state:'review',reason:'Historical prerequisites and later dependencies need review.'}),chooseLabel:canSwap?'Swap feat':undefined,onChoose:canSwap?swapOnChoose:(f,pack)=>saveRetraining(a,i,f,pack.collection)}),'mp-slot-row');
    open.setAttribute('aria-label',`${kindText}: ${txt.querySelector('strong').textContent}`);open.append(txt,el('span','mp-row-chevron'));row.append(open);
    row.append(descriptionButton(i));
    if(draft)row.append(iconBtn('trash','Remove',()=>act(()=>removeRetraining(a,i.id)),'mp-danger'));
    row.append(el('small','mp-auto-rule mp-plan-review'));
   }else{
    const title=el('div','mp-history-title');title.append(txt);row.append(title,el('small','mp-auto-rule mp-plan-review'));const controls=el('div','mp-plan-controls');controls.append(descriptionButton(i));row.append(controls);
   }section.append(row);
  }const openIds=new Set(openPastSlots(a,selected,variants).map(x=>x.key));for(const sl of slots){const have=actual.filter(i=>locOf(i)===`${sl.kind}-${selected}`).length;const want=slots.filter(x=>x.kind===sl.kind).indexOf(sl)+1;if(have>=want)continue;const row=el('article','mp-plan-slot');row.dataset.state='empty';const txt=el('span','mp-identity-text');txt.append(el('small','mp-slot-kind',t(planKind[sl.kind]??sl.kind)),el('strong','mp-not-selected',t('Not selected')));
   if(openIds.has(sl.key)&&a.isOwner&&pastWriteEnabled()){const open=button('',()=>browse(a,['feat'],false,{title:`${t(planKind[sl.kind])} · ${t('Character level')} ${sl.level}`,maxLevel:sl.level,predicate:i=>candidateMatches(a,sl,i,{ignoreLevel:true}),leveler:{level:sl.level},evaluate:i=>validatePastFeat(a,sl,i),chooseLabel:'Add feat',onChoose:async(i,pack)=>{const doc=await getChoice(pack,i._id??i.id,['feat']);if(!await askConfirm({title:t('Add feat to a past level?'),message:t('{name} will be added to the character as {kind} at level {level}. A backup is made first.',{name:itemName(doc),kind:t(planKind[sl.kind]),level:sl.level}),confirmLabel:t('Add feat')}))return;await act(()=>writePastFeat(a,sl,doc));}}),'mp-slot-row');open.append(txt,el('span','mp-row-chevron'));row.append(open);}else row.append(txt);section.append(row);}if(!actual.length&&!slots.length)section.append(el('p','mp-muted',t('No acquired feats for this level.')));
 }
 else{if(!slots.length)section.append(el('p','mp-muted',t('No feat slots at this level.')));for(const slot of slots){const saved=entries.find(e=>e.slot===slot.key);const row=el('article','mp-plan-slot');row.dataset.state=saved?'filled':'empty';row.dataset.scrollKey=`plan-${slot.key}`;row.dataset.ruleKey=slot.key;
  const pickerOpts=()=>({title:`${t(planKind[slot.kind])} · ${t('Character level')} ${slot.level}`,maxLevel:slot.level,predicate:i=>candidateMatches(a,slot,i,{ignoreLevel:true}),leveler:{level:slot.level,excludeSlot:slot.key},evaluate:i=>validateCandidate(a,slot,i,readPlan(a),i.mpPack),onChoose:async(i,pack)=>{const saved=await saveChoice(a,slot,i,pack.collection);if(skillChoiceSpecs(i).length||saved?.find?.(x=>x.slot===slot.key)?.optionSpecs?.length)setTimeout(()=>openSheet('slot-'+slot.key,t(planKind[slot.kind]),sheetBuild),50);}});
  const sheetBuild=(body,a2)=>{const entry=readPlan(a2).find(e=>e.slot===slot.key);if(!entry){body.append(el('p','mp-muted',t('Not selected')));}else{const pk=readablePacks().find(x=>x.collection===entry.pack);body.append(el('strong','mp-sheet-name',pk?itemName({name:entry.name,sourceId:`Compendium.${entry.pack}.Item.${entry.id}`}):t('Compendium unavailable.')));const em=rarityMarker({rarity:entry.rarity});if(em){const b=el('small','mp-rarity','');b.dataset.rarity=em.rarity;b.title=t(em.rarity);b.setAttribute('role','img');b.setAttribute('aria-label',t(em.rarity));body.append(b);}}const c=el('div','mp-sheet-actions');c.append(button(t('Change feat'),()=>browse(a2,['feat'],false,pickerOpts()),'mp-primary'));if(entry){c.append(iconBtn('info','Description',async()=>{try{const pk=readablePacks().find(x=>x.collection===entry.pack);showDescription(await getChoice(pk,entry.id,['feat']));}catch(e){notice=t(e.message);render();}}),iconBtn('trash','Remove',()=>act(()=>removeChoice(a2,slot.key)),'mp-danger'));}body.append(c);if(entry){skillChoiceSection(body,a2,slot,entry);optionChoiceSection(body,a2,slot,entry);}};
  const open=button('',()=>{if(!saved){browse(a,['feat'],false,pickerOpts());return;}openSheet('slot-'+slot.key,t(planKind[slot.kind]),sheetBuild);},'mp-slot-row');
  open.disabled=typeof game.user?.setFlag!=='function'||typeof game.user?.getFlag!=='function';
  const txt=el('span','mp-identity-text');txt.append(el('small','mp-slot-kind',t(planKind[slot.kind])));
  if(saved){const pack=readablePacks().find(x=>x.collection===saved.pack);txt.append(nameGlyphAsync(el('strong','',pack?itemName({name:saved.name,sourceId:`Compendium.${saved.pack}.Item.${saved.id}`}):t('Compendium unavailable.')),saved));const sm=rarityMarker({rarity:saved.rarity});if(sm){const b=el('small','mp-rarity','');b.dataset.rarity=sm.rarity;b.title=t(sm.rarity);b.setAttribute('role','img');b.setAttribute('aria-label',t(sm.rarity));txt.append(b);}}else txt.append(el('strong','mp-not-selected',t('Not selected')));
  if(saved?.skillSpecs?.length){const done=choicesComplete(saved.skillSpecs,saved.choices);txt.append(el('small',done?'mp-muted':'mp-plan-review',done?saved.skillSpecs.map(sp=>skillName(a,saved.choices[sp.flag])).join(', '):t('Skill choice open')));}
  if(saved?.optionSpecs?.length){const done=optionsComplete(saved.optionSpecs,saved.choices);txt.append(el('small',done?'mp-muted':'mp-plan-review',done?saved.optionSpecs.map(sp=>optionLabel(specOptions(sp,globalThis.CONFIG?.PF2E).find(o=>o.value===saved.choices[sp.flag])??{value:saved.choices[sp.flag],label:saved.choices[sp.flag]})).join(', '):t('Feat choice open')));}
  open.append(txt,el('span','mp-row-chevron'));open.setAttribute('aria-label',`${t(planKind[slot.kind])}: ${saved?txt.querySelector('strong').textContent:t('Not selected')}${saved?.skillSpecs?.length&&choicesComplete(saved.skillSpecs,saved.choices)?' · '+saved.skillSpecs.map(sp=>skillName(a,saved.choices[sp.flag])).join(', '):''}`);row.append(open);
  if(saved)row.append(el('small','mp-plan-review mp-auto-rule',t(staleChoice(a,saved)?'Stored plan no longer matches an open slot.':'Loading…')));
  section.append(row);}}
 const orphaned=entries.filter(e=>e.level===selected&&!slots.some(s=>s.key===e.slot)||e.level===selected&&selected<=live);for(const e of orphaned){const row=el('div','mp-plan-slot');row.append(el('small','mp-plan-review',t('Stored plan no longer matches an open slot.')),el('strong','',readablePacks().some(x=>x.collection===e.pack)?itemName({name:e.name,sourceId:`Compendium.${e.pack}.Item.${e.id}`}):t('Compendium unavailable.')),iconBtn('trash','Remove',()=>act(()=>removeChoice(a,e.slot))));section.append(row);}
 const features=levelFeatures(a,selected);if(features.length){const b=block(p,t('Class features'));b.classList.add('mp-class-features');for(const f of features)line(b,itemName((a.items?.contents??[]).find(i=>i.sourceId===f.uuid||i._stats?.compendiumSource===f.uuid||i.flags?.core?.sourceId===f.uuid)??{name:f.name,sourceId:f.uuid}),t('Automatic grant'));}
 const count=boostCount(selected,variants.gab);const skill=skillIncreaseCount(a,selected);
 const tiles=el('div','mp-tiles');
 if(count){const chosenN=boostChoices(a,plan,selected,variants).length;const open=Math.max(0,count-chosenN)+(selected===1?creationOpenBoosts(a,plan):0);
  tiles.append(tile(t('Ability boosts'),open,()=>openSheet('boosts-'+selected,t('Ability boosts')+` · ${t('Character level')} ${selected}`,(body,a2)=>{const pl=advancement(a2);boostPanel(body,a2,pl,selected,currentLevel(a2),variantState(),boostCount(selected,variantState().gab));})));}
 if(selected===1)tiles.append(tile(t('Initial skill training'),0,()=>openSheet('skills-1',t('Initial skill training'),(body,a2)=>initialSkillsPanel(body,a2,advancement(a2))),'',(()=>{const n=(plan.creation.skills??[]).length,lim=initialSkillBudget(a,plan).limit;return lim!==null?(n>=lim?'✓':`${n} / ${lim}`):n;})()));
 if(skill>0&&selected>1){const chosenN=(plan.skills[selected]??[]).length;tiles.append(tile(t('Skill increases'),Math.max(0,skill-chosenN),()=>openSheet('skills-'+selected,t('Skill increases')+` · ${t('Character level')} ${selected}`,(body,a2)=>skillPanel(body,a2,advancement(a2),selected,currentLevel(a2),skillIncreaseCount(a2,selected)))));}
 if(selected>live){const sn=levelSpellState(a,selected,(()=>{try{return readSpellPlan(a);}catch{return [];}})());if(sn)tiles.append(tile(t('Spells'),sn.progress.open+sn.progress.signatureOpen.length,()=>openSheet('spells-'+selected,t('Spells')+` · ${t('Character level')} ${selected}`,(body,a2)=>spellPanel(body,a2,selected))));}
 {const owed=selected>=2?intSkillOwed(a,plan,selected):null;if(owed>0){const n=(plan.intSkills?.[selected]??[]).length,nl=(plan.intLanguages?.[selected]??[]).length;tiles.append(tile(t('Intelligence skills'),Math.max(0,owed-n)+Math.max(0,owed-nl),()=>openSheet('int-'+selected,t('Intelligence skills')+` · ${t('Character level')} ${selected}`,(body,a2)=>intSkillsPanel(body,a2,advancement(a2),selected))));}}
 if(variants.dual&&selected===1){const second=readSecondClass(a);tiles.append(tile(t('Second class'),second?0:1,()=>openSheet('dual-class',t('Second class'),(body,a2)=>{const sc=readSecondClass(a2);body.append(el('small','mp-muted',t('Dual class: both classes grant their class feats. Ability boosts, general feats, skill feats and skill increases come once per level. These rules are not yet checked against the book.')));line(body,t('Second class'),sc?sc.name:t('Not selected'));const c=el('div','mp-sheet-actions');c.append(button(t('Choose second class'),()=>browse(a2,['class'],false,{title:t('Second class'),chooseLabel:'Choose second class',predicate:i=>i.type==='class'&&!String(i.mpPack??'').startsWith('pf2e-animal-companions.')&&(i.slug??i.system?.slug)!==(a2.class?.slug??a2.class?.system?.slug),evaluate:()=>({state:'review',reason:''}),onChoose:(i,pack)=>saveSecondClass(a2,i,pack.collection)}),'mp-primary'));if(sc)c.append(iconBtn('trash','Remove',()=>act(()=>saveSecondClass(a2,null)),'mp-danger'));body.append(c);}),second?second.name:''));}
 if(variants.abp&&variants.abp!=='noABP')for(const x of abpTiles({el,button,line,act,t,skillName,attributeLabel,skills:SKILLS.filter(k=>Object.hasOwn(a.skills??{},k)),mod:k=>a.system?.abilities?.[k]?.mod??null},a,selected,tile,openSheet))tiles.append(x);
 if(tiles.childElementCount)section.after(tiles);
 void refreshPlanChecks(a,section,{options:[]},null);};for(let n=1;n<=20;n++)renderLevel(n);primeItemNameIndexes(Object.values(a.class?.system?.items??{}).map(f=>({sourceId:f.uuid}))).then(changed=>{if(changed&&root&&tab==='Build')schedule();});
 suggestionBlock(p,a,plan);
 levelReadyBlock(p,a);
 applyBlock(p,a,plan);
 const noLevel=featsWithoutLevel(a);if(noLevel.length){const box=el('details','mp-panel mp-plan-current');box.append(el('summary','',`${t('Feats without a level')} · ${noLevel.length}`),el('p','mp-muted',t('The sheet does not record at which level these feats were taken, so no level view lists them.')));for(const i of noLevel){const r=line(box,itemName(i),typeLabel(i.type));r.classList.add('mp-document-row');r.append(descriptionButton(i));}p.append(box);}
 const current=el('details','mp-panel mp-plan-current');current.append(el('summary','',t('Current build')));currentBuildRows(current,a);p.append(current);
 const all=el('details','mp-panel mp-plan-current');all.append(el('summary','',t('Acquired feats')));items(all,a,['feat']);p.append(all);
 const allPlans=el('details','mp-panel mp-plan-current');allPlans.append(el('summary','',`${t('Saved plan')} · ${entries.length}`));for(const e of [...entries].sort((a,b)=>a.level-b.level)){const row=line(allPlans,readablePacks().some(x=>x.collection===e.pack)?itemName({name:e.name,sourceId:`Compendium.${e.pack}.Item.${e.id}`}):t('Compendium unavailable.'),`${t('Character level')} ${e.level}`);row.append(iconBtn('trash','Remove',()=>act(()=>removeChoice(a,e.slot))));}p.append(allPlans);
}

const informButton=()=>button(t('Inform GM'),()=>act(async()=>{const r=await informGm({user:game.user,users:game.users.contents,create:m=>ChatMessage.create(m),text:t('has no character yet and asks for one to be assigned.')});if(!r.ok)throw new Error(r.reason==='recent'?'The GM has been informed already.':'No GM found.');}),'mp-primary');
// Startmenü (wie Pathbuilder): erscheint bei jedem Start, ersetzt die automatische Übernahme. screen: 'start' | 'load' | null (im Charakter).
const startList=()=>selectable().filter(a=>!isCompanion(a));
function loadCharacter(c){actorId=c.id;game.user.setFlag?.(ID,LAST_FLAG,c.id)?.catch?.(()=>{});screen=null;tab='About';notice='';render();}
function startView(p){
 const list=startList(),opt=startOptions({ownedCount:list.length,canCreate:canCreateDirectly()});
 const b=block(p,t(screen==='load'?'Choose a character':'Start menu'));b.classList.add('mp-start');
 if(screen==='load'){
  const last=game.user.getFlag?.(ID,LAST_FLAG),grid=el('div','mp-start-list');
  for(const [i,c] of orderCharacters(list,last).entries()){
   const card=button('',()=>loadCharacter(c),'mp-start-card');
   if(portraitSrc(c)){const img=el('img','mp-start-portrait');img.src=portraitSrc(c);img.alt='';card.append(img);}
   const txt=el('span','mp-start-text');txt.append(el('strong','',c.name),el('small','mp-muted',t('Level {level} · {class}',{level:c.level??c.system?.details?.level?.value??'?',class:c.class?.name??t('Character')})));if(i===0&&c.id===last)txt.append(el('small','mp-gold',t('Last used')));
   card.append(txt);grid.append(card);
  }
  b.append(grid);const acts=el('div','mp-menu-actions');acts.append(button(t('Back'),()=>{screen='start';render();},'mp-primary'));b.append(acts);return;
 }
 const acts=el('div','mp-menu-actions mp-start-actions');
 const create=button(t('New character'),()=>openCreateWizard(wizardDeps(),{onDone:wizardDone}),'mp-primary');
 const load=button(t('Load character'),()=>{const now=startList();if(now.length===1)loadCharacter(now[0]);else{screen='load';render();}},'mp-primary');load.disabled=!opt.load;
 acts.append(create,load);b.append(acts);
 const lo=()=>button(t('Log out'),async()=>{if(await askConfirm({title:t('Log out'),message:t('Log out?'),confirmLabel:t('Log out')}))game.logOut();});
 {const out=el('div','mp-menu-actions');out.append(lo());b.append(out);}
 if(opt.create==='request')b.append(el('p','mp-muted',t('You cannot create actors yourself. The GM creates the empty character after your request.')));
 if(!opt.load){b.append(el('p','mp-muted',t('You have no character to load yet.')));if(!game.user.isGM){const more=el('div','mp-menu-actions');more.append(informButton());b.append(more);}}
 if(notice)b.append(el('p','mp-muted',notice));
}
// Spieler ohne Charakter: neuen anlegen oder GM informieren (Paket 1). Das Anlegen folgt mit Paket 2.
function noCharacterBlock(p){
 const b=block(p,t('Welcome'));
 b.append(el('p','',t('No character is assigned to you yet. Create a new one or let your GM know.')));
 const acts=el('div','mp-menu-actions');
 acts.append(informButton());
 acts.prepend(button(t('Create character'),()=>openCreateWizard(wizardDeps(),{onDone:wizardDone}),'mp-primary'));
 b.append(acts);
}
function buildWriteEnabled(){try{return setupComplete()&&game.settings.get(ID,'writeCharacterBuild')===true;}catch{return false;}}
const wizardDeps=()=>({el,button,dialog,pickRow,browseFeat:(a,slot,onChoose)=>browse(a,['feat'],false,{title:`${t(planKind[slot.kind]??'Feat')} · ${t('Character level')} 1`,maxLevel:1,chooseLabel:'Choose feat',predicate:i=>candidateMatches(a,{...slot,level:1},i,{ignoreLevel:true}),leveler:{level:1},evaluate:()=>({state:'met'}),onChoose:(f,pack)=>onChoose({uuid:f.uuid??`Compendium.${pack.collection}.Item.${f.id}`,name:itemName(f)})})});
function wizardDone(a){if(a?.id){actorId=a.id;game.user.setFlag?.(ID,LAST_FLAG,a.id)?.catch?.(()=>{});}screen=null;notice=t('Updated');schedule();}
// Angelegter, noch leerer Charakter (GM-Weg oder Abbruch): weiter ausfüllen.
function unfinishedBlock(p,a){const state=a.flags?.[ID]?.created?.state;const hasClass=a.items.some(i=>i.type==='class');if(state==='levelone'||(state==='creating'&&hasClass)){const b=block(p,t('Character not finished'));b.append(el('p','',t('Feats and skills of level 1 are still to choose.')));b.append(button(t('Continue creating'),()=>openLevelOne(a,wizardDeps(),{onDone:wizardDone}),'mp-primary'));return;}if(state!=='creating')return;const b=block(p,t('Character not finished'));b.append(el('p','',t('This character has no ancestry, background and class yet.')));b.append(button(t('Continue creating'),()=>openCreateWizard(wizardDeps(),{resume:a,onDone:wizardDone}),'mp-primary'));}
function buildChangeBlock(p){const a=actor();const b=block(p,t('Character build'));const acts=el('div','mp-menu-actions');acts.append(button(t('Create character'),()=>openCreateWizard(wizardDeps(),{onDone:wizardDone})));b.append(acts);}
// Hinweis auf weitere Reiter: Verlauf am Rand, solange links oder rechts noch etwas verborgen ist.
function navFade(nav){const upd=()=>{nav.dataset.moreStart=String(nav.scrollLeft>4);nav.dataset.moreEnd=String(nav.scrollLeft+nav.clientWidth<nav.scrollWidth-4);};nav.addEventListener('scroll',upd,{passive:true});requestAnimationFrame(upd);}
function render(){if(!root)return;if(activeSheet){const o=root.querySelector('dialog.mp-sheet');if(o)sheetScroll=o.scrollTop;}rememberView(root.querySelector('main'));root.replaceChildren();if(screen){const m=el('main','mp-main');m.dataset.viewKey='start';root.append(m);startView(m);return;}const list=selectable();if(!list.some(a=>a.id===actorId))actorId=chooseActor({ids:list.map(x=>x.id),stored:game.user.getFlag?.(ID,LAST_FLAG),userCharacter:game.user.character?.id})??undefined;const a=actor();dailyBackup();const nav=el('nav','mp-tabs');nav.setAttribute('aria-label',t("Character sections"));for(const t of tabs){if(t==='Group'&&!(a&&hasGroupTab(a)))continue;const b=button(translateTab(t),()=>{tab=t;notice='';expanded='';render();},t===tab?'active':'');b.dataset.codexSection=t;b.setAttribute('aria-current',t===tab?'page':'false');b.prepend(sectionIcon(t));nav.append(b);}if(a)nav.prepend(sideIdentity(a));root.append(nav);navFade(nav);nav.querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});const p=el('main','mp-main');p.dataset.viewKey=JSON.stringify([a?.id,tab]);root.append(p);if(!setupComplete()&&!game.user.isGM)p.append(el('p','mp-muted',t('The GM has not finished the setup yet. Until then the module changes nothing on your character.')));if(tab==='Menu'||!a){menuView(p);if(!a){if(loginState({ids:list.map(x=>x.id),isGM:game.user.isGM})==='none')noCharacterBlock(p);else p.append(el('p','mp-empty',t("No owned character. Ask your GM to assign ownership.")));}return;}const s=a.system;
 if(tab==='About')unfinishedBlock(p,a);switch(tab){case 'About':{const sel=el('select','mp-select');sel.setAttribute('aria-label',t("Character"));for(const c of list){const o=el('option','',c.name);o.value=c.id;o.selected=c.id===a.id;sel.append(o);}sel.addEventListener('change',()=>{actorId=sel.value;game.user.setFlag?.(ID,LAST_FLAG,actorId)?.catch?.(()=>{});gearOpen='';gearQuery='';gearType='';spellQuery='';lastRoll=null;notice='';render();});const heroRow=el('div','mp-hero-row');const hero=el('div','mp-hero');{const img=el(portraitSrc(a)?'img':'span','mp-portrait');if(portraitSrc(a)){img.src=portraitSrc(a);img.alt='';}const tap=button('',()=>openPortrait(a),'mp-portrait-btn');tap.setAttribute('aria-label',t('Open portrait'));tap.append(img);heroRow.append(tap);}const identity=el('div','mp-identity');identity.append(el('small','mp-gold',t('Level {level} · {class}',{level:a.level??a.system.details.level.value,class:a.class?itemName(a.class):t('Character')})),sel);hero.append(identity);heroRow.append(hero);p.append(heroRow);const vitals=el('div','mp-vitals');counter(vitals,a,'hp',t("Hit points"));const ac=el('div','mp-counter mp-ac');const acValue=a.system.attributes.ac?.value??'—';const acLabel=el('small','mp-ac-label',armorClassShort());acLabel.title=t('Armor class');ac.setAttribute('role','group');ac.setAttribute('aria-label',`${t('Armor class')}: ${acValue}`);ac.append(acLabel,el('strong','',acValue));vitals.append(ac);counter(vitals,a,'hero',t("Hero points"));p.append(vitals);const b=block(p,t("Attributes"));const grid=el('div','mp-attributes');for(const [k,v] of Object.entries(s.abilities??{})){const x=el('div','mp-attribute');x.append(el('small','',attributeLabel(k)),el('strong','',signed(v.mod)));grid.append(x);}b.append(grid);const d=block(p,t("Character"));line(d,typeLabel("ancestry"),a.ancestry?itemName(a.ancestry):undefined);line(d,typeLabel("background"),a.background?itemName(a.background):undefined);line(d,typeLabel("class"),a.class?itemName(a.class):undefined);xpLine(d,a);line(d,t("Speed"),landSpeed(a)??'—').firstChild.prepend(relief('boot'));
 const cdc=a.classDC??null;const cdcValue=cdc?.dc?.value??a.system?.attributes?.classDC?.value;
 if(Number.isFinite(cdcValue)){if(cdc?.dc&&Number.isFinite(cdc.rank)){skillLine(d,a,{slug:'',text:t('Class DC'),mod:cdcValue,plain:true,rank:cdc.rank,statistic:cdc.dc});watchRows(d);}else line(d,t('Class DC'),cdcValue);}
 const senses=(a.system?.perception?.senses??[]).map(x=>loc(x?.label)||(globalThis.CONFIG?.PF2E?.senses?.[x?.type]?loc(CONFIG.PF2E.senses[x.type]):String(x?.type??''))).filter(Boolean);
 line(d,t('Senses'),senses.length?senses.join(', '):t('None'));break;}
 case 'Defense':defense(p,a);break;
 case 'Combat':combatView(p,a,{el,block,line,button,act,runNative,dialog,statLine:(box,actor,stat)=>{skillLine(box,actor,stat);watchRows(box);},busy:()=>busy,quickRoll:()=>quickRoll});break;
 case 'Skills':{const b=block(p,t("Skill checks"));rollPreference(b);const input=el('input','mp-search');input.type='search';input.placeholder=t("Search skills");input.setAttribute('aria-label',t("Search skills"));input.value=skillQuery;const results=el('div');const draw=()=>{results.replaceChildren();const per=a.getStatistic?.('perception');if(per&&statisticLabel('perception',per.label??t('Perception')).toLocaleLowerCase().includes(skillQuery.toLocaleLowerCase()))statRow(results,a,{slug:'perception',label:per.label??t("Perception"),mod:per.mod,rank:per.rank},{detail:true});statRows(results,a,'skills',{detail:true});};input.addEventListener('input',()=>{skillQuery=input.value;draw();});b.append(input,results);draw();watchSkillRows(results);requestAnimationFrame(()=>fitSkillRows(results));loreForm(b,a);break;}
 case 'Build':plannerView(p,a);break;
 case 'Offense':offense(p,a);break;
 case 'Group':{const party=partyOf(a);if(!party||partyAccess(party)==='none'){p.append(el('p','mp-muted',t('No entries.')));break;}inventoryView(p,party,{group:true,character:a});primeItemNameIndexes(inventoryItems(party)).then(changed=>{if(changed&&root&&tab==='Group')schedule();});break;}
 case 'Gear':inventoryView(p,a);primeItemNameIndexes(inventoryItems(a)).then(changed=>{if(changed&&root&&tab==='Gear')schedule();});break;
 case 'Spells':p.dataset.loading='true';spellView(p,a).catch(e=>{if(p.isConnected)p.append(el('p','mp-muted',t('Spell data unavailable.')));console.error(ID,e);}).finally(()=>{if(p.isConnected){p.dataset.loading='false';restoreView(p);}});break;
 case 'Pets':petsView(p,a);break;
 case 'Feats':items(block(p,t('Feats')),a,['feat']);break;
 case 'Actions':actions(p,a);break;}
if(tab!=='Spells')restoreView(p);if(activeSheet){showSheet();}const totals=visibleRollTotals(lastRoll,rollActorIds());const foot=el('footer','mp-footer');if(totals.length){const result=el('div','mp-roll-result');result.append(el('span','',t('Last visible roll')),el('strong','',totals.join(' / ')));foot.append(result);if(a&&lastRoll&&canHeroReroll(a,lastRoll)){const rr=button(t('Reroll with hero point ({count} left)',{count:heroPoints(a)}),()=>act(()=>runNative(()=>heroReroll(a,lastRoll))),'mp-hero-reroll');rr.disabled=busy;foot.append(rr);}}if(notice)foot.append(el('div','',notice));if(!totals.length&&!notice)foot.hidden=true;foot.setAttribute('role','status');root.append(foot);}
function close(){if(exclusive)return;clearRaised();lastRoll=null;root?.remove();root=null;document.body.classList.remove('mp-open');}
function open(){if(root)return;try{screen='start';{const last=resumeActorId(startList(),game.user.getFlag?.(ID,LAST_FLAG));if(last){actorId=last;screen=null;tab='About';}}root=el('div','mp-root');root.id='pf2e-mobile-player';root.lang=game.i18n?.lang??'en';document.body.append(root);document.body.classList.add('mp-open');render();}catch(e){console.error(ID,'Mobile Player startup failed',e);root?.remove();root=null;document.body.classList.remove('mp-open');if(!globalThis.__pf2eMpBoot)globalThis.ui?.notifications?.error?.(String(e.message??e));}}
Hooks.on('createChatMessage',message=>{if(root&&ownActorRoll(message,rollActorIds())){lastRoll=message;schedule();}});
Hooks.on('createChatMessage',message=>{const f=message?.flags?.pf2e;if(!root||!message.isAuthor||f?.modifierName!=='dying-recovery'||!f?.context?.isReroll)return;const a=message.actor;if(!a)return;recoveryRerollFromMessage(a,message).catch(e=>console.warn(ID,'recovery reroll',e)).finally(schedule);});
Hooks.on('updateChatMessage',message=>{if(lastRoll?.id===message.id){lastRoll=message;schedule();}});
Hooks.on('deleteChatMessage',message=>{if(lastRoll?.id===message.id){lastRoll=null;schedule();}});
Hooks.on('renderApplication',promoteDialog);
Hooks.on('renderApplicationV2',promoteDialog);
// Legacy PF2e dialog-specific hooks cover versions with restricted base hooks.
Hooks.on('renderCheckModifiersDialog',promoteDialog);
Hooks.on('renderDamageModifierDialog',promoteDialog);
Hooks.on('renderDialogV2',promoteDialog);
function schedule(){if(!root||pending)return;pending=true;requestAnimationFrame(()=>{pending=false;if(!busy&&!root?.querySelector('dialog[open]'))render();});}
function safeResolutionFilter(){try{installResolutionFilter();}catch(e){console.warn(ID,'Resolution filter failed',e);}}
Hooks.once('init',()=>{
 safeResolutionFilter();
 // Module settings in display order (Foundry lists them in registration order): Writing, Rules, Variant, Feat access, Device. Keys never change (stored values). See SETTINGS.md. Registration must never block startup.
 try{
  const onChange=()=>schedule();
  game.settings.register(ID,'writeLevelUp',{name:t('Writing · Level up'),hint:t('Players can apply a completed level up to their character: level, feats, ability boosts and skill increases. A backup is made first.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange:()=>schedule()});
  game.settings.register(ID,'writeBuild',{name:t('Writing · Planned skill ranks and boosts'),hint:t('Players can apply planned skill ranks and free ability boosts of reached levels to their character.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange});
  game.settings.register(ID,'writeXp',{name:t('Writing · XP entry'),hint:t('Players can add XP to their character in the module. The level follows from the XP, but only the GM approves it. A backup is made first.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange:()=>schedule()});
  game.settings.register(ID,'writeCharacterBuild',{name:t('Writing · Class and ancestry change'),hint:t('Players can change class, ancestry, heritage or background of their character in the module. A backup is made first.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange:()=>schedule()});
  game.settings.register(ID,'playerCreateCharacters',{name:t('Writing · New characters'),hint:t('On: the module gives the player roles the Foundry permission "Create new actors". This permission applies in all of Foundry, not only in the module. Off: the module takes back only what it set itself. Players can still ask the GM to create the empty character.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange:()=>{syncCreatePermission().catch(e=>console.warn(ID,'permission sync failed',e));schedule();}});
  game.settings.register(ID,'partyStash',{name:t('Writing · Group inventory'),hint:t('Players can manage the group inventory (PF2e party) in the module: move items and coins between their character and the group, and sell group items. The module gives players who own a character the Foundry permission Owner on the party actor, so they can also rename it on the PF2e sheet. Off: the module takes back only what it set itself.'),scope:'world',config:true,type:Boolean,default:true,onChange:()=>{import('./party-wire.mjs').then(m=>m.syncPartyAccess()).catch(e=>console.warn(ID,'party access sync failed',e));schedule();}});
  game.settings.register(ID,'partyLoad',{name:t('Writing · Group load'),hint:t('Each member can carry a certain amount up to the encumbrance threshold. The group has the sum of what is left, and the group inventory uses it up. If the sum falls below zero, every member gets the Encumbered condition, as PF2e applies it to single characters. It needs the PF2e setting for encumbrance automation and an online GM. Off: the module only shows the capacity.'),scope:'world',config:true,type:Boolean,default:true,onChange:()=>{import('./party-load.mjs').then(m=>m.syncGroupLoad());schedule();}});
  game.settings.register(ID,'partyGrant',{scope:'world',config:false,type:Object,default:{}});
  game.settings.register(ID,'createPermissionGrant',{scope:'world',config:false,type:Array,default:[]});
  game.settings.register(ID,'writeCompanion',{name:t('Writing · Eidolon and familiar'),hint:t('Players can raise their eidolon to the level of its summoner in the module, including the attribute choices, and change their familiar (abilities, attribute, assignment). A backup is made first.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange:()=>schedule()});
  game.settings.register(ID,ENFORCE_KEY,{name:t('Rules · Enforce feat prerequisites'),hint:t('On: a feat whose prerequisite is clearly not met cannot be planned. Prerequisites the module cannot read stay selectable with a hint. Off: no feat is blocked by prerequisites, the hint only says what is not met. Rarity does not block feats: players may plan every rarity, it is shown as a marker.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange});
  game.settings.register(ID,DEDICATION_KEY,{name:t('Rules · Archetype dedication rule'),hint:t('On: a new dedication feat needs two other feats of the archetype you already follow. Off: the module does not check this.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange});
  game.settings.register(ID,ANCESTRY_FILTER_KEY,{name:t('Rules · Filter ancestry feats by ancestry'),hint:t('On: ancestry feat slots only accept feats of the character\'s ancestry or heritage (and adopted or mixed ancestry) and feats without an ancestry trait. Off: every ancestry feat can be planned.'),scope:'world',config:true,type:Boolean,default:true,restricted:true,onChange});
  game.settings.register(ID,'ancestryParagon',{name:t('Variant · Ancestry paragon'),hint:t('Characters get two ancestry feats at level 1 and another at every odd level. The PF2e system has no setting for this, so the planner uses this one. The character sheet shows the extra feats as bonus feats.'),scope:'world',config:true,type:Boolean,default:false,restricted:true,onChange});
  game.settings.register(ID,'dualClass',{name:t('Variant · Dual class (experimental)'),hint:t('Characters have a second class in the planner. The PF2e sheet holds only one class, so the second one exists only in the plan. The rules are not yet checked against the book.'),scope:'world',config:true,type:Boolean,default:false,restricted:true,onChange});
  // Obsolete since rarity no longer blocks feats or spells. Kept registered so stored values are not lost.
  game.settings.register(ID,'accessUncommon',{scope:'world',config:false,type:Boolean,default:false,restricted:true,onChange});
  game.settings.register(ID,'accessSlugs',{scope:'world',config:false,type:String,default:'',restricted:true,onChange});
  game.settings.register(ID,'mobileCleanup',{name:t('Device · Phone view: hide Foundry and skip the map'),hint:t('Applies to this device only. On phones and tablets players see only the mobile view: the Foundry interface is hidden and the map is not loaded (browser setting Disable canvas). Takes effect after reloading. Turn it off to get the normal Foundry view back on this device.'),scope:'client',config:true,type:Boolean,default:true,onChange:()=>{}});
 }catch(e){console.warn(ID,'access settings unavailable',e);}
 try{
  game.settings.register(ID,THEME_KEY,{scope:'client',config:false,type:String,default:'eisen',onChange:v=>applyTheme(v)});
  applyTheme(readTheme());
  game.settings.register(ID,'levelTarget',{scope:'world',config:false,type:Object,default:{mode:'group',groupLevel:null,perActor:{}},onChange:()=>schedule()});
  game.settings.register(ID,'gmSeen',{scope:'world',config:false,type:Object,default:{}});
  game.settings.register(ID,DONE_KEY,{scope:'world',config:false,type:Boolean,default:false,onChange:()=>{import('./party-wire.mjs').then(m=>m.syncPartyAccess()).catch(e=>console.warn(ID,'party access sync failed',e));syncCreatePermission().catch(e=>console.warn(ID,'permission sync failed',e));try{gmSweepCharacters();gmSweepCompanions();}catch(e){console.warn(ID,'sweep failed',e);}schedule();}});
  game.settings.registerMenu(ID,'setupAssistant',{name:t('Setup assistant'),label:t('Open setup assistant'),hint:t('First start in a world: saves a copy of every character assigned to a player before the module changes anything on a character sheet. It can be opened again later to add copies.'),icon:'fa-solid fa-wand-magic-sparkles',type:createSetupApp(),restricted:true});
  game.settings.registerMenu(ID,'gmOverview',{name:t('Changes since the last login'),label:t('Open overview of changes'),hint:t('Shows what players changed on their characters since the GM last saw them, and what looks inconsistent. Closing the window marks the shown state as seen.'),icon:'fa-solid fa-clipboard-list',type:createGmOverviewApp(),restricted:true});
  game.settings.registerMenu(ID,'levelTarget',{name:t('Target levels'),label:t('Open target levels'),hint:t('The GM sets up to which level characters may advance. The module never lowers a level.'),icon:'fa-solid fa-stairs',type:createTargetApp(),restricted:true});
  game.settings.registerMenu(ID,'characterBackup',{name:t('Character backup'),label:t('Open character backup'),hint:t('Automatic copies of your characters, restore and download. The module saves a character before it changes items.'),icon:'fa-solid fa-floppy-disk',type:createBackupApp(),restricted:false});
  game.settings.registerMenu(ID,'portraits',{name:t('Adopt portraits'),label:t('Open portraits'),hint:t('Uploads the portraits players chose in the module and writes them to the character sheet, the prototype token and placed tokens.'),icon:'fa-solid fa-image-portrait',type:createPortraitApp(),restricted:true});
 }catch(e){console.warn(ID,'backup menu unavailable',e);}
 try{
  const Base=foundry.applications.api.ApplicationV2;
  class MobileViewOpener extends Base{async render(){open();return this;}async close(){return this;}}
  game.settings.registerMenu(ID,'openMobileView',{name:t('Open mobile view (test)'),label:t('Open mobile view'),hint:t('Opens the mobile view on this desktop for testing. The Mobile player button is only shown on phones and tablets.'),icon:'fa-solid fa-mobile-screen',type:MobileViewOpener,restricted:false});
 }catch(e){console.warn(ID,'mobile view menu unavailable',e);}
});
Hooks.once('setup',safeResolutionFilter);

// Foundry-Recht ACTOR_CREATE mit der Einstellung 'playerCreateCharacters' abgleichen. Nur der aktive GM schreibt.
async function syncCreatePermission(){
 if(!game.user?.isGM||game.users?.activeGM?.id!==game.user.id||!setupComplete())return;
 const enabled=game.settings.get(ID,'playerCreateCharacters')===true;
 const perms=foundry.utils.deepClone(game.settings.get('core','permissions')??{});
 const plan=planPermission({enabled,roles:perms.ACTOR_CREATE,granted:game.settings.get(ID,'createPermissionGrant')});
 if(!plan.changed)return;
 if(JSON.stringify(plan.roles)!==JSON.stringify([...(perms.ACTOR_CREATE??[])].map(Number).sort()))await game.settings.set('core','permissions',{...perms,ACTOR_CREATE:plan.roles});
 await game.settings.set(ID,'createPermissionGrant',plan.granted);
}
function onReady(){if(game.system.id!=='pf2e')return;game.modules.get(ID).api={open,close};registerGmWorker();registerCharacterWorker();registerPartyAccessSync();registerGroupLoadSync();syncCreatePermission().catch(e=>console.warn(ID,'permission sync failed',e));safeResolutionFilter();const mode=new URLSearchParams(location.search).get('mobile-player');if(mobileDevice()||mode==='1')document.body.append(button(t("Mobile player"),open,'mp-launcher'));exclusive=shouldAutoOpen(game.user,mobileDevice(),mode);startCleanup(mode);if(exclusive||mode==='1')open();}
// Outcome goes to the early boot layer (src/boot.mjs): ready removes the loading view, a failed start keeps Foundry hidden and shows the error view.
Hooks.once('ready',()=>{if(game.system.id==='pf2e'&&game.user?.isGM){(setupComplete()?showOverviewOnLogin(createGmOverviewApp()):showSetupOnLogin(createSetupApp())).catch(e=>console.warn(ID,'gm first start failed',e));}if(game.system.id==='pf2e'&&game.user?.isGM){const XpApp=createXpApproveApp();let xpTimer=null;const notice=()=>{clearTimeout(xpTimer);xpTimer=setTimeout(()=>{try{showXpNotice(XpApp);}catch(e){console.warn(ID,'xp notice failed',e);}},1500);};notice();Hooks.on('updateActor',(a,changes)=>{if(changes?.system?.details?.xp!==undefined||changes?.system?.details?.level!==undefined)notice();});Hooks.on('updateSetting',s=>{if(s?.key===`${ID}.levelTarget`)notice();});}let ok=true;try{onReady();ok=!exclusive||!!root;}catch(e){console.error(ID,'ready failed',e);ok=false;}const boot=globalThis.__pf2eMpBoot;if(!boot)return;if(ok)boot.ready();else boot.fail(new Error('Mobile view did not start'));});
function cleanupOptIn(){try{return game.settings.get(ID,'mobileCleanup')!==false;}catch{return true;}}
function startCleanup(mode){
 try{
  const optIn=cleanupOptIn();
  if(optIn&&(exclusive||mode==='1'))document.body.classList.add('mp-clean');
  applyNoCanvas({get:()=>game.settings.get('core','noCanvas'),set:v=>game.settings.set('core','noCanvas',v),storage:localStorage,session:sessionStorage,reload:()=>location.reload()},{mobile:mobileDevice(),isGM:game.user?.isGM,mode,optIn}).catch(e=>console.warn(ID,'noCanvas switch failed',e));
 }catch(e){console.warn(ID,'phone cleanup failed',e);}
}
for(const hook of ['updateActor','createActor','deleteActor','createItem','updateItem','deleteItem','updateUser','createCombat','updateCombat','deleteCombat','createCombatant','updateCombatant','deleteCombatant','combatStart','combatTurnChange','combatRound'])Hooks.on(hook,schedule);
// PF2e-Fragen beim Anlegen (Eidolon, Begleiter, Vertrauter, Stufenaufstieg) beantwortet das Modul in seiner eigenen Maske.
setLiveAsk(info=>askChoice(info,{el,button,dialog}));
