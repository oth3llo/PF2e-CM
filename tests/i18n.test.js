import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { REASON, ACTOR_STATUS } from "../scripts/core/approval.js";
import { SLOT } from "../scripts/core/plan.js";

const root = new URL("..", import.meta.url).pathname;
const langs = ["de", "en"].map((l) => [l, JSON.parse(readFileSync(join(root, "lang", `${l}.json`), "utf8"))]);

function has(obj, key) {
  return key.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj) !== undefined;
}

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : path.endsWith(".js") ? [path] : [];
  });
}

const literalKeys = new Set();
for (const file of sources(join(root, "scripts"))) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/"(PF2ECM\.[A-Za-z0-9.-]+)"/g)) literalKeys.add(m[1]);
  // Ported Leveler code (scripts/core/leveler): PF2E_LEVELER.* keys and localize('X') = PF2E_LEVELER.X
  for (const m of text.matchAll(/'(PF2E_LEVELER\.[A-Za-z0-9_.]+)'/g)) literalKeys.add(m[1]);
  if (file.includes("/core/leveler/")) {
    for (const m of text.matchAll(/localize\('([A-Z0-9_.]+)'\)/g)) literalKeys.add(`PF2E_LEVELER.${m[1]}`);
  }
}
const dynamicKeys = [
  ...Object.values(REASON).map((r) => `PF2ECM.Reason.${r}`),
  ...Object.values(ACTOR_STATUS).map((s) => `PF2ECM.Status.${s}`),
  ...Object.values(SLOT).map((s) => `PF2ECM.Slot.${s}`),
  ...["character", "development", "more"].map((s) => `PF2ECM.Tab.${s}`),
  ...["classFeat", "skillFeat", "generalFeat", "ancestryFeat", "archetypeFeat", "skillIncrease", "abilityBoosts", "spells",
    "dualClassFeat", "mythicFeat", "abpPotency", "classFeature"].map((s) => `PF2ECM.Plan.Type.${s}`),
  ...["untrained", "trained", "expert", "master", "legendary"].map((s) => `PF2ECM.Rank.${s}`),
  ...["class", "archetype", "all"].map((s) => `PF2ECM.Plan.Tab.${s}`),
  // M3 S2: sync progress and reasons of a sync step (scripts/foundry/sync.js, commit.js).
  ...["running", "done", "failed"].map((s) => `PF2ECM.Sync.State.${s}`),
  ...["skill-rank-mismatch", "level-invalid", "level-stale", "level-incomplete", "choices-missing", "choice-desktop", "level-mismatch", "not-active-gm", "rollback-failed", "class-features", "commit-disabled", "verify-failed", "skills-missing", "manual-attributes", "item-missing", "choice-prompt", "choice-stale", "class-features-left", "choices-missing"].map((r) => `PF2ECM.Reason.${r}`),
];

for (const [lang, data] of langs) {
  test(`every used key exists in ${lang}.json`, () => {
    const missing = [...literalKeys, ...dynamicKeys].filter((k) => !has(data, k));
    assert.deepEqual(missing, []);
  });
}

test("manifest references existing files", () => {
  const manifest = JSON.parse(readFileSync(join(root, "module.json"), "utf8"));
  const files = [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map((l) => l.path)];
  for (const f of files) assert.ok(statSync(join(root, f)).isFile(), f);
});
