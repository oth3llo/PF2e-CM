/**
 * Commit adapter (scripts/foundry/commit.js) against stub actors. Proves call
 * order and refusals; real Foundry/PF2e behaviour is SMOKETEST T0 to T7.
 */
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

const settings = new Map();
let actor;
let calls;
let failUpdate;
let clock;

function makeActor() {
  return {
    id: "a1",
    uuid: "Actor.a1",
    type: "character",
    level: 5,
    isOwner: true,
    flags: { "pf2e-cm": {} },
    _stats: { modifiedTime: 100 },
    getFlag(scope, key) {
      return this.flags[scope]?.[key];
    },
    async setFlag(scope, key, value) {
      calls.push(["setFlag", key]);
      this.flags[scope][key] = value;
      this._stats.modifiedTime += 1;
    },
    async update(changes) {
      calls.push(["update", Object.keys(changes)]);
      if (failUpdate) throw new Error("server refused");
      for (const [path, value] of Object.entries(changes)) {
        if (path === "system.details.level.value") this.level = value;
        else this.flags["pf2e-cm"][path.split(".").pop()] = value;
      }
      this._stats.modifiedTime += 1;
    },
  };
}

before(() => {
  globalThis.foundry = { utils: { randomID: () => Math.random().toString(36).slice(2) } };
  globalThis.game = {
    user: { id: "p1" },
    time: {
      get serverTime() {
        return clock;
      },
    },
    actors: { get: () => actor },
    settings: { get: (_m, key) => settings.get(key) },
  };
  globalThis.fromUuid = async () => actor;
});

beforeEach(() => {
  actor = makeActor();
  calls = [];
  failUpdate = false;
  clock = 1_000_000;
  settings.set("commitInModule", true);
  settings.set("approvals", { "Actor.a1": { toLevel: 6, operationId: "op-1" } });
});

const load = () => import("../scripts/foundry/commit.js");

test("POC-TXN-08 adapter: step A before step B, level and record arrive, marker cleared", async () => {
  const { applyApprovedLevel } = await load();
  const r = await applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true });
  assert.deepEqual(r, { ok: true, toLevel: 6 });
  assert.deepEqual(calls.map((c) => c[0]), ["setFlag", "update"]);
  assert.equal(actor.level, 6);
  assert.deepEqual(actor.flags["pf2e-cm"].appliedOperations, ["op-1"]);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
});

test("POC-TXN-09 adapter: refusals write nothing", async () => {
  const { applyApprovedLevel } = await load();
  settings.set("commitInModule", false);
  assert.deepEqual((await applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true })).reasons, ["commit-disabled"]);
  settings.set("commitInModule", true);
  const changed = await applyApprovedLevel("Actor.a1", { baseRevision: 99, confirmed: true });
  assert.ok(changed.reasons.includes("actor-changed"));
  assert.deepEqual(calls, []);
});

test("POC-TXN-10 adapter: double tap on one client applies once", async () => {
  const { applyApprovedLevel } = await load();
  const [a, b] = await Promise.all([
    applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true }),
    applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true }),
  ]);
  assert.equal([a, b].filter((r) => r.ok).length, 1);
  assert.equal(calls.filter((c) => c[0] === "update").length, 1);
});

test("POC-TXN-11 adapter: failed step B keeps the marker; abort only after the timeout", async () => {
  const { applyApprovedLevel, abortOperation, operationState } = await load();
  failUpdate = true;
  const r = await applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true });
  assert.equal(r.ok, false);
  assert.ok(actor.flags["pf2e-cm"].pendingOperation);
  assert.equal(operationState(actor).state, "in-progress");
  assert.equal(await abortOperation("Actor.a1"), false);
  clock += 60_000;
  assert.equal(operationState(actor).state, "recovery-required");
  failUpdate = false;
  assert.equal(await abortOperation("Actor.a1"), true);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(actor.level, 5);
});

test("POC-TXN-12 adapter: a marker overwritten by another device stops before step B", async () => {
  const { applyApprovedLevel } = await load();
  const original = actor.setFlag.bind(actor);
  actor.setFlag = async (scope, key, value) => {
    await original(scope, key, value);
    actor.flags[scope][key] = { ...value, attemptId: "other-device" };
  };
  const r = await applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true });
  assert.deepEqual(r.reasons, ["operation-pending"]);
  assert.equal(calls.filter((c) => c[0] === "update").length, 0);
  assert.equal(actor.level, 5);
});
