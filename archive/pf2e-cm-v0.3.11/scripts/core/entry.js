/**
 * Start routing after Foundry login (ENTRY-001 to ENTRY-004, PRD section 3.1).
 *
 * Pure function: the caller collects the facts from Foundry. Ownership must
 * already be filtered with OWNER permission, so observers never appear here.
 */

export const ROUTE = Object.freeze({
  GM_SETUP: "gm-setup",
  GM_OVERVIEW: "gm-overview",
  SETUP_PENDING: "setup-pending",
  OFFER_CREATION: "offer-creation",
  RESUME_DRAFT: "resume-draft",
  OPEN: "open",
  SELECT: "select",
});

/**
 * @param {object} input
 * @param {boolean} input.isGM
 * @param {boolean} input.setupComplete
 * @param {{id: string, name: string}[]} input.ownedCharacters  character actors the user OWNS
 * @param {string|null} [input.assignedCharacterId]  Foundry user.character, may be unowned
 * @param {object|null} [input.draft]  saved creation draft of this user
 * @param {string|null} [input.lastOpenedId]  actor the user opened last on this device
 * @returns {{route: string, actorId?: string, preselectId?: string|null, hasDraft: boolean}}
 */
export function resolveEntry({
  isGM,
  setupComplete,
  ownedCharacters,
  assignedCharacterId = null,
  draft = null,
  lastOpenedId = null,
}) {
  const hasDraft = Boolean(draft);
  if (isGM) {
    return { route: setupComplete ? ROUTE.GM_OVERVIEW : ROUTE.GM_SETUP, hasDraft };
  }
  if (!setupComplete) return { route: ROUTE.SETUP_PENDING, hasDraft };

  const owned = ownedCharacters ?? [];
  if (owned.length === 0) {
    // Never create an actor implicitly (ENTRY-001).
    return { route: hasDraft ? ROUTE.RESUME_DRAFT : ROUTE.OFFER_CREATION, hasDraft };
  }
  if (owned.length === 1) return { route: ROUTE.OPEN, actorId: owned[0].id, hasDraft };

  // user.character is not the owner list (PRD 3.6): prefer it only if owned.
  const ids = new Set(owned.map((a) => a.id));
  let preselectId = null;
  if (assignedCharacterId && ids.has(assignedCharacterId)) preselectId = assignedCharacterId;
  else if (lastOpenedId && ids.has(lastOpenedId)) preselectId = lastOpenedId;
  return { route: ROUTE.SELECT, preselectId, hasDraft };
}
