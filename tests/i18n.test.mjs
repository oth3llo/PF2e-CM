import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {t,conditionLabel,statisticLabel,attributeLabel,typeLabel,rankLabel,rankName,iwrLabel,armorClassShort} from '../src-v0725/i18n.mjs';
const de=JSON.parse(readFileSync(new URL('../lang-v0725/de.json',import.meta.url)));
const en=JSON.parse(readFileSync(new URL('../lang-v0725/en.json',import.meta.url)));
function setup(lang='de',native={}){
 const dictionary={...(lang==='de'?de:en),...native};
 globalThis.game={i18n:{lang,localize:key=>dictionary[key]??key}};
 globalThis.CONFIG={PF2E:{conditionTypes:{frightened:'PF2E.ConditionTypeFrightened'},skills:{athletics:{label:'PF2E.Skill.Athletics'}},saves:{fortitude:'PF2E.SavesFortitude'},abilities:{str:'PF2E.AbilityStr'},proficiencyLevels:['PF2E.ProficiencyLevel0','PF2E.ProficiencyLevel1'],resistanceTypes:{fire:'PF2E.Resistance.Fire'}},Item:{typeLabels:{weapon:'TYPES.Item.weapon'}}};
}
test('German and English catalogs have identical nonempty keys',()=>{assert.deepEqual(Object.keys(de).sort(),Object.keys(en).sort());for(const value of Object.values(de))assert.ok(value.trim());});
test('German UI follows merged localization dictionary',()=>{setup();assert.equal(t('Build'),'Entwicklung');assert.equal(t('Roll'),'Würfeln');assert.equal(t('Close'),'Schließen');});
test('English UI remains available',()=>{setup('en');assert.equal(t('Build'),'Build');assert.equal(t('Roll'),'Roll');});
test('interpolation and accessibility labels localize',()=>{setup();assert.equal(t('Level {level} · {class}',{level:5,class:'Kämpfer'}),'Stufe 5 · Kämpfer');assert.equal(t('{label} decrease',{label:'Trefferpunkte'}),'Trefferpunkte verringern');});
test('PF2e condition labels override own fallback, without changing slug',()=>{setup('de',{'PF2E.ConditionTypeFrightened':'PF2e-Furcht'});assert.equal(conditionLabel('frightened'),'PF2e-Furcht');});
test('skill and save labels use native localization',()=>{setup('de',{'PF2E.Skill.Athletics':'PF2e-Athletik','PF2E.SavesFortitude':'PF2e-Zähigkeit'});assert.equal(statisticLabel('athletics','Athletics'),'PF2e-Athletik');assert.equal(statisticLabel('fortitude','Fortitude'),'PF2e-Zähigkeit');assert.equal(statisticLabel('lore-foo','Eigene Kunde'),'Eigene Kunde');});
test('attribute, item type, rank and IWR use native labels',()=>{setup('de',{'PF2E.AbilityStr':'Stärke','TYPES.Item.weapon':'PF2e-Waffe','PF2E.ProficiencyLevel1':'Geübt','PF2E.Resistance.Fire':'Feuer'});assert.equal(attributeLabel('str'),'Stärke');assert.equal(typeLabel('weapon'),'PF2e-Waffe');assert.equal(rankName(1),'Geübt');assert.equal(rankLabel(1),'G');assert.equal(iwrLabel('resistances',{type:'fire'}),'Feuer');});
test('missing system translation falls back to module labels',()=>{setup();assert.equal(statisticLabel('athletics','Athletics'),'Athletik');assert.equal(conditionLabel('frightened'),'Verängstigt');assert.equal(typeLabel('weapon'),'Waffe');});
test('missing module translation safely falls back to original string',()=>{globalThis.game={i18n:{lang:'en',localize:k=>k}};assert.equal(t('Close'),'Close');assert.equal(t('Unknown custom text'),'Unknown custom text');assert.equal(t('constructor'),'constructor');});
test('own adapter errors are localized',()=>{setup();assert.equal(t('Character is not editable.'),'Charakter darf nicht bearbeitet werden.');});

test('compact armor class uses RK in German and preserves the full label',()=>{setup();assert.equal(armorClassShort(),'RK');assert.equal(t('Armor class'),'Rüstungsklasse');});
test('compact armor class uses AC in English',()=>{setup('en');assert.equal(armorClassShort(),'AC');assert.equal(t('Armor class'),'Armor class');});
test('compact label fallback never emits the long source key',()=>{for(const lang of ['de','en']){globalThis.game={i18n:{lang,localize:k=>k}};assert.equal(armorClassShort(),lang==='de'?'RK':'AC');}});
test('catalog keys in i18n.mjs are unique (a version rename must not make two texts share one key)',()=>{const src=readFileSync(new URL('../src-v0725/i18n.mjs',import.meta.url),'utf8');const keys=[...src.matchAll(/^"(?:[^"\\]|\\.)+"\s*:\s*"(PF2EMP\.[^"]+)"/gm)].map(m=>m[1]);const seen=new Set(),dup=[];for(const k of keys){if(seen.has(k))dup.push(k);seen.add(k);}assert.deepEqual(dup,[]);});
