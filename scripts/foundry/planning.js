import { MODULE_ID } from "../core/constants.js";
import { normalizePlan, setDecisions, frontierLevel } from "../core/plan.js";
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
 * Everything the planner needs for the actor's next level:
 * { classDef, level, plan, decisions, choices, validation, review, state, options }.
 * classDef null: the class is unknown to the ported logic.
 */
export function planContext(actor, plan = readPlan(actor)) {
  const classDef = ensureActorClassRegistered(actor);
  const actual = actorLevel(actor);
  const level = actual + 1;
  if (!classDef || level > 20) return { classDef, level, plan, decisions: {}, choices: [], validation: null, review: {}, state: null };
  const options = variantOptions(actor);
  // L5a: classifications of the choices inside planned feats come from the cache; feats not yet
  // classified are loaded in the background (the UI draws again when they are there).
  warmPlannedFeatChoices(actor, plan, actual);
  const context = { classSlug: classDef.slug, actor, options, featChoices: cachedFeatChoices };
  const { plan: validated, validation, review, missingChoices, spellsOnDesktop } = validateWithLeveler(plan, actual, context);
  const entry = validated.levels[String(level)] ?? null;
  const decisions = entry?.decisions ?? {};
  const choices = levelChoices(classDef, level, decisions, options).map((c) => {
    const missing = c.key && c.selection ? !selectionComplete(c.selection) : false;
    return missing ? { ...c, choiceMissing: true } : c;
  });
  return {
    classDef,
    level,
    plan: validated,
    decisions,
    choices,
    missingChoices: missingChoices?.[level] ?? [],
    spellsOnDesktop: spellsOnDesktop?.includes(level) ?? false,
    validation: validation?.levelResults?.[level] ?? null,
    review: review?.[level] ?? [],
    state: entry ? (entry.stale ? "stale" : entry.state) : null,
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

/** Store new decisions for the next level and save the plan. */
export async function storeDecisions(actor, decisions) {
  const actual = actorLevel(actor);
  let plan = readPlan(actor);
  plan = setDecisions(plan, actual, actual + 1, decisions);
  // Store the verdict too, so a reload shows it without waiting for the feats.
  plan = planContext(actor, plan).plan;
  await savePlan(actor, plan);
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
