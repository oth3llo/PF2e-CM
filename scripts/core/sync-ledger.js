import { COMMIT_FEAT_KEYS } from "./commit-plan.js";
import { html } from "./html.js";
import { featChoiceLabel } from "./feat-choices.js";
import { CLASS_FEATURE_KEY } from "./class-feature-choices.js";

/**
 * What the GM's sync wrote, per character and level (ADR-003 point 5, M3 S2).
 * Stored by the GM client in the world setting "syncLedger"; players cannot write it.
 *
 *   { [actorUuid]: { levels: { [level]: {
 *       at, by,                         time and GM user name
 *       levelSet,                       true when this step raised the sheet to the level
 *       feats: [{ key, uuid, name, itemId }],
 *       skipped: [{ key, uuid, name, reason }],   planned feats left out (choice missing or desktop only)
 *       classFeatures: [{ uuid, name, label }],   class features with a planned choice (K1), label = the choice (weapon group, ...)
 *       skillIncreases: [{ skill, toRank }], boosts: [attr], intBonusSkills: [], intBonusLanguages: [],
 *       undo                            data for taking the level back later (R1), see undoRecord
 *   } } } }
 *
 * Pure: no Foundry globals. Every function returns new objects.
 */

const list = (value) => (Array.isArray(value) ? value : []);

/** The ledger entry of one level, or null. */
export function ledgerLevel(ledger, actorUuid, level) {
  return ledger?.[actorUuid]?.levels?.[String(level)] ?? null;
}

/** Bounds so the whole-setting write of the ledger stays small (recordStep replaces the setting every time). */
const UNDO_MAX_IDS = 200;

/**
 * What taking a written level back needs, from the marker the step wrote (R1, plan Erreichte-Stufen-aendern).
 * Small facts only, no item sources:
 *   version        format, 1
 *   createdItemIds ids of everything step B1 created (feats, class features, Lores, what PF2e granted through them)
 *   previous       { path: old value } of the Actor paths the step wrote (ranks, boosts, languages); "fehlt" = not in the source
 *   loreRanks      [{ id, rank }] old ranks of Lores that were raised
 *   grantedBy      { itemId: old grantedBy | null } of old items PF2e re-pointed
 *   hp             stored hit points before the step, or null
 *   parts          { [kind]: data } extension point for other writers (spells: slots, created spell ids)
 * Returns null for a marker without snapshot (the level-only commit cannot be taken back).
 */
export function undoRecord(marker, parts = {}) {
  const snapshot = marker?.snapshot;
  if (!snapshot) return null;
  const ids = [...new Set(list(marker.createdItemIds).filter((id) => typeof id === "string"))];
  if (ids.length > UNDO_MAX_IDS) return null;
  return {
    version: 1,
    createdItemIds: ids,
    previous: structuredClone(snapshot.update ?? {}),
    loreRanks: structuredClone(list(snapshot.lores)),
    grantedBy: structuredClone(snapshot.grantedBy ?? {}),
    hp: Number.isFinite(snapshot.hp) ? snapshot.hp : null,
    parts: structuredClone(parts),
  };
}

/**
 * One applied level step as a ledger entry.
 * commit: buildCommitPlan result (feats actually created, after skipped feats were removed).
 * createdIds: { [featUuid]: itemId } of the created feats. skipped: [{ key, uuid, name, reason }].
 * missingSkills: skill slugs whose rank did not arrive; left out of the entry.
 */
export function stepRecord({ decisions = {}, commit, createdIds = {}, skipped = [], missingSkills = [], at, by, levelSet = true, undo = null, slots = null }) {
  const missing = new Set(missingSkills);
  return {
    at,
    by,
    levelSet,
    feats: list(commit?.feats).map((f) => ({ key: f.key, uuid: f.uuid, name: f.name ?? null, itemId: createdIds[f.uuid] ?? null })),
    skipped: skipped.map((s) => ({ key: s.key ?? null, uuid: s.uuid ?? null, name: s.name ?? null, reason: s.reason ?? null })),
    classFeatures: Object.values(decisions[CLASS_FEATURE_KEY] ?? {})
      .map((f) => ({ uuid: f?.uuid ?? null, name: f?.name ?? null, label: featChoiceLabel(f) || null }))
      .filter((f) => f.label),
    skillIncreases: [...list(decisions.skillIncreases), ...list(decisions.customSkillIncreases)]
      .filter((i) => i?.skill)
      .map((i) => ({ skill: typeof i.skill === "string" ? i.skill : String(i.skill?.slug ?? i.skill), toRank: Number(i.toRank) }))
      // A rank that did not arrive (skills-missing) is not recorded, so a later sync can fill it.
      .filter((i) => !missing.has(i.skill)),
    boosts: list(decisions.abilityBoosts).filter((b) => typeof b === "string"),
    intBonusSkills: list(decisions.intBonusSkills).filter((s) => typeof s === "string"),
    intBonusLanguages: list(decisions.intBonusLanguages).filter((s) => typeof s === "string"),
    // Without it the level cannot be taken back (R1): written before the module kept it, or too large.
    ...(undo ? { undo: structuredClone(undo) } : {}),
    // Z5a: what happened to the class's spell slots (written ranks, warnings, or why the part was left out)
    ...(slots && (slots.written?.length || slots.warnings?.length || slots.skipped) ? { spellSlots: structuredClone(slots) } : {}),
  };
}

/** New ledger with the entry of one level replaced. */
export function recordStep(ledger, actorUuid, level, entry) {
  const actor = ledger?.[actorUuid] ?? { levels: {} };
  return { ...(ledger ?? {}), [actorUuid]: { ...actor, levels: { ...actor.levels, [String(level)]: structuredClone(entry) } } };
}

/**
 * The choices of a reached level that the plan holds but the ledger does not: planned feats not
 * recorded (by uuid within the same key) and, when the ledger recorded none, skill increases,
 * boosts, Int bonus skills and languages. A level without ledger entry (set before the module)
 * yields null: S2 fills nothing there. Returns decisions in the plan's format, or null when
 * nothing is missing. Used once reached levels can be planned on the phone (S3).
 */
export function missingOnReached(entry, plannedDecisions = {}) {
  if (!entry) return null;
  const out = {};
  for (const key of COMMIT_FEAT_KEYS) {
    const recorded = new Set(list(entry.feats).filter((f) => f.key === key).map((f) => f.uuid));
    const missing = list(plannedDecisions[key]).filter((f) => f?.uuid && !recorded.has(f.uuid));
    if (missing.length) out[key] = structuredClone(missing);
  }
  const fill = (key, recordedKey = key) => {
    if (list(entry[recordedKey]).length === 0 && list(plannedDecisions[key]).length) out[key] = structuredClone(plannedDecisions[key]);
  };
  fill("skillIncreases");
  fill("abilityBoosts", "boosts");
  fill("intBonusSkills");
  fill("intBonusLanguages");
  return Object.keys(out).length ? out : null;
}

/**
 * Report of one character's sync, for the summary popup and the log page.
 * result: { name, user, fromLevel, reached, targetLevel, steps: [{ level, entry }], failedAt, reasons }
 */
export function syncReport(result) {
  return {
    name: result.name,
    user: result.user ?? null,
    fromLevel: result.fromLevel,
    reached: result.reached,
    targetLevel: result.targetLevel,
    ok: !result.failedAt,
    failedAt: result.failedAt ?? null,
    /** true: stopped before an invalid level, nothing was rolled back. */
    stoppedBefore: result.stoppedBefore === true,
    /** true: the failed level was set but is incomplete (nothing rolled back). */
    partial: result.partial === true,
    reasons: list(result.reasons),
    items: list(result.items),
    /** Open choices of the level the sync stopped at (objects of planContext), for labels. */
    blockedChoices: list(result.blockedChoices),
    levels: list(result.steps).map(({ level, entry }) => ({
      level,
      feats: list(entry?.feats).map((f) => f.name ?? f.uuid),
      skipped: list(entry?.skipped).map((s) => s.name ?? s.uuid),
      spellSlots: entry?.spellSlots ?? null,
      classFeatures: list(entry?.classFeatures).map((f) => ({ name: f.name ?? f.uuid ?? "", label: f.label ?? "" })),
      skillIncreases: list(entry?.skillIncreases),
      boosts: list(entry?.boosts),
      intBonusSkills: list(entry?.intBonusSkills),
      languages: list(entry?.intBonusLanguages),
    })),
  };
}

/**
 * HTML of one report (summary popup and log page). Every name is escaped.
 * labels: { t(key, data), skill(slug), rank(n), attribute(slug), reason(code) } from the caller (i18n).
 */
export function reportHtml(report, { t, skill = (s) => s, rank = (r) => String(r), attribute = (a) => a, reason = (r) => r, choiceName = (c) => c.label ?? c.type }, { heading = true, at = null } = {}) {
  const head = heading
    ? html`<h3>${report.name}${report.user ? html` <span class="pf2e-cm-muted">(${report.user})</span>` : ""}</h3>`
    : "";
  const when = at ? html`<p class="pf2e-cm-muted">${at}</p>` : "";
  const range = html`<p>${t("PF2ECM.Sync.Range", { from: report.fromLevel, to: report.reached })}</p>`;
  const failed = report.ok
    ? ""
    : html`<p class="pf2e-cm-note">${t(report.stoppedBefore ? "PF2ECM.Sync.StoppedBefore" : report.partial ? "PF2ECM.Sync.Partial" : "PF2ECM.Sync.FailedAt", { level: report.failedAt })}${report.reasons.length ? ` (${report.reasons.map(reason).join(" ")})` : ""}${report.blockedChoices.length || report.items.length ? ` ${(report.blockedChoices.length ? report.blockedChoices.map(choiceName) : report.items).join(", ")}` : ""}</p>`;
  const levels = report.levels.map((l) => {
    const rows = [
      ...l.feats.map((name) => html`<li>${t("PF2ECM.Sync.Log.Feat", { name })}</li>`),
      ...(l.classFeatures ?? []).map((f) => html`<li>${t("PF2ECM.Sync.Log.ClassFeature", { name: f.name, choice: f.label })}</li>`),
      ...l.skillIncreases.map((s) => html`<li>${t("PF2ECM.Sync.Log.Skill", { skill: skill(s.skill), rank: rank(s.toRank) })}</li>`),
      ...(l.boosts.length ? [html`<li>${t("PF2ECM.Sync.Log.Boosts", { list: l.boosts.map(attribute).join(", ") })}</li>`] : []),
      ...l.intBonusSkills.map((s) => html`<li>${t("PF2ECM.Sync.Log.Skill", { skill: skill(s), rank: rank(1) })}</li>`),
      ...(l.languages.length ? [html`<li>${t("PF2ECM.Sync.Log.Languages", { list: l.languages.join(", ") })}</li>`] : []),
      ...slotRows(l.spellSlots, t),
      ...l.skipped.map((name) => html`<li class="pf2e-cm-open-choice">${t("PF2ECM.Sync.Log.Skipped", { name })}</li>`),
    ];
    return html`<li><strong>${t("PF2ECM.Level", { level: l.level })}</strong>
      <ul>${rows.length ? rows : html`<li>${t("PF2ECM.Sync.Log.LevelOnly")}</li>`}</ul></li>`;
  });
  return html`${head}${when}${range}${failed}${levels.length ? html`<ul>${levels}</ul>` : ""}`;
}

/** Report lines for the spell slots of one level (Z5a): raised ranks, ranks above the table, or why nothing was written. */
function slotRows(info, t) {
  if (!info) return [];
  const rows = (info.written ?? []).map((w) => html`<li>${t(w.kind === "catchup" ? "PF2ECM.Sync.Log.SlotsCatchup" : "PF2ECM.Sync.Log.Slots", { rank: w.rank, from: w.from, to: w.max })}</li>`);
  for (const w of info.warnings ?? []) rows.push(html`<li class="pf2e-cm-muted">${t("PF2ECM.Sync.Log.SlotsAbove", { rank: w.rank, max: w.max, table: w.table })}</li>`);
  if (info.skipped && info.skipped !== "no-spellcasting") rows.push(html`<li class="pf2e-cm-open-choice">${t("PF2ECM.Sync.Log.SlotsSkipped", { reason: info.skipped })}</li>`);
  return rows;
}
