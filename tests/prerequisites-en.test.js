import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPrerequisites } from "../scripts/core/leveler/prerequisites/prerequisite-checker.js";
import {
  setEnglishPrerequisites, clearEnglishPrerequisites, englishPrerequisitesFor, withEnglishPrerequisites,
} from "../scripts/core/leveler/prerequisites/english-prerequisites.js";
import { loadEnglishPrerequisites } from "../scripts/foundry/prerequisites-en.js";
import { setFeatNames, clearFeatNames } from "../scripts/core/leveler/prerequisites/feat-names.js";
import { featMatchesSkills, filterFeatsByCategory } from "../scripts/core/leveler/feats/feat-filter.js";
import { setCachedFeatsForTests } from "../scripts/core/leveler/feats/feat-cache.js";
import { checkArchetypeFeatGate } from "../scripts/core/leveler/feats/archetype-feat-gates.js";

const dataFile = new URL("../data/prerequisites-en.json", import.meta.url);
const table = () => JSON.parse(readFileSync(dataFile, "utf8"));
const ASSURANCE = "W6Gl9ePmItfDHji0";
const uuidOf = (id) => `Compendium.pf2e.feats-srd.Item.${id}`;
// Babele marks translated documents; only those are checked against the table.
const BABELE = { babele: { translated: true } };
const feat = (id, text, extra = {}) => ({ uuid: uuidOf(id), name: "x", flags: BABELE, system: { prerequisites: { value: [{ value: text }] } }, ...extra });
const state = (skills) => ({ level: 2, skills, lores: {}, proficiencies: {}, attributes: {}, feats: new Set(), classFeatures: new Set() });

afterEach(() => { clearEnglishPrerequisites(); clearFeatNames(); setCachedFeatsForTests(null); });

test("P4-EN-01 table: file exists with Assurance, PF2e 8.7.2 and more than 3000 feats", () => {
  const t = table();
  assert.equal(t.pf2eVersion, "8.7.2");
  assert.deepEqual(t.packs["pf2e.feats-srd"][ASSURANCE], ["trained in at least one skill"]);
  assert.ok(Object.keys(t.packs["pf2e.feats-srd"]).length > 3000);
  assert.equal(setEnglishPrerequisites(t) > 3000, true);
  assert.deepEqual(englishPrerequisitesFor(uuidOf(ASSURANCE)), ["trained in at least one skill"]);
  assert.deepEqual(englishPrerequisitesFor(`Compendium.pf2e.feats-srd.${ASSURANCE}`), ["trained in at least one skill"]);
  assert.equal(englishPrerequisitesFor(uuidOf("nope")), null);
  assert.equal(englishPrerequisitesFor("Actor.abc"), null);
});

test("P4-EN-02 German Assurance is checked in English and shown in German", () => {
  const german = feat(ASSURANCE, "Geübt in mindestens einer Fertigkeit");
  setEnglishPrerequisites(table());
  const met = checkPrerequisites(german, state({ arcana: 1 }));
  assert.equal(met.met, true);
  assert.deepEqual(met.results.map((r) => r.text), ["Geübt in mindestens einer Fertigkeit"]);
  assert.equal(met.tree.text, "Geübt in mindestens einer Fertigkeit");
  const unmet = checkPrerequisites(german, state({ arcana: 0 }));
  assert.equal(unmet.met, false);
  assert.deepEqual(unmet.results.map((r) => r.text), ["Geübt in mindestens einer Fertigkeit"]);
});

test("P4-EN-03 German text the parser cannot read is checked from the English entry", () => {
  const odd = feat("abc", "Zzzz erfundener Text");
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { abc: ["trained in Athletics"] } } });
  assert.equal(checkPrerequisites(odd, state({ athletics: 1 })).met, true);
  assert.equal(checkPrerequisites(odd, state({ athletics: 0 })).met, false);
  assert.equal(checkPrerequisites(odd, state({ athletics: 0 })).results[0].text, "Zzzz erfundener Text");
  // other source fields identify the feat too
  // an item on an actor finds its compendium entry through its source fields
  const viaSource = { name: "x", parent: {}, flags: BABELE, _stats: { compendiumSource: uuidOf("abc") }, system: { prerequisites: { value: [{ value: "Zzzz" }] } } };
  assert.equal(checkPrerequisites(viaSource, state({ athletics: 0 })).met, false);
});

test("P4-EN-04 without a table entry the behaviour is unchanged", () => {
  const odd = feat("abc", "trained in Athletics");
  assert.equal(checkPrerequisites(odd, state({ athletics: 0 })).met, false);
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { other: ["trained in Stealth"] } } });
  assert.equal(checkPrerequisites(odd, state({ athletics: 1 })).met, true);
  assert.equal(withEnglishPrerequisites(odd), odd);
  const r = checkPrerequisites(odd, state({ athletics: 0 }));
  assert.equal(r.results[0].text, "trained in Athletics");
});

test("P4-EN-05 several entries: texts map back by index, a different count keeps English", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { two: ["trained in Athletics", "expert in Stealth"] } } });
  const two = { uuid: uuidOf("two"), flags: BABELE, system: { prerequisites: { value: [{ value: "Geübt in Zzz" }, { value: "Experte in Yyy" }] } } };
  const r = checkPrerequisites(two, state({ athletics: 1, stealth: 1 }));
  assert.equal(r.met, false);
  assert.deepEqual(r.results.map((x) => x.text), ["Geübt in Zzz", "Experte in Yyy"]);
  const one = { uuid: uuidOf("two"), flags: BABELE, system: { prerequisites: { value: [{ value: "Geübt in Zzz; Experte in Yyy" }] } } };
  const r2 = checkPrerequisites(one, state({ athletics: 1, stealth: 1 }));
  assert.equal(r2.met, false);
  assert.ok(r2.results.every((x) => /^(trained|expert) in/.test(x.text)));
});

test("P4-EN-06 withEnglishPrerequisites (used by unverifiedFeats and the plan validator) swaps in the English texts, keeps the original untouched", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { abc: ["trained in Athletics"] } } });
  const plain = { uuid: uuidOf("abc"), flags: BABELE, system: { prerequisites: { value: [] } } };
  assert.equal(withEnglishPrerequisites(plain).system.prerequisites.value.length, 1);
  assert.equal(plain.system.prerequisites.value.length, 0);
});

test("P4-EN-07 loader: registers the table, warns on a PF2e version mismatch, never throws", async () => {
  const logs = [];
  const warns = [];
  const body = { pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { abc: ["trained in Athletics"] } } };
  const urls = [];
  const deps = (over = {}) => ({
    fetchFn: async (url) => { urls.push(url); return { ok: true, json: async () => body }; },
    route: (p) => `/${p}`, systemVersion: "8.7.2", version: "0.2.3",
    log: (m) => logs.push(m), warn: (m) => warns.push(m), ...over,
  });
  assert.equal(await loadEnglishPrerequisites(deps()), 1);
  assert.equal(urls[0], "/modules/pf2e-cm/data/prerequisites-en.json?v=0.2.3");
  assert.deepEqual(logs, ["pf2e-cm | english prerequisites: 1 feats (PF2e 8.7.2)"]);
  assert.equal(warns.length, 0);
  assert.deepEqual(englishPrerequisitesFor(uuidOf("abc")), ["trained in Athletics"]);
  await loadEnglishPrerequisites(deps({ systemVersion: "8.8.0" }));
  assert.equal(warns.length, 1);
  clearEnglishPrerequisites();
  assert.equal(await loadEnglishPrerequisites(deps({ fetchFn: async () => ({ ok: false, status: 404 }) })), 0);
  assert.equal(await loadEnglishPrerequisites(deps({ fetchFn: async () => { throw new Error("offline"); } })), 0);
  assert.equal(englishPrerequisitesFor(uuidOf("abc")), null);
});

test("P4-EN-08 release build: data/prerequisites-en.json is part of the zip", () => {
  const listing = execFileSync("python3", ["-I", "-B", "-c", `
import sys
sys.path.insert(0, sys.argv[1])
import build_release
print("data" in build_release.PACKAGE_DIRS)
`, new URL("../tools/", import.meta.url).pathname], { encoding: "utf8" }).trim();
  assert.equal(listing, "True");
  assert.match(readFileSync(new URL("../tools/Publish-PF2eCM.ps1", import.meta.url), "utf8"), /\$managedFolders = @\([^)]*'data'/);
});

test("P4-EN-09 extraction script: fake repo gives a sorted compact table of feats with prerequisites", () => {
  const dir = mkdtempSync(join(tmpdir(), "pf2e-fake-"));
  const out = mkdtempSync(join(tmpdir(), "pf2e-out-"));
  try {
    mkdirSync(join(dir, "packs/pf2e/feats/class"), { recursive: true });
    writeFileSync(join(dir, "system.pf2e.json"), JSON.stringify({ version: "9.9.9" }));
    const f = (name, doc) => writeFileSync(join(dir, "packs/pf2e/feats/class", name), JSON.stringify(doc));
    f("b.json", { _id: "bbb", type: "feat", system: { prerequisites: { value: [{ value: "trained in Arcana" }, { value: "  " }] } } });
    f("a.json", { _id: "aaa", type: "feat", system: { prerequisites: { value: [{ value: "expert in Stealth" }] } } });
    f("c.json", { _id: "ccc", type: "feat", system: { prerequisites: { value: [] } } });
    f("d.json", { _id: "ddd", type: "action", system: { prerequisites: { value: [{ value: "no" }] } } });
    writeFileSync(join(dir, "packs/pf2e/feats/_folders.json"), "[]");
    const target = join(out, "t.json");
    execFileSync("python3", ["-I", "-B", new URL("../tools/extract_prerequisites.py", import.meta.url).pathname, dir, target], { encoding: "utf8" });
    assert.equal(readFileSync(target, "utf8"), '{"packs":{"pf2e.feats-srd":{"aaa":["expert in Stealth"],"bbb":["trained in Arcana"]}},"pf2eVersion":"9.9.9"}\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("P4-EN-10 only translated feats use the table: English worlds keep the system's own (current) texts", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { abc: ["trained in Athletics"] } } });
  const english = { uuid: uuidOf("abc"), name: "x", system: { prerequisites: { value: [{ value: "expert in Athletics" }] } } };
  assert.equal(withEnglishPrerequisites(english), english);
  assert.equal(checkPrerequisites(english, state({ athletics: 1 })).met, false);
  // a translated catalog (feat-name registry active) switches it on for feats without Babele flags too
  setFeatNames([{ name: "Routine", flags: { babele: { originalName: "Assurance" } } }]);
  assert.notEqual(withEnglishPrerequisites(english), english);
  assert.equal(checkPrerequisites(english, state({ athletics: 1 })).met, true);
});

test("P4-EN-11 world or homebrew copies are checked as written, items on an actor use their source", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { abc: ["trained in Athletics"] } } });
  const copy = { uuid: "Item.world1", name: "x", flags: { ...BABELE, core: { sourceId: uuidOf("abc") } }, _stats: { compendiumSource: uuidOf("abc") },
    sourceId: uuidOf("abc"), system: { prerequisites: { value: [{ value: "expert in Stealth" }] } } };
  assert.equal(withEnglishPrerequisites(copy), copy);
  assert.equal(checkPrerequisites(copy, state({ athletics: 1, stealth: 1 })).met, false);
  const owned = { ...copy, uuid: "Actor.a.Item.i", actor: {} };
  assert.equal(checkPrerequisites(owned, state({ athletics: 1, stealth: 1 })).met, true);
});

test("P4-EN-12 skill-feat chains: an English prerequisite names the feat by its Babele original name", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { cat: ["trained in Acrobatics"], roll: ["Cat Fall"] } } });
  const skillFeat = (id, name, original, text) => ({
    uuid: uuidOf(id), name, flags: { babele: { translated: true, originalName: original } },
    system: { traits: { value: ["general", "skill"] }, level: { value: 2 }, prerequisites: { value: [{ value: text }] } },
  });
  const catFall = skillFeat("cat", "Katzensturz", "Cat Fall", "Geübt in Akrobatik");
  const rolling = skillFeat("roll", "Abrollen", "Rolling Landing", "Katzensturz");
  setCachedFeatsForTests([catFall, rolling]);
  assert.equal(featMatchesSkills(rolling, ["acrobatics"]), true);
  assert.equal(featMatchesSkills(rolling, ["athletics"]), false);
  // dual-language names ("Katzensturz/Cat Fall") count with each half
  const dual = { ...catFall, name: "Katzensturz/Cat Fall", flags: BABELE };
  setCachedFeatsForTests([dual, rolling]);
  assert.equal(featMatchesSkills(rolling, ["acrobatics"]), true);
});

test("P4-EN-13 archetype texts: a dedication named only in the English text counts (skill category, journal gate)", () => {
  setEnglishPrerequisites({ pf2eVersion: "8.7.2", packs: { "pf2e.feats-srd": { arch: ["Acrobat Dedication"] } } });
  const archetypeSkill = {
    uuid: uuidOf("arch"), name: "Zirkusnummer", flags: BABELE,
    system: { traits: { value: ["archetype", "skill"] }, level: { value: 4 }, prerequisites: { value: [{ value: "Akrobat-Widmung" }] } },
  };
  assert.equal(filterFeatsByCategory([archetypeSkill], "skill", "", 4).length, 1);
  const gates = new Map([[uuidOf("arch"), [{ dedications: [{ slug: "other-dedication", name: "Other" }], artifacts: [] }]]]);
  assert.equal(checkArchetypeFeatGate(archetypeSkill, gates), null);
  clearEnglishPrerequisites();
  assert.equal(filterFeatsByCategory([archetypeSkill], "skill", "", 4).length, 0);
  assert.notEqual(checkArchetypeFeatGate(archetypeSkill, gates), null);
});
