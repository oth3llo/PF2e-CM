// Eidolon auf eine höhere Stufe heben (Paket Eidolon-Stufe, Entwurf). Reine Logik, keine Foundry-Zugriffe.
// PF2e bettet beim Stufenwechsel die Klassenmerkmale des Eidolons ein und öffnet dabei die Dialoge der Merkmale
// (Attributswahl). Das Modul fragt die Wahlen selbst ab und bettet diese Merkmale vor dem Stufenwechsel mit
// vorbelegtem `selection` ein (wie beim Anlegen, siehe eidolon-choices.mjs). Gelesen am Testserver (28.12.2026):
// nur "Eidolon Ability Boosts" (Stufe 5, 10, 15, 20: vier verschiedene Attribute) und "Eidolon Transcendence"
// (Stufe 17: ein Attribut) haben ChoiceSets; Symbiosis und Transcendence-Fähigkeit des Typs haben keine.
import {choiceSetsOf, withSelections} from './eidolon-choices.mjs';

export const ABILITIES = Object.freeze(['str', 'dex', 'con', 'int', 'wis', 'cha']);
export const MAX_LEVEL = 20;
const BOOST_FLAGS = ['abilityBoostOne', 'abilityBoostTwo', 'abilityBoostThree', 'abilityBoostFour'];
const INCREASE_FLAG = 'abilityIncrease';

/** Art eines Merkmals nach seinen ChoiceSets: 'boosts' (4 verschiedene Attribute), 'increase' (1 Attribut) oder null (keine Wahl). */
export function featureKind(src) {
  const flags = choiceSetsOf(src).map(r => r.flag);
  if (!flags.length) return null;
  if (flags.length === BOOST_FLAGS.length && BOOST_FLAGS.every((f, i) => flags[i] === f)) return 'boosts';
  if (flags.length === 1 && flags[0] === INCREASE_FLAG) return 'increase';
  throw new Error(`Unsupported eidolon feature choices: ${flags.join(',')}`);
}

/** Zielstufe: Stufe des Beschwörers, höchstens 20, nie unter der aktuellen. */
export const targetLevel = (masterLevel, current) => {
  const m = Number.isFinite(masterLevel) ? Math.min(Math.floor(masterLevel), MAX_LEVEL) : null;
  return m !== null && Number.isFinite(current) && m > current ? m : null;
};

/**
 * Merkmale der Klasse zwischen den Stufen (from, to], die eine Wahl brauchen.
 * classItems: Werte aus `class.system.items` [{level, uuid, name}]; kindOf(uuid) -> 'boosts'|'increase'|null.
 * Rückgabe sortiert nach Stufe: [{level, uuid, name, kind}].
 */
export function choiceSteps(classItems, from, to, kindOf) {
  return (classItems ?? []).filter(i => i && Number.isFinite(i.level) && i.level > from && i.level <= to && typeof i.uuid === 'string')
    .map(i => ({level: i.level, uuid: i.uuid, name: i.name ?? '', kind: kindOf(i.uuid)})).filter(s => s.kind)
    .sort((a, b) => a.level - b.level || a.uuid.localeCompare(b.uuid));
}

export const stepKey = s => `${s.kind}-${s.level}`;
/** Wahlen eines Schritts: boosts = Liste aus 4 Attributen, increase = 1 Attribut. Rückgabe {ok} oder {ok:false, reason}. */
export function checkPick(step, pick) {
  if (step.kind === 'increase') return typeof pick === 'string' && ABILITIES.includes(pick) ? {ok: true} : {ok: false, reason: pick === undefined ? 'missing' : 'invalid'};
  if (!Array.isArray(pick) || pick.length !== BOOST_FLAGS.length) return {ok: false, reason: pick === undefined ? 'missing' : 'invalid'};
  if (pick.some(a => !ABILITIES.includes(a))) return {ok: false, reason: 'invalid'};
  if (new Set(pick).size !== pick.length) return {ok: false, reason: 'duplicate'};
  return {ok: true};
}
export function checkPicks(steps, picks) {
  for (const s of steps) { const r = checkPick(s, picks?.[stepKey(s)]); if (!r.ok) return {...r, key: stepKey(s)}; }
  return {ok: true};
}
/** Alle Wahlen getroffen? (für die Schaltfläche) */
export const complete = (steps, picks) => checkPicks(steps, picks).ok;

const abilityOfLabel = label => { const m = /Ability(Str|Dex|Con|Int|Wis|Cha)$/.exec(String(label ?? '')); return m ? m[1].toLowerCase() : null; };

/** ChoiceSet-Wahlen {flag: wert} einer Merkmals-Quelle aus der Wahl des Spielers. Wirft, wenn die Quelle die Option nicht kennt. */
export function selectionsFor(src, kind, pick) {
  const sets = choiceSetsOf(src);
  if (kind === 'increase') return {[INCREASE_FLAG]: pick};
  const out = {};
  BOOST_FLAGS.forEach((flag, i) => {
    const rule = sets.find(r => r.flag === flag);
    const choice = (rule?.choices ?? []).find(c => abilityOfLabel(c?.label) === pick[i]);
    if (typeof choice?.value !== 'string') throw new Error(`Boost option ${pick[i]} not found`);
    out[flag] = choice.value;
  });
  return out;
}
/** Kopie der Quelle mit eingetragenen Wahlen, bereit zum Einbetten. */
export const sourceWithPick = (src, kind, pick) => withSelections(src, selectionsFor(src, kind, pick));

/** Zeilen für die Anzeige der Wahl: Attribute, die der Eidolon pro Schritt bekommt. */
export const boostCount = BOOST_FLAGS.length;
