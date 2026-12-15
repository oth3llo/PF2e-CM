import { MODULE_ID } from "../core/constants.js";
import { normalizePlan } from "../core/plan.js";
import { choiceSlotsForLevel } from "../core/slots.js";

/**
 * Read-only adapter between Foundry/PF2e actors and the pure core.
 * Nothing in this file writes to an actor.
 */

const OWNER = () => CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;

export function actorLevel(actor) {
  // PF2e exposes actor.level; the source path is the fallback for older data.
  const level = actor.level ?? actor.system?.details?.level?.value;
  return Number.isInteger(level) ? level : Number.parseInt(level, 10) || 1;
}

export function characterActors() {
  return game.actors.filter((a) => a.type === "character");
}

/** Character actors this user OWNS. Observer or limited rights do not count (ENTRY-003). */
export function ownedCharacters(user = game.user) {
  return characterActors()
    .filter((a) => a.testUserPermission(user, OWNER()))
    .map(summarize);
}

/** Non-GM owners of an actor, for the GM overview and setup. */
export function playerOwners(actor) {
  return game.users.filter((u) => !u.isGM && actor.testUserPermission(u, OWNER()));
}

export function summarize(actor) {
  return { id: actor.id, uuid: actor.uuid, name: actor.name, img: actor.img, level: actorLevel(actor) };
}

/** Revision marker for conflict detection (LVL-02). Changes on every actor update. */
export function actorRevision(actor) {
  return actor._stats?.modifiedTime ?? null;
}

export function readPlan(actor) {
  return normalizePlan(actor.getFlag(MODULE_ID, "plan"), actorLevel(actor));
}

export function readDraft(user = game.user) {
  return user.getFlag(MODULE_ID, "creationDraft") ?? null;
}

const LAST_OPENED_KEY = `${MODULE_ID}.lastOpened`;
export const lastOpened = {
  get: () => globalThis.localStorage?.getItem(LAST_OPENED_KEY) ?? null,
  set: (id) => globalThis.localStorage?.setItem(LAST_OPENED_KEY, id),
};

/** Choice slots the actor gains at a level, from its class item (RULE-001). null without a class. */
export function choiceSlots(actor, level) {
  return choiceSlotsForLevel(actor.class?.system ?? null, level);
}
