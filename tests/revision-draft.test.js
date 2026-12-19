import test from "node:test";
import assert from "node:assert/strict";
import { cleanDraft, draftsOf, withDraft, withoutDraft, draftFor, draftStatus, changeFromDraft, DRAFT_STATE, MAX_DRAFTS } from "../scripts/core/revision-draft.js";
import { emptyPlan, setDecisions, rebase } from "../scripts/core/plan.js";

const swap = { kind: "featSwap", level: 4, oldItemId: "A1", oldName: "Brutaler Angriff", newFeat: { uuid: "Compendium.x.Item.f", key: "classFeat", name: "Barreling Charge" } };

test("REV-40 withDraft stores one draft per feat and replaces an older one", () => {
  let plan = withDraft(emptyPlan(13), swap, 10);
  plan = withDraft(plan, { ...swap, newFeat: { uuid: "Compendium.x.Item.g", key: "classFeat", name: "Double Shot" } }, 20);
  assert.equal(draftsOf(plan).length, 1);
  assert.equal(draftFor(plan, "A1").newFeat.name, "Double Shot");
  assert.equal(draftFor(plan, "A1").at, 20);
  plan = withDraft(plan, { kind: "featRemove", level: 6, oldItemId: "B2", oldName: "x" }, 30);
  assert.deepEqual(draftsOf(plan).map((d) => d.oldItemId), ["A1", "B2"]);
  assert.equal(withoutDraft(plan, "A1").revisions.length, 1);
});

test("REV-41 cleanDraft drops everything malformed (the flag is player writable)", () => {
  assert.equal(cleanDraft(null), null);
  assert.equal(cleanDraft({ ...swap, kind: "levelDown" }), null);
  assert.equal(cleanDraft({ ...swap, level: 1 }), null);
  assert.equal(cleanDraft({ ...swap, level: 21 }), null);
  assert.equal(cleanDraft({ ...swap, oldItemId: 5 }), null);
  assert.equal(cleanDraft({ ...swap, newFeat: null }), null);
  assert.equal(cleanDraft({ ...swap, newFeat: { uuid: "x".repeat(400), name: "n" } }), null);
  assert.equal(cleanDraft({ kind: "featRemove", level: 5, oldItemId: "A", newFeat: { uuid: "ignored", name: "x" } }).newFeat, null);
  assert.throws(() => withDraft(emptyPlan(5), { ...swap, kind: "x" }));
});

test("REV-42 draftsOf tolerates junk and caps the list", () => {
  assert.deepEqual(draftsOf({}), []);
  assert.deepEqual(draftsOf({ revisions: "x" }), []);
  const many = Array.from({ length: 50 }, (_, i) => ({ ...swap, oldItemId: `I${i}`, at: i }));
  assert.equal(draftsOf({ revisions: [...many, null, 3] }).length, MAX_DRAFTS);
  assert.equal(draftsOf({ revisions: [swap, swap] }).length, 1);
});

test("REV-43 drafts survive planning changes and a rebase on a new level", () => {
  let plan = withDraft(emptyPlan(13), swap, 1);
  plan = setDecisions(plan, 13, 14, { feats: {} });
  assert.equal(draftsOf(plan).length, 1);
  assert.equal(draftsOf(rebase(plan, 14)).length, 1);
});

test("REV-44 draftStatus: gone, moved, not offered, ok", () => {
  const slots = [{ itemId: "A1", level: 4, name: "Brutaler Angriff", type: "classFeat" }];
  const d = draftFor(withDraft(emptyPlan(13), swap, 1), "A1");
  assert.equal(draftStatus(d, { slots: [], rows: [] }).state, DRAFT_STATE.GONE);
  assert.equal(draftStatus({ ...d, level: 6 }, { slots, rows: [] }).state, DRAFT_STATE.MOVED);
  assert.equal(draftStatus(d, { slots, rows: [{ uuid: d.newFeat.uuid, selectable: false }] }).state, DRAFT_STATE.NOT_OFFERED);
  assert.equal(draftStatus(d, { slots, rows: [] }).state, DRAFT_STATE.NOT_OFFERED);
  const ok = draftStatus(d, { slots, rows: [{ uuid: d.newFeat.uuid, selectable: true }] });
  assert.equal(ok.state, DRAFT_STATE.OK);
  assert.equal(draftStatus({ kind: "featRemove", level: 4, oldItemId: "A1", newFeat: null }, { slots }).state, DRAFT_STATE.OK);
});

test("REV-45 changeFromDraft takes level and ids from the sheet slot, the key from the candidate list", () => {
  const d = cleanDraft({ ...swap, level: 4 });
  const change = changeFromDraft(d, { slot: { itemId: "A1", level: 4 }, choiceKey: "classFeat" });
  assert.deepEqual(change, { kind: "featSwap", level: 4, oldItemId: "A1", newFeat: { uuid: swap.newFeat.uuid, key: "classFeat", name: "Barreling Charge", choiceSelections: {} } });
  assert.equal(changeFromDraft(cleanDraft({ kind: "featRemove", level: 4, oldItemId: "A1" }), { slot: { itemId: "A1", level: 4 } }).newFeat, null);
});

test("REV-46 changeFromDraft takes the new feat's name from the checked row, not from the draft", () => {
  const d = cleanDraft({ ...swap, newFeat: { uuid: swap.newFeat.uuid, key: "classFeat", name: "Gefälscht" } });
  const change = changeFromDraft(d, { slot: { itemId: "A1", level: 4 }, choiceKey: "classFeat", row: { uuid: swap.newFeat.uuid, name: "Barreling Charge" } });
  assert.equal(change.newFeat.name, "Barreling Charge");
});
