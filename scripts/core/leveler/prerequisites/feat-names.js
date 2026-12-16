// Added for this module (not in PF2e Leveler).
//
// Leveler parses prerequisites written in English. With a translation module (Babele,
// e.g. the German PF2e translation) the prerequisite texts are translated too, and most
// of them fall through to "feat named <text>": "Ein Vertrauter" became the feat
// "ein-vertrauter", which nobody owns, so Enhanced Familiar looked unmet (Foundry test 0.1.8).
//
// Only for a translated catalog (Babele or another translation module): the registry knows the feat catalog. A prerequisite naming a feat by any of its names
// (slug, English name, translated name) is checked against all of them, and a "feat" the
// catalog does not know is reported as not checkable instead of unmet.
import { slugify } from '../utils/pf2e-api.js';

let source = null;
let index = null;

/**
 * Register the feat catalog (Foundry index entries or plain objects). Same array: no work.
 * translated: whether the catalog is translated (see looksTranslated); null detects it from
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
    const names = [feat?.system?.slug, feat?.slug, feat?.flags?.babele?.originalName, feat?.name, ...dualNameParts(feat?.name)]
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

/**
 * The German PF2e translation (lang-de-pf2e) can show names in both languages as
 * "Routine/Assurance" (setting "dual-language-names", translator.js translateDualLanguage);
 * prerequisite texts still name the feat as "Routine". Each part counts as a name.
 */
function dualNameParts(name) {
  const parts = String(name ?? '').split('/').map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [];
}

/**
 * Every name a feat goes by, lowercased: shown name, Babele's English original, both halves of a
 * dual-language name. Leveler matches prerequisite texts against feat names; the prerequisites are
 * checked in English (prerequisites-en.json) while names are translated, so both must count.
 */
export function featNameVariants(feat) {
  const names = [feat?.name, feat?.flags?.babele?.originalName, ...dualNameParts(feat?.name)]
    .map((name) => String(name ?? '').trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(names)];
}

/**
 * Whether the catalog's feat names are translated: true with Babele flags, or when most
 * feats that carry an English slug have a name that does not slugify to it. null when the
 * catalog cannot tell (too few slugs); the caller then decides by the client language.
 */
export function looksTranslated(feats) {
  if (!Array.isArray(feats) || feats.length === 0) return null;
  if (feats.some((feat) => feat?.flags?.babele?.originalName)) return true;
  let slugged = 0;
  let differing = 0;
  for (const feat of feats) {
    const slug = feat?.system?.slug ?? feat?.slug;
    if (!slug || !feat?.name) continue;
    slugged += 1;
    if (slugify(String(feat.name)) !== slug) differing += 1;
  }
  // Most PF2e pack entries carry no slug, so the slugged ones are mostly world items: they can
  // show a translation, but too few or English ones must not switch it off (review 0.1.11).
  if (slugged < 20) return null;
  return differing / slugged > 0.5 ? true : null;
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
  // "Ein Vertrauter": a translated "a familiar" names the feat Familiar (Vertrauter) with an
  // article. Without the article it is checked like the feat itself (Jules, 15.12.2026: the
  // familiar feats need a familiar).
  const bare = String(slug ?? '').replace(ARTICLE_PREFIX, '');
  const exact = index.get(slug);
  const group = exact ?? (bare !== slug ? index.get(bare) : undefined);
  if (!group) return { slugs: [slug], known: false };
  return { slugs: [slug, ...group.filter((s) => s !== slug)], known: true, described: !exact };
}

// German indefinite and definite articles, as slug prefixes.
const ARTICLE_PREFIX = /^(?:ein|eine|einen|einem|einer|eines|der|die|das|den|dem|des)-/u;
