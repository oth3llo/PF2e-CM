import { test, before, afterEach } from "node:test";
import { clearFeatNames, looksTranslated } from "../scripts/core/leveler/prerequisites/feat-names.js";
import assert from "node:assert/strict";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { ALCHEMIST } from "../scripts/core/leveler/classes/alchemist.js";
import { setRuntimeRoot } from "../scripts/core/leveler/context.js";
import {
  levelChoices,
  featOptions,
  skillIncreaseOptions,
  applyChoice,
  storedFeat,
  intBonusCount,
  intBonusSkillOptions,
  intBonusLanguageOptions,
  searchRows,
} from "../scripts/core/level-choices.js";
import { SWASHBUCKLER } from "../scripts/core/leveler/classes/swashbuckler.js";
import { validateLevel } from "../scripts/core/leveler/plan/plan-validator.js";

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
  ClassRegistry.register(SWASHBUCKLER);
  // A player session: rarity limits apply (Leveler defaults: uncommon yes, rare no).
  setRuntimeRoot({ game: { user: { isGM: false }, i18n: { localize: (k) => k, format: (k) => k } } });
});

// featOptions registers its catalog for prerequisite checks; no test sees another's.
afterEach(() => clearFeatNames());

const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine",
  "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];

function mockActor(level, skillRanks = {}, { intMod = 0 } = {}) {
  return {
    type: "character",
    system: {
      details: { level: { value: level } },
      build: { attributes: { boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] }, flaws: { ancestry: [] } } },
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: a === "int" ? intMod : 0 }])),
      skills: Object.fromEntries(SKILLS.map((s) => [s, { rank: skillRanks[s] ?? 0, value: skillRanks[s] ?? 0 }])),
    },
    class: { name: "Alchemist", slug: "alchemist", system: {} },
    ancestry: { name: "Human", slug: "human" },
    heritage: { name: "Versatile Heritage", slug: "versatile-heritage" },
    items: [],
    skills: {},
    getFlag: () => undefined,
  };
}

function feat(name, level, traits, { prerequisites = [], rarity = "common", category = "skill", maxTakable = 1 } = {}) {
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  return {
    uuid: `Compendium.test.feats.Item.${slug}`,
    name,
    slug,
    img: "icons/feat.webp",
    system: {
      slug,
      level: { value: level },
      traits: { value: traits, rarity },
      prerequisites: { value: prerequisites.map((value) => ({ value })) },
      description: { value: "" },
      maxTakable,
      category,
    },
  };
}

const levelerPlan = (levels = {}) => ({ version: 1, classSlug: "alchemist", dualClassSlug: null, apparitions: [], levels });

test("RULE-001: level 4 alchemist offers class and skill feat, level 5 boosts and skill increase", () => {
  const four = levelChoices(ALCHEMIST, 4).map((c) => [c.type, c.supported]);
  assert.deepEqual(four, [["classFeat", true], ["skillFeat", true]]);
  const five = levelChoices(ALCHEMIST, 5);
  const types = five.map((c) => c.type);
  assert.ok(types.includes("abilityBoosts"));
  assert.ok(types.includes("skillIncrease"));
  assert.ok(types.includes("ancestryFeat"));
  assert.equal(five.find((c) => c.type === "abilityBoosts").count, 4);
  assert.ok(five.every((c) => c.supported));
});

test("RULE-001: free archetype adds an optional archetype slot", () => {
  const choices = levelChoices(ALCHEMIST, 4, {}, { freeArchetype: true });
  const archetype = choices.find((c) => c.type === "archetypeFeat");
  assert.equal(archetype.optional, true);
  assert.equal(archetype.key, "archetypeFeats");
});

test("RULE-001: current selections are reported per choice", () => {
  const decisions = applyChoice({}, { type: "skillFeat", key: "skillFeats" }, feat("Quiet Allies", 2, ["general", "skill"]));
  const choices = levelChoices(ALCHEMIST, 4, decisions);
  assert.equal(choices.find((c) => c.type === "skillFeat").selection.name, "Quiet Allies");
  assert.equal(choices.find((c) => c.type === "classFeat").selection, null);
});

test("RULE-003: feat options mark unmet as blocked, unverifiable as review, rare hidden for players", () => {
  const feats = [
    feat("Quiet Allies", 2, ["general", "skill"], { prerequisites: ["expert in Stealth"] }),
    feat("Familiar Friend", 2, ["general", "skill"], { prerequisites: ["you have a familiar"] }),
    feat("Battle Medicine", 1, ["general", "skill"], { prerequisites: ["trained in Medicine"] }),
    feat("Secret Rare", 1, ["general", "skill"], { rarity: "rare" }),
    feat("Too High", 6, ["general", "skill"]),
  ];
  const choice = levelChoices(ALCHEMIST, 4).find((c) => c.type === "skillFeat");
  const rows = featOptions({ feats, actor: mockActor(3, { stealth: 1, medicine: 1 }), levelerPlan: levelerPlan(), level: 4, choice });
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.deepEqual(Object.keys(byName).sort(), ["Battle Medicine", "Familiar Friend", "Quiet Allies"]);
  assert.equal(byName["Quiet Allies"].selectable, false);
  assert.deepEqual(byName["Quiet Allies"].blocked, ["expert in Stealth"]);
  assert.equal(byName["Familiar Friend"].selectable, true);
  assert.equal(byName["Familiar Friend"].review, true);
  assert.deepEqual(byName["Familiar Friend"].unknown, ["you have a familiar"]);
  assert.equal(byName["Battle Medicine"].selectable, true);
  assert.equal(byName["Battle Medicine"].review, false);
});

test("RULE-002: a feat already taken (max once) is blocked, its own pick in this slot is not", () => {
  const medicine = feat("Battle Medicine", 1, ["general", "skill"], { prerequisites: ["trained in Medicine"] });
  const actor = mockActor(3, { medicine: 1 });
  const choice = levelChoices(ALCHEMIST, 4).find((c) => c.type === "skillFeat");
  // Picked in this slot already: still selectable (re-pick).
  const own = levelerPlan({ 4: applyChoice({}, choice, medicine) });
  assert.equal(featOptions({ feats: [medicine], actor, levelerPlan: own, level: 4, choice })[0].selectable, true);
  // Picked at level 2 in the plan: blocked as taken.
  const earlier = levelerPlan({ 2: applyChoice({}, { type: "skillFeat", key: "skillFeats" }, medicine) });
  const row = featOptions({ feats: [medicine], actor, levelerPlan: earlier, level: 4, choice })[0];
  assert.equal(row.selectable, false);
  assert.deepEqual(row.blocked, [{ taken: true }]);
});

test("RULE-002: archetype gate from the journal blocks an archetype feat without its dedication", () => {
  const snowStep = feat("Snow Step", 4, ["archetype"], { category: "class" });
  const gates = new Map([[snowStep.uuid, [{ dedications: [{ slug: "frost-dedication", name: "Frost Dedication" }], artifacts: [] }]]]);
  const choice = levelChoices(ALCHEMIST, 4, {}, { freeArchetype: true }).find((c) => c.type === "archetypeFeat");
  const rows = featOptions({ feats: [snowStep], actor: mockActor(3), levelerPlan: levelerPlan(), level: 4, choice, gates });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].selectable, false);
  assert.deepEqual(rows[0].blocked, ["Frost Dedication"]);
});

test("RULE-001: skill increase raises one rank, capped by level, completing the level", () => {
  const actor = mockActor(4, { stealth: 2, athletics: 1 });
  const choice = levelChoices(ALCHEMIST, 5).find((c) => c.type === "skillIncrease");
  const options = skillIncreaseOptions({ actor, levelerPlan: levelerPlan(), level: 5, choice });
  const stealth = options.find((o) => o.skill === "stealth");
  assert.deepEqual(stealth, { skill: "stealth", rank: 2, toRank: 3, selectable: false }); // master needs level 7
  const athletics = options.find((o) => o.skill === "athletics");
  assert.deepEqual(athletics, { skill: "athletics", rank: 1, toRank: 2, selectable: true });
  const decisions = applyChoice({}, choice, "athletics", { rank: 1 });
  assert.deepEqual(decisions.skillIncreases, [{ skill: "athletics", toRank: 2 }]);
});

test("RULE-001: complete level 5 passes Leveler's validation", () => {
  const actor = mockActor(4);
  const choices = levelChoices(ALCHEMIST, 5);
  let d = {};
  for (const c of choices) {
    if (c.type === "abilityBoosts") d = applyChoice(d, c, ["str", "dex", "con", "wis"]);
    else if (c.type === "skillIncrease") d = applyChoice(d, c, "athletics", { rank: 0 });
    else d = applyChoice(d, c, feat(`Pick ${c.type}`, 1, ["general"]));
  }
  const result = validateLevel(levelerPlan({ 5: d }), ALCHEMIST, 5, {}, actor);
  assert.equal(result.status, "complete", JSON.stringify(result.issues));
});

test("RULE-001: boosting Intelligence asks for bonus skills and languages", () => {
  const actor = mockActor(4, { arcana: 1 }, { intMod: 1 });
  const boosts = levelChoices(ALCHEMIST, 5).find((c) => c.type === "abilityBoosts");
  const d = applyChoice({}, boosts, ["int", "dex", "con", "wis"]);
  const plan = levelerPlan({ 5: d });
  assert.equal(intBonusCount({ actor, levelerPlan: plan, level: 5 }), 1);
  const skills = intBonusSkillOptions({ actor, levelerPlan: plan, level: 5 });
  assert.ok(!skills.includes("arcana"));
  assert.ok(skills.includes("society"));
  const withBonus = applyChoice(d, boosts, { intBonusSkills: ["society"], intBonusLanguages: ["draconic"] });
  assert.deepEqual(withBonus.intBonusSkills, ["society"]);
  // Dropping Int clears the bonus picks.
  assert.deepEqual(applyChoice(withBonus, boosts, ["str", "dex", "con", "wis"]).intBonusSkills, []);
});

test("RULE-003: stored feat keeps prerequisites for later checks", () => {
  const stored = storedFeat(feat("Quiet Allies", 2, ["general", "skill"], { prerequisites: ["expert in Stealth"] }));
  assert.deepEqual(stored.system, { prerequisites: { value: [{ value: "expert in Stealth" }] } });
  assert.equal(stored.slug, "quiet-allies");
  assert.equal(stored.level, 2);
});

test("RULE-002: maxTakable null (any number) is never blocked as taken", () => {
  const assurance = feat("Assurance", 1, ["general", "skill"], { maxTakable: null });
  const actor = mockActor(3);
  const choice = levelChoices(ALCHEMIST, 4).find((c) => c.type === "skillFeat");
  const earlier = levelerPlan({ 2: applyChoice({}, { type: "skillFeat", key: "skillFeats" }, assurance) });
  assert.equal(featOptions({ feats: [assurance], actor, levelerPlan: earlier, level: 4, choice })[0].selectable, true);
});

test("RULE-002: class skill feat restriction blocks other skill feats and the validator agrees", () => {
  const level = SWASHBUCKLER.skillFeatRestriction.levels[0];
  const skill = SWASHBUCKLER.skillFeatRestriction.skills[0];
  const inSkill = feat("Cat Fall", 1, ["general", "skill"], { prerequisites: [`trained in ${skill}`] });
  const other = feat("Battle Medicine", 1, ["general", "skill"], { prerequisites: ["trained in Medicine"] });
  const actor = { ...mockActor(level - 1, { [skill]: 1, medicine: 1 }), class: { name: "Swashbuckler", slug: "swashbuckler", system: {} } };
  const plan = { ...levelerPlan(), classSlug: "swashbuckler" };
  const choice = levelChoices(SWASHBUCKLER, level).find((c) => c.type === "skillFeat");
  const rows = featOptions({ feats: [inSkill, other], actor, levelerPlan: plan, level, choice, classDef: SWASHBUCKLER });
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(byName["Cat Fall"].selectable, true);
  assert.equal(byName["Battle Medicine"].selectable, false);
  assert.ok(byName["Battle Medicine"].blocked.some((b) => b.restriction));
  const decisions = applyChoice({}, choice, other);
  const result = validateLevel({ ...plan, levels: { [level]: decisions } }, SWASHBUCKLER, level, {}, actor);
  assert.ok(result.issues.some((i) => /skill feat/.test(i.message ?? "")), JSON.stringify(result.issues));
});

test("RULE-001: gradual boosts are left to the desktop", () => {
  const boosts = levelChoices(ALCHEMIST, 5, {}, { gradualBoosts: true }).find((c) => c.type === "abilityBoosts");
  assert.equal(boosts.supported, false);
});

test("L4: search matches all words in name or traits", () => {
  const rows = [{ search: "battle medicine general skill" }, { search: "cat fall general skill" }];
  assert.equal(searchRows(rows, "").length, 2);
  assert.equal(searchRows(rows, "Medicine").length, 1);
  assert.equal(searchRows(rows, "skill cat").length, 1);
});

test("RULE-001: Intelligence bonus languages exclude known ones", () => {
  const actor = mockActor(4);
  actor.system.details.languages = { value: ["common", "draconic"] };
  const options = intBonusLanguageOptions({ actor, levelerPlan: levelerPlan(), level: 5,
    languages: [{ slug: "common", label: "Common" }, { slug: "draconic", label: "Draconic" }, { slug: "elven", label: "Elven" }] });
  assert.deepEqual(options.map((l) => l.slug), ["elven"]);
});

test("RULE-001 Foundry test 0.1.8: own class feats come before the many dedications", () => {
  const dedications = Array.from({ length: 120 }, (_, i) =>
    feat(`A${String(i).padStart(3, "0")} Dedication`, 2, ["archetype", "dedication"], { category: "class" }));
  const enhanced = feat("Enhanced Familiar", 2, ["alchemist", "wizard"], { category: "class", prerequisites: ["a familiar"] });
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const rows = featOptions({ feats: [...dedications, enhanced], actor: mockActor(1), levelerPlan: levelerPlan(), level: 2, choice });
  assert.equal(rows[0].name, "Enhanced Familiar");
  assert.equal(rows[0].group, "class");
  assert.equal(rows[0].review, true);
  assert.equal(rows[1].group, "archetype");
});

test("L4 Foundry test 0.1.8: search finds a translated feat by its English name too", () => {
  const translated = { ...feat("Verbesserter Vertrauter", 2, ["alchemist"], { category: "class", prerequisites: ["a familiar"] }),
    flags: { babele: { originalName: "Enhanced Familiar" } } };
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const rows = featOptions({ feats: [translated], actor: mockActor(1), levelerPlan: levelerPlan(), level: 2, choice });
  assert.equal(searchRows(rows, "familiar").length, 1);
  assert.equal(searchRows(rows, "Vertrauter").length, 1);
});

test("RULE-003 Foundry test 0.1.8: translated prerequisites are checked by feat name or left to review", () => {
  // Babele index entries: translated name, English name in flags, often no system.slug.
  const translated = (name, original, level, traits, prerequisites = []) => {
    const base = feat(name, level, traits, { category: "class", prerequisites });
    return { ...base, slug: null, system: { ...base.system, slug: null }, flags: { babele: { originalName: original } } };
  };
  const enhanced = translated("Verbesserter Vertrauter", "Enhanced Familiar", 2, ["alchemist"], ["Ein Vertrauter"]);
  const dedication = translated("Vertrautenmeister-Widmung", "Familiar Master Dedication", 2, ["archetype", "dedication"]);
  const oddities = translated("Vertraute Seltsamkeiten", "Familiar Oddities", 4, ["alchemist"], ["Vertrautenmeister-Widmung"]);
  const feats = [enhanced, dedication, oddities];
  const choice = levelChoices(ALCHEMIST, 4).find((c) => c.type === "classFeat");
  const rowsFor = (actor) => Object.fromEntries(
    featOptions({ feats, actor, levelerPlan: levelerPlan(), level: 4, choice }).map((r) => [r.name, r]));

  const without = rowsFor(mockActor(3));
  // Not a feat name: cannot be checked, so selectable with "bitte prüfen" (was: unmet).
  assert.equal(without["Verbesserter Vertrauter"].selectable, true);
  assert.equal(without["Verbesserter Vertrauter"].review, true);
  assert.deepEqual(without["Verbesserter Vertrauter"].unknown, ["Ein Vertrauter"]);
  // A translated feat name is still checked: the dedication is missing.
  assert.equal(without["Vertraute Seltsamkeiten"].selectable, false);
  assert.deepEqual(without["Vertraute Seltsamkeiten"].blocked, ["Vertrautenmeister-Widmung"]);

  // Owned under its English slug, as PF2e stores it on the actor.
  const actor = mockActor(3);
  actor.items = [{ type: "feat", name: "Vertrautenmeister-Widmung", slug: "familiar-master-dedication",
    system: { slug: "familiar-master-dedication", level: { value: 2 }, traits: { value: ["archetype", "dedication"] }, category: "class" } }];
  const owning = rowsFor(actor);
  assert.equal(owning["Vertraute Seltsamkeiten"].selectable, true);
  assert.equal(owning["Vertraute Seltsamkeiten"].review, false);
});

test("RULE-003: untranslated catalog keeps Leveler's rule (unknown feat name stays unmet)", () => {
  const order = feat("Shackles of Law", 2, ["alchemist"], { category: "class", prerequisites: ["Order of the Chain"] });
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const [row] = featOptions({ feats: [order], actor: mockActor(1), levelerPlan: levelerPlan(), level: 2, choice });
  assert.equal(row.selectable, false);
  assert.deepEqual(row.blocked, ["Order of the Chain"]);
});

test("RULE-003 Foundry test 0.1.10: a translated catalog is recognised by its content", () => {
  const english = Array.from({ length: 25 }, (_, i) => ({ name: `Feat Number ${i}`, system: { slug: `feat-number-${i}` } }));
  const german = Array.from({ length: 25 }, (_, i) => ({ name: `Talent Nummer ${i}`, system: { slug: `feat-number-${i}` } }));
  assert.equal(looksTranslated(english), null);
  assert.equal(looksTranslated(german), true);
  assert.equal(looksTranslated([{ name: "Vertrauter", flags: { babele: { originalName: "Familiar" } } }]), true);
  // PF2e pack entries mostly carry no slug: undecided, the client language decides; an
  // English-looking catalog never switches it off.
  assert.equal(looksTranslated([{ name: "Vertrauter", system: { slug: null } }]), null);
});

test("RULE-003 Foundry test 0.1.10: German \"Ein Vertrauter\" needs the feat Familiar (Vertrauter)", () => {
  const translated = (name, original, level, traits, prerequisites = []) => {
    const base = feat(name, level, traits, { category: "class", prerequisites });
    return { ...base, slug: null, system: { ...base.system, slug: null }, flags: { babele: { originalName: original } } };
  };
  const familiar = translated("Vertrauter", "Familiar", 1, ["alchemist"]);
  const enhanced = translated("Verbesserter Vertrauter", "Enhanced Familiar", 2, ["alchemist"], ["Ein Vertrauter"]);
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const rowFor = (actor) => featOptions({ feats: [familiar, enhanced], actor, levelerPlan: levelerPlan(), level: 2, choice })
    .find((r) => r.name === "Verbesserter Vertrauter");
  const without = rowFor(mockActor(1));
  assert.equal(without.selectable, false);
  assert.deepEqual(without.blocked, ["Ein Vertrauter"]);
  const actor = mockActor(1);
  actor.items = [{ type: "feat", name: "Vertrauter", slug: "familiar",
    system: { slug: "familiar", level: { value: 1 }, traits: { value: ["alchemist"] }, category: "class" } }];
  const owning = rowFor(actor);
  assert.equal(owning.selectable, true);
  assert.equal(owning.review, false);
});

test("RULE-003 review 0.1.11: a familiar from a class feature satisfies \"Ein Vertrauter\"", () => {
  const translated = (name, original, level, traits, prerequisites = []) => {
    const base = feat(name, level, traits, { category: "class", prerequisites });
    return { ...base, slug: null, system: { ...base.system, slug: null }, flags: { babele: { originalName: original } } };
  };
  const familiar = translated("Vertrauter", "Familiar", 1, ["alchemist"]);
  const enhanced = translated("Verbesserter Vertrauter", "Enhanced Familiar", 2, ["alchemist"], ["Ein Vertrauter"]);
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const actor = mockActor(1);
  actor.items = [{ type: "feat", name: "Hexenvertrauter", slug: "witch-familiar",
    system: { slug: "witch-familiar", level: { value: 1 }, traits: { value: ["witch"] }, category: "classfeature" } }];
  const row = featOptions({ feats: [familiar, enhanced], actor, levelerPlan: levelerPlan(), level: 2, choice })
    .find((r) => r.name === "Verbesserter Vertrauter");
  assert.equal(row.selectable, true);
});

test("RULE-003 review 0.1.11: an exact feat name wins over the name without article", () => {
  const translated = (name, original, prerequisites = []) => {
    const base = feat(name, 2, ["alchemist"], { category: "class", prerequisites });
    return { ...base, slug: null, system: { ...base.system, slug: null }, flags: { babele: { originalName: original } } };
  };
  const plain = translated("Weg", "Way");
  const withArticle = translated("Der Weg", "The Way");
  const needs = translated("Wegfinder", "Pathfinder", ["Der Weg"]);
  const choice = levelChoices(ALCHEMIST, 2).find((c) => c.type === "classFeat");
  const actor = mockActor(1);
  actor.items = [{ type: "feat", name: "Weg", slug: "way", system: { slug: "way", level: { value: 1 }, traits: { value: [] }, category: "class" } }];
  const row = featOptions({ feats: [plain, withArticle, needs], actor, levelerPlan: levelerPlan(), level: 2, choice })
    .find((r) => r.name === "Wegfinder");
  // "Der Weg" is its own feat, which the actor lacks; owning "Weg" does not count.
  assert.equal(row.selectable, false);
});
