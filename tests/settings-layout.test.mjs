import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.mjs',import.meta.url),'utf8');
const de=JSON.parse(readFileSync(new URL('../lang/de.json',import.meta.url)));
const i18n=readFileSync(new URL('../src/i18n.mjs',import.meta.url),'utf8');
const reg=[...main.matchAll(/game\.settings\.register\(ID,([^,]+),\{(.*)\}\);/g)].map(m=>({key:m[1].replace(/'/g,''),body:m[2]}));
const menus=[...main.matchAll(/game\.settings\.registerMenu\(ID,'([^']+)'/g)].map(m=>m[1]);
const GROUPS=['Writing','Rules','Variant','Device'];
test('SET-1 stored setting keys stay unchanged (no lost values)',()=>{
 assert.deepEqual(reg.map(r=>r.key).sort(),['ANCESTRY_FILTER_KEY','DEDICATION_KEY','ENFORCE_KEY','accessSlugs','accessUncommon','ancestryParagon','dualClass','gmSeen','levelTarget','mobileCleanup','THEME_KEY','writeBuild','createPermissionGrant','DONE_KEY','FILTER_KEY','playerCreateCharacters','writeCharacterBuild','writeCompanion','writeLevelUp','writeXp','partyStash','partyGrant','partyLoad'].sort());
 assert.match(main,/ENFORCE_KEY='enforcePrerequisites'|from '\.\/prerequisite-policy/);
});
test('SET-2 visible settings are listed grouped, with the group as name prefix',()=>{
 const visible=reg.filter(r=>/config:true/.test(r.body));
 let last=-1;
 for(const r of visible){const name=/name:t\('([^']+)'\)/.exec(r.body)[1];const g=GROUPS.findIndex(x=>name.startsWith(x+' · '));assert.ok(g>=0,`${r.key}: prefix`);assert.ok(g>=last,`${r.key}: group order`);last=g;}
 assert.equal(visible.length,14);
});
test('SET-3 hidden bookkeeping settings are not configurable',()=>{
 for(const k of ['gmSeen','levelTarget'])assert.match(reg.find(r=>r.key===k).body,/config:false/);
});
test('SET-4 menus: test opener comes last',()=>{assert.equal(menus.at(-1),'openMobileView');assert.deepEqual(menus.slice(0,4),['setupAssistant','gmOverview','levelTarget','characterBackup']);});
test('SET-5 world switches are GM-only by scope, so hints do not repeat it',()=>{
 for(const r of reg.filter(r=>/config:true/.test(r.body)&&r.key!=='mobileCleanup'))assert.match(r.body,/scope:'world'/);
 assert.match(reg.find(r=>r.key==='mobileCleanup').body,/scope:'client'/);
 for(const [k,v] of Object.entries(de))if(/^PF2EMP\.SET_/.test(k))assert.doesNotMatch(v,/Nur der (GM|SL|Spielleitung)|nur der GM/i);
});
test('SET-6 German names use the same group words',()=>{
 const names=Object.entries(de).filter(([k])=>/^PF2EMP\.SET_\d*[13579]$/.test(k)).map(([,v])=>v);
 assert.equal(names.length,11);
 for(const v of names)assert.match(v,/^(Schreiben|Regeln|Variante|Gerät) · /);
 assert.ok(i18n.includes('PF2EMP.SET_1"'));
});
