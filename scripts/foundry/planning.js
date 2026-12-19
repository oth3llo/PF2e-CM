import { MODULE_ID } from "../core/constants.js";
import { normalizePlan, setDecisions, frontierLevel } from "../core/plan.js";
import { planChange } from "../core/plan-consequences.js";
import { committedLevel } from "../core/history.js";
import { syncPreview } from "../core/sync-preview.js";
import { MAX_LEVEL } from "../core/constants.js";
import { validateWithLeveler, toLevelerPlan } from "../core/plan-leveler.js";
import { levelChoices } from "../core/level-choices.js";
import { ensureActorClassRegistered } from "../core/leveler/classes/ensure.js";
import { loadFeatsCached } from "./feat-store.js";
import { setFeatNames, featNamesActive, looksTranslated } from "../core/leveler/prerequisites/feat-names.js";
import { loadArchetypeFeatGates } from "../core/leveler/feats/archetype-feat-gates.js";
import {
  isFreeArchetypeEnabled,
  isGradualBoostsEnabled,
  isABPEnabled,
  isMythicEnabled,
  isDualClassEnabled,
  isAncestralParagonEnabled,
} from "../core/leveler/utils/pf2e-api.js";
import { actorLevel, playerOwners } from "./actors.js";
import { cachedFeatChoices, classifyFeats, unclassified } from "./feat-choices.js";
import { featChoiceLabel, choicesComplete } from "../core/feat-choices.js";
import { classFeatureChoicesFor, warmClassFeatures } from "./class-features.js";
import { PLAN_FEAT_KEYS } from "../core/leveler/utils/feat-skill-rules.js";

/**
 * Foundry side of the mobile level planning (L4).
 *
 * Plans are stored on the planning user (user flag "plans", one JSON string
 * per actor id), not on the actor: until the commit with feats (L5) the
 * module writes nothing to actors except the level-only commit. A plan is
 * guidance; the GM's approval in the world settings stays the authority
 * (ADR-001). JSON strings avoid Foundry's object merge, which would keep
 * levels a plan dropped.
 */

const FLAG = "plans";

function parse(raw) {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function rawPlan(user, actor) {
  return parse(user?.getFlag?.(MODULE_ID, FLAG)?.[actor.id]);
}

/** The current user's plan for the actor, rebased on its real level. */
export function readPlan(actor, user = game.user) {
  const raw = rawPlan(user, actor);
  const plan = normalizePlan(raw, actorLevel(actor));
  return { ...plan, classSlug: raw?.classSlug ?? actor.class?.slug ?? null };
}

export async function savePlan(actor, plan) {
  const stored = { ...plan, classSlug: actor.class?.slug ?? null, updatedAt: Date.now() };
  await game.user.setFlag(MODULE_ID, `${FLAG}.${actor.id}`, JSON.stringify(stored));
}

/**
 * For the GM: change one owner's stored plan as it is (not rebased, updatedAt kept). Only the GM client
 * calls this, to take a handled revision draft out of a player's plan (R4c).
 */
export async function rewriteStoredPlan(user, actor, change) {
  const raw = rawPlan(user, actor);
  if (!raw) return false;
  await user.setFlag(MODULE_ID, `${FLAG}.${actor.id}`, JSON.stringify(change(raw)));
  return true;
}

/** For the GM: the most recently changed plan of the actor's player owners. */
export function readOwnersPlan(actor) {
  let best = null;
  for (const user of playerOwners(actor)) {
    const raw = rawPlan(user, actor);
    if (raw && (!best || (raw.updatedAt ?? 0) > (best.raw.updatedAt ?? 0))) best = { user, raw };
  }
  if (!best) return null;
  return { user: best.user, plan: { ...normalizePlan(best.raw, actorLevel(actor)), classSlug: best.raw.classSlug ?? null } };
}

/** Leveler's variant options for this world (Leveler's planner passes the same). */
export function variantOptions(actor) {
  return {
    freeArchetype: isFreeArchetypeEnabled(),
    mythic: isMythicEnabled(),
    abp: isABPEnabled(),
    gradualBoosts: isGradualBoostsEnabled(),
    dualClass: isDualClassEnabled(),
    dualClassDef: null,
    ancestralParagon: isAncestralParagonEnabled(),
    ancestryParagonFeatLevels: [],
    actor,
  };
}

/**
 * State shown for a planned level. Leveler's verdict does not know the choices inside class features
 * (K1), so a level it calls valid is "incomplete" while one of those is open; the sync blocks on it anyway.
 */
function levelState(entry, choices) {
  if (!entry) return null;
  if (entry.stale) return "stale";
  const open = choices.some((c) => c.type === "classFeature" && c.supported && (c.choiceMissing || !c.selection));
  return open && entry.state === "valid" ? "incomplete" : entry.state;
}

/**
 * Everything the planner needs: the actor's next level as before
 * ({ classDef, level, plan, decisions, choices, validation, review, state, options })
 * plus `levels`, the same for every level from the next one up to 20
 * ([{ level, decisions, choices, validation, review, missingChoices, spellsOnDesktop, state }]).
 * classDef null: the class is unknown to the ported logic.
 */
export function planContext(actor, plan = readPlan(actor)) {
  const classDef = ensureActorClassRegistered(actor);
  const actual = actorLevel(actor);
  const level = actual + 1;
  if (!classDef || level > MAX_LEVEL) return { classDef, level, plan, decisions: {}, choices: [], validation: null, review: {}, state: null, levels: [] };
  const options = variantOptions(actor);
  // L5a: classifications of the choices inside planned feats come from the cache; feats not yet
  // classified are loaded in the background (the UI draws again when they are there).
  warmPlannedFeatChoices(actor, plan, actual);
  // K1: the class features of the coming levels and their choices (loaded in the background too).
  warmClassFeatures(actor, level);
  const context = { classSlug: classDef.slug, actor, options, featChoices: cachedFeatChoices };
  const { plan: validated, validation, review, missingChoices, spellsOnDesktop, rankIssues } = validateWithLeveler(plan, actual, context);
  const levels = [];
  for (let l = level; l <= MAX_LEVEL; l += 1) {
    const entry = validated.levels[String(l)] ?? null;
    const decisions = entry?.decisions ?? {};
    const choices = levelChoices(classDef, l, decisions, options).map((c) => {
      const missing = c.key && c.selection ? !selectionComplete(c.selection) : false;
      return missing ? { ...c, choiceMissing: true } : c;
    });
    // K1: choices inside the class features of this level (Fighter Weapon Mastery, ...).
    choices.push(...classFeatureChoicesFor(actor, l, decisions));
    levels.push({
      level: l,
      decisions,
      choices,
      missingChoices: missingChoices?.[l] ?? [],
      rankIssues: rankIssues?.[l] ?? [],
      spellsOnDesktop: spellsOnDesktop?.includes(l) ?? false,
      validation: validation?.levelResults?.[l] ?? null,
      review: review?.[l] ?? [],
      state: levelState(entry, choices),
    });
  }
  return {
    classDef,
    ...levels[0],
    plan: validated,
    levels,
    frontier: frontierLevel(validated, actual),
    options,
    levelerPlan: toLevelerPlan(validated, context),
  };
}

/** False when the feat entry has choices of its own that are not stored yet (classification known). */
function selectionComplete(entry) {
  const classification = entry?.uuid ? cachedFeatChoices(entry.uuid) : null;
  return !classification || choicesComplete(entry, classification);
}

/** Load the classification of planned feats above the actual level in the background; never throws. */
function warmPlannedFeatChoices(actor, plan, actual) {
  try {
    const uuids = [];
    for (const [key, value] of Object.entries(plan?.levels ?? {})) {
      if (Number(key) <= actual) continue;
      for (const featKey of PLAN_FEAT_KEYS) for (const feat of value?.decisions?.[featKey] ?? []) if (feat?.uuid) uuids.push(feat.uuid);
    }
    const todo = unclassified(uuids);
    if (todo.length) classifyFeats(actor, todo).catch((err) => console.debug(`${MODULE_ID} | feat choices`, err));
  } catch (err) {
    console.debug(`${MODULE_ID} | feat choices`, err);
  }
}

/** Feats and boosts on the sheet, as core/history.js reads them. Class and ancestry features are left out. */
function historyView(actor) {
  const feats = (actor.items?.filter?.((item) => item.type === "feat") ?? [])
    .filter((item) => !["classfeature", "ancestryfeature"].includes(item.system?.category))
    .map((item) => {
      const location = item.system?.location;
      return {
        id: item.id,
        name: item.name,
        location: typeof location === "string" ? location : (location?.value ?? null),
        levelTaken: item.system?.level?.taken ?? null,
        granted: Boolean(item.flags?.pf2e?.grantedBy),
      };
    });
  return { feats, boosts: actor.system?.build?.attributes?.boosts ?? {} };
}

/** The levels the character already has (1 to its level), read from the sheet (M1). Never throws. */
export function reachedLevels(actor) {
  try {
    const classDef = ensureActorClassRegistered(actor);
    const options = variantOptions(actor);
    const view = historyView(actor);
    const out = [];
    for (let l = 1; l <= Math.min(actorLevel(actor), MAX_LEVEL); l += 1) out.push(committedLevel(classDef, l, view, options));
    return out;
  } catch (err) {
    console.error(`${MODULE_ID} | reached levels`, err);
    return [];
  }
}

/**
 * What changing one choice of a planned level does (M2): the new decisions of
 * every level concerned and the choices it clears, see core/plan-consequences.js.
 * Nothing is stored.
 */
export function previewChange(actor, level, choiceId, decisions) {
  const ctx = planContext(actor);
  if (!ctx.classDef) throw new Error("unknown class");
  return planChange({
    actor,
    classDef: ctx.classDef,
    options: ctx.options,
    levelerPlan: ctx.levelerPlan,
    actualLevel: actorLevel(actor),
    level,
    choiceId,
    decisions,
  });
}

/** Store new decisions for several levels ({ [level]: decisions }) and save the plan. */
export async function storeLevels(actor, levels) {
  const actual = actorLevel(actor);
  let plan = readPlan(actor);
  for (const key of Object.keys(levels).map(Number).sort((a, b) => a - b)) {
    plan = setDecisions(plan, actual, key, levels[key]);
  }
  // Store the verdict too, so a reload shows it without waiting for the feats.
  plan = planContext(actor, plan).plan;
  await savePlan(actor, plan);
}

/** Store new decisions for one level (default: the next one) and save the plan. */
export async function storeDecisions(actor, decisions, level = actorLevel(actor) + 1) {
  await storeLevels(actor, { [level]: decisions });
}

let featsPromise = null;
let featLoader = loadFeatsCached;

/** Tests: replace the catalog loader (null restores the cached loader). */
export function setFeatLoaderForTests(loader) {
  featLoader = loader ?? loadFeatsCached;
}
let gatesPromise = null;

/** All feats from the configured compendiums, loaded once per session. */
export function featCatalog() {
  featsPromise ??= featLoader().then((feats) => {
    // Translated prerequisite texts need the catalog (feat-names.js).
    // Translated catalog: by its content (Babele flags, names not matching their English
    // slugs); if it cannot tell, by the client language. 0.1.10 required an active module with
    // the id "babele"; in the Foundry test of 0.1.10 the German check stayed off.
    const lang = String(game.i18n?.lang ?? "en");
    setFeatNames(feats, { translated: looksTranslated(feats) ?? !lang.startsWith("en") });
    console.info(`${MODULE_ID} | feat catalog: ${feats.length} feats, language ${lang}, translated prerequisites ${featNamesActive() ? "on" : "off"}`);
    return feats;
  }).catch((err) => {
    featsPromise = null;
    throw err;
  });
  return featsPromise;
}

/** Drop the loaded catalog so the next call loads it again (tests). */
export function resetFeatCatalog() {
  featsPromise = null;
  catalogFailed = false;
  catalogLoaded = false;
  gatesPromise = null;
}

export async function archetypeGates() {
  // A failed load is retried next time instead of silently dropping archetype gates for the session.
  gatesPromise ??= featCatalog()
    .then((feats) => loadArchetypeFeatGates(feats))
    .catch((err) => {
      gatesPromise = null;
      throw err;
    });
  return gatesPromise;
}

/** Languages from the PF2e config as [{ slug, label }]. */
export function languageList() {
  const config = globalThis.CONFIG?.PF2E?.languages ?? {};
  return Object.entries(config)
    .map(([slug, label]) => ({ slug, label: game.i18n.localize(typeof label === "string" ? label : label?.label ?? slug) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Load the feat catalog before checking prerequisites, so translated texts are
 * read correctly. Never throws: without the catalog Leveler's own rules apply.
 */
let catalogFailed = false;
let catalogLoaded = false;

/** True once the catalog has loaded or failed, so prerequisite checks need no waiting. */
export function featNamesReady() {
  return catalogLoaded || catalogFailed;
}

export async function prepareFeatNames() {
  // A failed load is not retried on every render; the picker retries it when opened.
  if (catalogFailed) return;
  try {
    await featCatalog();
    catalogLoaded = true;
  } catch (err) {
    catalogFailed = true;
    console.error(`${MODULE_ID} | feat catalog failed`, err);
  }
}

/** For the GM overview: the owners' plan for the next level, or null. Never throws. */
export function planSummary(actor) {
  try {
    const owned = readOwnersPlan(actor);
    if (!owned) return null;
    const ctx = planContext(actor, owned.plan);
    if (!ctx.classDef || !ctx.plan.levels[String(ctx.level)]) return null;
    const entry = ctx.plan.levels[String(ctx.level)];
    const feats = PLAN_FEAT_KEYS.flatMap((key) => entry?.decisions?.[key] ?? [])
      .map((feat) => ({ name: feat.name ?? "", choice: featChoiceLabel(feat) }));
    return { level: ctx.level, state: ctx.state, review: ctx.review, feats, missingChoices: ctx.missingChoices ?? [], spellsOnDesktop: ctx.spellsOnDesktop === true, user: owned.user.name };
  } catch (err) {
    console.error(`${MODULE_ID} | plan summary failed`, err);
    return null;
  }
}

/**
 * For the GM (M3, S1): what the sync would write for this character up to targetLevel, from the
 * owners' most recent plan. Read only. Never throws ({ error } instead).
 */
export function syncPreviewFor(actor, targetLevel) {
  try {
    const owned = readOwnersPlan(actor);
    const ctx = planContext(actor, owned?.plan ?? readPlan(actor, null));
    const preview = syncPreview({ actualLevel: actorLevel(actor), targetLevel, levels: ctx.levels ?? [] });
    return { ...preview, user: owned?.user?.name ?? null, classKnown: Boolean(ctx.classDef) };
  } catch (err) {
    console.error(`${MODULE_ID} | sync preview failed`, err);
    return { error: err.message };
  }
}
