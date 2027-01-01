// Leere Talentplätze vergangener Stufen füllen (Opus-Beratung 01.01.2027): direkt als Item mit Platz und Stufe anlegen,
// kein Planeintrag (Pläne für Stufen <= aktuelle Stufe gelten als ungültig). Vorher Sicherung (risky), Platz vor dem Anlegen erneut prüfen.
import {ID,owned} from './adapter.mjs';
import {levelSlots,candidateMatches,currentLevel,variantState} from './planner.mjs';
import {guardedWrite} from './backup.mjs';
import {withLevelUpPrompts} from './levelup.mjs';
import {writeEnabled} from './build-write.mjs';

const KINDS = new Set(['class', 'skill', 'general', 'ancestry']);
const featsOf = actor => Array.from(actor?.items ?? []).filter(i => i.type === 'feat');
const locationOf = i => String(i.system?.location ?? '');

// Plätze der Stufe `level`, die noch kein Talent tragen (nur einfache Plätze, keine Varianten).
export function openPastSlots(actor, level, variants = variantState()) {
  const cur = currentLevel(actor);
  if (!Number.isInteger(level) || !Number.isInteger(cur) || level > cur) return [];
  const slots = levelSlots(actor, level, variants).filter(s => KINDS.has(s.kind) && !s.variant);
  const feats = featsOf(actor);
  return slots.filter(slot => {
    const index = slots.filter(x => x.kind === slot.kind).indexOf(slot) + 1;
    return feats.filter(i => locationOf(i) === `${slot.kind}-${level}`).length < index;
  });
}

export function validatePastFeat(actor, slot, item) {
  if (!candidateMatches(actor, slot, item)) return {state: 'blocked', reason: 'This feat does not fit this slot.'};
  return {state: 'review', reason: 'Prerequisites for past levels cannot be checked reliably.'};
}

export async function writePastFeat(actor, slot, doc, {ask = null, guard = guardedWrite, enabled = writeEnabled} = {}) {
  if (!enabled()) throw Error('Writing the build is switched off by the GM.');
  if (!owned(actor) || actor.type !== 'character') throw Error('Character is not editable.');
  const flags = actor.flags?.[ID] ?? {};
  if (flags.levelup || flags.abc) throw Error('Another build step is still running.');
  if (!doc || doc.type !== 'feat' || !candidateMatches(actor, slot, doc)) throw Error('Choice is not valid.');
  const stillOpen = () => openPastSlots(actor, slot.level).some(s => s.key === slot.key);
  if (!stillOpen()) throw Error('This slot is no longer free.');
  return guard(actor, {reason: 'past-feat', risk: 'risky'}, async () => {
    if (!stillOpen()) throw Error('This slot is no longer free.');
    const data = doc.toObject();
    delete data._id;
    data.system = {...data.system, location: `${slot.kind}-${slot.level}`, level: {...data.system?.level, taken: slot.level}};
    data._stats = {...(data._stats ?? {}), compendiumSource: doc.uuid ?? data._stats?.compendiumSource};
    const before = new Set(Array.from(actor.items).map(i => i.id));
    try {
      await withLevelUpPrompts(ask, () => actor.createEmbeddedDocuments('Item', [data]));
      const created = Array.from(actor.items).filter(i => !before.has(i.id));
      if (!created.some(i => i.type === 'feat' && locationOf(i) === `${slot.kind}-${slot.level}`)) throw Error('Operation failed.');
      return created.map(i => i.id);
    } catch (e) {
      const fresh = Array.from(actor.items).filter(i => !before.has(i.id)).map(i => i.id);
      if (fresh.length) { try { await actor.deleteEmbeddedDocuments('Item', fresh); } catch { /* Sicherung bleibt der Rückweg */ } }
      throw e;
    }
  });
}
