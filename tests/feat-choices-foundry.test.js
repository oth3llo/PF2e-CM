/**
 * Foundry side of the feat choices (L5a) with a stand-in for PF2e's item and rule elements.
 * It proves the call sequence and the error handling, not that PF2e behaves this way
 * (the sequence follows ItemPF2e.createDocuments in PF2e 8.7.2).
 */
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { storedChoicesStillValid, inspectFeatChoices, choiceOptions, resetFeatChoices, cachedFeatChoices, classifyFeats } from "../scripts/foundry/feat-choices.js";

const docs = new Map();
const calls = [];

class FakeItem {
  constructor(source, { parent }) {
    this._source = source;
    this.actor = parent;
    this.suppressed = false;
    calls.push({ kind: "new", source, parent });
  }
  prepareActorData() { calls.push({ kind: "prepareActorData" }); }
  getRollOptions() { return ["self:x"]; }
  prepareRuleElements(opts) {
    calls.push({ kind: "prepareRuleElements", opts });
    // Like RuleElements.fromOwnedItem: rules flagged broken are skipped, sourceIndex keeps the source position.
    return this._source.system.rules.flatMap((data, sourceIndex) => data.broken ? [] : [{
      sourceIndex,
      key: data.key,
      flag: data.flag ?? "defaultFlag",
      prompt: data.prompt ?? "PF2E.Prompt",
      predicate: data.predicate ?? [],
      selection: data.selection ?? null,
      resolveInjectedProperties: (p) => ({ test: () => !p.includes("never") }),
      inflateChoices: async () => {
        calls.push({ kind: "inflate", flag: data.flag, selection: data.selection });
        return (data.fake ?? []).map((v) => ({ value: v.value, label: v.label, img: v.img }));
      },
    }]);
  }
}

const doc = (rules) => ({ system: { rules }, toObject: () => structuredClone({ name: "F", system: { rules } }) });
const actor = { clone: (data, opts) => { calls.push({ kind: "clone", opts }); return { getRollOptions: () => ["actor:x"] }; } };

beforeEach(() => {
  docs.clear();
  calls.length = 0;
  resetFeatChoices();
  globalThis.fromUuid = async (uuid) => docs.get(uuid) ?? null;
  globalThis.CONFIG = { Item: { documentClass: FakeItem } };
  globalThis.game = { i18n: { localize: (k) => `L:${k}` } };
});
after(() => { delete globalThis.fromUuid; delete globalThis.CONFIG; delete globalThis.game; });

const opts = (...values) => values.map((value) => ({ value, label: `Label ${JSON.stringify(value)}`, img: "i.webp" }));

test("L5A-20 inspectFeatChoices classifies, looks up granted items and caches per uuid", async () => {
  docs.set("feat", doc([{ key: "ChoiceSet", flag: "a", choices: { config: "skills" } }, { key: "GrantItem", uuid: "granted" }, { key: "GrantItem", uuid: "{item|x}" }]));
  docs.set("granted", doc([{ key: "ChoiceSet", choices: ["x"] }]));
  const result = await inspectFeatChoices(actor, "feat");
  assert.equal(result.mode, "desktop");
  assert.equal(result.rules.find((r) => r.kind === "grantItem").reason, "granted-choice");
  assert.strictEqual(cachedFeatChoices("feat"), result);
  docs.delete("feat");
  assert.strictEqual(await inspectFeatChoices(actor, "feat"), result, "second call from the cache");
});

test("L5A-21 a missing feat or a failing lookup is desktop, never a throw", async () => {
  assert.equal((await inspectFeatChoices(actor, "nothing")).mode, "desktop");
  globalThis.fromUuid = async () => { throw new Error("boom"); };
  assert.equal((await inspectFeatChoices(actor, "x")).mode, "desktop");
  const options = await choiceOptions(actor, "y", {});
  assert.equal(options.desktop, true);
});

test("L5A-22 choiceOptions follows PF2e's order: clone with keepId, prepareActorData, prepareRuleElements, inflateChoices", async () => {
  docs.set("feat", doc([{ key: "ChoiceSet", flag: "assurance", prompt: "PF2E.Pick", choices: { config: "skills" }, fake: opts("athletics", 3, { id: 1 }) }]));
  const result = await choiceOptions(actor, "feat", {});
  assert.deepEqual(calls.map((c) => c.kind), ["clone", "new", "prepareActorData", "prepareRuleElements", "inflate"]);
  assert.deepEqual(calls[0].opts, { keepId: true });
  assert.deepEqual(calls[3].opts, { suppressWarnings: true });
  assert.equal(result.next.index, 0);
  assert.equal(result.next.flag, "assurance");
  assert.equal(result.next.prompt, "L:PF2E.Pick");
  assert.deepEqual(result.next.options.map((o) => o.value), ["athletics", 3, { id: 1 }], "values keep their type");
  assert.equal(typeof result.next.options[1].value, "number");
  assert.deepEqual(result.skipped, {});
});

test("L5A-23 choiceOptions presets earlier choices and asks the next rule (dependent rules)", async () => {
  docs.set("feat", doc([
    { key: "ChoiceSet", flag: "first", choices: ["x"], fake: opts("a") },
    { key: "ChoiceSet", flag: "second", choices: ["y"], fake: opts("b") },
  ]));
  const second = await choiceOptions(actor, "feat", { 0: { flag: "first", value: 5, label: "five" } });
  assert.equal(second.next.index, 1);
  assert.strictEqual(calls.find((c) => c.kind === "new").source.system.rules[0].selection, 5, "typed preset");
  assert.equal(calls.find((c) => c.kind === "new").source.flags.pf2e.rulesSelections.first, 5);
  const done = await choiceOptions(actor, "feat", { 0: { flag: "first", value: 5 }, 1: { flag: "second", value: "b" } });
  assert.deepEqual(done, { skipped: {}, next: null });
});

test("L5A-24 a rule whose predicate does not hold is skipped like PF2e does, the next one is asked", async () => {
  docs.set("feat", doc([
    { key: "ChoiceSet", flag: "gone", predicate: ["never"], choices: ["x"], fake: opts("a") },
    { key: "ChoiceSet", flag: "there", choices: ["y"], fake: opts("b") },
  ]));
  const result = await choiceOptions(actor, "feat", {});
  assert.deepEqual(result.skipped, { 0: { flag: "gone", value: null, label: "", skipped: true } });
  assert.equal(result.next.index, 1);
  docs.set("feat2", doc([{ key: "ChoiceSet", flag: "gone", predicate: ["never"], choices: ["x"], fake: opts("a") }]));
  const only = await choiceOptions(actor, "feat2", {});
  assert.equal(only.next, null);
  assert.equal(only.skipped[0].skipped, true);
});

test("L5A-25 an empty option list makes the feat desktop", async () => {
  docs.set("feat", doc([{ key: "ChoiceSet", flag: "a", choices: ["x"], fake: [] }]));
  assert.deepEqual(await choiceOptions(actor, "feat", {}), { desktop: true, reason: "empty" });
});

test("L5A-26 a desktop feat gives no options; classifyFeats fills the cache in the background", async () => {
  docs.set("own", doc([{ key: "ChoiceSet", choices: { ownedItems: true, types: ["weapon"] } }]));
  assert.equal((await choiceOptions(actor, "own", {})).desktop, true);
  docs.set("a", doc([])); docs.set("b", doc([{ key: "ChoiceSet", choices: ["x"] }]));
  assert.equal(await classifyFeats(actor, ["a", "b", "own"]), 2);
  assert.equal(cachedFeatChoices("a").mode, "none");
  assert.equal(cachedFeatChoices("b").mode, "pick");
});

test("L5A-27 choiceOptions finds the rule by sourceIndex when PF2e skipped an earlier rule", async () => {
  docs.set("feat", doc([
    { key: "Broken", broken: true },
    { key: "ChoiceSet", flag: "second", choices: ["a"], fake: opts("a") },
  ]));
  const result = await choiceOptions(actor, "feat", {});
  assert.equal(result.next.index, 1);
  assert.equal(result.next.flag, "second");
});

test("K1-V-01 storedChoicesStillValid: a stored value PF2e still offers is valid, a vanished or missing one is not", async () => {
  docs.set("cf", doc([{ key: "ChoiceSet", flag: "mastery", choices: "weaponGroups", fake: opts("sword", "axe") }]));
  const entry = (value) => ({ choiceSelections: { 0: { flag: "mastery", value, label: "x" } } });
  assert.equal(await storedChoicesStillValid(actor, "cf", entry("sword")), true);
  assert.equal(await storedChoicesStillValid(actor, "cf", entry("spear")), false);
  assert.equal(await storedChoicesStillValid(actor, "cf", { choiceSelections: {} }), false);
  assert.equal(await storedChoicesStillValid(actor, "missing", entry("sword")), false);
});
