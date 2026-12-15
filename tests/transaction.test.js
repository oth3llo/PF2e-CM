import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCommit, REASON } from "../scripts/core/approval.js";
import { emptyPlan } from "../scripts/core/plan.js";
import {
  beginOperation,
  commitChanges,
  classifyOperation,
  abortChanges,
  verifyCommitted,
  canAbort,
  PENDING_TIMEOUT_MS,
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

test("POC-TXN-03 double apply: a pending marker or a recorded id blocks a second commit", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 2 });
  // Second tap while step B runs: level and records are still old, only the marker is set.
  const during = checkCommit({ ...base, requirePlan: false, pendingOperation: pending });
  assert.deepEqual(during.reasons, [REASON.OPERATION_PENDING]);
  const changes = commitChanges(pending, []);
  assert.deepEqual(changes, { level: 6, appliedOperations: ["op-1"], pendingOperation: null });
  // After step B: recorded id and level mismatch both block.
  const after = checkCommit({ ...base, requirePlan: false, actualLevel: 6, appliedOperations: ["op-1"] });
  assert.ok(after.reasons.includes(REASON.APPROVAL_LEVEL_MISMATCH));
  assert.ok(after.reasons.includes(REASON.ALREADY_APPLIED));
  assert.deepEqual(commitChanges(pending, ["op-1"]).appliedOperations, ["op-1"]);
});

test("POC-TXN-04 step A refuses an approval that does not match the level", () => {
  assert.throws(() => beginOperation({ approval, actualLevel: 6, userId: "p", now: 2 }), RangeError);
  assert.throws(() => beginOperation({ approval: null, actualLevel: 5, now: 2 }), Error);
  assert.throws(() => beginOperation({ approval, actualLevel: 5, userId: "p" }), /now/);
});

test("POC-TXN-05 recovery: running, failed and reached elsewhere are told apart", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 1000 });
  const at = (actualLevel, now, appliedOperations = []) =>
    classifyOperation({ pending, actualLevel, appliedOperations, now }).state;
  assert.equal(classifyOperation({ pending: null, actualLevel: 5 }).state, TXN_STATE.IDLE);
  assert.equal(at(5, 1000 + PENDING_TIMEOUT_MS - 1), TXN_STATE.IN_PROGRESS);
  assert.equal(at(5, 1000 + PENDING_TIMEOUT_MS), TXN_STATE.RECOVERY_REQUIRED);
  assert.equal(classifyOperation({ pending, actualLevel: 5 }).state, TXN_STATE.RECOVERY_REQUIRED);
  // Level set by someone else while the marker stood: never recorded as a module operation.
  assert.equal(at(6, 1001), TXN_STATE.REACHED_ELSEWHERE);
  assert.equal(at(6, 1001, ["op-1"]), TXN_STATE.APPLIED);
  assert.deepEqual(abortChanges(), { pendingOperation: null });
});

test("POC-TXN-06 conflict: level changed by someone else while an operation was pending", () => {
  const pending = beginOperation({ approval, actualLevel: 5, userId: "p", now: 2 });
  assert.equal(classifyOperation({ pending, actualLevel: 7, now: 3 }).state, TXN_STATE.CONFLICT);
  assert.equal(
    classifyOperation({ pending, actualLevel: 5, appliedOperations: ["op-1"], now: 3 }).state,
    TXN_STATE.CONFLICT,
  );
});

test("POC-TXN-07 verification predicate; abort only when step B cannot still run", () => {
  const base7 = { operationId: "op-1", toLevel: 6, pending: null };
  assert.equal(verifyCommitted({ ...base7, actualLevel: 6, appliedOperations: ["op-1"] }), true);
  assert.equal(verifyCommitted({ ...base7, actualLevel: 5, appliedOperations: ["op-1"] }), false);
  assert.equal(verifyCommitted({ ...base7, actualLevel: 6, appliedOperations: [] }), false);
  assert.equal(verifyCommitted({ ...base7, actualLevel: 6, appliedOperations: ["op-1"], pending: {} }), false);
  assert.equal(canAbort(TXN_STATE.IN_PROGRESS), false);
  assert.equal(canAbort(TXN_STATE.IDLE), false);
  for (const s of [TXN_STATE.APPLIED, TXN_STATE.RECOVERY_REQUIRED, TXN_STATE.REACHED_ELSEWHERE, TXN_STATE.CONFLICT]) assert.equal(canAbort(s), true);
});
