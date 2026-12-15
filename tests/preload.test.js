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
