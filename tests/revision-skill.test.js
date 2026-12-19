import test from "node:test";
import assert from "node:assert/strict";
import { skillSwapVerdict, swappedEntry } from "../scripts/core/revision-skill.js";
import { SKILLS } from "../scripts/core/leveler/constants.js";

const ledger = (over = {}) => ({
  2: { levelSet: true, skillIncreases: [{ skill: "stealth", toRank: 1 }] },
  3: { levelSet: true, skillIncreases: [{ skill: "athletics", toRank: 2 }] },
  4: { levelSet: true, skillIncreases: [] },
  5: { levelSet: true, skillIncreases: [{ skill: "acrobatics", toRank: 2 }] },
  ...over,
});
const ctx = (over = {}) => ({ actualLevel: 5, ledgerLevels: ledger(), ranks: { athletics: 2, acrobatics: 2, stealth: 1, arcana: 0, crafting: 1 }, skills: SKILLS, markerOpen: false, variant: {}, laterFeats: [], selections: [], ...over });
const swap = { kind: "skillSwap", level: 3, from: "athletics", to: "crafting" };

test("RSK-01 a clean swap: from drops one rank, to rises one, ledger numbers follow", () => {
  const v = skillSwapVerdict(swap, ctx());
  assert.deepEqual(v.reasons, []);
  assert.equal(v.toRankFrom, 1);
  assert.equal(v.toRankTo, 2);
});

test("RSK-02 refuses: unreached level, no such increase, same skill, not a skill, ledger gap", () => {
  const codes = (change, c = ctx()) => skillSwapVerdict(change, c).reasons.map((r) => r.code);
  assert.ok(codes({ ...swap, level: 6 }).includes("level-unreached"));
  assert.ok(codes({ ...swap, from: "arcana" }).includes("no-increase"));
  assert.ok(codes({ ...swap, to: "athletics" }).includes("same-skill"));
  assert.ok(codes({ ...swap, to: "warfare-lore" }).includes("not-a-skill"));
  assert.ok(codes(swap, ctx({ ledgerLevels: ledger({ 4: undefined }) })).includes("ledger-gap"));
});

test("RSK-03 a later increase or Int training of either skill blocks", () => {
  const later = ledger({ 5: { levelSet: true, skillIncreases: [{ skill: "crafting", toRank: 2 }] } });
  assert.ok(skillSwapVerdict(swap, ctx({ ledgerLevels: later, ranks: { athletics: 2, crafting: 2 } })).reasons.some((r) => r.code === "later-use"));
  const int = ledger({ 4: { levelSet: true, skillIncreases: [], intBonusSkills: ["crafting"] } });
  assert.ok(skillSwapVerdict(swap, ctx({ ledgerLevels: int })).reasons.some((r) => r.code === "later-use"));
});

test("RSK-04 the sheet must hold the ledger's rank; rank caps by level", () => {
  assert.ok(skillSwapVerdict(swap, ctx({ ranks: { athletics: 3, crafting: 1 } })).reasons.some((r) => r.code === "rank-drift"));
  assert.ok(skillSwapVerdict({ ...swap, to: "stealth" }, ctx({ ranks: { athletics: 2, stealth: 2 } })).reasons.some((r) => r.code === "rank-cap"), "expert to master needs level 7");
});

test("RSK-05 feats since that level that depend on ranks or cannot be read, and chosen skills, block", () => {
  const dependent = skillSwapVerdict(swap, ctx({ laterFeats: [{ name: "Expert Trick", checkable: true, rankDependent: true }] }));
  assert.ok(dependent.reasons.some((r) => r.code === "feat-depends-on-ranks" && r.items.includes("Expert Trick")));
  assert.ok(skillSwapVerdict(swap, ctx({ laterFeats: [{ name: "Unlesbar", checkable: false, rankDependent: false }] })).reasons.some((r) => r.code === "feat-depends-on-ranks"));
  assert.deepEqual(skillSwapVerdict(swap, ctx({ laterFeats: [{ name: "Harmlos", checkable: true, rankDependent: false }] })).reasons, []);
  assert.ok(skillSwapVerdict(swap, ctx({ selections: [{ name: "Routine", values: ["athletics"] }] })).reasons.some((r) => r.code === "referenced"));
});

test("RSK-06 swappedEntry replaces the increase and logs once", () => {
  const entry = { skillIncreases: [{ skill: "athletics", toRank: 2 }, { skill: "stealth", toRank: 2 }] };
  const out = swappedEntry(entry, { from: "athletics", to: "crafting", toRankTo: 2, at: 1, by: "GM" });
  assert.deepEqual(out.skillIncreases, [{ skill: "crafting", toRank: 2 }, { skill: "stealth", toRank: 2 }]);
  assert.equal(swappedEntry(out, { from: "athletics", to: "crafting", toRankTo: 2, at: 2, by: "GM" }).skillSwaps.length, 1);
});
