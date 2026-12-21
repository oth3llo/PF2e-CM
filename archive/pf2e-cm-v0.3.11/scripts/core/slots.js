/**
 * Choice slots a character gains at a level (RULE-001), derived from the PF2e
 * class item. Level lists come from the class data model in PF2e 8.7.2
 * (src/module/item/class/data.ts); feat slot ids follow the character feat
 * collection ("class-4", "skill-2", ...). Attribute boosts at 5, 10, 15 and
 * 20 are fixed by the core rules (system.build.attributes.boosts).
 *
 * Not covered yet: variant rules (Free Archetype, Ancestral Paragon, Gradual
 * Boosts, Mythic), spells and class-specific choices.
 */

export const SLOT_TYPE = Object.freeze({
  ANCESTRY_FEAT: "ancestry",
  CLASS_FEAT: "class",
  GENERAL_FEAT: "general",
  SKILL_FEAT: "skill",
  SKILL_INCREASE: "skillIncrease",
  ATTRIBUTE_BOOSTS: "attributeBoosts",
});

const FEAT_LISTS = [
  [SLOT_TYPE.ANCESTRY_FEAT, "ancestryFeatLevels"],
  [SLOT_TYPE.CLASS_FEAT, "classFeatLevels"],
  [SLOT_TYPE.SKILL_FEAT, "skillFeatLevels"],
  [SLOT_TYPE.GENERAL_FEAT, "generalFeatLevels"],
];

export const ATTRIBUTE_BOOST_LEVELS = Object.freeze([5, 10, 15, 20]);
export const BOOSTS_PER_LEVEL = 4;

/** PF2e stores the lists as { value: number[] }; accept a bare array as well. */
function levelsOf(classSystem, key) {
  const raw = classSystem?.[key];
  const list = Array.isArray(raw) ? raw : raw?.value;
  return Array.isArray(list) ? list.filter(Number.isInteger) : [];
}

/**
 * @param {object|null} classSystem  the class item's system data, or null without a class
 * @param {number} level
 * @returns {null | Array<{type: string, id: string, level: number, count?: number}>}
 *   null when there is no class to read from
 */
export function choiceSlotsForLevel(classSystem, level) {
  if (!classSystem) return null;
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`invalid level ${level}`);
  const slots = [];
  for (const [type, key] of FEAT_LISTS) {
    if (levelsOf(classSystem, key).includes(level)) slots.push({ type, id: `${type}-${level}`, level });
  }
  if (levelsOf(classSystem, "skillIncreaseLevels").includes(level)) {
    slots.push({ type: SLOT_TYPE.SKILL_INCREASE, id: `skillIncrease-${level}`, level });
  }
  if (ATTRIBUTE_BOOST_LEVELS.includes(level)) {
    slots.push({ type: SLOT_TYPE.ATTRIBUTE_BOOSTS, id: `boosts-${level}`, level, count: BOOSTS_PER_LEVEL });
  }
  return slots;
}
