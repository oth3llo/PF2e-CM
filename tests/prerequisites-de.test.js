import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { checkPrerequisites } from "../scripts/core/leveler/prerequisites/prerequisite-checker.js";
import { parseAllPrerequisiteNodes } from "../scripts/core/leveler/prerequisites/parsers.js";
import { setFeatNames, clearFeatNames } from "../scripts/core/leveler/prerequisites/feat-names.js";

// Texts from the German PF2e translation (lang-de-pf2e, pf2e.feats-srd), as Babele shows them.
const feat = (text) => ({ system: { prerequisites: { value: [{ value: text }] } } });
const leaf = (text) => parseAllPrerequisiteNodes(feat(text))[0];
const translated = () => setFeatNames([{ uuid: "x", name: "Routine", system: { slug: "assurance" }, flags: { babele: { originalName: "Assurance" } } }], { translated: true });
const state = (skills, proficiencies = {}) => ({ level: 2, skills, lores: {}, proficiencies, attributes: {}, feats: new Set(), classFeatures: new Set() });

afterEach(() => clearFeatNames());

test("P4 Foundry test 16.12.: German 'Geübt in mindestens einer Fertigkeit' (Routine/Assurance) is an any-skill check", () => {
  assert.deepEqual(leaf("Geübt in mindestens einer Fertigkeit"), { kind: "leaf", type: "anySkill", minRank: 1, text: "Geübt in mindestens einer Fertigkeit" });
  translated();
  assert.equal(checkPrerequisites(feat("Geübt in mindestens einer Fertigkeit"), state({ arcana: 1, society: 1 })).met, true);
  assert.equal(checkPrerequisites(feat("Geübt in mindestens einer Fertigkeit"), state({ arcana: 0 })).met, false);
});

test("P4 Foundry test 16.12.: German skill names of the translation map to skills", () => {
  assert.equal(leaf("Geübt in Überlebenskunde").skill, "survival");
  assert.equal(leaf("Geübt in Darbietungskunst").skill, "performance");
  assert.equal(leaf("Experte in Arkane Künste").skill, "arcana");
});

test("P4 Foundry test 16.12.: German proficiency names map, unknown ones are unknown with a translated catalog", () => {
  translated();
  assert.equal(checkPrerequisites(feat("Experte in Wahrnehmung"), state({}, { perception: 2 })).met, true);
  const unknown = checkPrerequisites(feat("Experte in Irgendwas Unbekanntem"), state({}, { perception: 2 }));
  assert.notEqual(unknown.met, false);
});

test("P4 English catalog keeps Leveler's behaviour: an unknown proficiency is unmet", () => {
  assert.equal(checkPrerequisites(feat("expert in Something Unknown"), state({}, {})).met, false);
});

test("P4 Jules 16.12.: dual-language names ('Routine/Assurance') still match prerequisites naming the German feat", async () => {
  const { resolveFeatSlugs } = await import("../scripts/core/leveler/prerequisites/feat-names.js");
  setFeatNames([{ uuid: "a", name: "Routine/Assurance", system: {}, flags: { babele: { originalName: "Assurance" } } }], { translated: true });
  const r = resolveFeatSlugs("routine");
  assert.equal(r.known, true);
  assert.ok(r.slugs.includes("assurance"), JSON.stringify(r));
});
