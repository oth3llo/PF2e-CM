// Eidolon anlegen ohne PF2e-Dialoge (Paket Eidolon, Entwurf). Reine Logik, keine Foundry-Zugriffe.
// PF2e fragt beim Einbetten der Abstammung bis zu fünf ChoiceSets ab (Größe/Typ/Tradition, Schlüsselattribut,
// Primärangriff mit Merkmal und Schadensart, Sekundärangriff-Schadensart). Das Modul fragt die Wahlen selbst ab und
// trägt sie vor dem Einbetten als `selection` in die ChoiceSet-Regeln der Item-Quellen ein; PF2e überspringt dann den
// Dialog (ChoiceSetRuleElement#getPreselection, geprüft in 8.7.2). GrantItem.preselectChoices taugt nicht: das Schema
// lässt nur Zahlen und Texte zu, die Schlüsselattribut-Wahl ist ein Objekt.
//
// Der Spieler schickt nur stabile Schlüssel ({flag: key}), nie Objekte. Der ausführende Client löst den Schlüssel gegen
// die Optionen der Compendium-Quelle auf und schreibt den Wert von dort.

export const OWNER = Object.freeze({ANCESTRY: 'ancestry', CLASS: 'class', PRIMARY: 'primary', SECONDARY: 'secondary', INITIAL: 'initial'});
export const FLAG = Object.freeze({
  KEY_ATTRIBUTE: 'eidolonKAS', PRIMARY_FORM: 'primaryStrike', PRIMARY_TRAIT: 'primaryTraitsD8', PRIMARY_DAMAGE: 'primaryStrikeDamage',
  SECONDARY_DAMAGE: 'secondaryStrikeDamage', TYPE: 'eidolonType',
});
export const D8_FORM = '1d8-variable';
const KNOWN_ANCESTRY_FLAGS = new Set(['companionSize', 'eidolonType', 'dragonTradition']);
// Wahlen des Start-Merkmals (flags.system.eidolon-features.initial: Dragon Breath, Elemental Core). PF2e vergibt es über
// das Merkmal "Eidolon Ability" (GrantItem {actor|flags.system.eidolon-features.initial}); die Wahlen laufen über
// GrantItem.preselectChoices (nur Texte, das genügt hier).
const KNOWN_INITIAL_FLAGS = new Set(['breathDamage', 'shape', 'element', 'newTrait']);
const INITIAL_GRANT = '{actor|flags.system.eidolon-features.initial}';
const traitOf = predicate => { const p = (Array.isArray(predicate) ? predicate : []).find(x => typeof x === 'string' && x.startsWith('self:trait:')); return p ? p.slice(11) : null; };
/** UUID des Start-Merkmals aus der Abstammung (ActiveEffectLike auf flags.system.eidolon-features). */
export function initialUuidOf(ancestry) {
  for (const r of ancestry?.system?.rules ?? []) if (r?.key === 'ActiveEffectLike' && r.path === 'flags.system.eidolon-features' && typeof r.value?.initial === 'string') return r.value.initial;
  return null;
}
/** Hat die Abstammung die Rollenoption eidolon-type (Typ-Abstammungen: Klasse entsteht nativ über die Abstammung)? */
export const hasEidolonType = ancestry => (ancestry?.system?.rules ?? []).some(r => r?.key === 'RollOption' && r.option === 'eidolon-type');

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Alle ChoiceSet-Regeln mit Flag einer Item-Quelle. */
export const choiceSetsOf = src => (Array.isArray(src?.system?.rules) ? src.system.rules : []).filter(r => r?.key === 'ChoiceSet' && typeof r.flag === 'string' && r.flag);

/** Schlüssel einer Option: Text und Zahl unverändert, Objekte über `type` (Attribut) oder `tradition`. */
export function keyOf(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (isObj(value)) return String(value.type ?? value.tradition ?? '');
  return '';
}

/** Optionen eines ChoiceSets aus dem Array `choices`: [{key, value, label}] (label = Schlüssel oder null). */
export function optionsOf(rule) {
  if (!Array.isArray(rule?.choices) || !rule.choices.length) return null;
  const out = [];
  for (const c of rule.choices) {
    const wrapped = isObj(c) && Object.hasOwn(c, 'value') && (Object.hasOwn(c, 'label') || Object.keys(c).length === 1);
    const value = wrapped ? c.value : c, label = wrapped && typeof c.label === 'string' ? c.label : null;
    const key = keyOf(value);
    if (!key || out.some(o => o.key === key)) return null;
    out.push({key, value: clone(value), label, ...(isObj(c) && traitOf(c.predicate) ? {trait: traitOf(c.predicate)} : {})});
  }
  return out;
}

/**
 * Wahlen, die für diese Abstammung nötig sind. sources: {ancestry, cls, primary, secondary} (Item-Quellen als JSON).
 * Rückgabe: [{owner, flag, options, requires?}]. Wirft bei nicht lesbaren ChoiceSets (Typ ohne Optionsliste).
 * Das Schlüsselattribut entfällt bei Typen, die einen eigenen Typ wählen (Elemental, Swarm): dort ist die Wahl im
 * Klassen-ChoiceSet durch das Prädikat "not eidolon-type" gesperrt und die Klasse entsteht nativ über die Abstammung.
 */
export function eidolonSpecs({ancestry, cls, primary, secondary, initial}) {
  const specs = [];
  const take = (owner, src, only) => {
    for (const rule of choiceSetsOf(src)) {
      if (only && !only.has(rule.flag)) continue;
      const options = optionsOf(rule);
      if (!options) throw new Error(`Unsupported ChoiceSet ${rule.flag}`);
      specs.push({owner, flag: rule.flag, options, prompt: typeof rule.prompt === 'string' ? rule.prompt : ''});
    }
  };
  for (const rule of choiceSetsOf(ancestry)) if (!KNOWN_ANCESTRY_FLAGS.has(rule.flag)) throw new Error(`Unknown ancestry ChoiceSet ${rule.flag}`);
  take(OWNER.ANCESTRY, ancestry);
  const native = hasEidolonType(ancestry);
  if (!native) take(OWNER.CLASS, cls, new Set([FLAG.KEY_ATTRIBUTE]));
  for (const [owner, src] of [[OWNER.PRIMARY, primary], [OWNER.SECONDARY, secondary]]) {
    take(owner, src);
  }
  if (initial) {
    for (const rule of choiceSetsOf(initial)) if (!KNOWN_INITIAL_FLAGS.has(rule.flag)) throw new Error(`Unknown initial ChoiceSet ${rule.flag}`);
    take(OWNER.INITIAL, initial);
    const element = specs.find(s => s.flag === 'element');
    for (const s of specs) if (s.flag === 'newTrait') { if (!element) throw new Error('newTrait without element'); s.requires = {flag: 'element', key: 'wood'}; }
  }
  for (const s of specs) if (s.flag === FLAG.PRIMARY_TRAIT) s.requires = {flag: FLAG.PRIMARY_FORM, key: D8_FORM};
  specs.native = native;
  return specs;
}

/** Ob die Klasse nativ über die Abstammung entsteht (Elemental, Swarm). */
export const nativeClass = specs => specs.native === true;

/**
 * Prüft die Wahlen des Spielers ({flag: key}) gegen die Optionen. Rückgabe {ok:true, selections:{owner:{flag:value}}}
 * oder {ok:false, reason}. Gründe: format, unknown, missing, invalid. Bedingte Wahlen (Merkmal nur bei d8) sind
 * entweder nötig oder verboten.
 */
export function resolvePicks(specs, picks) {
  if (!isObj(picks)) return {ok: false, reason: 'format'};
  const known = new Set(specs.map(s => s.flag));
  for (const [flag, key] of Object.entries(picks)) {
    if (!known.has(flag)) return {ok: false, reason: 'unknown'};
    if (typeof key !== 'string') return {ok: false, reason: 'format'};
  }
  const selections = {};
  for (const spec of specs) {
    const needed = !spec.requires || picks[spec.requires.flag] === spec.requires.key;
    const key = picks[spec.flag];
    if (!needed) { if (key !== undefined) return {ok: false, reason: 'unknown'}; continue; }
    if (key === undefined) return {ok: false, reason: 'missing'};
    const option = spec.options.find(o => o.key === key);
    if (!option) return {ok: false, reason: 'invalid'};
    if (option.trait) {
      const tradition = specs.find(s => s.flag === 'dragonTradition')?.options.find(o => o.key === picks.dragonTradition)?.key;
      if (tradition !== option.trait) return {ok: false, reason: 'invalid'};
    }
    (selections[spec.owner] ??= {})[spec.flag] = clone(option.value);
  }
  return {ok: true, selections};
}

/** Kopie einer Item-Quelle mit voreingestellten ChoiceSet-Wahlen {flag: wert}. Wirft, wenn ein Flag fehlt. */
export function withSelections(src, map = {}) {
  const out = clone(src);
  for (const [flag, value] of Object.entries(map)) {
    const rule = choiceSetsOf(out).find(r => r.flag === flag);
    if (!rule) throw new Error(`ChoiceSet ${flag} not found in ${src?.name}`);
    rule.selection = clone(value);
  }
  return out;
}

/** Abstammungs-Quelle: Klassen-GrantItem erkennt eine vorhandene Klasse (kein zweites Exemplar, Verknüpfung durch PF2e). */
export function ancestryForExistingClass(ancestry, classUuid) {
  const out = clone(ancestry);
  let n = 0;
  for (const r of out?.system?.rules ?? []) if (r?.key === 'GrantItem' && r.uuid === classUuid) { r.allowDuplicate = false; n++; }
  if (!n) throw new Error('Ancestry does not grant the Eidolon class');
  return out;
}

/**
 * Schritte zum Einbetten in dieser Reihenfolge. route 'direct': die Abstammung vergibt das Startmerkmal selbst
 * (Elemental Core), es wird vorher mit Wahlen eingebettet; route 'ability': "Eidolon Ability" vergibt es und wird
 * nach der Abstammung mit voreingestellten Wahlen eingebettet (die Abstammung muss dafür das Merkmal aus `items` verlieren).
 */
export function stepOrder(specs, route = null) {
  const has = specs.some(s => s.owner === OWNER.INITIAL);
  const head = nativeClass(specs) ? ['primary', 'secondary'] : ['primary', 'secondary', 'class'];
  if (!has) return [...head, 'ancestry'];
  return route === 'direct' ? [...head, 'initial', 'ancestry'] : [...head, 'ancestry', 'ability'];
}

/** Abstammungs-Quelle ohne die genannten Einträge in `system.items` (PF2e vergibt sie sonst selbst, ohne unsere Wahlen). */
export function ancestryWithoutItems(ancestry, uuids) {
  const out = clone(ancestry);
  const items = out?.system?.items;
  if (items && typeof items === 'object') for (const [k, e] of Object.entries(items)) if (uuids.includes(e?.uuid)) delete items[k];
  return out;
}

/** Merkmal "Eidolon Ability" mit voreingestellten Wahlen des Start-Merkmals ({flag: text}). */
export function abilityWithPreselect(ability, map = {}) {
  const out = clone(ability);
  const rule = (out?.system?.rules ?? []).find(r => r?.key === 'GrantItem' && r.uuid === INITIAL_GRANT);
  if (!rule) throw new Error('Eidolon Ability does not grant the initial feature');
  rule.preselectChoices = {};
  for (const [flag, value] of Object.entries(map)) {
    if (typeof value !== 'string') throw new Error(`Preselect ${flag} must be text`);
    rule.preselectChoices[flag] = value;
  }
  return out;
}
export const isAbilityItem = src => (src?.system?.rules ?? []).some(r => r?.key === 'GrantItem' && r.uuid === INITIAL_GRANT);
