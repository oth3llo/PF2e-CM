import { levelChoices, FEAT_CHOICES } from "./level-choices.js";

/**
 * Levels the character already has (M1): what the sheet holds per level, in
 * the same shape as the planned levels, so the Entwicklung tab can list levels
 * 1 to 20 one below the other. Read only; changing these levels is the later
 * sync (M3).
 *
 * PF2e stores feats with their slot (system.location "class-4") and the level
 * they were taken at, and attribute boosts per level. It does not store on
 * which level a skill was increased, only the rank, so skill increases of
 * past levels have no selection here (unknownHistory).
 *
 * actorView: { feats: [{ id, name, location, levelTaken, granted }], boosts: { [level]: [attr] } }
 */

/** Slot group of a feat choice as PF2e names it in system.location ("class", "skill", ...). */
const GROUP = Object.freeze({ classFeat: "class", skillFeat: "skill", generalFeat: "general", ancestryFeat: "ancestry", archetypeFeat: "archetype" });

function locationOf(feat) {
  const match = /^([a-z-]+?)-(\d+)$/u.exec(String(feat?.location ?? "").trim());
  return match ? { group: match[1], level: Number(match[2]) } : null;
}

/** Level a feat on the sheet belongs to: its slot, else the level it was taken at. */
export function featLevel(feat) {
  const loc = locationOf(feat);
  if (loc) return loc.level;
  const taken = Number(feat?.levelTaken);
  return Number.isFinite(taken) && taken > 0 ? taken : null;
}

/**
 * One reached level: { level, choices, extraFeats }.
 * choices: like levelChoices, with selection { name, id } for feats, the boost list,
 * or null plus unknownHistory for skill increases.
 * extraFeats: feats taken at this level outside a planned slot (bonus feats), not granted ones.
 */
export function committedLevel(classDef, level, actorView, options = {}) {
  const feats = (actorView?.feats ?? []).filter((f) => !f.granted && featLevel(f) === level);
  const used = new Set();
  const choices = (classDef ? levelChoices(classDef, level, {}, options) : []).map((c) => {
    if (c.key && FEAT_CHOICES[c.type]) {
      const found = feats.find((f) => !used.has(f.id) && locationOf(f)?.group === GROUP[c.type]);
      if (found) used.add(found.id);
      return { ...c, committed: true, selection: found ? { name: found.name, id: found.id } : null };
    }
    if (c.type === "abilityBoosts") {
      const boosts = actorView?.boosts?.[level] ?? [];
      return { ...c, committed: true, selection: boosts.length ? [...boosts] : null };
    }
    if (c.type === "skillIncrease") return { ...c, committed: true, selection: null, unknownHistory: true };
    return { ...c, committed: true, selection: null };
  });
  // Level 1 boosts are not on the class schedule (they come with the character's creation).
  if (level === 1 && (actorView?.boosts?.[1] ?? []).length && !choices.some((c) => c.type === "abilityBoosts")) {
    choices.unshift({ id: "abilityBoosts", type: "abilityBoosts", key: null, supported: true, committed: true, count: actorView.boosts[1].length, selection: [...actorView.boosts[1]] });
  }
  // Level 1 is not on Leveler's schedules (planning starts at 2): one row per feat in a known slot.
  if (level === 1) {
    for (const [type, group] of Object.entries(GROUP)) {
      for (const f of feats.filter((x) => !used.has(x.id) && locationOf(x)?.group === group)) {
        used.add(f.id);
        choices.push({ id: `${type}:${f.id}`, type, key: FEAT_CHOICES[type].key, supported: true, committed: true, count: 1, selection: { name: f.name, id: f.id } });
      }
    }
  }
  const extraFeats = feats.filter((f) => !used.has(f.id)).map((f) => ({ name: f.name, id: f.id }));
  return { level, choices, extraFeats };
}
