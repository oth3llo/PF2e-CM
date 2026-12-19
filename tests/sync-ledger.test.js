import { test } from "node:test";
import assert from "node:assert/strict";
import { stepRecord, recordStep, ledgerLevel, missingOnReached, syncReport, reportHtml } from "../scripts/core/sync-ledger.js";
import { raiseTarget, targetLevelFor } from "../scripts/core/target-level.js";
import { syncPreview, firstBlockedLevel, levelBlocker } from "../scripts/core/sync-preview.js";

const commit = { feats: [{ key: "classFeats", uuid: "C.a", name: "Power Attack" }] };

test("M3-S2 ledger: a step is recorded per character and level without touching other entries", () => {
  const entry = stepRecord({
    decisions: { skillIncreases: [{ skill: "athletics", toRank: 2 }], abilityBoosts: ["str", "dex"], intBonusLanguages: ["elven"] },
    commit,
    createdIds: { "C.a": "item1" },
    skipped: [{ key: "skillFeats", uuid: "C.b", name: "Assurance", reason: "choices-missing" }],
    at: 5,
    by: "SL",
  });
  assert.deepEqual(entry.feats, [{ key: "classFeats", uuid: "C.a", name: "Power Attack", itemId: "item1" }]);
  assert.deepEqual(entry.skillIncreases, [{ skill: "athletics", toRank: 2 }]);
  assert.deepEqual(entry.boosts, ["str", "dex"]);
  const before = { "Actor.b": { levels: { 4: { at: 1 } } } };
  const ledger = recordStep(before, "Actor.a", 6, entry);
  assert.equal(ledgerLevel(ledger, "Actor.a", 6).by, "SL");
  assert.deepEqual(ledger["Actor.b"], before["Actor.b"]);
  assert.equal(before["Actor.a"], undefined, "input not mutated");
});

test("M3-S2 ledger: missingOnReached names planned choices the ledger lacks; no entry, nothing to fill", () => {
  const entry = stepRecord({ decisions: { skillIncreases: [{ skill: "athletics", toRank: 2 }] }, commit, at: 1, by: "SL" });
  const planned = {
    classFeats: [{ uuid: "C.a", name: "Power Attack" }],
    skillFeats: [{ uuid: "C.b", name: "Assurance" }],
    skillIncreases: [{ skill: "athletics", toRank: 2 }],
    abilityBoosts: ["str"],
  };
  assert.deepEqual(missingOnReached(entry, planned), { skillFeats: [{ uuid: "C.b", name: "Assurance" }], abilityBoosts: ["str"] });
  assert.equal(missingOnReached(null, planned), null);
  assert.equal(missingOnReached(entry, { classFeats: planned.classFeats }), null);
});

test("M3-S2 report: names escaped, skipped feats and the stop below an invalid level are shown", () => {
  const entry = stepRecord({ decisions: {}, commit: { feats: [{ key: "classFeats", uuid: "C.a", name: "<b>Bad</b>" }] }, skipped: [{ name: "Assurance" }], at: 1, by: "SL" });
  const report = syncReport({ name: "Amiri <i>", user: "Spielerin", fromLevel: 5, reached: 6, targetLevel: 7, steps: [{ level: 6, entry }], failedAt: 7, reasons: ["level-incomplete"], blockedChoices: [{ label: "Klassentalent <b>" }], stoppedBefore: true });
  const t = (key, data) => `${key}${data ? JSON.stringify(data) : ""}`;
  const out = reportHtml(report, { t }).text;
  assert.ok(out.includes("Amiri &lt;i&gt;"));
  assert.ok(!out.includes("<b>Bad</b>"));
  assert.ok(out.includes("PF2ECM.Sync.Log.Skipped"));
  assert.ok(out.includes("PF2ECM.Sync.StoppedBefore"));
  assert.ok(out.includes("Klassentalent &lt;b&gt;"), "open choice named, escaped");
  assert.equal(report.ok, false);
});

test("M3-S2 macro: group level-up raises the highest target of the group by one", () => {
  const sheetLevels = { A: 5, B: 6 };
  assert.equal(raiseTarget({ mode: "group", groupLevel: null }, { sheetLevels }).groupLevel, 7);
  assert.equal(raiseTarget({ mode: "group", groupLevel: 8 }, { sheetLevels }).groupLevel, 9);
  assert.equal(raiseTarget({ mode: "group", groupLevel: 20 }, { sheetLevels }).groupLevel, 20, "capped");
  const fromCharacterMode = raiseTarget({ mode: "character", perActor: { A: 7 } }, { sheetLevels });
  assert.deepEqual([fromCharacterMode.mode, fromCharacterMode.groupLevel], ["group", 8]);
});

test("M3-S2 macro: one character's level-up keeps everybody else's target when leaving group mode", () => {
  const sheetLevels = { A: 5, B: 6 };
  const next = raiseTarget({ mode: "group", groupLevel: 6 }, { actorUuid: "A", sheetLevels });
  assert.equal(next.mode, "character");
  assert.equal(targetLevelFor(next, "A", 5), 7);
  assert.equal(targetLevelFor(next, "B", 6), 6, "B keeps its group target");
  assert.equal(targetLevelFor(raiseTarget(next, { actorUuid: "B", sheetLevels }), "B", 6), 7);
  assert.equal(raiseTarget({}, { actorUuid: "A", sheetLevels }).perActor.A, 6, "no target yet: sheet + 1");
});

test("M3-S2 (Jules 18.12.): a level is ready only when valid and complete; unsupported choices and unknown do not block", () => {
  const open = { id: "classFeat", type: "classFeat", supported: true, optional: false, selection: null };
  const chosen = { ...open, selection: { name: "A" } };
  const innerMissing = { ...chosen, choiceMissing: true };
  const spells = { id: "spells", type: "spells", supported: false, selection: null };
  const optional = { id: "archetypeFeat", type: "archetypeFeat", supported: true, optional: true, selection: null };
  assert.equal(levelBlocker({ state: "valid", choices: [chosen, spells, optional] }), null);
  assert.equal(levelBlocker({ state: "unknown", choices: [chosen] }), null);
  assert.equal(levelBlocker(undefined), null);
  assert.equal(levelBlocker({ state: "invalid", choices: [chosen] }).code, "level-invalid");
  assert.equal(levelBlocker({ state: "stale", choices: [chosen] }).code, "level-stale");
  assert.deepEqual([levelBlocker({ state: "valid", choices: [open] }).code, levelBlocker({ state: "valid", choices: [open] }).choices.length], ["level-incomplete", 1]);
  assert.equal(levelBlocker({ state: "valid", choices: [innerMissing] }).code, "level-incomplete");
  assert.equal(levelBlocker({ state: "incomplete", choices: [chosen] }).code, "level-incomplete", "e.g. Int bonus pick missing");
});

test("M3-S2 (Jules 18.12.): the preview reaches only up to the level below the first one that is not ready", () => {
  const levels = [{ level: 6, state: "valid", choices: [] }, { level: 7, state: "invalid", choices: [] }, { level: 8, state: "valid", choices: [] }];
  const p = syncPreview({ actualLevel: 5, targetLevel: 8, levels });
  assert.deepEqual([p.blockedAt, p.reach, p.blocker.code], [7, 6, "level-invalid"]);
  assert.equal(firstBlockedLevel(levels, 5, 6), null, "beyond the target does not count");
  assert.deepEqual(syncPreview({ actualLevel: 5, targetLevel: 6, levels }).reach, 6);
});

test("K1: the class feature choice (weapon group) is recorded and shown in the report and the log", () => {
  const decisions = {
    classFeatureChoices: {
      "C.wm": { uuid: "C.wm", name: "Fighter Weapon Mastery", choiceSelections: { 0: { flag: "weaponGroup", value: "sword", label: "Schwerter" } }, choices: { weaponGroup: "sword" } },
      "C.none": { uuid: "C.none", name: "Without choice", choiceSelections: {}, choices: {} },
    },
  };
  const entry = stepRecord({ decisions, commit: { feats: [] }, at: 1, by: "SL" });
  assert.deepEqual(entry.classFeatures, [{ uuid: "C.wm", name: "Fighter Weapon Mastery", label: "Schwerter" }]);
  const report = syncReport({ name: "A", fromLevel: 4, reached: 5, targetLevel: 5, steps: [{ level: 5, entry }] });
  assert.deepEqual(report.levels[0].classFeatures, [{ name: "Fighter Weapon Mastery", label: "Schwerter" }]);
  const out = String(reportHtml(report, { t: (key, data) => (data ? `${key}|${data.name ?? ""}|${data.choice ?? ""}` : key) }));
  assert.ok(out.includes("PF2ECM.Sync.Log.ClassFeature|Fighter Weapon Mastery|Schwerter"));
  assert.ok(!out.includes("LevelOnly"), "a level with a class feature choice is not 'only the level'");
});
