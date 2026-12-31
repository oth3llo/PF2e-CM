// Wahlen in Klassenmerkmalen (ADR-005 Paket 6, S2). PF2e legt die Klassenmerkmale einer neuen Stufe selbst an und
// fragt dabei per ChoiceSet (Kämpfer: Waffenmeisterschaft). Der Plan trägt diese Wahlen vorab, der Aufstieg legt
// das Merkmal mit vorbelegter Auswahl an, PF2e findet es dann per sourceId und fragt nicht mehr.
// Speicher: Benutzer-Flag `classchoices-<actorId>` = [ {uuid, name, choiceSelections, choices} ].
import {ID} from './adapter.mjs';
import {CHOICE_MODE,choiceData,choiceSetComplete,presetChoiceSelections} from './choice-sets.mjs';

const safeId = s => typeof s === 'string' && /^[a-zA-Z0-9_-]+$/.test(s);
const flagKey = a => { if (!a?.isOwner || !safeId(a.id)) throw Error('Character is not editable.'); return `classchoices-${a.id}`; };

// Als Liste gespeichert: UUIDs enthalten Punkte, und Foundry zerlegt Punkte in Flag-Schlüsseln zu verschachtelten Objekten
// (im Test am 27.12.2026 als leere Wahl zurückgekommen). Die Rückgabe ist eine Zuordnung {uuid: Eintrag}.
export function readClassChoices(actor, user = globalThis.game?.user) {
  const v = user?.getFlag?.(ID, flagKey(actor));
  const out = {};
  if (Array.isArray(v)) for (const e of v) if (e && typeof e === 'object' && typeof e.uuid === 'string' && e.choiceSelections) out[e.uuid] = e;
  return out;
}
const asList = all => Object.values(all);
export async function saveClassChoice(actor, uuid, name, selections, user = globalThis.game?.user) {
  if (typeof uuid !== 'string' || !uuid) throw Error('Invalid selection.');
  const all = readClassChoices(actor, user);
  all[uuid] = {uuid, name: name ?? null, ...choiceData(selections)};
  await user.setFlag(ID, flagKey(actor), asList(all));
  return all;
}
export async function removeClassChoice(actor, uuid, user = globalThis.game?.user) {
  const all = readClassChoices(actor, user);
  delete all[uuid];
  await user.setFlag(ID, flagKey(actor), asList(all));
  return all;
}

// Status eines Klassenmerkmals: 'none' (keine Wahl, PF2e legt es still an), 'desktop' (nicht am Handy lösbar),
// 'open' (Wahl fehlt), 'stale' (gespeicherte Wahl passt nicht mehr zu PF2e), 'ready' (Wahl da, kann angelegt werden).
export async function classFeatureStatus(actor, uuid, {classify, valid, stored = null}) {
  const classification = await classify(actor, uuid);
  // LIVE: nur verschachtelte Wahlen, die das Modul beim Anlegen selbst stellt; wie 'none' ohne vorab gespeicherte Wahl.
  if (classification.mode === CHOICE_MODE.NONE || classification.mode === CHOICE_MODE.LIVE) return {status: 'none', classification};
  if (classification.mode === CHOICE_MODE.DESKTOP) return {status: 'desktop', classification};
  if (!stored || !choiceSetComplete(stored, classification)) return {status: 'open', classification};
  if (!(await valid(actor, uuid, stored))) return {status: 'stale', classification};
  return {status: 'ready', classification, stored};
}

// Item-Quelle zum Anlegen: Merkmal mit vorbelegten Wahlen und vorab gesetzter Id (keepId).
export function classFeatureSource(feature, stored, newId) {
  const data = JSON.parse(JSON.stringify(typeof feature.toObject === 'function' ? feature.toObject() : feature));
  const source = presetChoiceSelections(data, stored.choiceSelections);
  source._id = newId();
  return source;
}
