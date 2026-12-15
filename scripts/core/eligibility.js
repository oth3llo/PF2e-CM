import { CHECK } from "./constants.js";

/**
 * Combine individual check results into one verdict (RULE-003, RULE-004).
 *
 * invalid beats unknown beats valid. An empty list is "unknown": nothing was
 * checked, so the module must not claim validity.
 *
 * @param {{status: string, code?: string, detail?: string}[]} checks
 * @returns {{status: string, failed: object[], unverifiable: object[]}}
 */
export function combineChecks(checks) {
  const failed = checks.filter((c) => c.status === CHECK.INVALID);
  const unverifiable = checks.filter((c) => c.status === CHECK.UNKNOWN);
  const strange = checks.filter((c) => !Object.values(CHECK).includes(c.status));
  if (strange.length) {
    // An unrecognised status is treated as unverifiable, never as valid.
    unverifiable.push(...strange.map((c) => ({ ...c, status: CHECK.UNKNOWN })));
  }
  let status = CHECK.VALID;
  if (checks.length === 0 || unverifiable.length) status = CHECK.UNKNOWN;
  if (failed.length) status = CHECK.INVALID;
  return { status, failed, unverifiable };
}
