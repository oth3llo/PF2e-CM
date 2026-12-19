import { test } from "node:test";
import assert from "node:assert/strict";
import { SORCERER } from "../scripts/core/leveler/classes/sorcerer.js";
import { maxCastableRank, spellOptions, withSpells, storedSpell, plannedSpellUuids, SPELL_REASON } from "../scripts/core/spell-options.js";

const spell = (id, name, rank, extra = {}) => ({
  uuid: `Compendium.pf2e.spells-srd.Item.${id}`,
  name,
  system: {
    level: { value: rank },
    category: { value: extra.category ?? "spell" },
    traits: { value: extra.traits ?? [], traditions: extra.traditions ?? ["arcane"], rarity: extra.rarity ?? "common" },
  },
});

const SPELLS = [
  spell("a", "Fireball", 3),
  spell("b", "Heal", 1, { traditions: ["divine", "primal"] }),
  spell("c", "Wish", 10),
  spell("d", "Light", 0, { traits: ["cantrip"] }),
  spell("e", "Dragon Breath", 1, { category: "focus", traits: ["focus"] }),
  spell("f", "Secret", 1, { rarity: "rare" }),
];

test("SPL-06: castable rank follows the class slot table", () => {
  assert.equal(maxCastableRank(SORCERER, 1), 1);
  assert.equal(maxCastableRank(SORCERER, 5), 3);
  assert.equal(maxCastableRank(null, 5), 0);
});

test("SPL-07: ranked spells are filtered by tradition, rank, rarity and known", () => {
  const rows = spellOptions({
    spells: SPELLS,
    classDef: SORCERER,
    level: 5,
    traditions: ["arcane"],
    known: new Set(["Compendium.pf2e.spells-srd.Item.a"]),
    rarityAllowed: (r) => r === "common",
  });
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(byName.Heal.reason, SPELL_REASON.TRADITION);
  assert.equal(byName.Wish.reason, SPELL_REASON.RANK);
  assert.equal(byName.Fireball.reason, SPELL_REASON.KNOWN);
  assert.equal(byName.Secret.reason, SPELL_REASON.RARITY);
  assert.equal(byName.Light, undefined, "cantrips are a separate list");
  assert.equal(byName["Dragon Breath"], undefined, "focus spells are never offered");
});

test("SPL-08: rank above what the class casts is blocked, cantrip list shows only cantrips", () => {
  const high = spell("g", "Meteor Swarm", 9);
  const rows = spellOptions({ spells: [...SPELLS, high], classDef: SORCERER, level: 5, traditions: ["arcane"] });
  assert.equal(rows.find((r) => r.name === "Meteor Swarm").reason, SPELL_REASON.RANK);
  assert.equal(rows.find((r) => r.name === "Fireball").selectable, true);
  const cantrips = spellOptions({ spells: SPELLS, classDef: SORCERER, level: 5, traditions: ["arcane"], cantrips: true });
  assert.deepEqual(cantrips.map((r) => r.name), ["Light"]);
  assert.equal(cantrips[0].selectable, true);
});

test("SPL-09: withSpells replaces one entry type and drops duplicates", () => {
  const first = storedSpell({ ...SPELLS[0], rank: 3 });
  assert.equal(first.rank, 3);
  assert.equal(first.entryType, "primary");
  const decisions = { spells: [{ uuid: "x", name: "X", rank: 1, entryType: "dedication" }], abilityBoosts: ["str"] };
  const next = withSpells(decisions, [first, first]);
  assert.equal(next.spells.length, 2);
  assert.equal(next.spells.filter((s) => s.entryType === "primary").length, 1);
  assert.deepEqual(next.abilityBoosts, ["str"]);
  assert.equal(decisions.spells.length, 1, "input untouched");
  assert.equal(withSpells(next, []).spells.length, 1);
});

test("SPL-10: plannedSpellUuids skips the level being edited", () => {
  const plan = { levels: { 3: { spells: [{ uuid: "u3" }] }, 4: { spells: [{ uuid: "u4" }] } } };
  assert.deepEqual([...plannedSpellUuids(plan, 4)], ["u3"]);
  assert.equal(plannedSpellUuids(plan).size, 2);
});
