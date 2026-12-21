/**
 * Minimal Jest compatibility for the tests ported from PF2e Leveler, so they
 * run unchanged on node:test (CLAUDE.md requires node:test). Covers only the
 * matchers those tests use. Also installs the Foundry stubs from Leveler's
 * tests/setup.js and points the ported core at them via setRuntimeRoot.
 */
import { describe, test as nodeTest, beforeEach, afterEach, before, after } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import { setRuntimeRoot, setModuleSettings, setModuleSettingsStore } from "../../scripts/core/leveler/context.js";

// ------------------------------------------------------------- test / each
function format(name, args) {
  let i = 0;
  let out = name.replace(/%[sdipoj#%]/g, (m) => (m === "%%" ? "%" : m === "%#" ? String(i) : String(args[i++])));
  if (args.length === 1 && args[0] && typeof args[0] === "object") {
    out = out.replace(/\$([A-Za-z_][\w.]*)/g, (_, path) => String(path.split(".").reduce((o, k) => o?.[k], args[0])));
  }
  return out;
}
function each(base) {
  return (table) => (name, fn) =>
    table.forEach((row, index) => {
      const args = Array.isArray(row) ? row : [row];
      base(format(name, args).replace("%#", String(index)), () => fn(...args));
    });
}
export const test = Object.assign((name, fn) => nodeTest(name, fn), { each: each(nodeTest) });
export const it = test;
export { describe, beforeEach, afterEach };
export const beforeAll = before;
export const afterAll = after;

// ------------------------------------------------------------- jest.fn
export const jest = {
  fn(impl = () => undefined) {
    const mock = (...args) => {
      mock.mock.calls.push(args);
      return impl(...args);
    };
    mock.mock = { calls: [] };
    mock.mockClear = () => {
      mock.mock.calls = [];
      return mock;
    };
    mock.mockImplementation = (fn) => {
      impl = fn;
      return mock;
    };
    mock.mockReturnValue = (v) => mock.mockImplementation(() => v);
    mock.mockReset = () => {
      mock.mock.calls = [];
      impl = () => undefined;
      return mock;
    };
    mock.mockResolvedValue = (v) => mock.mockImplementation(() => Promise.resolve(v));
    return mock;
  },
  // Works on plain objects only. ES module namespaces are frozen under node:test,
  // so Leveler tests that spy on a module export were not ported.
  spyOn(object, key) {
    const original = object[key];
    const spy = jest.fn((...args) => original.apply(object, args));
    object[key] = spy;
    spies.push(() => {
      object[key] = original;
    });
    return spy;
  },
  restoreAllMocks() {
    while (spies.length) spies.pop()();
  },
};
const spies = [];

// ------------------------------------------------------------- matching
const ASYM = Symbol("asymmetric");
function asymmetric(desc, check) {
  return { [ASYM]: true, check, [inspect.custom]: () => desc };
}
function equals(actual, expected) {
  if (expected && expected[ASYM]) return expected.check(actual);
  if (Object.is(actual, expected)) return true;
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((e, i) => equals(actual[i], e));
  }
  if (expected && typeof expected === "object") {
    if (!actual || typeof actual !== "object" || Array.isArray(actual)) return false;
    // Like Jest: different types never compare equal (Date vs Date by value, Set/Map by entries).
    if (Object.getPrototypeOf(actual) !== Object.getPrototypeOf(expected)) return false;
    if (expected instanceof Date) return actual.getTime() === expected.getTime();
    if (expected instanceof Set || expected instanceof Map) {
      return actual.size === expected.size && [...expected].every((e) => [...actual].some((a) => equals(a, e)));
    }
    // Like Jest's toEqual: properties that are undefined are ignored.
    const keys = new Set([...Object.keys(actual), ...Object.keys(expected)]);
    for (const k of keys) {
      if (actual[k] === undefined && expected[k] === undefined) continue;
      if (!equals(actual[k], expected[k])) return false;
    }
    return true;
  }
  return false;
}

function matchesObject(actual, expected) {
  if (expected && expected[ASYM]) return expected.check(actual);
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((e, i) => matchesObject(actual[i], e));
  }
  if (expected && typeof expected === "object" && !(expected instanceof Date)) {
    return Boolean(actual) && typeof actual === "object" && Object.entries(expected).every(([k, v]) => k in actual && matchesObject(actual[k], v));
  }
  return equals(actual, expected);
}

export function expect(actual) {
  const make = (negate) => {
    const ok = (pass, message) => assert.ok(negate ? !pass : pass, (negate ? "not " : "") + message);
    const show = (v) => inspect(v, { depth: 6 });
    return {
      toBe: (e) => ok(Object.is(actual, e), `expected ${show(actual)} to be ${show(e)}`),
      toEqual: (e) => ok(equals(actual, e), `expected ${show(actual)} to equal ${show(e)}`),
      toStrictEqual: () => {
        throw new TypeError("toStrictEqual is not supported by this harness");
      },
      toHaveLength: (n) => ok(actual?.length === n, `expected length ${n}, got ${actual?.length}`),
      toContain: (e) =>
        ok(
          typeof actual === "string" ? actual.includes(e) : [...(actual ?? [])].some((a) => Object.is(a, e)),
          `expected ${show(actual)} to contain ${show(e)}`,
        ),
      toContainEqual: (e) => ok([...(actual ?? [])].some((a) => equals(a, e)), `expected ${show(actual)} to contain ${show(e)}`),
      toBeNull: () => ok(actual === null, `expected ${show(actual)} to be null`),
      toBeUndefined: () => ok(actual === undefined, `expected ${show(actual)} to be undefined`),
      toBeDefined: () => ok(actual !== undefined, "expected value to be defined"),
      toBeTruthy: () => ok(Boolean(actual), `expected ${show(actual)} to be truthy`),
      toBeFalsy: () => ok(!actual, `expected ${show(actual)} to be falsy`),
      toThrow: (e) => {
        let threw = false;
        let error;
        try {
          actual();
        } catch (err) {
          threw = true;
          error = err;
        }
        const matches = !e || (typeof e === "string" ? String(error?.message).includes(e) : e instanceof RegExp ? e.test(error?.message) : error instanceof e);
        ok(threw && matches, "expected function to throw");
      },
      toHaveBeenCalled: () => ok(actual?.mock?.calls.length > 0, "expected mock to be called"),
      toBeLessThan: (n) => ok(actual < n, `expected ${show(actual)} < ${n}`),
      toBeGreaterThan: (n) => ok(actual > n, `expected ${show(actual)} > ${n}`),
      toMatchObject: (e) => ok(matchesObject(actual, e), `expected ${show(actual)} to match ${show(e)}`),
      toHaveBeenCalledWith: (...args) =>
        ok(actual?.mock?.calls.some((c) => equals(c, args)), `expected a call with ${show(args)}, got ${show(actual?.mock?.calls)}`),
      toHaveBeenCalledTimes: (n) => ok(actual?.mock?.calls.length === n, `expected ${n} calls`),
    };
  };
  const matchers = make(false);
  matchers.not = make(true);
  return matchers;
}
expect.arrayContaining = (items) =>
  asymmetric(`ArrayContaining ${inspect(items)}`, (a) => Array.isArray(a) && items.every((i) => a.some((x) => equals(x, i))));
expect.stringContaining = (text) =>
  asymmetric(`StringContaining ${inspect(text)}`, (a) => typeof a === "string" && a.includes(text));
expect.objectContaining = (obj) =>
  asymmetric(`ObjectContaining ${inspect(obj)}`, (a) => a && typeof a === "object" && Object.entries(obj).every(([k, v]) => k in a && equals(a[k], v)));
expect.any = (ctor) =>
  asymmetric(`Any<${ctor.name}>`, (a) => (ctor === String ? typeof a === "string" : ctor === Number ? typeof a === "number" : a instanceof ctor));

// ------------------------------------------------------------- Foundry stubs (Leveler tests/setup.js)
const defaults = {
  "pf2e-leveler": { enableDualClassSupport: true },
  pf2e: { freeArchetypeVariant: false, gradualBoostsVariant: false, automaticBonusVariant: "noABP", mythic: "disabled" },
};
globalThis._testSettings = {};
// Reset per test like Leveler's setup. Note: this global game also hides a direct
// game access in scripts/core/leveler; tests/leveler/no-globals.test.js guards that.
beforeEach(() => {
  globalThis._testSettings = {};
});
globalThis.game = {
  modules: { get: () => ({ api: {}, version: "1.0.0" }) },
  settings: {
    get: jest.fn((moduleId, settingId) => globalThis._testSettings?.[moduleId]?.[settingId] ?? defaults[moduleId]?.[settingId] ?? false),
    set: jest.fn((moduleId, settingId, value) => {
      (globalThis._testSettings[moduleId] ??= {})[settingId] = value;
    }),
  },
  user: { isGM: true, id: "test-user-id", character: null },
  system: { id: "pf2e", version: "7.0.0" },
  i18n: {
    has: jest.fn(() => false),
    localize: jest.fn((key) => key),
    format: jest.fn((key, data) => Object.entries(data ?? {}).reduce((r, [k, v]) => r.replace(`{${k}}`, v), key)),
  },
  packs: { get: () => undefined },
  pf2e: { settings: { variants: { fa: false } } },
};
// Leveler's tests set its settings under the "pf2e-leveler" namespace; read them from there.
setModuleSettingsStore({
  get: (key) => globalThis._testSettings?.["pf2e-leveler"]?.[key],
  set: (key, value) => globalThis.game.settings.set("pf2e-leveler", key, value),
});
globalThis.fromUuidSync = jest.fn((uuid) => ({ uuid, name: "Mock Item", slug: "mock-item" }));
// Leveler tests/setup.js createMockActor; functions are shared, data is copied.
function cloneData(value) {
  if (Array.isArray(value)) return value.map(cloneData);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cloneData(v)]));
  }
  return value;
}
globalThis.createMockActor = (overrides = {}) => {
  const defaults = {
    id: "mock-actor-id",
    name: "Test Character",
    type: "character",
    system: {
      details: { level: { value: 1 }, xp: { value: 0, max: 1000 } },
      build: {
        attributes: {
          boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] },
          allowedBoosts: { 5: 4, 10: 4, 15: 4, 20: 4 },
          flaws: { ancestry: [] },
        },
      },
      abilities: { str: { mod: 0 }, dex: { mod: 0 }, con: { mod: 0 }, int: { mod: 0 }, wis: { mod: 0 }, cha: { mod: 0 } },
      skills: Object.fromEntries(
        ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine", "nature",
          "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"].map((s) => [s, { rank: 0, value: 0 }]),
      ),
    },
    class: {
      name: "Alchemist",
      slug: "alchemist",
      system: {
        classFeatLevels: { value: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20] },
        skillFeatLevels: { value: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20] },
        generalFeatLevels: { value: [3, 7, 11, 15, 19] },
        skillIncreaseLevels: { value: [3, 5, 7, 9, 11, 13, 15, 17, 19] },
        items: {},
        spellcasting: 0,
      },
    },
    ancestry: { name: "Human", slug: "human" },
    heritage: { name: "Versatile Heritage", slug: "versatile-heritage" },
    items: { filter: jest.fn(() => []), find: jest.fn(), map: jest.fn(() => []) },
    skills: {},
    getFlag: jest.fn(),
    setFlag: jest.fn(() => Promise.resolve()),
    unsetFlag: jest.fn(() => Promise.resolve()),
    update: jest.fn(() => Promise.resolve()),
    createEmbeddedDocuments: jest.fn(() => Promise.resolve([])),
    deleteEmbeddedDocuments: jest.fn(() => Promise.resolve([])),
    updateEmbeddedDocuments: jest.fn(() => Promise.resolve([])),
  };
  return cloneData({ ...defaults, ...overrides });
};
// jsdom provided localStorage under Jest.
if (!globalThis.localStorage) {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
}
setRuntimeRoot(globalThis);
setModuleSettings({ enableDualClassSupport: true });
