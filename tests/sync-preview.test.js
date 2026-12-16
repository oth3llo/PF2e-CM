import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeTarget, targetLevelFor, withTarget, TARGET_MODE } from "../scripts/core/target-level.js";
import { syncPreview } from "../scripts/core/sync-preview.js";

test("M3-S1: group mode brings every character to the group level, never lower", () => {
  const raw = { mode: "group", groupLevel: 6 };
  assert.equal(targetLevelFor(raw, "A", 5), 6);
  assert.equal(targetLevelFor(raw, "B", 7), 7, "a sheet above the target stays");
  assert.equal(targetLevelFor({}, "A", 5), 5, "no target: nothing to do");
});

test("M3-S1: character mode uses the character's own level; others stay", () => {
  const raw = withTarget(withTarget({}, { mode: TARGET_MODE.CHARACTER }), { actorUuid: "A", level: 8 });
  assert.equal(targetLevelFor(raw, "A", 5), 8);
  assert.equal(targetLevelFor(raw, "B", 5), 5);
  assert.equal(raw.mode, "character");
});

test("M3-S1: stored values are clamped to 1..20 and junk is dropped", () => {
  const t = normalizeTarget({ mode: "nonsense", groupLevel: 25, perActor: { A: 0, B: "x", C: 3 } });
  assert.equal(t.mode, "group");
  assert.equal(t.groupLevel, 20);
  assert.deepEqual(t.perActor, { C: 3 }, "0 and junk are dropped");
  assert.equal(withTarget(t, { groupLevel: "" }).groupLevel, null);
});

test("M3-S1: preview lists picks, open and desktop choices per level up to the target", () => {
  const levels = [
    { level: 6, state: "valid", choices: [
      { id: "classFeat", type: "classFeat", supported: true, selection: { name: "A" } },
      { id: "skillFeat", type: "skillFeat", supported: true, selection: null },
      { id: "archetypeFeat", type: "archetypeFeat", supported: true, optional: true, selection: null },
    ] },
    { level: 7, state: null, choices: [{ id: "spells", type: "spells", supported: false, selection: null }] },
    { level: 9, state: "valid", choices: [{ id: "classFeat", type: "classFeat", supported: true, selection: { name: "Z" } }] },
  ];
  const p = syncPreview({ actualLevel: 5, targetLevel: 7, levels });
  assert.deepEqual(p.levels.map((l) => l.level), [6, 7]);
  assert.deepEqual(p.levels[0].picks.map((c) => c.id), ["classFeat"]);
  assert.deepEqual(p.levels[0].open.map((c) => c.id), ["skillFeat"], "optional free archetype slot is not open");
  assert.deepEqual(p.levels[1].desktop.map((c) => c.id), ["spells"]);
  assert.equal(p.openCount, 1);
  assert.deepEqual(syncPreview({ actualLevel: 5, targetLevel: 5, levels }).levels, []);
});

test("M3-S1: a feat with a missing inner choice counts as open", () => {
  const levels = [{ level: 6, choices: [{ id: "classFeat", type: "classFeat", supported: true, selection: { name: "Routine" }, choiceMissing: true }] }];
  const p = syncPreview({ actualLevel: 5, targetLevel: 6, levels });
  assert.equal(p.levels[0].open.length, 1);
  assert.equal(p.levels[0].picks.length, 0);
});
