import { MODULE_ID } from "../core/constants.js";
import { html } from "../core/html.js";
import { searchRows } from "../core/level-choices.js";
import { CHOICE_MODE } from "../core/feat-choices.js";
import { actorLevel } from "../foundry/actors.js";
import { groupActors, isActiveGM } from "../foundry/sync.js";
import { inspectFeatChoices } from "../foundry/feat-choices.js";
import { previewRevision, applyRevision, reachedEditsEnabled, revisionMarkers, recoverRevision } from "../foundry/revision.js";
import { reachedFeatSlots, revisionCandidates } from "../foundry/revision-options.js";
import { openDrafts, checkDraft, dropDraft } from "../foundry/revision-drafts.js";
import { levelUndoEnabled, previewLevelUndo, undoLevel } from "../foundry/level-undo.js";
import { previewSkillSwap, applySkillSwap } from "../foundry/revision-skill.js";
import { SKILLS } from "../core/leveler/constants.js";
import { getSetting, SETTING } from "../foundry/settings.js";
import { skillLabel } from "./choice-text.js";
import { DRAFT_KIND } from "../core/revision-draft.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const SHOWN = 40;

/** Text for a reason code of the verdict, the scan or the writer; the code itself when there is none. */
const reasonText = (code) => {
  const key = `PF2ECM.Revision.Reason.${code}`;
  return game.i18n.has?.(key) ? t(key) : code;
};


/**
 * GM window "Erreichte Stufen ändern" (R4b, plan Erreichte-Stufen-aendern-plan.md): pick a character,
 * a feat of a reached level, a replacement (or remove it), read the verdict, apply. Only the active GM,
 * only with the world settings commitInModule and reachedEdits on. Writing is core/foundry/revision.js.
 */
export class RevisionApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-revision`,
    classes: [MODULE_ID, `${MODULE_ID}-sync`],
    tag: "section",
    window: { title: "PF2ECM.Revision.Title", resizable: true },
    position: { width: 600, height: 760 },
    actions: {
      pickActor: RevisionApp.#onPickActor,
      pickSlot: RevisionApp.#onPickSlot,
      pickFeat: RevisionApp.#onPickFeat,
      removeSlot: RevisionApp.#onRemoveSlot,
      back: RevisionApp.#onBack,
      applyRevision: RevisionApp.#onApply,
      recoverRevision: RevisionApp.#onRecover,
      pickUndo: RevisionApp.#onPickUndo,
      pickSkillActor: RevisionApp.#onPickSkillActor,
      pickIncrease: RevisionApp.#onPickIncrease,
      pickSkillTo: RevisionApp.#onPickSkillTo,
      applyUndo: RevisionApp.#onApplyUndo,
      checkDraft: RevisionApp.#onCheckDraft,
      rejectDraft: RevisionApp.#onRejectDraft,
      closeRevision: RevisionApp.#onClose,
    },
  };

  static instance = null;

  /** step: "actors" | "slots" | "pick" | "review" | "result" */
  #view = { step: "actors" };
  #candidates = null;
  #busy = false;
  /** Result of the last "Prüfen" per draft (key actor uuid + feat id): the state code that blocks it. */
  #draftNotes = new Map();

  static open() {
    const app = RevisionApp.instance ?? new RevisionApp();
    app.#view = { step: "actors" };
    app.#candidates = null;
    app.#draftNotes = new Map();
    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    RevisionApp.instance = this;
    // A stuck marker must be recoverable even after the switch was turned off again.
    return { ok: isActiveGM() && (reachedEditsEnabled() || levelUndoEnabled()), denied: !isActiveGM(), recover: isActiveGM() && revisionMarkers().length > 0 };
  }

  #actor() {
    return this.#view.actorUuid ? fromUuidSync(this.#view.actorUuid) : null;
  }

  async _renderHTML(ctx) {
    if (ctx.denied) return html`<div class="pf2e-cm-body"><p>${t("PF2ECM.Sync.ActiveGMOnly")}</p></div>`.text;
    if (!ctx.ok) return html`<div class="pf2e-cm-body"><p class="pf2e-cm-note">${t("PF2ECM.Revision.Disabled")}</p>${ctx.recover ? this.#renderMarkers() : ""}</div>`.text;
    const { step } = this.#view;
    const body = step === "skillList" ? this.#renderSkillList() : step === "skillTo" ? this.#renderSkillTo() : step === "undo" ? this.#renderUndo() : step === "slots" ? this.#renderSlots() : step === "pick" ? this.#renderPick() : step === "review" ? await this.#renderReview() : step === "result" ? this.#renderResult() : this.#renderActors();
    return html`<div class="pf2e-cm-body"><p class="pf2e-cm-note">${t("PF2ECM.Revision.Intro")}</p>${body}</div>`.text;
  }

  /** R6: a revision that did not finish. A running one waits, a stuck one is undone (or finished) from its journal. */
  #renderMarkers() {
    const markers = revisionMarkers();
    if (!markers.length) return "";
    return html`<h3>${t("PF2ECM.Revision.Recover.Heading")}</h3><p class="pf2e-cm-muted">${t("PF2ECM.Revision.Recover.Hint")}</p>
      <ul class="pf2e-cm-list pf2e-cm-plan">${markers.map((m) => html`<li class="pf2e-cm-plan-row is-open"><span class="pf2e-cm-grow"><strong>${m.actor.name}</strong> · ${t("PF2ECM.Level", { level: m.level })}<br>
          ${m.kind === "levelUndo" ? t("PF2ECM.Revision.Undo.Marker", { level: m.level }) : m.newName ? t("PF2ECM.Revision.Draft.ToNew", { old: m.oldName, new: m.newName }) : t("PF2ECM.Revision.Draft.ToRemoved", { old: m.oldName })}<br>
          <span class="pf2e-cm-note">${t(m.state === "stuck" ? (m.phase === "RC" ? "PF2ECM.Revision.Recover.StuckFinish" : "PF2ECM.Revision.Recover.StuckUndo") : "PF2ECM.Revision.Recover.Running")}</span></span>
        ${m.state === "stuck" ? html`<button type="button" class="pf2e-cm-primary" data-action="recoverRevision" data-uuid="${m.actor.uuid}">${t(m.phase === "RC" ? "PF2ECM.Revision.Recover.Finish" : "PF2ECM.Revision.Recover.Undo")}</button>` : ""}</li>`)}</ul>`;
  }

  /** R4c: what players wrote into their plans. Each one is checked again on the real sheet before it can be applied. */
  #renderDrafts() {
    const drafts = openDrafts();
    const rows = drafts.map(({ actor, user, draft }) => {
      const note = this.#draftNotes.get(`${actor.uuid}|${draft.oldItemId}|${user.id}`);
      // The old name comes from the sheet; the new one is what the player wrote and is replaced by the checked row at "Prüfen".
      const oldName = actor.items?.get?.(draft.oldItemId)?.name ?? draft.oldName;
      const text = draft.kind === DRAFT_KIND.SWAP ? t("PF2ECM.Revision.Draft.ToNew", { old: oldName, new: draft.newFeat.name }) : t("PF2ECM.Revision.Draft.ToRemoved", { old: oldName });
      return html`<li class="pf2e-cm-plan-row"><span class="pf2e-cm-grow"><strong>${actor.name}</strong> · ${t("PF2ECM.Level", { level: draft.level })}<br>${text}<br>
          <span class="pf2e-cm-muted">${t("PF2ECM.Revision.Draft.Gm.From", { user: user.name })}</span>
          ${note ? html`<br><span class="pf2e-cm-note">${t(`PF2ECM.Revision.Draft.Gm.State.${note}`)}</span>` : ""}</span>
        <button type="button" data-action="checkDraft" data-uuid="${actor.uuid}" data-item="${draft.oldItemId}" data-user="${user.id}">${t("PF2ECM.Revision.Draft.Gm.Check")}</button>
        <button type="button" data-action="rejectDraft" data-uuid="${actor.uuid}" data-item="${draft.oldItemId}" data-user="${user.id}">${t("PF2ECM.Revision.Draft.Gm.Reject")}</button></li>`;
    });
    return html`<h3>${t("PF2ECM.Revision.Draft.Gm.Heading")}</h3>${rows.length ? html`<ul class="pf2e-cm-list pf2e-cm-plan">${rows}</ul>` : html`<p class="pf2e-cm-muted">${t("PF2ECM.Revision.Draft.Gm.None")}</p>`}`;
  }

  #renderActors() {
    const actors = groupActors().filter((a) => actorLevel(a) >= 2);
    if (!actors.length) return html`<p>${t("PF2ECM.Setup.NoCharacters")}</p>`;
    const edits = reachedEditsEnabled();
    return html`${this.#renderMarkers()}${levelUndoEnabled() ? this.#renderUndoList(actors) : ""}${edits ? this.#renderDrafts() : ""}${edits ? this.#renderSkillActors(actors) : ""}${edits ? html`<h3>${t("PF2ECM.Revision.Title")}</h3><ul class="pf2e-cm-list">${actors.map((a) => html`<li><button type="button" class="pf2e-cm-row" data-action="pickActor" data-uuid="${a.uuid}">
      <span class="pf2e-cm-grow"><strong>${a.name}</strong><br><span class="pf2e-cm-muted">${t("PF2ECM.Level", { level: actorLevel(a) })}</span></span></button></li>`)}</ul>` : ""}`;
  }

  /** R8a: move a skill increase of a reached level to another skill. */
  #renderSkillActors(actors) {
    return html`<h3>${t("PF2ECM.Revision.Skill.Heading")}</h3>
      <ul class="pf2e-cm-list">${actors.map((a) => html`<li><button type="button" class="pf2e-cm-row" data-action="pickSkillActor" data-uuid="${a.uuid}">
        <span class="pf2e-cm-grow"><strong>${a.name}</strong></span></button></li>`)}</ul>`;
  }

  #renderSkillList() {
    const actor = this.#actor();
    if (!actor) return html`<p>${t("PF2ECM.Revision.Gone")}</p>`;
    const levels = getSetting(SETTING.SYNC_LEDGER)?.[actor.uuid]?.levels ?? {};
    const rows = Object.entries(levels)
      .filter(([level]) => Number(level) >= 2 && Number(level) <= actorLevel(actor))
      .flatMap(([level, entry]) => (entry.skillIncreases ?? []).map((i) => ({ level: Number(level), skill: i.skill, toRank: i.toRank })))
      .filter((r) => SKILLS.includes(r.skill))
      .sort((a, b) => a.level - b.level);
    return html`<h3>${actor.name}</h3>
      ${rows.length ? html`<ul class="pf2e-cm-list">${rows.map((r) => html`<li class="pf2e-cm-plan-row"><span class="pf2e-cm-grow"><span class="pf2e-cm-muted">${t("PF2ECM.Level", { level: r.level })}</span><br><strong>${skillLabel(r.skill)}</strong></span>
        <button type="button" data-action="pickIncrease" data-level="${r.level}" data-skill="${r.skill}">${t("PF2ECM.Revision.Replace")}</button></li>`)}</ul>` : html`<p>${t("PF2ECM.Revision.Skill.None")}</p>`}
      <div class="pf2e-cm-actions"><button type="button" data-action="back">${t("PF2ECM.Plan.Back")}</button></div>`;
  }

  #renderSkillTo() {
    const actor = this.#actor();
    if (!actor) return html`<p>${t("PF2ECM.Revision.Gone")}</p>`;
    const { level, from } = this.#view;
    const rows = SKILLS.filter((s) => s !== from).map((to) => ({ to, preview: previewSkillSwap(actor, { kind: "skillSwap", level, from, to }) }));
    return html`<h3>${actor.name}</h3><p><strong>${t("PF2ECM.Level", { level })} · ${skillLabel(from)}</strong> → ?</p>
      <ul class="pf2e-cm-list">${rows.map(({ to, preview }) => html`<li class="pf2e-cm-plan-row"><span class="pf2e-cm-grow"><strong>${skillLabel(to)}</strong>
          ${preview.verdict.ok ? "" : html`<br><span class="pf2e-cm-muted">${preview.verdict.reasons.map((r) => reasonText(r.code) + (r.items?.length ? ` (${r.items.join(", ")})` : "")).join(" · ")}</span>`}</span>
        <button type="button" data-action="pickSkillTo" data-skill="${to}" ${preview.verdict.ok && !this.#busy ? "" : "disabled"}>${t("PF2ECM.Revision.Apply")}</button></li>`)}</ul>
      <div class="pf2e-cm-actions"><button type="button" data-action="back" ${this.#busy ? "disabled" : ""}>${t("PF2ECM.Plan.Back")}</button></div>`;
  }

  /** R7: the characters whose top level can be taken back (ADR-004). */
  #renderUndoList(actors) {
    return html`<h3>${t("PF2ECM.Revision.Undo.Heading")}</h3><p class="pf2e-cm-muted">${t("PF2ECM.Revision.Undo.Hint")}</p>
      <ul class="pf2e-cm-list">${actors.map((a) => html`<li><button type="button" class="pf2e-cm-row" data-action="pickUndo" data-uuid="${a.uuid}">
        <span class="pf2e-cm-grow"><strong>${a.name}</strong><br><span class="pf2e-cm-muted">${t("PF2ECM.Revision.Undo.Button", { level: actorLevel(a) })}</span></span></button></li>`)}</ul>`;
  }

  #renderUndo() {
    const actor = this.#actor();
    if (!actor) return html`<p>${t("PF2ECM.Revision.Gone")}</p>`;
    const back = html`<div class="pf2e-cm-actions"><button type="button" data-action="back" ${this.#busy ? "disabled" : ""}>${t("PF2ECM.Plan.Back")}</button></div>`;
    const preview = previewLevelUndo(actor);
    const { verdict } = preview;
    const to = preview.level - 1;
    return html`<h3>${actor.name}</h3><p><strong>${t("PF2ECM.Revision.Undo.Review", { level: preview.level, to })}</strong></p>
      ${preview.deleteNames.length ? html`<p>${t("PF2ECM.Revision.Deletes")} ${preview.deleteNames.join(", ")}</p>` : ""}
      ${verdict.ok ? html`<p class="pf2e-cm-tag is-done">${t("PF2ECM.Revision.VerdictOk")}</p>
        <p class="pf2e-cm-muted">${t("PF2ECM.Revision.Undo.HpNote", { value: preview.hp.value ?? "?", max: preview.hp.max ?? "?" })}</p>
        <p class="pf2e-cm-muted">${t("PF2ECM.Revision.Undo.TargetNote", { to })}</p>`
        : html`<p class="pf2e-cm-note">${t("PF2ECM.Revision.VerdictNo")}</p><ul>${verdict.reasons.map((r) => html`<li>${reasonText(r.code)}${r.items?.length ? ` (${r.items.join(", ")})` : ""}</li>`)}</ul>`}
      <div class="pf2e-cm-actions">
        <button type="button" class="pf2e-cm-primary" data-action="applyUndo" ${verdict.ok && !this.#busy ? "" : "disabled"}>${t(this.#busy ? "PF2ECM.Revision.Applying" : "PF2ECM.Revision.Undo.Apply")}</button>
        ${back}
      </div>`;
  }

  #renderSlots() {
    const actor = this.#actor();
    if (!actor) return html`<p>${t("PF2ECM.Revision.Gone")}</p>`;
    const slots = reachedFeatSlots(actor);
    return html`<h3>${actor.name}</h3>
      ${slots.length ? html`<ul class="pf2e-cm-list">${slots.map((s) => html`<li class="pf2e-cm-plan-row"><span class="pf2e-cm-grow"><span class="pf2e-cm-muted">${t("PF2ECM.Level", { level: s.level })} · ${t(`PF2ECM.Revision.Slot.${s.type}`)}</span><br><strong>${s.name}</strong></span>
        <button type="button" data-action="pickSlot" data-item="${s.itemId}">${t("PF2ECM.Revision.Replace")}</button>
        <button type="button" data-action="removeSlot" data-item="${s.itemId}">${t("PF2ECM.Revision.Remove")}</button></li>`)}</ul>` : html`<p>${t("PF2ECM.Revision.NoSlots")}</p>`}
      <div class="pf2e-cm-actions"><button type="button" data-action="back">${t("PF2ECM.Plan.Back")}</button></div>`;
  }

  #renderPick() {
    const c = this.#candidates;
    const back = html`<div class="pf2e-cm-actions"><button type="button" data-action="back">${t("PF2ECM.Plan.Back")}</button></div>`;
    if (!c) return html`<p>${t("PF2ECM.Revision.Loading")}</p>${back}`;
    if (c.error) return html`<p class="pf2e-cm-note">${reasonText(c.error)}</p>${back}`;
    const ok = c.rows.filter((r) => r.selectable);
    const shown = searchRows(ok, this.#view.search ?? "").slice(0, SHOWN);
    return html`<p><strong>${c.slot.name}</strong> · ${t("PF2ECM.Level", { level: c.slot.level })}</p>
      <input type="search" name="search" value="${this.#view.search ?? ""}" placeholder="${t("PF2ECM.Revision.Search")}">
      <p class="pf2e-cm-muted">${t("PF2ECM.Revision.Hidden", { count: c.rows.length - ok.length })}</p>
      ${shown.length ? html`<ul class="pf2e-cm-list">${shown.map((r) => html`<li><button type="button" class="pf2e-cm-row" data-action="pickFeat" data-uuid="${r.uuid}">
        <span class="pf2e-cm-grow"><strong>${r.name}</strong><br><span class="pf2e-cm-muted">${t("PF2ECM.Level", { level: r.level })}</span></span></button></li>`)}</ul>` : html`<p>${t("PF2ECM.Revision.NoCandidates")}</p>`}
      ${back}`;
  }

  async #renderReview() {
    const actor = this.#actor();
    const v = this.#view;
    if (!actor) return html`<p>${t("PF2ECM.Revision.Gone")}</p>`;
    const change = this.#change();
    const preview = previewRevision(actor, change);
    const names = (preview.scan?.deleteIds ?? []).map((id) => actor.items.get(id)?.name ?? id);
    const reasons = preview.verdict.reasons;
    return html`<p><strong>${v.oldName}</strong> → ${change.newFeat ? html`<strong>${change.newFeat.name}</strong>` : html`<em>${t("PF2ECM.Revision.Removed")}</em>`}</p>
      ${names.length ? html`<p>${t("PF2ECM.Revision.Deletes")} ${names.join(", ")}</p>` : ""}
      ${preview.verdict.ok ? html`<p class="pf2e-cm-tag is-done">${t("PF2ECM.Revision.VerdictOk")}</p>`
        : html`<p class="pf2e-cm-note">${t("PF2ECM.Revision.VerdictNo")}</p><ul>${reasons.map((r) => html`<li>${reasonText(r.code)}${r.items?.length ? ` (${r.items.join(", ")})` : ""}</li>`)}</ul>`}
      <div class="pf2e-cm-actions">
        <button type="button" class="pf2e-cm-primary" data-action="applyRevision" ${preview.verdict.ok && !this.#busy ? "" : "disabled"}>${t(this.#busy ? "PF2ECM.Revision.Applying" : "PF2ECM.Revision.Apply")}</button>
        <button type="button" data-action="back" ${this.#busy ? "disabled" : ""}>${t("PF2ECM.Plan.Back")}</button>
      </div>`;
  }

  #renderResult() {
    const r = this.#view.result;
    return html`${r.ok ? html`<p class="pf2e-cm-tag is-done">${r.level ? t("PF2ECM.Revision.Undo.Done", { level: r.level, value: r.hp?.value ?? "?", max: r.hp?.max ?? "?" }) : t("PF2ECM.Revision.Done")}</p>${r.detached?.length ? html`<p>${t("PF2ECM.Revision.Undo.Detached")} ${r.detached.join(", ")}</p>` : ""}`
      : html`<p class="pf2e-cm-note">${t("PF2ECM.Revision.Failed")}</p><ul>${(r.reasons ?? []).map((c) => html`<li>${reasonText(c)}</li>`)}</ul>${r.items?.length ? html`<p>${r.items.join(", ")}</p>` : ""}
      ${r.rolledBack === false ? html`<p class="pf2e-cm-note">${t("PF2ECM.Revision.RollbackFailed")}</p>` : r.rolledBack ? html`<p>${t("PF2ECM.Revision.RolledBack")}</p>` : ""}`}
      <div class="pf2e-cm-actions"><button type="button" data-action="closeRevision">${t("PF2ECM.Sync.Close")}</button></div>`;
  }

  #change() {
    const v = this.#view;
    const feat = v.feat;
    return {
      kind: feat ? "featSwap" : "featRemove",
      level: v.level,
      oldItemId: v.itemId,
      newFeat: feat ? { uuid: feat.uuid, key: this.#candidates?.choice?.key ?? null, name: feat.name, choiceSelections: {} } : null,
    };
  }

  _replaceHTML(result, content) {
    const top = content.querySelector(".pf2e-cm-body")?.scrollTop ?? 0;
    content.innerHTML = result;
    const body = content.querySelector(".pf2e-cm-body");
    if (body && top) body.scrollTop = top;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const search = this.element?.querySelector?.("input[name=search]");
    search?.addEventListener("input", () => {
      this.#view.search = search.value;
      const pos = search.selectionStart;
      this.render().then(() => {
        const again = this.element?.querySelector?.("input[name=search]");
        again?.focus();
        again?.setSelectionRange?.(pos, pos);
      });
    });
  }

  static #onPickActor(_event, target) {
    this.#view = { step: "slots", actorUuid: target.dataset.uuid };
    this.render();
  }

  static async #onPickSlot(_event, target) {
    const actor = this.#actor();
    const itemId = target.dataset.item;
    const slot = reachedFeatSlots(actor).find((s) => s.itemId === itemId);
    this.#view = { ...this.#view, step: "pick", itemId, level: slot?.level, oldName: slot?.name, search: "", feat: null };
    this.#candidates = null;
    this.render();
    try {
      this.#candidates = await revisionCandidates(actor, itemId);
    } catch (err) {
      console.error(`${MODULE_ID} | revision candidates`, err);
      this.#candidates = { rows: [], error: err.message };
    }
    if (this.#view.step === "pick") this.render();
  }

  static async #onPickFeat(_event, target) {
    const actor = this.#actor();
    const row = this.#candidates?.rows.find((r) => r.uuid === target.dataset.uuid);
    if (!actor || !row) return;
    // Version 1 swaps only feats without choices of their own: the writer needs every choice set before it starts.
    const classification = await inspectFeatChoices(actor, row.uuid);
    if (classification?.mode !== CHOICE_MODE.NONE) {
      ui.notifications.warn(t("PF2ECM.Revision.ChoiceOwn"));
      return;
    }
    this.#view = { ...this.#view, step: "review", feat: { uuid: row.uuid, name: row.name } };
    this.render();
  }

  static #onRemoveSlot(_event, target) {
    const actor = this.#actor();
    const slot = reachedFeatSlots(actor).find((s) => s.itemId === target.dataset.item);
    this.#view = { ...this.#view, step: "review", itemId: target.dataset.item, level: slot?.level, oldName: slot?.name, feat: null };
    this.#candidates = null;
    this.render();
  }

  static #onPickSkillActor(_event, target) {
    this.#view = { step: "skillList", actorUuid: target.dataset.uuid };
    this.render();
  }

  static #onPickIncrease(_event, target) {
    this.#view = { ...this.#view, step: "skillTo", level: Number(target.dataset.level), from: target.dataset.skill };
    this.render();
  }

  static async #onPickSkillTo(_event, target) {
    if (this.#busy) return;
    const actor = this.#actor();
    if (!actor) return;
    const { level, from } = this.#view;
    const to = target.dataset.skill;
    const confirmed = await DialogV2.confirm({
      window: { title: t("PF2ECM.Revision.Skill.ConfirmTitle") },
      content: html`<p>${t("PF2ECM.Revision.Skill.ConfirmText", { actor: actor.name, level, from: skillLabel(from), to: skillLabel(to) })}</p>`.text,
      rejectClose: false,
    });
    if (!confirmed) return;
    this.#busy = true;
    this.render();
    let result;
    try {
      result = await applySkillSwap(actor, { kind: "skillSwap", level, from, to });
    } catch (err) {
      console.error(`${MODULE_ID} | skill swap`, err);
      result = { ok: false, reasons: [err.message] };
    }
    this.#busy = false;
    this.#view = { ...this.#view, step: "result", result };
    this.render();
  }

  static #onPickUndo(_event, target) {
    this.#view = { step: "undo", actorUuid: target.dataset.uuid };
    this.render();
  }

  static async #onApplyUndo() {
    if (this.#busy) return;
    const actor = this.#actor();
    if (!actor) return;
    const level = actorLevel(actor);
    const confirmed = await DialogV2.confirm({
      window: { title: t("PF2ECM.Revision.Undo.ConfirmTitle") },
      content: html`<p>${t("PF2ECM.Revision.Undo.ConfirmText", { actor: actor.name, level, to: level - 1 })}</p>`.text,
      rejectClose: false,
    });
    if (!confirmed) return;
    this.#busy = true;
    this.render();
    let result;
    try {
      result = await undoLevel(actor);
    } catch (err) {
      console.error(`${MODULE_ID} | level undo`, err);
      result = { ok: false, reasons: [err.message] };
    }
    this.#busy = false;
    this.#view = { ...this.#view, step: "result", result };
    this.render();
  }

  static async #onRecover(_event, target) {
    const actor = fromUuidSync(target.dataset.uuid);
    if (!actor) return;
    const ok = await recoverRevision(actor.uuid);
    ui.notifications[ok ? "info" : "error"](t(ok ? "PF2ECM.Revision.Recover.Done" : "PF2ECM.Revision.Recover.Failed", { actor: actor.name }));
    this.render();
  }

  /** "Prüfen": check the draft against the real sheet; if it still holds, open the review step with the same verdict as a hand made change. */
  static async #onCheckDraft(_event, target) {
    const actor = fromUuidSync(target.dataset.uuid);
    const entry = actor ? openDrafts().find((d) => d.actor.uuid === actor.uuid && d.draft.oldItemId === target.dataset.item && d.user.id === target.dataset.user) : null;
    if (!entry) return this.render();
    const { draft } = entry;
    const key = `${actor.uuid}|${draft.oldItemId}|${entry.user.id}`;
    let status;
    try {
      status = await checkDraft(actor, draft);
    } catch (err) {
      console.error(`${MODULE_ID} | revision draft`, err);
      this.#draftNotes.set(key, "gone");
      return this.render();
    }
    if (!status.change) {
      this.#draftNotes.set(key, status.reason ?? status.state);
      return this.render();
    }
    this.#draftNotes.delete(key);
    this.#candidates = status.candidates;
    this.#view = {
      step: "review",
      actorUuid: actor.uuid,
      itemId: draft.oldItemId,
      level: status.slot.level,
      oldName: status.slot.name,
      feat: status.row ? { uuid: status.row.uuid, name: status.row.name } : null,
      fromDraft: entry.user.id,
    };
    this.render();
  }

  static async #onRejectDraft(_event, target) {
    const actor = fromUuidSync(target.dataset.uuid);
    if (!actor) return;
    const entry = openDrafts().find((d) => d.actor.uuid === actor.uuid && d.draft.oldItemId === target.dataset.item && d.user.id === target.dataset.user);
    const confirmed = await DialogV2.confirm({
      window: { title: t("PF2ECM.Revision.Draft.Gm.Reject") },
      content: html`<p>${t("PF2ECM.Revision.Draft.Gm.RejectConfirm", { old: entry?.draft.oldName ?? "", actor: actor.name })}</p>`.text,
      rejectClose: false,
    });
    if (!confirmed) return;
    await dropDraft(actor, target.dataset.item, entry?.user);
    this.render();
  }

  static #onBack() {
    if (this.#view.step === "skillTo") {
      this.#view = { step: "skillList", actorUuid: this.#view.actorUuid };
      return this.render();
    }
    if (this.#view.step === "skillList" || this.#view.step === "undo") {
      this.#view = { step: "actors" };
      return this.render();
    }
    if (this.#view.fromDraft) {
      this.#view = { step: "actors" };
      this.#candidates = null;
      return this.render();
    }
    const step = this.#view.step;
    this.#view = { ...this.#view, step: step === "review" ? (this.#view.feat ? "pick" : "slots") : step === "pick" ? "slots" : "actors" };
    if (this.#view.step === "actors") this.#view = { step: "actors" };
    this.render();
  }

  static async #onApply() {
    if (this.#busy) return;
    const actor = this.#actor();
    if (!actor) return;
    const confirmed = await DialogV2.confirm({
      window: { title: t("PF2ECM.Revision.Confirm.Title") },
      content: html`<p>${t("PF2ECM.Revision.Confirm.Text", { old: this.#view.oldName, actor: actor.name })}</p>`.text,
      rejectClose: false,
    });
    if (!confirmed) return;
    this.#busy = true;
    this.render();
    let result;
    try {
      result = await applyRevision(actor, this.#change());
      // The wish is handled once the sheet holds it; a failed attempt keeps it for another look.
      if (result.ok && this.#view.fromDraft) await dropDraft(actor, this.#view.itemId, game.users.get(this.#view.fromDraft)).catch((err) => console.error(`${MODULE_ID} | revision draft`, err));
    } catch (err) {
      console.error(`${MODULE_ID} | revision`, err);
      result = { ok: false, reasons: [err.message] };
    }
    this.#busy = false;
    this.#view = { ...this.#view, step: "result", result };
    this.render();
  }

  static #onClose() {
    this.close();
  }

  async close(options) {
    if (this.#busy) return this;
    if (RevisionApp.instance === this) RevisionApp.instance = null;
    return super.close?.(options);
  }
}
