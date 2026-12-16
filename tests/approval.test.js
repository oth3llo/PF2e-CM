import { test } from "node:test";
import assert from "node:assert/strict";
import {
  approveNextLevel,
  approveMany,
  revokeApproval,
  checkCommit,
  detectUntrackedChange,
  pruneSpentApprovals,
  REASON,
} from "../scripts/core/approval.js";
import { emptyPlan, setDecisions, setValidation } from "../scripts/core/plan.js";
import { combineChecks } from "../scripts/core/eligibility.js";

const meta = { userId: "gm", now: 1 };

function validPlan(actual, through) {
  let plan = emptyPlan(actual);
  for (let level = actual + 1; level <= through; level += 1) {
    plan = setDecisions(plan, actual, level, {});
    plan = setValidation(plan, level, "valid", plan.levels[String(level)].revision);
  }
  return plan;
}

function commitInput(overrides = {}) {
  return {
    approval: { toLevel: 6, operationId: "op1" },
    actualLevel: 5,
    plan: validPlan(5, 8),
    appliedOperations: [],
    baseRevision: 3,
    currentRevision: 3,
    playerConfirmed: true,
    isOwner: true,
    ...overrides,
  };
}

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-001: GM can only approve the next level", () => {
  const store = approveNextLevel({}, { actorUuid: "A", actualLevel: 5, operationId: "op1", ...meta });
  assert.equal(store.A.toLevel, 6);
  assert.throws(() => approveNextLevel({}, { actorUuid: "A", actualLevel: 20, operationId: "x", ...meta }));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-001: group approval handles each actor independently", () => {
  let n = 0;
  const { store, results } = approveMany(
    {},
    [
      { actorUuid: "A", actualLevel: 3 },
      { actorUuid: "B", actualLevel: 20 },
      { actorUuid: "C", actualLevel: 7 },
    ],
    { ...meta, newOperationId: () => `op${++n}` },
  );
  assert.deepEqual(results.map((r) => r.ok), [true, false, true]);
  assert.equal(store.C.toLevel, 8);
  assert.equal(store.B, undefined);
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-01: approved level 6, actor 5, confirmed: commits only level 6", () => {
  const r = checkCommit(commitInput());
  assert.deepEqual(r, { ok: true, reasons: [], toLevel: 6 });
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) PLAN-002: planning further than the approval does not widen the commit", () => {
  const r = checkCommit(commitInput({ plan: validPlan(5, 12) }));
  assert.equal(r.toLevel, 6);
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) PLAN-001 (geändert): a plan with a gap behind N+1 still commits exactly N+1; a gap at N+1 blocks", () => {
  let gap = validPlan(5, 6);
  gap = setDecisions(gap, 5, 9, {});
  gap = setValidation(gap, 9, "valid", gap.levels["9"].revision);
  assert.deepEqual(checkCommit(commitInput({ plan: gap })), { ok: true, reasons: [], toLevel: 6 });
  let onlyLater = setDecisions(emptyPlan(5), 5, 8, {});
  onlyLater = setValidation(onlyLater, 8, "valid", onlyLater.levels["8"].revision);
  const r = checkCommit(commitInput({ plan: onlyLater }));
  assert.equal(r.ok, false);
  assert.ok(r.reasons.includes(REASON.PLAN_NOT_VALID));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-02: actor changed since validation blocks the commit", () => {
  const r = checkCommit(commitInput({ currentRevision: 4 }));
  assert.equal(r.ok, false);
  assert.ok(r.reasons.includes(REASON.ACTOR_CHANGED));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-03: the same operationId cannot be applied twice", () => {
  const r = checkCommit(commitInput({ appliedOperations: ["op1"] }));
  assert.ok(r.reasons.includes(REASON.ALREADY_APPLIED));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) LVL-003: no commit without player confirmation", () => {
  assert.ok(checkCommit(commitInput({ playerConfirmed: false })).reasons.includes(REASON.NOT_CONFIRMED));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) no approval, stale approval and invalid plan are all reported", () => {
  assert.ok(checkCommit(commitInput({ approval: null })).reasons.includes(REASON.NO_APPROVAL));
  assert.ok(checkCommit(commitInput({ actualLevel: 6, plan: validPlan(6, 8) })).reasons.includes(REASON.APPROVAL_LEVEL_MISMATCH));
  assert.ok(checkCommit(commitInput({ plan: emptyPlan(5) })).reasons.includes(REASON.PLAN_NOT_VALID));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) revoke and prune remove approvals", () => {
  const store = { A: { toLevel: 6 }, B: { toLevel: 3 } };
  assert.deepEqual(revokeApproval(store, "A"), { B: { toLevel: 3 } });
  assert.deepEqual(pruneSpentApprovals(store, { A: 6, B: 2 }), { B: { toLevel: 3 } });
});

test("untracked level changes are detected, not prevented", () => {
  assert.equal(detectUntrackedChange({ actualLevel: 5, lastRecordedLevel: 5 }), null);
  assert.deepEqual(detectUntrackedChange({ actualLevel: 7, lastRecordedLevel: 5 }), { from: 5, to: 7, direction: "up" });
  assert.equal(detectUntrackedChange({ actualLevel: 7, lastRecordedLevel: undefined }), null);
});

test("RULE-01/RULE-003: unverifiable or empty checks are unknown, never valid", () => {
  assert.equal(combineChecks([]).status, "unknown");
  assert.equal(combineChecks([{ status: "valid" }, { status: "unknown" }]).status, "unknown");
  assert.equal(combineChecks([{ status: "unknown" }, { status: "invalid" }]).status, "invalid");
  assert.equal(combineChecks([{ status: "valid" }, { status: "maybe" }]).status, "unknown");
  assert.equal(combineChecks([{ status: "valid" }]).status, "valid");
});

test("GM-001: actor status classification", async () => {
  const { classifyActor, ACTOR_STATUS: S } = await import("../scripts/core/approval.js");
  const approval = { toLevel: 6, operationId: "op" };
  assert.equal(classifyActor({ actualLevel: 5, ledgerLevel: undefined }).status, S.UNRECORDED);
  assert.equal(classifyActor({ actualLevel: 5, ledgerLevel: 5 }).status, S.IN_SYNC);
  assert.equal(classifyActor({ actualLevel: 5, ledgerLevel: 5, approval }).status, S.APPROVAL_OPEN);
  assert.equal(classifyActor({ actualLevel: 6, ledgerLevel: 5, approval }).status, S.APPROVAL_APPLIED);
  assert.equal(classifyActor({ actualLevel: 6, ledgerLevel: 5 }).status, S.UNTRACKED_CHANGE);
  assert.equal(classifyActor({ actualLevel: 7, ledgerLevel: 5, approval }).status, S.UNTRACKED_CHANGE);
  // A stale approval (actor already past it) is not shown as open.
  assert.equal(classifyActor({ actualLevel: 6, ledgerLevel: 6, approval }).status, S.IN_SYNC);
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) review/LVL-02: a missing actor revision blocks instead of comparing equal", () => {
  const r = checkCommit(commitInput({ baseRevision: null, currentRevision: null }));
  assert.ok(r.reasons.includes(REASON.ACTOR_CHANGED));
});

test("(ersetzt durch ADR-003, Code ohne Produktnutzung) review/LVL-002: commit needs the owner and a plan based on the actual level", () => {
  assert.ok(checkCommit(commitInput({ isOwner: false })).reasons.includes(REASON.NOT_OWNER));
  assert.ok(checkCommit(commitInput({ plan: validPlan(4, 8), actualLevel: 5 })).reasons.includes(REASON.PLAN_OUTDATED));
});
