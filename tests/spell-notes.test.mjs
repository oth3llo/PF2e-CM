import {test} from 'node:test';import assert from 'node:assert/strict';
import {spellNoteText,SPELL_NOTE_TEXTS,SLOT_NOTE_FALLBACK} from '../src/spell-notes.mjs';
test('SPX-65 Hinweise des Zauberschritts: eigene Texte für Fokus- und Zauberhinweise, Fallback für Slot-Codes',()=>{
 assert.equal(spellNoteText({code:'focus-entry-missing'}).text.startsWith('No focus spell entry'),true);
 assert.deepEqual(spellNoteText({code:'slots-deviate'}),{text:SLOT_NOTE_FALLBACK,params:{code:'slots-deviate'}});
 assert.equal(new Set(SPELL_NOTE_TEXTS).size,SPELL_NOTE_TEXTS.length);});
