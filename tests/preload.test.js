import { test } from "node:test";
import assert from "node:assert/strict";
import { schedulePreload } from "../scripts/foundry/preload.js";

function harness(waitForBabele) {
  const timers = [];
  const runs = [];
  let ready = null;
  schedulePreload({
    waitForBabele,
    onBabeleReady: (cb) => { ready = cb; },
    run: () => runs.push(1),
    setTimer: (fn, ms) => timers.push({ fn, ms }),
  });
  return { timers, runs, fire: () => ready?.(), flush: () => timers.splice(0).forEach((t) => t.fn()) };
}

test("L4b preload: without Babele it runs once after 3 s", () => {
  const h = harness(false);
  assert.deepEqual(h.timers.map((t) => t.ms), [3000]);
  h.flush();
  assert.equal(h.runs.length, 1);
});

test("L4b preload: with Babele the ready hook starts it, the 10 s fallback then does nothing more", () => {
  const h = harness(true);
  assert.deepEqual(h.timers.map((t) => t.ms), [10000]);
  h.fire();
  assert.deepEqual(h.timers.map((t) => t.ms), [10000, 3000]);
  h.flush();
  assert.equal(h.runs.length, 1);
});

test("L4b preload: babele.ready that never arrives still loads after the 10 s fallback, only once", () => {
  const h = harness(true);
  h.timers[0].fn();
  assert.deepEqual(h.timers.map((t) => t.ms), [10000, 0]);
  h.fire();
  h.flush();
  assert.equal(h.runs.length, 1);
});

function lateHarness(initializedAtFallback) {
  const timers = [];
  const calls = [];
  let ready = null;
  let finishRun;
  schedulePreload({
    waitForBabele: true,
    onBabeleReady: (cb) => { ready = cb; },
    run: () => { calls.push("run"); return new Promise((r) => { finishRun = r; }); },
    reload: () => calls.push("reload"),
    isBabeleInitialized: () => initializedAtFallback,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
  });
  return { timers, calls, fire: () => ready?.(), finish: () => finishRun?.() };
}
const tick = () => new Promise((r) => setImmediate(r));

test("L4b preload: babele.ready after a provisional fallback load reloads once, after the first load finished", async () => {
  const h = lateHarness(false);
  h.timers[0].fn();
  h.timers[1].fn();
  await tick();
  assert.deepEqual(h.calls, ["run"]);
  h.fire();
  await tick();
  assert.deepEqual(h.calls, ["run"], "waits for the running load");
  h.finish();
  await tick();
  assert.deepEqual(h.calls, ["run", "reload"]);
  h.fire();
  await tick();
  assert.deepEqual(h.calls, ["run", "reload"], "only once");
});

test("L4b preload: fallback with Babele already initialized is not provisional, a later ready does nothing", async () => {
  const h = lateHarness(true);
  h.timers[0].fn();
  h.timers[1].fn();
  await tick();
  h.fire();
  h.finish();
  await tick();
  assert.deepEqual(h.calls, ["run"]);
});
