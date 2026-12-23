// Erzeugt src/spell-tables.mjs aus dem archivierten Leveler-Port (MIT, siehe LICENSE-LEVELER.txt).
// Aufruf: node tools/gen_spell_tables.mjs   (einmalig, Ergebnis ist eingecheckt)
import {writeFileSync,readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const base=path.resolve('archive/pf2e-cm-v0.3.11/scripts/core/leveler');
const dir=path.join(base,'classes');
const classes={};
for(const f of readdirSync(dir)){
 if(['registry.js','ensure.js','progression.js','editions.js','bounded-spell-slots.js','class-archetypes.js','class-archetype-requirements.js','deity-skill.js'].includes(f))continue;
 const mod=await import(pathToFileURL(path.join(dir,f)));
 for(const def of Object.values(mod)){
  if(!def?.slug||!def.spellcasting?.slots)continue;
  const sc=def.spellcasting,sig=(def.classFeatures??[]).find(x=>['signature-spells','unlimited-signature-spells'].includes(x.key));
  const slots=Object.fromEntries(Object.entries(sc.slots).map(([lv,row])=>[lv,Object.fromEntries(Object.entries(row).map(([r,n])=>[r==='cantrips'?'0':r,Array.isArray(n)?n[0]+n[1]:n]))]));
  classes[def.slug]={tradition:sc.tradition,type:sc.type,...(sc.bounded?{bounded:true}:{}),...(sc.animistType?{animistType:sc.animistType,apparitionType:sc.apparitionType}:{}),...(sc.selectionAdjustmentsByLevel?{adjust:sc.selectionAdjustmentsByLevel}:{}),...(sig?{signature:{key:sig.key,level:sig.level}}:{}),slots};
 }
}
// Korrektur gegen PF2e 8.7.2 (journals/classes.json, Psychiker): Unendlicher Geist gibt auf Stufe 20 zwei Plätze Rang 10.
classes.psychic.slots[20][10]=2;
const {SUBCLASS_SPELLS,resolveSubclassSpells}=await import(pathToFileURL(path.join(base,'data/subclass-spells.js')));
const granted={};
for(const [slug,data] of Object.entries(SUBCLASS_SPELLS)){
 const ranksFor=choices=>{const out=[];for(const r of [0,1,2,3,4,5,6,7,8,9,10]){const g=resolveSubclassSpells(slug,choices,r===0?'cantrip':r)?.grantedSpell;if(g)out.push(r);}return out;};
 const entry={};
 if(data.choiceFlag&&data.choices){entry.flag=data.choiceFlag;entry.by={};for(const opt of Object.keys(data.choices))entry.by[opt]=ranksFor({[data.choiceFlag]:opt});}
 const plain=ranksFor({});if(plain.length)entry.ranks=plain;
 if(entry.ranks||entry.by)granted[slug]=entry;
}
const lines=['// Erzeugt von tools/gen_spell_tables.mjs aus dem Leveler-Port (MIT). Nicht von Hand ändern.',
 '// slots[Stufe][Rang]: Zahl der Zauber im Repertoire bzw. Plätze je Rang, Rang 0 = Zaubertricks.',
 `export const CLASS_SPELLCASTING=${JSON.stringify(classes)};`,
 '// Unterklassen mit festen Zaubern: Ränge (0 = Zaubertrick), die die Unterklasse selbst gewährt.',
 `export const SUBCLASS_GRANTED=${JSON.stringify(granted)};`,''];
writeFileSync('src/spell-tables.mjs',lines.join('\n'));
console.log(Object.keys(classes).join(' '),Object.keys(granted).length);
