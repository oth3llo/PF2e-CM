import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyChoiceRules,
  presetChoiceSelections,
  choiceSetComplete,
  featChoiceLabel,
  choiceData,
  missingFeatChoices,
  applyChoiceModes,
  openPickRules,
  CHOICE_MODE,
} from "../src/choice-sets.mjs";

const assurance = { key: "ChoiceSet", flag: "assurance", choices: { config: "skills", predicate: ["skill:{item|flags.pf2e.x}"] } };

test("0.7.27-CS-L5A-01 Assurance (config path with predicate) is a pick rule", () => {
  const c = classifyChoiceRules([assurance, { key: "FlatModifier", selector: "x" }]);
  assert.equal(c.mode, CHOICE_MODE.PICK);
  assert.deepEqual(c.rules.map((r) => [r.index, r.flag, r.kind, r.mode]), [[0, "assurance", "choiceSet", "pick"]]);
});

test("0.7.27-CS-L5A-02 feat without ChoiceSet or grant has mode none", () => {
  assert.deepEqual(classifyChoiceRules([{ key: "FlatModifier" }, { key: "GrantItem", uuid: "Compendium.x" }]), { mode: "none", rules: [] });
  assert.equal(classifyChoiceRules(undefined).mode, "none");
});

test("0.7.27-CS-L5A-03 array, string path, filter, attacks and unarmedAttacks are pick; allowedDrops with a list stays pick", () => {
  const rules = [
    { key: "ChoiceSet", choices: [{ value: "a", label: "A" }] },
    { key: "ChoiceSet", choices: "system.skills" },
    { key: "ChoiceSet", choices: { filter: ["item:tag:x"], itemType: "feat" } },
    { key: "ChoiceSet", choices: { attacks: true } },
    { key: "ChoiceSet", choices: { unarmedAttacks: true } },
    { key: "ChoiceSet", choices: [{ value: "a", label: "A" }], allowedDrops: { label: "x" } },
  ];
  const c = classifyChoiceRules(rules);
  assert.equal(c.mode, "pick");
  assert.equal(c.rules.length, 6);
});

test("0.7.27-CS-L5A-04 query and drops-only are desktop with their reason", () => {
  assert.equal(classifyChoiceRules([{ key: "ChoiceSet", choices: { query: "x" } }]).rules[0].reason, "query");
  assert.equal(classifyChoiceRules([{ key: "ChoiceSet", allowedDrops: { label: "x" } }]).rules[0].reason, "drops-only");
});

test("0.7.27-CS-L5A-05 GrantItem whose item has a ChoiceSet is asked live (not desktop); other grants do not count", () => {
  const rules = [assurance, { key: "GrantItem", uuid: "Compendium.pf2e.feats.Item.abc" }, { key: "GrantItem", uuid: "Compendium.pf2e.feats.Item.plain" }];
  const c = classifyChoiceRules(rules, { grantedChoiceUuids: ["Compendium.pf2e.feats.Item.abc"] });
  assert.equal(c.mode, "pick");
  assert.deepEqual(c.rules.map((r) => [r.index, r.kind, r.mode, r.reason ?? null]), [[0, "choiceSet", "pick", null], [1, "grantItem", "live", "granted-choice"]]);
  assert.equal(classifyChoiceRules([rules[1]], { grantedChoiceUuids: ["Compendium.pf2e.feats.Item.abc"] }).mode, "live");
});

test("0.7.27-CS-L5A-06 a ChoiceSet that already carries a selection is not asked", () => {
  assert.equal(classifyChoiceRules([{ ...assurance, selection: "athletics" }]).mode, "none");
  assert.equal(classifyChoiceRules([{ ...assurance, selection: 0 }]).mode, "none", "0 is a selection");
});

test("0.7.27-CS-L5A-07 presetChoiceSelections keeps number and object values as they are, and leaves the source alone", () => {
  const source = {
    name: "X",
    system: { rules: [assurance, { key: "ChoiceSet", flag: "n", choices: [] }, { key: "ChoiceSet", flag: "o", choices: [] }] },
  };
  const before = structuredClone(source);
  const value = { id: "a", nested: [1, 2] };
  const out = presetChoiceSelections(source, { 0: { flag: "assurance", value: "athletics" }, 1: { flag: "n", value: 3 }, 2: { flag: "o", value } });
  assert.deepEqual(source, before);
  assert.equal(out.system.rules[0].selection, "athletics");
  assert.strictEqual(out.system.rules[1].selection, 3);
  assert.deepEqual(out.system.rules[2].selection, value);
  assert.notStrictEqual(out.system.rules[2].selection, value, "deep copy");
  assert.deepEqual(out.flags.pf2e.rulesSelections, { assurance: "athletics", n: 3, o: value });
});

test("0.7.27-CS-L5A-08 presetChoiceSelections does not overwrite an own selection, other rule kinds or skipped values", () => {
  const source = { system: { rules: [{ key: "ChoiceSet", flag: "a", choices: [], selection: "mine" }, { key: "FlatModifier" }, { key: "ChoiceSet", flag: "b", choices: [] }] } };
  const out = presetChoiceSelections(source, { 0: { flag: "a", value: "other" }, 1: { flag: "x", value: "y" }, 2: { flag: "b", value: null } });
  assert.equal(out.system.rules[0].selection, "mine");
  assert.equal("selection" in out.system.rules[1], false);
  assert.equal("selection" in out.system.rules[2], false);
  assert.equal(out.flags?.pf2e?.rulesSelections?.a, undefined);
});

test("0.7.27-CS-L5A-09 choiceSetComplete needs a value for every pick rule; a skipped rule counts", () => {
  const classification = classifyChoiceRules([assurance, { key: "ChoiceSet", flag: "b", choices: ["x"] }]);
  assert.equal(choiceSetComplete({}, classification), false);
  assert.equal(choiceSetComplete({ choiceSelections: { 0: { flag: "assurance", value: "athletics", label: "Athletik" } } }, classification), false);
  const done = { choiceSelections: { 0: { value: "athletics", label: "A" }, 1: { value: null, skipped: true } } };
  assert.equal(choiceSetComplete(done, classification), true);
  assert.equal(choiceSetComplete({}, { mode: "none", rules: [] }), true);
  assert.deepEqual(openPickRules(classification, { 0: {} }).map((r) => r.index), [1]);
});

test("0.7.27-CS-L5A-11 choiceData keeps typed values", () => {
  const { choices } = choiceData({ 0: { flag: "a", value: 0, label: "Null" }, 1: { flag: "b", value: { k: 1 }, label: "O" } });
  assert.strictEqual(choices.a, 0);
  assert.deepEqual(choices.b, { k: 1 });
});

test("0.7.27-CS-L5A-12 missingFeatChoices reports only classified feats without choices", () => {
  const classes = { known: classifyChoiceRules([assurance]), plain: classifyChoiceRules([]) };
  const level = { skillFeats: [{ uuid: "known", name: "A" }, { uuid: "plain", name: "B" }, { uuid: "unknown", name: "C" }], classFeats: [] };
  const missing = missingFeatChoices(level, ["skillFeats", "classFeats"], (u) => classes[u] ?? null);
  assert.deepEqual(missing, [{ name: "A", uuid: "known" }]);
});

test("0.7.27-CS-L5A-13 applyChoiceModes blocks desktop rows once, idempotent, and leaves unknown ones", () => {
  const rows = [{ uuid: "a", selectable: true, blocked: [], review: true }, { uuid: "b", selectable: true, blocked: [] }];
  const modeOf = (u) => (u === "a" ? "desktop" : null);
  assert.equal(applyChoiceModes(rows, modeOf), 1);
  assert.equal(applyChoiceModes(rows, modeOf), 0);
  assert.equal(rows[0].selectable, false);
  assert.deepEqual(rows[0].blocked, [{ choiceDesktop: true }]);
  assert.equal(rows[1].selectable, true);
});

test("0.7.27-CS-L5A-15 choiceSetComplete treats a desktop feat as complete (cannot be fixed on the phone)", () => {
  const c = classifyChoiceRules([
    { key: "ChoiceSet", flag: "a", choices: ["x"] },
    { key: "ChoiceSet", flag: "b", choices: { query: "x" } },
  ]);
  assert.equal(c.mode, "desktop");
  assert.equal(choiceSetComplete({ choiceSelections: {} }, c), true);
});

test("AUD-B07 ownedItems is a pick (Exemplar ikons): PF2e lists the owned items, the phone asks", () => {
  const c = classifyChoiceRules([{ key: "ChoiceSet", flag: "existingIkon", predicate: ["x-origin:existing"], choices: { ownedItems: true, types: ["weapon"] } }]);
  assert.equal(c.mode, "pick");
  assert.equal(c.rules[0].reason, undefined);
});
