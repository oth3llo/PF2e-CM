import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const css=read('styles/tablet.css');
const manifest=JSON.parse(read('module.json'));

test('TABLET-1 tablet.css is the last layout layer; only the theme layers (fonts, art-themes, art-frame-fix: colour and material) come after it',()=>{
 assert.deepEqual(manifest.styles.slice(manifest.styles.indexOf('styles/tablet.css')),['styles/tablet.css','styles/fonts.css','styles/art-themes.css','styles/art-frame-fix.css']);
 assert.ok(manifest.styles.indexOf('styles/codex.css')<manifest.styles.indexOf('styles/tablet.css'));
});

test('TABLET-2 every layout rule sits behind a min-width query, so phones stay untouched',()=>{
 const outside=css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/@media[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g,'').trim();
 // Only the hidden sidebar identity block may live outside a media query.
 assert.equal(outside,'#pf2e-mobile-player .mp-side-id{display:none}');
 for(const m of css.matchAll(/@media([^{]*)\{/g))assert.match(m[1],/min-width:(768|1024)px/);
});

test('TABLET-3 sidebar only in landscape from 1024 px, 224 px wide',()=>{
 assert.match(css,/@media \(min-width:1024px\) and \(orientation:landscape\)/);
 assert.match(css,/grid-template-columns:224px minmax\(0,1fr\)/);
});

test('TABLET-4 sidebar keeps every section and the 44 px touch size',()=>{
 const main=read('src/main.mjs');
 assert.match(main,/const tabs=\['Build','About','Combat','Defense','Offense','Gear','Group','Skills','Spells','Pets','Feats','Actions','Menu'\]/);
 assert.match(css,/min-height:52px/);
});

test('TABLET-5 class features carry the hook the two-column development layout needs',()=>{
 assert.match(read('src/main.mjs'),/classList\.add\('mp-class-features'\)/);
 assert.match(css,/\.mp-planner>\.mp-class-features\{grid-column:2\}/);
});
