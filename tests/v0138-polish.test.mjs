import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const manifest=JSON.parse(read('module.json'));
test('AUD-POLISH-1 polish.css sits between codex.css and tablet.css',()=>{
 const i=manifest.styles.indexOf('styles/polish.css');
 assert.ok(i>manifest.styles.indexOf('styles/codex.css'));
 assert.ok(i<manifest.styles.indexOf('styles/tablet.css'));
});
test('AUD-POLISH-2 open planner decisions are not drawn in the error colour',()=>{
 const css=read('styles/polish.css');
 assert.match(css,/\.mp-not-selected\{color:var\(--mp-gold-bright\)\}/);
 assert.doesNotMatch(css.split('Menge mit sichtbarer')[0].split('Offene Entscheidungen')[1]??'',/mp-danger/);
});
test('AUD-POLISH-3 compendium filters name their own scope',()=>{
 const src=read('src/main.mjs');
 for(const k of ['All categories','Any rarity','Any level'])assert.ok(src.includes(k),k);
 assert.ok(!/option\(select,'',t\('All items'\)\);for\(const \[v,l\]/.test(src),'makeFilter must use the neutral label');
});
