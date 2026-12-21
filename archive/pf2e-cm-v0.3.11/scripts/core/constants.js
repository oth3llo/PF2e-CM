// Shared constants. This folder must not touch Foundry globals so it stays testable in Node.

export const MODULE_ID = "pf2e-cm";
export const MAX_LEVEL = 20;

/** Result of a rule or eligibility check. Order matters: see eligibility.js. */
export const CHECK = Object.freeze({
  VALID: "valid",
  UNKNOWN: "unknown",
  INVALID: "invalid",
});

/** Validation state of a single planned level. */
export const LEVEL_STATE = Object.freeze({
  INCOMPLETE: "incomplete",
  VALID: "valid",
  UNKNOWN: "unknown",
  INVALID: "invalid",
});
