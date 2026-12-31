// Zusätzliche Zauber der Stufe 1, die PF2e 8.7.2 nicht selbst anlegt: Lehrplan und Schulzauber des Magiers, Patronzauber der Hexe,
// Apparitions-Zauber des Animisten, Link-Zauber des Beschwörers. Rein, kein Foundry-Aufruf. Die Zauberlisten stehen in den
// Beschreibungen der Klassenmerkmale (Schule, Patron, Apparition) als @UUID-Verweise und werden von dort gelesen, nicht von Hand gepflegt.
// Befund PF2e 8.7.2: Schule, Patron und Apparition haben keine GrantItem-Regeln für Zauber; Fokuszauber brauchen einen Zaubereintrag
// mit prepared.value 'focus'. Der Fokuspool wächst von selbst mit jedem Fokuszauber ohne Zaubertrick-Merkmal (Zauber-Item, prepareActorData).

import {TRADITION_KEYS, RANK_WORDS, marked, uuidsIn, run, after} from './spell-text.mjs';
import {ORDINAL_LABEL, ORDER_LABEL, labelledSpell, COUNTER_PERFORMANCE, COURAGEOUS_ANTHEM, parseFocus, parseTradition, grantedFor, parseApparitionLores, bloodlineVariant} from './focus-spells.mjs';
export {TRADITION_KEYS, marked, uuidsIn, after};

// Arcane School des Magiers: Lehrplan (Zaubertricks, 1. Grad) und Schulzauber. Schule der Einheitlichen Theorie hat keinen Lehrplan.
export function parseSchool(html) {
  const text = marked(html);
  const cantrips = after(text, '(?:cantrips|Zaubertricks)'), rank1 = after(text, ORDINAL_LABEL(1));
  const initial = after(text, '(?:initial|Grundlegend)')[0] ?? null, advanced = after(text, '(?:advanced|Vertieft)')[0] ?? null;
  return {cantrips, rank1, initial, advanced, hasCurriculum: cantrips.length > 0 && rank1.length > 0};
}

// Patron der Hexe: erste Lektion nennt den Hex-Zaubertrick und den Zauber des Vertrauten (oder zur Wahl mehrere).
export function parsePatron(html) {
  const text = marked(html), at = text.indexOf('Lesson');
  if (at < 0) return {hex: null, familiar: []};
  const end = text.indexOf('Familiar of', at), part = text.slice(at, end > at ? end : undefined), all = uuidsIn(part);
  return {hex: all[0] ?? null, familiar: all.slice(1)};
}

// Apparition des Animisten: Zaubertrick und Zauber des 1. Grades sowie der Gefäßzauber (Fokuszauber des Hauptgeistes).
export function parseApparition(html) {
  const text = marked(html);
  const first = label => after(text, label)[0] ?? null;
  const spellsAt = text.indexOf('Apparition Spells');
  const spells = spellsAt >= 0 ? text.slice(spellsAt) : text;
  const cantrip = after(spells, 'Cantrip')[0] ?? null, rank1 = after(spells, '1st')[0] ?? null;
  return {cantrip, rank1, vessel: first('Vessel Spell')};
}

// Tradition aus den Regelelementen eines gewährten Merkmals (Patron, Eidolon, Blutlinie ...).
export function traditionFromItems(items = []) {
  for (const item of items) {
    for (const r of item?.system?.rules ?? []) {
      if (r?.key !== 'ActiveEffectLike') continue;
      const path = String(r.path ?? '');
      if (/proficiencies\.aliases\.|eidolon\.tradition$|\.tradition$/.test(path) && TRADITION_KEYS.includes(r.value)) return r.value;
    }
  }
  return null;
}

const tagged = (items, tag) => (items ?? []).filter(i => (i?.system?.traits?.otherTags ?? []).includes(tag));
const descOf = i => i?.system?.description?.value ?? '';

// Was die Klasse zusätzlich braucht. items: Quellen der Items des Charakters (nach dem Anlegen der Klasse, damit Schule/Patron/Eidolon da sind).
// Rückgabe null, wenn die Klasse nichts Zusätzliches hat. Sonst:
// {classSlug, tradition|null, ability, focus:[uuid], focusCantrips:[uuid], choose:[{id,count,options:[uuid],label}], notes:[code]}
// Weihezauber des Champions: Shields of the Spirit immer, Lay on Hands bei Heilungs-Quelle, Touch of the Void bei Schadens-Quelle der Gottheit.
export const DEVOTION_SPELLS = {
  shield: 'Compendium.pf2e.spells-srd.Item.ZL97DcoJ8us6EwAF',
  heal: 'Compendium.pf2e.spells-srd.Item.zNN9212H2FGfM7VS',
  harm: 'Compendium.pf2e.spells-srd.Item.jFmWSIpJGGebim6y',
};
export function devotionOptions(font) {
  const f = Array.isArray(font) ? font.map(x => String(x).toLowerCase()) : [];
  if (!f.length) return {options: Object.values(DEVOTION_SPELLS), deityKnown: false};
  return {options: [DEVOTION_SPELLS.shield, ...(f.includes('heal') ? [DEVOTION_SPELLS.heal] : []), ...(f.includes('harm') ? [DEVOTION_SPELLS.harm] : [])], deityKnown: true};
}

export function extrasFor(classSlug, items = [], {font = null} = {}) {
  if (classSlug === 'champion') {
    const d = devotionOptions(font);
    return {classSlug, ability: 'cha', tradition: 'divine', focus: [], focusCantrips: [], book: [], extraSlots: {}, notes: d.deityKnown ? [] : ['deity-unknown'],
      choose: [{id: 'devotion', count: 1, options: d.options, rank: 1, target: 'focus'}]};
  }
  if (classSlug === 'wizard') {
    const school = tagged(items, 'wizard-arcane-school')[0];
    if (!school) return {classSlug, ability: 'int', tradition: 'arcane', focus: [], focusCantrips: [], choose: [], book: [], extraSlots: {}, notes: ['school-missing']};
    const p = parseSchool(descOf(school));
    const out = {classSlug, ability: 'int', tradition: 'arcane', focus: p.initial ? [p.initial] : [], focusCantrips: [], book: [], extraSlots: {}, choose: [], notes: [], school: school.name};
    if (p.hasCurriculum) {
      out.choose.push({id: 'curriculum-cantrip', count: 1, options: p.cantrips, rank: 0, target: 'book'});
      out.choose.push({id: 'curriculum-rank1', count: 2, options: p.rank1, rank: 1, target: 'book'});
      out.extraSlots = {0: 1, 1: 1};
    } else out.notes.push('no-curriculum');
    return out;
  }
  if (classSlug === 'witch') {
    const patron = tagged(items, 'witch-patron')[0];
    if (!patron) return {classSlug, ability: 'int', tradition: null, focus: [], focusCantrips: [], choose: [], book: [], extraSlots: {}, notes: ['patron-missing']};
    const p = parsePatron(descOf(patron));
    const out = {classSlug, ability: 'int', tradition: traditionFromItems([patron]), focus: [], focusCantrips: p.hex ? [p.hex] : [], book: [], extraSlots: {}, choose: [], notes: [], patron: patron.name};
    if (p.familiar.length === 1) out.book.push(p.familiar[0]);
    else if (p.familiar.length > 1) out.choose.push({id: 'familiar-lesson', count: 1, options: p.familiar, rank: 1, target: 'book'});
    return out;
  }
  if (classSlug === 'sorcerer') {
    // Blutlinie: Tradition, Fokuszauber (initial) und die gewährten Zauber des Zaubertricks und des 1. Grades (PF2e legt sie nicht an).
    const b = tagged(items, 'sorcerer-bloodline')[0];
    const base = {classSlug, ability: 'cha', focusCantrips: [], choose: [], extraSlots: {}};
    if (!b) return {...base, tradition: null, focus: [], book: [], granted: [], notes: ['bloodline-missing']};
    const variant = bloodlineVariant(b), f = parseFocus(descOf(b)), g = grantedFor(descOf(b), [0, 1], variant);
    return {...base, tradition: parseTradition(descOf(b)) ?? (TRADITION_KEYS.includes(variant) ? variant : null), focus: f.initial ? [f.initial] : [], book: g.uuids.map(x => x.uuid), granted: g.uuids,
      notes: g.missing.length ? ['granted-variable'] : [], bloodline: b.name};
  }
  if (classSlug === 'summoner') {
    return {classSlug, ability: 'cha', tradition: traditionFromItems(tagged(items, 'summoner-eidolon')),
      focus: ['Compendium.pf2e.spells-srd.Item.Evolution Surge'], focusCantrips: ['Compendium.pf2e.spells-srd.Item.Boost Eidolon'], book: [], extraSlots: {}, choose: [], notes: []};
  }
  // Orakel (Geheimnis), Druide (Orden), Magus (Studie), Barde (Kompositionen): der Fokuszauber der Stufe 1 (PF2e legt ihn nicht an).
  const FOCUS_SOURCES = {
    oracle: {tag: 'oracle-mystery', ability: 'cha', tradition: 'divine', missing: 'mystery-missing', pick: d => parseFocus(d).initial},
    druid: {tag: 'druid-order', ability: 'wis', tradition: 'primal', missing: 'order-missing', pick: d => labelledSpell(d, ORDER_LABEL)},
    magus: {tag: 'magus-hybrid-study', ability: 'int', tradition: 'arcane', missing: 'study-missing', pick: d => labelledSpell(d, 'Conflux Spell')},
  };
  if (FOCUS_SOURCES[classSlug]) {
    const s = FOCUS_SOURCES[classSlug], src = tagged(items, s.tag)[0], base = {classSlug, ability: s.ability, tradition: s.tradition, focusCantrips: [], choose: [], extraSlots: {}, book: []};
    if (!src) return {...base, focus: [], notes: [s.missing]};
    const uuid = s.pick(descOf(src));
    return {...base, focus: uuid ? [uuid] : [], notes: uuid ? [] : ['focus-spell-unresolved'], source: src.name};
  }
  if (classSlug === 'bard') {
    return {classSlug, ability: 'cha', tradition: 'occult', focus: [COUNTER_PERFORMANCE], focusCantrips: [COURAGEOUS_ANTHEM], book: [], extraSlots: {}, choose: [], notes: []};
  }
  if (classSlug === 'animist') {
    return {classSlug, ability: 'wis', tradition: 'divine', focus: [], focusCantrips: [], book: [], extraSlots: {}, choose: [], notes: [], apparitions: {count: 2}};
  }
  return null;
}

// Animist: gewählte Apparitionen (Quellen mit Beschreibung) und Hauptgeist -> Zauber. attuned: [{uuid, source}], primaryUuid.
export function apparitionSpells(attuned = [], primaryUuid = null) {
  const cantrips = [], rank1 = [], names = [];
  let vessel = null;
  for (const a of attuned) {
    const p = parseApparition(descOf(a.source));
    if (p.cantrip) cantrips.push(p.cantrip);
    if (p.rank1) rank1.push(p.rank1);
    names.push(a.source?.name ?? a.uuid);
    if (a.uuid === primaryUuid) vessel = p.vessel;
  }
  const lores = [...new Set(attuned.flatMap(a => parseApparitionLores(descOf(a.source))))];
  return {cantrips, rank1, vessel, names, lores};
}
export const apparitionsReady = (attuned, primaryUuid, count = 2) => attuned.length === count && new Set(attuned.map(a => a.uuid)).size === count && attuned.some(a => a.uuid === primaryUuid);

// Zaubereinträge, die zusätzlich zum Hauptzaubereintrag angelegt werden (Form wie entryData in abc-write).
// Rückgabe: [{id, kind:'focus'|'spontaneous', name, tradition, ability, slots, uuids:[], signature:bool}]
export function extraEntries({classSlug, extras, apparition = null, picks = {}}) {
  const out = [];
  if (!extras) return out;
  const focusUuids = [...(extras.focus ?? []), ...(extras.focusCantrips ?? [])];
  if (classSlug === 'animist' && apparition) {
    if (apparition.vessel) focusUuids.push(apparition.vessel);
    out.push({id: 'apparition', kind: 'spontaneous', name: 'Apparition spells', tradition: 'divine', ability: 'wis', slots: {1: 1}, uuids: [...apparition.cantrips, ...apparition.rank1], signature: true});
  }
  if (focusUuids.length) out.push({id: 'focus', kind: 'focus', name: 'Focus spells', tradition: extras.tradition, ability: extras.ability, slots: {}, uuids: focusUuids, signature: false});
  return out;
}

// Anzahl der Fokuspunkte, die der Pool nach dem Anlegen haben soll: Fokuszauber ohne Zaubertrick-Merkmal, höchstens 3.
// Wir kennen das Merkmal erst nach dem Laden; Aufrufer zählt die geladenen Zauber.
export const focusPool = spells => Math.min(3, spells.filter(s => (s?.system?.traits?.value ?? []).includes('focus') && !(s?.system?.traits?.value ?? []).includes('cantrip')).length);
export {RANK_WORDS};
