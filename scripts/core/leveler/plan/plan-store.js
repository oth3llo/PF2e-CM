import { MODULE_ID, PLAN_FLAG } from '../constants.js';

// Ported from Leveler's plan-store.js. savePlan and clearPlan wrote actor flags
// and were removed: scripts/core must not write to actors (CLAUDE.md, ADR-001).
// Where this module stores plans is decided in a later package.

export function getPlan(actor) {
  return actor?.getFlag?.(MODULE_ID, PLAN_FLAG) ?? null;
}

export function hasPlan(actor) {
  return getPlan(actor) !== null;
}

export function exportPlan(plan) {
  return JSON.stringify(plan, null, 2);
}

export function importPlan(jsonString) {
  const plan = JSON.parse(jsonString);
  if (!plan?.classSlug || !plan?.levels || !plan?.version) {
    throw new Error('Invalid plan format');
  }
  plan.apparitions ??= [];
  plan.dualClassSlug ??= null;
  return plan;
}
