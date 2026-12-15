// Added for this module (not in PF2e Leveler).
//
// Leveler parses prerequisites written in English. With a translation module (Babele,
// e.g. the German PF2e translation) the prerequisite texts are translated too, and most
// of them fall through to "feat named <text>": "Ein Vertrauter" became the feat
// "ein-vertrauter", which nobody owns, so Enhanced Familiar looked unmet (Foundry test 0.1.8).
//
// Only for a translated catalog (Babele): the registry knows the feat catalog. A prerequisite naming a feat by any of its names
// (slug, English name, translated name) is checked against all of them, and a "feat" the
// catalog does not know is reported as not checkable instead of unmet.
import { slugify } from '../utils/pf2e-api.js';

let source = null;
let index = null;

/**
 * Register the feat catalog (Foundry index entries or plain objects). Same array: no work.
 * translated: the caller knows a translation is active (Babele); otherwise detected from
 * flags.babele.originalName on the entries.
 */
export function setFeatNames(feats, { translated = null } = {}) {
  if (feats === source) return;
  source = feats ?? null;
  index = null;
  if (!Array.isArray(feats) || feats.length === 0) return;
  // Untranslated catalog: Leveler's own rules unchanged (a class feature or order written
  // where a feat would be stays unmet, as in Leveler's picker).
  if (!(translated ?? feats.some((feat) => feat?.flags?.babele?.originalName))) return;
  index = new Map();
  for (const feat of feats) {
    const names = [feat?.system?.slug, feat?.slug, feat?.flags?.babele?.originalName, feat?.name]
      .filter(Boolean)
      .map((name) => slugify(String(name)))
      .filter(Boolean);
    if (names.length === 0) continue;
    const group = [...new Set(names)];
    for (const key of group) {
      const known = index.get(key);
      index.set(key, known ? [...new Set([...known, ...group])] : group);
    }
  }
}

/** True when translated prerequisites are checked against the catalog. */
export function featNamesActive() {
  return index !== null;
}

/** Forget the catalog (tests). */
export function clearFeatNames() {
  source = null;
  index = null;
}

/**
 * Every slug a prerequisite's feat slug may stand for: { slugs, known }.
 * Without a translated catalog: { slugs: [slug], known: true } (Leveler's own behaviour).
 */
export function resolveFeatSlugs(slug) {
  if (!index) return { slugs: [slug], known: true };
  const group = index.get(slug);
  return group ? { slugs: [slug, ...group.filter((s) => s !== slug)], known: true } : { slugs: [slug], known: false };
}
