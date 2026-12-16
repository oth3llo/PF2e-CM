// Added for this module (not in PF2e Leveler).
//
// Leveler parses prerequisites written in English. With a translation (Babele, lang-de-pf2e)
// the prerequisite texts are German, and Babele keeps only the description of the original
// (flags.babele.originalPayload), not the prerequisites. German texts led to wrong locks
// (Foundry test 15./16.12.2026). The English originals therefore ship as a table
// (data/prerequisites-en.json, made by tools/extract_prerequisites.py from the PF2e sources):
// feats found in it are checked against the English texts; the German texts stay for display.
//
// No Foundry globals here. The Foundry side loads the table (scripts/foundry/prerequisites-en.js).
import { parseAllPrerequisiteNodes } from './parsers.js';
import { featNamesActive } from './feat-names.js';

let packs = new Map();
let version = null;
let total = 0;

/** Register the table ({ pf2eVersion, packs: { "<pack>": { "<id>": ["text"] } } }). Returns the number of feats. */
export function setEnglishPrerequisites(table) {
  clearEnglishPrerequisites();
  if (!table || typeof table !== 'object' || !table.packs || typeof table.packs !== 'object') return 0;
  for (const [pack, entries] of Object.entries(table.packs)) {
    if (!entries || typeof entries !== 'object') continue;
    const map = new Map();
    for (const [id, texts] of Object.entries(entries)) {
      if (Array.isArray(texts) && texts.length > 0 && texts.every((text) => typeof text === 'string')) map.set(id, texts);
    }
    packs.set(pack, map);
    total += map.size;
  }
  version = typeof table.pf2eVersion === 'string' ? table.pf2eVersion : null;
  return total;
}

export function clearEnglishPrerequisites() {
  packs = new Map();
  version = null;
  total = 0;
}

export function englishPrerequisitesInfo() {
  return { count: total, pf2eVersion: version };
}

/** English prerequisite texts of a compendium feat, or null. uuid: Compendium.<pack>.Item.<id> or Compendium.<pack>.<id>. */
export function englishPrerequisitesFor(uuid) {
  if (total === 0 || typeof uuid !== 'string' || !uuid.startsWith('Compendium.')) return null;
  const parts = uuid.slice('Compendium.'.length).split('.');
  const id = parts.pop();
  if (parts[parts.length - 1] === 'Item') parts.pop();
  const entries = packs.get(parts.join('.'));
  return entries?.get(id) ?? null;
}

// The source fields only for items embedded in an actor (a feat taken from the compendium). A world or
// homebrew copy is its own feat: its prerequisites may have been edited, so they are checked as written
// (review P4-EN: otherwise picker and plan check disagreed, since plans store only the copy's uuid).
function featUuids(feat) {
  const embedded = Boolean(feat?.parent || feat?.actor || feat?.isEmbedded);
  const ids = embedded ? [feat?.uuid, feat?.sourceId, feat?._stats?.compendiumSource, feat?.flags?.core?.sourceId] : [feat?.uuid];
  return ids.filter((value) => typeof value === 'string' && value);
}

// Only translated feats: in an English world the PF2e texts are the originals and always as current as
// the system, while the table may be from an older PF2e version (review P4-EN). Translated means
// Babele marked the feat, or the catalog is translated (feat-name registry active).
function isTranslated(feat) {
  return feat?.flags?.babele?.translated === true || featNamesActive();
}

function englishTextsOf(feat) {
  if (total === 0 || !feat || typeof feat !== 'object' || !isTranslated(feat)) return null;
  for (const uuid of featUuids(feat)) {
    const texts = englishPrerequisitesFor(uuid);
    if (texts) return texts;
  }
  return null;
}

// Parse both texts side by side: English node text -> original node text. A text that maps to two
// different originals is ambiguous and dropped (the English text stays on display).
function collectTextMap(english, original, map) {
  if (!english || !original) return;
  if (typeof english.text === 'string' && typeof original.text === 'string') {
    const known = map.get(english.text);
    if (known === undefined) map.set(english.text, original.text);
    else if (known !== original.text) map.set(english.text, null);
  }
  if (Array.isArray(english.children) && Array.isArray(original.children) && english.children.length === original.children.length) {
    english.children.forEach((child, index) => collectTextMap(child, original.children[index], map));
  } else if (english.child && original.child) {
    collectTextMap(english.child, original.child, map);
  }
}

const VIA_SUFFIX = /^(.*?)( \(via .*\))$/su;

function displayText(text, map) {
  if (typeof text !== 'string') return text;
  const direct = map.get(text);
  if (direct) return direct;
  if (direct === null) return text;
  const via = VIA_SUFFIX.exec(text);
  const base = via ? map.get(via[1]) : null;
  return base ? `${base}${via[2]}` : text;
}

function mapResults(evaluation, map) {
  const seen = new Map();
  const result = (entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    if (!seen.has(entry)) seen.set(entry, { ...entry, text: displayText(entry.text, map) });
    return seen.get(entry);
  };
  const tree = (node) => {
    if (!node || typeof node !== 'object') return node;
    const copy = { ...node };
    if ('text' in node) copy.text = displayText(node.text, map);
    if (node.result) copy.result = result(node.result);
    if (Array.isArray(node.children)) copy.children = node.children.map(tree);
    if (node.child) copy.child = tree(node.child);
    return copy;
  };
  return {
    ...evaluation,
    results: (evaluation.results ?? []).map(result),
    tree: tree(evaluation.tree),
  };
}

/**
 * Check view of a feat: { feat, restore }. feat is the feat itself, or (when the table has an
 * entry) a copy whose prerequisites are the English texts. restore(evaluation) puts the original
 * texts back into results and tree for display (only when both parse to the same number of
 * entries; the result is a copy). Without a table entry: same feat, restore returns its argument.
 */
export function englishPrerequisiteView(feat) {
  const texts = englishTextsOf(feat);
  if (!texts) return { feat, restore: (evaluation) => evaluation };
  const entries = texts.map((value) => ({ value }));
  const copy = Object.create(feat, {
    system: { value: { ...feat.system, prerequisites: { ...feat.system?.prerequisites, value: entries } }, enumerable: true, configurable: true, writable: true },
    _source: {
      value: feat._source ? { ...feat._source, system: { ...feat._source.system, prerequisites: { ...feat._source.system?.prerequisites, value: entries } } } : feat._source,
      enumerable: true, configurable: true, writable: true,
    },
  });
  const restore = (evaluation) => {
    if (!evaluation || !Array.isArray(evaluation.results)) return evaluation;
    const originals = parseAllPrerequisiteNodes(feat);
    const english = parseAllPrerequisiteNodes(copy);
    if (originals.length === 0 || originals.length !== english.length) return evaluation;
    const map = new Map();
    english.forEach((node, index) => collectTextMap(node, originals[index], map));
    return mapResults(evaluation, map);
  };
  return { feat: copy, restore };
}

/** The feat with English prerequisites when the table knows it, else the feat itself (for counting and parsing). */
export function withEnglishPrerequisites(feat) {
  return englishPrerequisiteView(feat).feat;
}
