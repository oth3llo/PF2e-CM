import { featChoiceLabel } from "../core/feat-choices.js";

/** Display texts for planned choices, shared by the mobile shell and the GM windows. */

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const RANK_KEYS = ["untrained", "trained", "expert", "master", "legendary"];
export const rankLabel = (rank) => t(`PF2ECM.Rank.${RANK_KEYS[rank] ?? "untrained"}`);
export const configLabel = (group, slug) => {
  const entry = globalThis.CONFIG?.PF2E?.[group]?.[slug];
  const key = typeof entry === "string" ? entry : entry?.label;
  return key ? game.i18n.localize(key) : slug;
};
export const skillLabel = (slug) => configLabel("skills", slug);
export const attributeLabel = (slug) => configLabel("abilities", slug);

/** Name of a choice: "Klassentalent", "Fertigkeitssteigerung (…)", "4 Attributsteigerung(en)". */
export function choiceLabel(c) {
  if (c.type === "classFeature") return c.label ?? t("PF2ECM.Plan.Type.classFeature");
  if (c.type === "skillIncrease" && c.label) return t("PF2ECM.Plan.Type.skillIncreaseFrom", { label: c.label });
  return t(`PF2ECM.Plan.Type.${c.type}`, { count: c.count });
}

/** What is chosen for a choice, or "Nicht gewählt" / "optional, frei". */
export function selectionText(c) {
  const sel = c.selection;
  if (!sel) return c.optional ? t("PF2ECM.Plan.Optional") : t("PF2ECM.Plan.NotChosen");
  if (c.key || c.type === "classFeature") {
    const label = featChoiceLabel(sel);
    return label ? (c.type === "classFeature" ? label : `${sel.name} (${label})`) : (sel.name ?? t("PF2ECM.Plan.NotChosen"));
  }
  if (c.type === "skillIncrease") return t("PF2ECM.Plan.SkillTo", { skill: skillLabel(sel.skill), rank: rankLabel(sel.toRank) });
  if (c.type === "abilityBoosts") return sel.map(attributeLabel).join(", ");
  return "";
}

/** Labels for sync reports (core/sync-ledger.js reportHtml). */
export const reportLabels = () => ({ t, skill: skillLabel, rank: rankLabel, attribute: attributeLabel, choiceName: choiceLabel, reason: (r) => (game.i18n.has?.(`PF2ECM.Reason.${r}`) ? t(`PF2ECM.Reason.${r}`) : String(r)) });

/** One open spell need of a level (Z2): "Zauberbuch: 0 von 2 gewählt". */
export function spellNeedText(need) {
  const key = ["spellbook", "spellbook-cantrip", "dedication-cantrip", "dedication-rank", "signature"].includes(need.kind) ? need.kind : "repertoire";
  return t(`PF2ECM.Plan.SpellNeed.${key}`, { planned: need.planned, required: need.required, name: need.name ?? "", rank: need.rank ?? "" });
}
