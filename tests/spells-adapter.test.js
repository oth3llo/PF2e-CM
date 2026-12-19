import { test } from "node:test";
import assert from "node:assert/strict";
import { classTraditions, knownSpellUuids } from "../scripts/foundry/spells.js";

const actor = (items) => ({ items: Object.assign([...items], {}) });

test("SPL-11: traditions come from the actor's spellcasting entries, else from a fixed class tradition", () => {
  const withEntry = actor([{ type: "spellcastingEntry", system: { tradition: { value: "primal" } } }]);
  assert.deepEqual(classTraditions(withEntry, { spellcasting: { tradition: "bloodline" } }), ["primal"]);
  assert.deepEqual(classTraditions(actor([]), { spellcasting: { tradition: "occult" } }), ["occult"]);
  assert.deepEqual(classTraditions(actor([]), { spellcasting: { tradition: "bloodline" } }), []);
});

test("SPL-12: known spells are the compendium sources of the actor's spell items", () => {
  const known = knownSpellUuids(actor([
    { type: "spell", sourceId: "Compendium.pf2e.spells-srd.Item.a" },
    { type: "spell", _stats: { compendiumSource: "Compendium.pf2e.spells-srd.Item.b" } },
    { type: "feat", sourceId: "Compendium.pf2e.feats-srd.Item.c" },
  ]));
  assert.deepEqual([...known].sort(), ["Compendium.pf2e.spells-srd.Item.a", "Compendium.pf2e.spells-srd.Item.b"]);
});
