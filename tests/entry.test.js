import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveEntry, ROUTE } from "../scripts/core/entry.js";

const a = { id: "a1", name: "Amiri" };
const b = { id: "b2", name: "Valeros" };
const base = { isGM: false, setupComplete: true, ownedCharacters: [] };

test("GM without finished setup goes to setup wizard (SET-01)", () => {
  assert.equal(resolveEntry({ ...base, isGM: true, setupComplete: false }).route, ROUTE.GM_SETUP);
});

test("GM with finished setup goes to overview", () => {
  assert.equal(resolveEntry({ ...base, isGM: true }).route, ROUTE.GM_OVERVIEW);
});

test("player before setup sees a hint, nothing else", () => {
  assert.equal(resolveEntry({ ...base, setupComplete: false, ownedCharacters: [a] }).route, ROUTE.SETUP_PENDING);
});

test("EN-01: no owned character offers creation, never creates", () => {
  assert.equal(resolveEntry(base).route, ROUTE.OFFER_CREATION);
});

test("EN-01: no owned character but saved draft resumes it", () => {
  const r = resolveEntry({ ...base, draft: { step: 2 } });
  assert.equal(r.route, ROUTE.RESUME_DRAFT);
  assert.equal(r.hasDraft, true);
});

test("EN-02: exactly one owned character opens directly", () => {
  assert.deepEqual(resolveEntry({ ...base, ownedCharacters: [a] }), { route: ROUTE.OPEN, actorId: "a1", hasDraft: false });
});

test("EN-03: two characters select, assigned character preferred", () => {
  const r = resolveEntry({ ...base, ownedCharacters: [a, b], assignedCharacterId: "b2" });
  assert.equal(r.route, ROUTE.SELECT);
  assert.equal(r.preselectId, "b2");
});

test("EN-03: assigned character that is not owned is ignored", () => {
  const r = resolveEntry({ ...base, ownedCharacters: [a, b], assignedCharacterId: "zz", lastOpenedId: "a1" });
  assert.equal(r.preselectId, "a1");
});

test("EN-04: observer-only actor is not in ownedCharacters, so creation is offered", () => {
  // The Foundry adapter filters with OWNER permission; an assigned observer actor does not count.
  assert.equal(resolveEntry({ ...base, assignedCharacterId: "obs" }).route, ROUTE.OFFER_CREATION);
});
