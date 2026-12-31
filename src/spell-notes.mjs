// Hinweise des Zauberschritts als lesbare Texte (englische Schlüssel, übersetzt über i18n). Rein.
// Slot-Hinweise (Reason-Codes aus spell-slots) behalten den bisherigen Text, alle anderen bekommen einen eigenen.
const TEXT = {
  'granted-variable': 'The bloodline grants a spell here that depends on your choice. Add it on the PF2e sheet.',
  'granted-unresolved': 'A spell granted by your subclass could not be found. Add it on the PF2e sheet.',
  'granted-already-known': 'A spell granted by your subclass is already on the sheet.',
  'granted-spell-missing': 'Your subclass grants a spell at this rank. Add it on the PF2e sheet.',
  'focus-entry-missing': 'No focus spell entry found for the new focus spell. Add it on the PF2e sheet.',
  'focus-entry-ambiguous': 'Several focus spell entries found. Add the new focus spell on the PF2e sheet.',
  'focus-domain-pending': 'The domain of the new feat is not chosen yet. Add its focus spell after the level-up.',
  'domain-choice-needed': 'Several domains: the module asks which domain the advanced spell belongs to when you apply the level.',
  'focus-spell-unresolved': 'A new focus spell could not be found. Add it on the PF2e sheet.',
  'focus-choice-needed': 'This feat lets you choose a focus spell. Add your choice on the PF2e sheet.',
};
export const SLOT_NOTE_FALLBACK = 'Spell slots are not changed automatically ({code}). Check them on the PF2e sheet.';
export function spellNoteText(note) {
  const key = TEXT[note?.code];
  return key ? {text: key, params: {}} : {text: SLOT_NOTE_FALLBACK, params: {code: note?.code ?? ''}};
}
export const SPELL_NOTE_TEXTS = Object.values(TEXT);
