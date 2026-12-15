import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCommit, REASON } from "../scripts/core/approval.js";
import { emptyPlan } from "../scripts/core/plan.js";
import {
  beginOperation,
  commitChanges,
  classifyOperation,
  completeRecord,
  TXN_STATE,
} from "../scripts/core/transaction.js";

const approval = { toLevel: 6, operationId: "op-1", approvedBy: "gm", approvedAt: 1 };
const base = {
  approval,
  actualLevel: 5,
  plan: emptyPlan(5),
  appliedOperations: [],
  baseRevision: 10,
  currentRevision: 10,
  playerConfirmed: true,
  isOwner: true,
};

test("POC-TXN-01 level-only commit passes without a plan, plan mode still blocks", () => {
  assert.deepEqual(checkCommit({ ...base, requirePlan: false }), { ok: true, reasons: [], toLevel: 6 });
  assert.ok(checkCommit(base).reasons.includes(REASON.PLAN_NOT_VALID));
});

test("POC-TXN-02 level-only commit keeps every other gate", () => {
  const r = checkCommit({
    ...base,
    requirePlan: false,
    approval: null,
    currentRevision: 11,
    playerConfirmed: false,
    isOwner: false,
  });
  assert.equal(r.ok, false);
  for (const reason of [REASON.NO_APPROVAL, REASON.ACTOR_CHANGED, REASON.NOT_CONFIRMED, REASON.NOT_OWNER]) {
    assert.ok(r.reasons.includes(reason), reason);
  }
});

test("POC-TXN-03 double apply: recorded operation id blocks a second commit", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 2 });
  const changes = commitChanges(pending, []);
  assert.deepEqual(changes, { level: 6, appliedOperations: ["op-1"], pendingOperation: null });
  // Second tap before the actor re-renders: same approval, level not yet updated locally.
  const again = checkCommit({ ...base, requirePlan: false, appliedOperations: changes.appliedOperations });
  assert.ok(again.reasons.includes(REASON.ALREADY_APPLIED));
  // After the update the approval no longer matches the level either.
  const after = checkCommit({ ...base, requirePlan: false, actualLevel: 6, appliedOperations: ["op-1"] });
  assert.ok(after.reasons.includes(REASON.APPROVAL_LEVEL_MISMATCH));
  assert.deepEqual(commitChanges(pending, ["op-1"]).appliedOperations, ["op-1"]);
});

test("POC-TXN-04 step A refuses an approval that does not match the level", () => {
  assert.throws(() => beginOperation({ approval, actualLevel: 6, userId: "p", now: 2 }), RangeError);
  assert.throws(() => beginOperation({ approval: null, actualLevel: 5 }), Error);
});

test("POC-TXN-05 recovery: states after a crash between the steps", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 2 });
  assert.equal(classifyOperation({ pending: null, actualLevel: 5 }).state, TXN_STATE.IDLE);
  assert.equal(classifyOperation({ pending, actualLevel: 5 }).state, TXN_STATE.RECOVERY_REQUIRED);
  assert.equal(classifyOperation({ pending, actualLevel: 6 }).state, TXN_STATE.APPLIED_UNRECORDED);
  assert.equal(classifyOperation({ pending, actualLevel: 6, appliedOperations: ["op-1"] }).state, TXN_STATE.APPLIED);
  assert.deepEqual(completeRecord(pending, []), { appliedOperations: ["op-1"], pendingOperation: null });
});

test("POC-TXN-06 conflict: level changed by someone else while an operation was pending", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 2 });
  assert.equal(classifyOperation({ pending, actualLevel: 7 }).state, TXN_STATE.CONFLICT);
  assert.equal(classifyOperation({ pending, actualLevel: 5, appliedOperations: ["op-1"] }).state, TXN_STATE.CONFLICT);
});
