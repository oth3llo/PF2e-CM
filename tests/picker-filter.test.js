import { test } from "node:test";
import assert from "node:assert/strict";
import { filterRows, maxRowLevel, rowRarities, rowTraits } from "../scripts/core/level-choices.js";

const row = (name, o = {}) => ({
  name, uuid: name, level: 2, rarity: "common", selectable: true, group: "class", traits: [],
  search: `${name} ${(o.traits ?? []).join(" ")}`.toLowerCase(), ...o,
});
const rows = [
  row("A", { traits: ["alchemist", "fire"] }),
  row("B", { selectable: false, traits: ["alchemist"] }),
  row("C", { level: 4, rarity: "uncommon", traits: ["alchemist", "fire", "healing"] }),
  row("D", { group: "archetype", traits: ["archetype", "dedication"] }),
  row("E", { group: "archetype", selectable: false, level: 4, traits: ["archetype"] }),
  row("F", { rarity: "rare", traits: ["general", "skill"] }),
];
const names = (list) => list.map((r) => r.name).join("");

test("L4b filterRows: tab class or archetype by group, all keeps both", () => {
  assert.equal(names(filterRows(rows, { tab: "class" })), "ACFB");
  assert.equal(names(filterRows(rows, { tab: "archetype" })), "DE");
  assert.equal(names(filterRows(rows, { tab: "all" })), "ACFBDE");
  assert.equal(names(filterRows(rows)), "ACFBDE");
});

test("L4b filterRows: blocked rows follow selectable ones, order otherwise stable", () => {
  const out = filterRows([row("x", { selectable: false }), row("y"), row("z", { selectable: false }), row("w")]);
  assert.equal(names(out), "ywxz");
});

test("L4b filterRows: eligibleOnly, levelOnly, rarity", () => {
  assert.equal(names(filterRows(rows, { eligibleOnly: true })), "ACFD");
  assert.equal(names(filterRows(rows, { levelOnly: 4 })), "CE");
  assert.equal(names(filterRows(rows, { rarity: "rare" })), "F");
  assert.equal(names(filterRows(rows, { rarity: "" })), "ACFBDE");
  assert.equal(names(filterRows(rows, { levelOnly: null })), "ACFBDE");
});

test("L4b filterRows: a feat needs every selected trait", () => {
  assert.equal(names(filterRows(rows, { traits: ["fire"] })), "AC");
  assert.equal(names(filterRows(rows, { traits: ["fire", "healing"] })), "C");
  assert.equal(names(filterRows(rows, { traits: ["fire", "archetype"] })), "");
});

test("L4b filterRows: search uses searchRows and combines with the filters", () => {
  assert.equal(names(filterRows(rows, { search: "fire", tab: "class" })), "AC");
  assert.equal(names(filterRows(rows, { search: "fire", eligibleOnly: true, levelOnly: 4 })), "C");
  assert.equal(names(filterRows(rows, { search: "  " })), "ACFBDE");
});

test("L4b filterRows: does not change its input", () => {
  const copy = [...rows];
  filterRows(rows, { tab: "all" });
  assert.deepEqual(rows, copy);
});

test("L4b picker helpers: highest level, rarities in rule order, traits without class and category traits", () => {
  assert.equal(maxRowLevel(rows), 4);
  assert.equal(maxRowLevel([]), 0);
  assert.deepEqual(rowRarities(rows), ["common", "uncommon", "rare"]);
  assert.deepEqual(rowRarities([row("a")]), ["common"]);
  assert.deepEqual(rowTraits(rows, { exclude: ["alchemist"] }), ["archetype", "dedication", "fire", "healing"]);
  assert.deepEqual(rowTraits(rows, { tab: "archetype", exclude: ["Alchemist"] }), ["archetype", "dedication"]);
});
