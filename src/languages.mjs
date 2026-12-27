// Sprachen im Plan und beim Aufstieg (Wunsch Jules 27.12.2026: Spieler verwalten den Charakter ganz im Modul).
// Pro Intelligenz-Punkt, den eine Stufe bringt, wählt der Spieler eine weitere Sprache (wie bei den Fertigkeiten).
// Die Auswahl steht im Plan (`intLanguages[level]`), geschrieben wird `system.details.languages.value` beim Aufstieg.
// Kern ohne Foundry-Aufrufe, die Foundry-Anbindung steht in `languageContext`.
import {ID} from './adapter.mjs';

const asList = v => (v instanceof Set ? [...v] : Array.isArray(v) ? v : []);
export const knownLanguages = a => { const v = (a?._source ?? a)?.system?.details?.languages?.value; return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; };

// rarities: {common, uncommon, rare, secret, unavailable} (Listen oder Sets) aus der PF2e-Einstellung `homebrew.languageRarities`.
// Wählbar sind übliche und ungewöhnliche Sprachen (seltene nur mit Erlaubnis des SL: nicht im Dropdown, Handarbeit).
export function languageOptions({rarities, labels = {}, known = [], planned = [], keep = []}) {
  const skip = new Set([...known, ...planned].filter(x => !keep.includes(x)));
  const unavailable = new Set(asList(rarities?.unavailable));
  const out = [];
  for (const rarity of ['common', 'uncommon']) {
    for (const slug of asList(rarities?.[rarity])) {
      if (typeof slug !== 'string' || skip.has(slug) || unavailable.has(slug) || out.some(o => o.value === slug)) continue;
      out.push({value: slug, label: labels[slug] ?? slug, rarity});
    }
  }
  return out.sort((x, y) => x.label.localeCompare(y.label));
}

// Prüft eine Wahl für eine Stufe: genau `owed` Einträge, jeder wählbar (oder schon aus dieser Stufe gewählt), keine Dopplung.
export function languagePicksProblem({picks, owed, options, known = [], others = []}) {
  if (!Array.isArray(picks)) return 'languages-invalid';
  if (new Set(picks).size !== picks.length) return 'languages-invalid';
  const allowed = new Set(options.map(o => o.value));
  const taken = new Set([...known, ...others]);
  for (const p of picks) if (typeof p !== 'string' || taken.has(p) || !allowed.has(p)) return 'languages-invalid';
  if (picks.length < owed) return 'languages-open';
  if (picks.length > owed) return 'languages-invalid';
  return null;
}

// Foundry-Seite: Seltenheiten und Beschriftungen aus PF2e.
export function languageContext(game = globalThis.game, config = globalThis.CONFIG) {
  let rarities = null;
  try { rarities = game.settings.get('pf2e', 'homebrew.languageRarities'); } catch { rarities = null; }
  const labels = {};
  for (const [slug, key] of Object.entries(config?.PF2E?.languages ?? {})) { const l = game.i18n?.localize?.(key); labels[slug] = l && l !== key ? l : slug; }
  return {rarities, labels};
}
export const plannedLanguages = (plan, exceptLevel = null) => Object.entries(plan?.intLanguages ?? {}).filter(([n]) => Number(n) !== exceptLevel).flatMap(([, v]) => (Array.isArray(v) ? v : []));
