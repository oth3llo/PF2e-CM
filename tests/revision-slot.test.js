import { test, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { ALCHEMIST } from "../scripts/core/leveler/classes/alchemist.js";
import { setRuntimeRoot } from "../scripts/core/leveler/context.js";
import { clearFeatNames } from "../scripts/core/leveler/prerequisites/feat-names.js";
import { levelChoices } from "../scripts/core/level-choices.js";
import { slotOptions } from "../scripts/core/revision-slot.js";

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
  setRuntimeRoot({ game: { user: { isGM: false }, i18n: { localize: (k) => k, format: (k) => k } } });
});
afterEach(() => clearFeatNames());

const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine",
  "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];

const actor = (level, ranks) => ({
  type: "character",
  system: {
    details: { level: { value: level } },
    build: { attributes: { boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] }, flaws: { ancestry: [] } } },
    abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: 0 }])),
    skills: Object.fromEntries(SKILLS.map((s) => [s, { rank: ranks[s] ?? 0, value: ranks[s] ?? 0 }])),
  },
  class: { name: "Alchemist", slug: "alchemist", system: {} },
  ancestry: { name: "Human", slug: "human" },
  heritage: { name: "Versatile Heritage", slug: "versatile-heritage" },
  items: [],
  skills: {},
  getFlag: () => undefined,
});

const feat = (name, level, prerequisites = []) => {
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  return {
    uuid: `Compendium.test.feats.Item.${slug}`,
    name,
    slug,
    img: "x.webp",
    system: { slug, level: { value: level }, traits: { value: ["general", "skill"], rarity: "common" }, prerequisites: { value: prerequisites.map((value) => ({ value })) }, description: { value: "" }, maxTakable: 1, category: "skill" },
  };
};

const plan = { version: 1, classSlug: "alchemist", dualClassSlug: null, apparitions: [], levels: {} };
const led = (levels, increases = {}) => Object.fromEntries(levels.map((l) => [l, { levelSet: true, feats: [], skillIncreases: increases[l] ?? [] }]));
const choice = levelChoices(ALCHEMIST, 4).find((c) => c.type === "skillFeat");
const names = (rows) => Object.fromEntries(rows.map((r) => [r.name, r]));

test("REV-21 slotOptions: a rank prerequisite is judged at the rewound rank, attributes and gaps are not offered", () => {
  const feats = [feat("Quiet Allies", 2, ["expert in Stealth"]), feat("Battle Medicine", 1, ["trained in Medicine"]), feat("Hefty Hauler", 2, ["Strength 14"]), feat("Plain Feat", 1)];
  // today expert in Stealth, raised at level 5 (so trained after level 4); medicine trained since long
  const base = { feats, actor: actor(6, { stealth: 2, medicine: 1 }), levelerPlan: plan, level: 4, choice, classDef: ALCHEMIST, actualLevel: 6, currentRanks: { stealth: 2, medicine: 1 } };
  const covered = names(slotOptions({ ...base, ledgerLevels: led([5, 6], { 5: [{ skill: "stealth", toRank: 2 }] }) }));
  assert.equal(covered["Quiet Allies"].selectable, false, "was only trained at level 4");
  assert.equal(covered["Battle Medicine"].selectable, true);
  assert.equal(covered["Plain Feat"].selectable, true);
  assert.equal(covered["Hefty Hauler"].selectable, false);
  assert.ok(covered["Hefty Hauler"].blocked.some((b) => b.revision === "attribute-or-unreadable"));
  // the sheet alone would have allowed the expert feat
  assert.equal(names(slotOptions({ ...base, ledgerLevels: led([5, 6]), actor: actor(6, { stealth: 2, medicine: 1 }), currentRanks: { stealth: 2, medicine: 1 } }))["Quiet Allies"].selectable, true, "no increase recorded for level 5: the ledger says stealth was expert already");
  // ledger gap: only feats without rank prerequisites remain
  const gap = names(slotOptions({ ...base, ledgerLevels: led([6]) }));
  assert.equal(gap["Battle Medicine"].selectable, false);
  assert.ok(gap["Battle Medicine"].blocked.some((b) => b.revision === "ledger-gap"));
  assert.equal(gap["Plain Feat"].selectable, true);
});

test("REV-21 slotOptions: an unreadable prerequisite (\"bitte prüfen\") is not offered on a reached level", () => {
  const feats = [feat("Familiar Friend", 2, ["you have a familiar"])];
  const rows = slotOptions({ feats, actor: actor(6, {}), levelerPlan: plan, level: 4, choice, classDef: ALCHEMIST, actualLevel: 6, currentRanks: {}, ledgerLevels: led([5, 6]) });
  assert.equal(rows[0].selectable, false);
  assert.ok(rows[0].blocked.some((b) => b.revision === "attribute-or-unreadable"));
});
