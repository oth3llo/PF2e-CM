import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCommitPlan, featGroup, rollbackPlan, verifyCreated, hasDecisions, loreName, MISSING, grantItemUuids, grantedBySnapshot, rollbackItems } from "../scripts/core/commit-plan.js";
import { beginOperation, withCreatedItems, canRollBack, TXN_STATE } from "../scripts/core/transaction.js";

const skills = { acrobatics: 0, arcana: 1, athletics: 1, crafting: 0, society: 0, stealth: 2 };
const snap = (extra = {}) => ({
  skills,
  lores: [],
  boosts: {},
  languages: ["common"],
  featSourceIds: [],
  manualAttributes: false,
  gradualBoosts: false,
  ...extra,
});
const feat = (uuid, extra = {}) => ({ uuid, name: uuid, ...extra });

test("L5-01 featGroup follows Leveler's categories; paragon and dual class only by option", () => {
  assert.equal(featGroup("classFeats", 2), "class");
  assert.equal(featGroup("skillFeats", 2), "skill");
  assert.equal(featGroup("generalFeats", 3), "general");
  assert.equal(featGroup("ancestryFeats", 5), "ancestry");
  assert.equal(featGroup("archetypeFeats", 2), "archetype");
  assert.equal(featGroup("customFeats", 2), "bonus");
  assert.equal(featGroup("ancestryFeats", 3), "ancestry");
  assert.equal(featGroup("ancestryFeats", 3, { ancestralParagon: true }), "xdy_ancestryparagon");
  assert.equal(featGroup("ancestryFeats", 4, { ancestralParagon: true }), "ancestry");
  assert.equal(featGroup("dualClassFeats", 2), "class");
  assert.equal(featGroup("dualClassFeats", 2, { dualClassGroup: "xdy_dualclass" }), "xdy_dualclass");
});

test("L5-02 wizard 1 to 2: class and skill feat get their locations, level taken, nothing else changes", () => {
  const plan = buildCommitPlan({
    levelData: { classFeats: [feat("Compendium.a")], skillFeats: [feat("Compendium.b")] },
    level: 2,
    actorSnapshot: snap(),
  });
  assert.deepEqual(plan.feats.map((f) => [f.uuid, f.location, f.level]), [
    ["Compendium.a", "class-2", 2],
    ["Compendium.b", "skill-2", 2],
  ]);
  assert.deepEqual(plan.update, {});
  assert.deepEqual(plan.snapshot, { update: {}, lores: [] });
  assert.deepEqual(plan.summary.map((s) => s.kind), ["feat", "feat"]);
  assert.deepEqual(plan.unsupported, []);
});

test("L5-03 level 4 to 5: four boosts, Int bonus skill and language", () => {
  const plan = buildCommitPlan({
    levelData: {
      abilityBoosts: ["str", "dex", "int", "wis"],
      intBonusSkills: ["society"],
      intBonusLanguages: ["elven"],
      skillIncreases: [{ skill: "athletics", toRank: 2 }],
    },
    level: 5,
    actorSnapshot: snap({ boosts: { 5: [] } }),
  });
  assert.deepEqual(plan.update, {
    "system.skills.athletics.rank": 2,
    "system.skills.society.rank": 1,
    "system.build.attributes.boosts.5": ["str", "dex", "int", "wis"],
    "system.details.languages.value": ["common", "elven"],
  });
  assert.deepEqual(plan.snapshot.update, {
    "system.skills.athletics.rank": 1,
    "system.skills.society.rank": 0,
    "system.build.attributes.boosts.5": [],
    "system.details.languages.value": ["common"],
  });
  assert.deepEqual(plan.summary.map((s) => s.kind), ["skill", "skill", "boost", "boost", "boost", "boost", "language"]);
});

test("L5-04 boost key is the smallest milestone at or above the level and extends the existing bucket", () => {
  const plan = buildCommitPlan({
    levelData: { abilityBoosts: ["con"] },
    level: 3,
    actorSnapshot: snap({ boosts: { 5: ["str"] } }),
  });
  assert.deepEqual(plan.update, { "system.build.attributes.boosts.5": ["str", "con"] });
  assert.deepEqual(plan.snapshot.update, { "system.build.attributes.boosts.5": ["str"] });
});

test("L5-05 gradual boosts: the single boost lands at its place in the group of four", () => {
  const plan = buildCommitPlan({
    levelData: { abilityBoosts: ["wis"] },
    level: 3,
    actorSnapshot: snap({ gradualBoosts: true, boosts: { 5: ["str"] } }),
    plannedLevels: { 2: { abilityBoosts: ["str"] }, 3: { abilityBoosts: ["wis"] } },
  });
  assert.deepEqual(plan.update["system.build.attributes.boosts.5"], ["str", "wis"]);
  assert.deepEqual(plan.unsupported, []);
});

test("L5-06 a skill increase on a higher rank changes nothing, nor does an Int skill already trained", () => {
  const plan = buildCommitPlan({
    levelData: { skillIncreases: [{ skill: "stealth", toRank: 2 }], intBonusSkills: ["athletics"] },
    level: 5,
    actorSnapshot: snap(),
  });
  assert.deepEqual(plan.update, {});
  assert.deepEqual(plan.snapshot.update, {});
  assert.deepEqual(plan.summary, []);
});

test("L5-07 snapshot holds only touched paths", () => {
  const plan = buildCommitPlan({ levelData: { skillIncreases: [{ skill: "arcana", toRank: 2 }] }, level: 3, actorSnapshot: snap() });
  assert.deepEqual(Object.keys(plan.snapshot.update), ["system.skills.arcana.rank"]);
  assert.equal(plan.snapshot.update["system.skills.arcana.rank"], 1);
});

test("L5-08 Lore: new one is created with a name from the slug, existing one is raised and remembered", () => {
  const plan = buildCommitPlan({
    levelData: { intBonusSkills: ["warfare-lore"], skillIncreases: [{ skill: "guild-lore", toRank: 2 }, { skill: "sailing-lore", toRank: 2 }] },
    level: 5,
    actorSnapshot: snap({ lores: [{ id: "L1", slug: "guild-lore", name: "Guild Lore", rank: 1 }, { id: "L2", slug: "sailing-lore", name: "Sailing Lore", rank: 2 }] }),
  });
  assert.deepEqual(plan.loreCreates, [{ name: "Warfare Lore", rank: 1 }]);
  assert.deepEqual(plan.loreUpdates, [{ id: "L1", rank: 2 }]);
  assert.deepEqual(plan.snapshot.lores, [{ id: "L1", rank: 1 }]);
  assert.equal(loreName("trade-lore"), "Trade Lore");
  assert.equal(loreName("trade"), "Trade Lore");
});

test("L5-09 duplicate feat: already owned or twice in the level is created once, repeatable feats are kept", () => {
  const plan = buildCommitPlan({
    levelData: {
      classFeats: [feat("Compendium.a"), feat("Compendium.owned")],
      generalFeats: [feat("Compendium.a"), feat("Compendium.rep", { maxTakable: 3 })],
      customFeats: [feat("Compendium.rep", { maxTakable: 3 })],
    },
    level: 3,
    actorSnapshot: snap({ featSourceIds: ["Compendium.owned"] }),
  });
  assert.deepEqual(plan.feats.map((f) => f.uuid), ["Compendium.a", "Compendium.rep", "Compendium.rep"]);
});

test("L5-10 choiceSelections are passed on and shown in the summary", () => {
  const choiceSelections = { 0: { flag: "skill", value: "athletics", label: "Athletik" } };
  const plan = buildCommitPlan({ levelData: { skillFeats: [feat("Compendium.assurance", { name: "Assurance", choiceSelections })] }, level: 2, actorSnapshot: snap() });
  assert.deepEqual(plan.feats[0].choiceSelections, choiceSelections);
  assert.deepEqual(plan.summary[0], { kind: "feat", label: "Assurance", detail: "Athletik" });
});

test("L5-11 manual attributes with a planned boost is unsupported; without a boost it is not", () => {
  const withBoost = buildCommitPlan({ levelData: { abilityBoosts: ["str"] }, level: 5, actorSnapshot: snap({ manualAttributes: true }) });
  assert.deepEqual(withBoost.unsupported, ["manual-attributes"]);
  assert.deepEqual(withBoost.update, {});
  const without = buildCommitPlan({ levelData: { classFeats: [feat("Compendium.a")] }, level: 2, actorSnapshot: snap({ manualAttributes: true }) });
  assert.deepEqual(without.unsupported, []);
});

test("L5-12 hasDecisions ignores empty lists", () => {
  assert.equal(hasDecisions({}), false);
  assert.equal(hasDecisions({ classFeats: [], abilityBoosts: [] }), false);
  assert.equal(hasDecisions({ classFeats: [{ uuid: "x" }] }), true);
  assert.equal(hasDecisions(undefined), false);
});

test("L5-13 rollbackPlan reads items and old values from the marker", () => {
  const plan = buildCommitPlan({
    levelData: { skillIncreases: [{ skill: "arcana", toRank: 2 }, { skill: "guild-lore", toRank: 2 }] },
    level: 3,
    actorSnapshot: snap({ lores: [{ id: "L1", slug: "guild-lore", name: "Guild Lore", rank: 1 }] }),
  });
  const marker = withCreatedItems(
    beginOperation({ approval: { operationId: "op", toLevel: 3 }, actualLevel: 2, userId: "u", now: 1, attemptId: "x", snapshot: plan.snapshot }),
    ["i1", "i2", "i1"],
  );
  assert.equal(marker.phase, "B1");
  assert.deepEqual(rollbackPlan(marker), {
    deleteItemIds: ["i1", "i2"],
    update: { "system.skills.arcana.rank": 1 },
    loreRestores: [{ id: "L1", rank: 1 }],
    grantedBy: {},
    hp: null,
    slotRestore: null,
    phase: "B1",
  });
  assert.deepEqual(rollbackPlan({}), { deleteItemIds: [], update: {}, loreRestores: [], grantedBy: {}, hp: null, slotRestore: null, phase: "A" });
});

test("L5-14 canRollBack: failed or conflicting operation with snapshot and old level only", () => {
  const withSnap = beginOperation({ approval: { operationId: "op", toLevel: 3 }, actualLevel: 2, userId: "u", now: 1, snapshot: { update: {}, lores: [] } });
  const without = beginOperation({ approval: { operationId: "op", toLevel: 3 }, actualLevel: 2, userId: "u", now: 1 });
  assert.equal(without.snapshot, undefined);
  assert.equal(canRollBack(TXN_STATE.RECOVERY_REQUIRED, withSnap), true);
  assert.equal(canRollBack(TXN_STATE.CONFLICT, withSnap, { actualLevel: 2 }), true);
  assert.equal(canRollBack(TXN_STATE.CONFLICT, withSnap, { actualLevel: 7 }), false);
  assert.equal(canRollBack(TXN_STATE.RECOVERY_REQUIRED, without), false);
  assert.equal(canRollBack(TXN_STATE.IN_PROGRESS, withSnap), false);
  assert.equal(canRollBack(TXN_STATE.REACHED_ELSEWHERE, withSnap), false);
  assert.equal(canRollBack(TXN_STATE.APPLIED, withSnap), false);
});

test("L5-15 verifyCreated: all planned feats present, no prompt, no unfilled ChoiceSet", () => {
  const feats = [{ uuid: "Compendium.a", name: "A", choiceSelections: {} }];
  const ok = verifyCreated({ feats, created: [{ id: "1", name: "A", sourceId: "Compendium.a", rules: [{ key: "ChoiceSet", selection: "x" }, { key: "FlatModifier" }] }] });
  assert.deepEqual(ok, { ok: true, reasons: [], items: [], featUuids: [] });
});

test("L5-16 verifyCreated: missing item, closed prompt and ignored ChoiceSet are reported", () => {
  const feats = [
    { uuid: "Compendium.a", name: "A", choiceSelections: {} },
    { uuid: "Compendium.b", name: "B", choiceSelections: { 0: { value: "x" } } },
  ];
  const missing = verifyCreated({ feats, created: [{ id: "1", name: "A", sourceId: "Compendium.a", rules: [] }] });
  assert.deepEqual([missing.ok, missing.reasons, missing.items], [false, ["item-missing"], ["B"]]);

  const prompt = verifyCreated({
    feats,
    created: [{ id: "1", name: "A", sourceId: "Compendium.a", rules: [] }, { id: "2", name: "B", sourceId: "Compendium.b", rules: [] }],
    prompts: ["B"],
  });
  assert.deepEqual([prompt.reasons, prompt.items, prompt.featUuids], [["choice-prompt"], ["B"], ["Compendium.b"]]);

  const ignored = verifyCreated({
    feats,
    created: [
      { id: "1", name: "A", sourceId: "Compendium.a", rules: [] },
      { id: "2", name: "B", sourceId: "Compendium.b", rules: [] },
      { id: "3", name: "Granted", sourceId: "Compendium.g", grantedBy: "2", rules: [{ key: "ChoiceSet", selection: null, ignored: true }] },
    ],
  });
  assert.deepEqual([ignored.reasons, ignored.items, ignored.featUuids], [["choice-prompt"], ["B"], ["Compendium.b"]]);
});

test("L5-40 a skill the sheet never set is a skill, not a Lore: Int bonus society raises it, no Lore item", () => {
  const plan = buildCommitPlan({
    levelData: { intBonusSkills: ["society"] },
    level: 5,
    actorSnapshot: snap({ skills: { athletics: 1, society: 0 }, skillsSource: { athletics: 1 } }),
  });
  assert.deepEqual(plan.update, { "system.skills.society.rank": 1 });
  assert.deepEqual(plan.loreCreates, []);
  assert.equal(plan.snapshot.update["system.skills.society.rank"], MISSING);
  // Even when the prepared data does not list it at all.
  const bare = buildCommitPlan({ levelData: { skillIncreases: [{ skill: "stealth", toRank: 1 }] }, level: 3, actorSnapshot: snap({ skills: {}, skillsSource: {} }) });
  assert.deepEqual(bare.update, { "system.skills.stealth.rank": 1 });
  assert.deepEqual(bare.loreCreates, []);
});

test("L5-41 K1: a Lore named \"guild\" is the existing guild-lore", () => {
  const plan = buildCommitPlan({
    levelData: { skillIncreases: [{ skill: "guild", toRank: 2 }] },
    level: 3,
    actorSnapshot: snap({ lores: [{ id: "L1", slug: "guild-lore", name: "Guild Lore", rank: 1 }] }),
  });
  assert.deepEqual(plan.loreUpdates, [{ id: "L1", rank: 2 }]);
  assert.deepEqual(plan.loreCreates, []);
  const fresh = buildCommitPlan({ levelData: { intBonusSkills: ["Sailing"] }, level: 5, actorSnapshot: snap() });
  assert.deepEqual(fresh.loreCreates, [{ name: "Sailing Lore", rank: 1 }]);
});

test("L5-42 W1: rollbackItems deletes marker ids and their grants, spares re-pointed old items and gives back their grantedBy", () => {
  const sources = [{ system: { rules: [{ key: "GrantItem", uuid: "Compendium.x" }, { key: "GrantItem", uuid: "{item|flags.x}" }, { key: "FlatModifier" }] } }];
  assert.deepEqual(grantItemUuids(sources), ["Compendium.x", "{item|flags.x}"]);
  const old = grantedBySnapshot(
    [
      { id: "o1", sourceId: "Compendium.x", grantedBy: { id: "oldParent" } },
      { id: "o2", sourceId: "Compendium.x", grantedBy: null },
      { id: "o3", sourceId: "Compendium.other", grantedBy: { id: "p" } },
    ],
    ["Compendium.x"],
  );
  assert.deepEqual(old, { o1: { id: "oldParent" }, o2: null });
  const marker = { createdItemIds: ["n1", "gone"], snapshot: { grantedBy: old } };
  const items = [
    { id: "n1", grantedById: null },
    { id: "n2", grantedById: "n1" },
    { id: "n3", grantedById: "n2" },
    { id: "o1", grantedById: "n1" },
    { id: "o2", grantedById: "n2" },
    { id: "oldParent", grantedById: null },
    { id: "free", grantedById: "oldParent" },
  ];
  const result = rollbackItems({ marker, items });
  assert.deepEqual(result.deleteIds.sort(), ["n1", "n2", "n3"]);
  assert.deepEqual(result.regrant, [{ id: "o1", grantedBy: { id: "oldParent" } }, { id: "o2", grantedBy: null }]);
});

test("L5-43 K4: allowCustom with item choices is ignored by PF2e without a dialog and does not count; a real open ChoiceSet still does", () => {
  const feats = [{ uuid: "Compendium.a", name: "A", choiceSelections: {} }];
  const make = (rule) => verifyCreated({ feats, created: [{ id: "1", name: "A", sourceId: "Compendium.a", rules: [{ key: "ChoiceSet", selection: null, ignored: true, ...rule }] }] });
  assert.equal(make({ allowCustom: true, choices: [{ value: "Compendium.pf2e.feats-srd.Item.abc" }] }).ok, true);
  assert.equal(make({ allowCustom: true, choices: { itemType: "feat" } }).ok, true);
  assert.equal(make({ allowCustom: true, allowedDrops: { label: "x" }, choices: [] }).ok, true);
  assert.equal(make({ allowCustom: true, choices: { config: "skills" } }).ok, false);
  assert.equal(make({ choices: { itemType: "feat" } }).ok, false);
  // A caught prompt decides on its own.
  const prompted = verifyCreated({ feats, created: [{ id: "1", name: "A", sourceId: "Compendium.a", rules: [] }], prompts: ["A"] });
  assert.deepEqual(prompted.reasons, ["choice-prompt"]);
});

test("M3-S2-RANK-5: a rank jump or a too low rank is reported and not written", () => {
  const jump = buildCommitPlan({ levelData: { skillIncreases: [{ skill: "acrobatics", toRank: 3 }] }, level: 7, actorSnapshot: snap() });
  assert.deepEqual(jump.rankMismatch, [{ skill: "acrobatics", toRank: 3, expected: 1 }]);
  assert.equal(jump.summary.some((s) => s.kind === "skill"), false);
  const low = buildCommitPlan({ levelData: { skillIncreases: [{ skill: "stealth", toRank: 2 }] }, level: 7, actorSnapshot: snap() });
  assert.deepEqual(low.rankMismatch, [{ skill: "stealth", toRank: 2, expected: 3 }]);
});

test("M3-S2-RANK-6: a skill trained by the Int bonus of the same level may rise to trained+1 only", () => {
  const ok = buildCommitPlan({ levelData: { intBonusSkills: ["acrobatics"], skillIncreases: [{ skill: "acrobatics", toRank: 2 }] }, level: 5, actorSnapshot: snap() });
  assert.deepEqual(ok.rankMismatch, []);
});
