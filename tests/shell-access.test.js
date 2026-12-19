import { test } from "node:test";
import assert from "node:assert/strict";
import { shellAllowed } from "../scripts/core/shell-access.js";

test("SHELL-GM-01: GM on phone or tablet gets no shell", () => {
  assert.equal(shellAllowed({ isGM: true, isMobile: true }), false);
});

test("SHELL-GM-02: GM on desktop keeps the shell", () => {
  assert.equal(shellAllowed({ isGM: true, isMobile: false }), true);
});

test("SHELL-GM-03: players are never affected", () => {
  assert.equal(shellAllowed({ isGM: false, isMobile: true }), true);
  assert.equal(shellAllowed({ isGM: false, isMobile: false }), true);
});
