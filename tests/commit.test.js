/**
 * Commit adapter (scripts/foundry/commit.js) against stub actors. Proves call
 * order and refusals; real Foundry/PF2e behaviour is SMOKETEST T0 to T7.
 * Since M3 S2 (ADR-003) the GM's sync calls applyLevelStep; the player's approved
 * commit is gone, so these tests run the same guarantees through the level step.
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
    items: [],
    _source: { system: {} },
    system: {},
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
});

const load = () => import("../scripts/foundry/commit.js");
const step = async () => (await load()).applyLevelStep(actor, { level: 6, decisions: {} });

test("POC-TXN-08 adapter: step A before step B, level and record arrive, marker cleared", async () => {
  const r = await step();
  assert.equal(r.ok, true);
  assert.equal(r.toLevel, 6);
  assert.deepEqual(calls.map((c) => c[0]), ["setFlag", "setFlag", "setFlag", "update"]);
  assert.equal(actor.level, 6);
  assert.equal(actor.flags["pf2e-cm"].appliedOperations.length, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
});

test("POC-TXN-09 adapter: refusals write nothing", async () => {
  const { applyLevelStep } = await load();
  settings.set("commitInModule", false);
  assert.deepEqual((await step()).reasons, ["commit-disabled"]);
  settings.set("commitInModule", true);
  assert.deepEqual((await applyLevelStep(actor, { level: 7, decisions: {} })).reasons, ["level-mismatch"]);
  assert.deepEqual(calls, []);
});

test("POC-TXN-10 adapter: double tap on one client applies once", async () => {
  const [a, b] = await Promise.all([step(), step()]);
  assert.equal([a, b].filter((r) => r.ok).length, 1);
  assert.equal(calls.filter((c) => c[0] === "update").length, 1);
});

test("POC-TXN-11 adapter: failed step B keeps the marker; abort only after the timeout", async () => {
  const { abortOperation, operationState } = await load();
  failUpdate = true;
  const r = await step();
  assert.equal(r.ok, false);
  // The way back's own update fails too (same stub): the marker stays.
  assert.equal(r.rolledBack, false);
  assert.ok(actor.flags["pf2e-cm"].pendingOperation);
  assert.equal(operationState(actor).state, "in-progress");
  game.user.isGM = true;
  assert.equal(await abortOperation("Actor.a1"), false);
  clock += 60_000;
  assert.equal(operationState(actor).state, "recovery-required");
  failUpdate = false;
  assert.equal(await abortOperation("Actor.a1"), true);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(actor.level, 5);
  // ADR-003: a player cannot clear the marker.
  game.user.isGM = false;
  actor.flags["pf2e-cm"].pendingOperation = { operationId: "x", fromLevel: 5, toLevel: 6, startedAt: 0 };
  assert.equal(await abortOperation("Actor.a1"), false);
  delete game.user.isGM;
});

test("POC-TXN-12 adapter: a marker overwritten by another device stops before step B", async () => {
  const original = actor.setFlag.bind(actor);
  actor.setFlag = async (scope, key, value) => {
    await original(scope, key, value);
    actor.flags[scope][key] = { ...value, attemptId: "other-device" };
  };
  const r = await step();
  assert.deepEqual(r.reasons, ["operation-pending"]);
  assert.equal(calls.filter((c) => c[0] === "update").length, 0);
  assert.equal(actor.level, 5);
});
