/**
 * Dependency scan for changing a reached level (R3, plan Erreichte-Stufen-aendern-plan.md).
 * Pure: the Foundry adapter reads the actor into plain item views, this file decides.
 *
 * Item view: { id, name, type, sourceId, grantedBy: { id, onDelete } | null,
 *   itemGrants: [{ id, onDelete }], reevaluate: boolean, selections: [string] }
 * `selections` are the strings the item's rules store about other things (ChoiceSet selections,
 * rulesSelections), so references to the item to delete can be found.
 * PF2e source for the delete semantics: rules/rule-element/grant-item/helpers.ts (processGrantDeletions, 8.7.2).
 */

const SPELL_TYPES = new Set(["spell", "spellcastingEntry"]);

/**
 * What deleting `targetIds` takes with it, as PF2e's processGrantDeletions decides:
 * - cascade: grantees whose grantedBy.onDelete is "cascade" go with their granter, and a granter goes with
 *   a deleted grantee whose entry in the granter's itemGrants says "cascade" (upwards too)
 * - restrict: an item whose granter's entry says "restrict" (granter not deleted too), or one of whose
 *   grantees says "restrict", is silently removed from the delete list by PF2e: the delete "succeeds" and the
 *   item stays. Reported here so the revision is refused instead.
 * - detach: grantees that stay and lose their grantedBy.
 * Returns { deleteIds, restricted: [{ id, name, by }], detached: [id] }.
 */
export function deletionPlan(items, targetIds) {
  const byId = new Map((items ?? []).map((item) => [item.id, item]));
  const pending = new Set((targetIds ?? []).filter((id) => byId.has(id)));
  const restricted = [];
  const detached = new Set();
  const seen = new Set();
  const grantsOf = (item) => (item.itemGrants ?? []).map((g) => byId.get(g.id)).filter((g) => g && g.grantedBy?.id === item.id);

  const visit = (item) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    const granter = byId.get(item.grantedBy?.id ?? "");
    const parentGrant = granter ? (granter.itemGrants ?? []).find((g) => g.id === item.id) : null;
    const grantees = grantsOf(item);
    if (granter && parentGrant?.onDelete === "restrict" && !pending.has(granter.id)) {
      restricted.push({ id: item.id, name: item.name, by: granter.id });
      return;
    }
    const blocker = grantees.find((g) => g.grantedBy.onDelete === "restrict" && !pending.has(g.id));
    if (blocker) {
      restricted.push({ id: item.id, name: item.name, by: blocker.id });
      return;
    }
    if (granter && parentGrant?.onDelete === "cascade" && !pending.has(granter.id)) {
      pending.add(granter.id);
      visit(granter);
    }
    for (const g of grantees) {
      if (g.grantedBy.onDelete === "cascade" && !pending.has(g.id)) {
        pending.add(g.id);
        visit(g);
      }
    }
    for (const g of grantees) if (g.grantedBy.onDelete === "detach" && !pending.has(g.id)) detached.add(g.id);
  };
  for (const id of [...pending]) visit(byId.get(id));
  // A restricted item stays; whatever was only pending because of it stays too is not tracked: refuse instead.
  const stuck = new Set(restricted.map((r) => r.id));
  return { deleteIds: [...pending].filter((id) => !stuck.has(id)), restricted, detached: [...detached].filter((id) => !pending.has(id)) };
}

/**
 * Findings for swapping or removing items. Codes (also keys in PF2ECM.Reason, added with the UI):
 *   restrict           PF2e would keep an item although it reports the delete as done
 *   spell-cascade      the cascade reaches a spellcasting entry or a spell (spells are package Z)
 *   reevaluate-grant   the actor holds GrantItem rules that re-evaluate on every update (they can add or remove items)
 *   duplicate-grant    old and new feat grant the same item and the new rule allows duplicates (a second copy appears, the old one goes)
 *   referenced         items outside the cascade that name the deleted item in their selections
 * Info (not blocking): detached (children stay), regrant (same granted item, allowDuplicate false: PF2e re-points it).
 *
 * ctx: { items, targetIds, newGrants: [{ uuid, allowDuplicate }] }
 * Returns { ok, deleteIds, findings: [{ code, items: [name] }], detached: [id], regrant: [uuid] }.
 */
export function scanRevision({ items = [], targetIds = [], newGrants = [] }) {
  const plan = deletionPlan(items, targetIds);
  const byId = new Map(items.map((item) => [item.id, item]));
  const findings = [];
  const names = (ids) => ids.map((id) => byId.get(id)?.name ?? id);
  if (plan.restricted.length) findings.push({ code: "restrict", items: plan.restricted.map((r) => r.name) });
  const spells = plan.deleteIds.filter((id) => SPELL_TYPES.has(byId.get(id)?.type));
  if (spells.length) findings.push({ code: "spell-cascade", items: names(spells) });
  const reevaluating = items.filter((item) => item.reevaluate && !plan.deleteIds.includes(item.id));
  if (reevaluating.length) findings.push({ code: "reevaluate-grant", items: reevaluating.map((i) => i.name) });

  // Items the new feat grants that the cascade would delete: same source id as a doomed child.
  const doomedChildren = plan.deleteIds.filter((id) => !targetIds.includes(id)).map((id) => byId.get(id)).filter(Boolean);
  const regrant = [];
  const duplicates = [];
  for (const grant of newGrants) {
    const same = doomedChildren.filter((child) => child.sourceId && child.sourceId === grant.uuid);
    if (!same.length) continue;
    if (grant.allowDuplicate === false) regrant.push(grant.uuid);
    else duplicates.push(...same.map((c) => c.name));
  }
  if (duplicates.length) findings.push({ code: "duplicate-grant", items: duplicates });

  const doomed = new Set(plan.deleteIds);
  const keys = new Set(plan.deleteIds.flatMap((id) => [id, byId.get(id)?.sourceId].filter(Boolean)));
  const referencing = items.filter((item) => !doomed.has(item.id) && (item.selections ?? []).some((s) => typeof s === "string" && keys.has(s)));
  if (referencing.length) findings.push({ code: "referenced", items: referencing.map((i) => i.name) });

  return { ok: findings.length === 0, deleteIds: plan.deleteIds, findings, detached: plan.detached, regrant };
}
