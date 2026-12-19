import { MODULE_ID } from "../core/constants.js";
import { html } from "../core/html.js";
import { reportHtml } from "../core/sync-ledger.js";
import { raiseTarget } from "../core/target-level.js";
import { SETTING, getSetting, setSetting } from "../foundry/settings.js";
import { actorLevel } from "../foundry/actors.js";
import { syncPreviewFor } from "../foundry/planning.js";
import { onFeatChoicesLoaded } from "../foundry/feat-choices.js";
import { commitEnabled } from "../foundry/commit.js";
import { syncCandidates, syncAll, groupActors, isActiveGM } from "../foundry/sync.js";
import { renderSyncPreview } from "./target-app.js";
import { reportLabels, choiceLabel } from "./choice-text.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));


/**
 * The GM's sync window (ADR-003, M3 S2): preview per character with a tick (default on), then
 * "Übernehmen" writes one character after the other and shows what was written. Only the active GM.
 */
export class SyncApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-sync`,
    classes: [MODULE_ID, `${MODULE_ID}-sync`],
    tag: "section",
    window: { title: "PF2ECM.Sync.Title", resizable: true },
    position: { width: 600, height: 760 },
    actions: {
      runSync: SyncApp.#onRun,
      closeSync: SyncApp.#onClose,
    },
  };

  static instance = null;

  /** uuid -> ticked; set on first sight, then kept while the window is open. */
  #ticked = new Map();
  /** uuid -> "running" | "done" | "failed" while and after running. */
  #progress = new Map();
  /** Reports after the run, or null before it. */
  #reports = null;
  #running = false;
  /** Rows as they were when the run started: the candidates change while levels are written. */
  #frozen = null;
  #unsubscribe = null;

  static open() {
    const app = SyncApp.instance ?? new SyncApp();
    // A new run (macro, login) starts from a fresh preview, not from the last summary.
    app.reset();
    app.render({ force: true });
    return app;
  }

  reset() {
    if (this.#running) return;
    this.#reports = null;
    this.#progress.clear();
    this.#ticked.clear();
  }

  async _prepareContext() {
    SyncApp.instance = this;
    this.#unsubscribe ??= onFeatChoicesLoaded(() => {
      if (this.rendered && !this.#running) this.render();
    });
    if (!isActiveGM()) return { denied: true };
    if (this.#reports) return { reports: this.#reports };
    if (this.#frozen) return { rows: this.#frozen, enabled: true };
    const rows = syncCandidates().map((row) => {
      const preview = syncPreviewFor(row.actor, row.to);
      // Jules, 18.12.2026: only complete, valid levels are written; the sync stops below the first
      // level that is not ready. Nothing to write at all: ticked off and locked.
      const blockedAt = preview?.blockedAt ?? null;
      const stuck = blockedAt === row.actual + 1;
      if (!this.#ticked.has(row.actor.uuid)) this.#ticked.set(row.actor.uuid, !stuck);
      return { ...row, preview, ticked: this.#ticked.get(row.actor.uuid) && !stuck, blockedAt, blocker: preview?.blocker ?? null, stuck };
    });
    this.#last = rows;
    return { rows, enabled: commitEnabled() };
  }

  /** Rows of the last render, frozen when the run starts. */
  #last = [];

  async _renderHTML(ctx) {
    if (ctx.denied) return html`<div class="pf2e-cm-body"><p>${t("PF2ECM.Sync.ActiveGMOnly")}</p></div>`.text;
    if (ctx.reports) return this.#renderReports(ctx.reports).text;
    const { rows, enabled } = ctx;
    if (!rows.length) {
      return html`<div class="pf2e-cm-body"><p>${t("PF2ECM.Sync.NothingToDo")}</p>
        <div class="pf2e-cm-actions"><button type="button" data-action="closeSync">${t("PF2ECM.Sync.Close")}</button></div></div>`.text;
    }
    const busy = this.#running;
    return html`<div class="pf2e-cm-body">
      <p class="pf2e-cm-note">${t("PF2ECM.Sync.Intro")}</p>
      ${enabled ? "" : html`<p class="pf2e-cm-note">${t("PF2ECM.Sync.Disabled")}</p>`}
      <ul class="pf2e-cm-list pf2e-cm-targets">${rows.map((row) => {
        const state = this.#progress.get(row.actor.uuid);
        return html`<li class="pf2e-cm-target">
          <label class="pf2e-cm-row">
            <input type="checkbox" name="tick" data-actor-uuid="${row.actor.uuid}" ${row.ticked ? "checked" : ""} ${busy || row.stuck ? "disabled" : ""}>
            <span class="pf2e-cm-grow"><strong>${row.actor.name}</strong><br>
              <span class="pf2e-cm-muted">${t("PF2ECM.Target.FromTo", { from: row.actual, to: row.to })}${row.preview?.user ? ` · ${t("PF2ECM.Target.PlanBy", { user: row.preview.user })}` : ""}</span></span>
            ${state ? html`<span class="pf2e-cm-tag is-${state}">${t(`PF2ECM.Sync.State.${state}`)}</span>` : ""}
          </label>
          ${row.blockedAt ? html`<p class="pf2e-cm-note">${t(row.stuck ? "PF2ECM.Sync.BlockedNext" : "PF2ECM.Sync.BlockedStop", { level: row.blockedAt, reach: row.blockedAt - 1, reason: this.#blockReason(row.blocker) })}</p>` : ""}
          ${renderSyncPreview(row.preview)}
        </li>`;
      })}</ul>
      ${busy ? html`<p class="pf2e-cm-note">${t("PF2ECM.Sync.RunningHint")}</p>` : ""}
      <div class="pf2e-cm-actions">
        <button type="button" class="pf2e-cm-primary" data-action="runSync" ${enabled && !busy ? "" : "disabled"}>${t(busy ? "PF2ECM.Sync.Running" : "PF2ECM.Sync.Apply")}</button>
        <button type="button" data-action="closeSync" ${busy ? "disabled" : ""}>${t("PF2ECM.Sync.Skip")}</button>
      </div>
    </div>`.text;
  }

  /** "Stufe ist im Plan ungültig" / "offen: Klassentalent, Fertigkeitstalent". */
  #blockReason(blocker) {
    const base = t(`PF2ECM.Reason.${blocker?.code ?? "level-incomplete"}`).replace(/[.\s]+$/, "");
    return blocker?.choices?.length ? `${base} ${blocker.choices.map(choiceLabel).join(", ")}` : base;
  }

  #renderReports(reports) {
    const labels = reportLabels();
    return html`<div class="pf2e-cm-body">
      <h2>${t("PF2ECM.Sync.Done")}</h2>
      ${reports.length ? reports.map((r) => html`<section class="pf2e-cm-sync-report">${reportHtml(r, labels)}</section>`) : html`<p>${t("PF2ECM.Sync.NoneChosen")}</p>`}
      <p class="pf2e-cm-muted">${t("PF2ECM.Sync.LogHint")}</p>
      <div class="pf2e-cm-actions"><button type="button" data-action="closeSync">${t("PF2ECM.Sync.Close")}</button></div>
    </div>`;
  }

  _replaceHTML(result, content) {
    // A redraw (setting changed, feat choices loaded in the background) must not throw the GM back to the top.
    const top = content.querySelector(".pf2e-cm-body")?.scrollTop ?? 0;
    content.innerHTML = result;
    const body = content.querySelector(".pf2e-cm-body");
    if (body && top) body.scrollTop = top;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element?.querySelector?.(".pf2e-cm-body")?.addEventListener("change", (event) => {
      const el = event.target;
      if (el.name === "tick") this.#ticked.set(el.dataset.actorUuid, el.checked);
    });
  }

  static async #onRun() {
    if (this.#running) return;
    const stuck = new Set(this.#last.filter((row) => row.stuck).map((row) => row.actor.uuid));
    const chosen = syncCandidates().filter((row) => this.#ticked.get(row.actor.uuid) === true && !stuck.has(row.actor.uuid));
    this.#running = true;
    this.#frozen = this.#last;
    this.render();
    try {
      this.#reports = await syncAll(chosen, (uuid, state) => {
        this.#progress.set(uuid, state);
        this.render();
      });
    } catch (err) {
      console.error(`${MODULE_ID} | sync`, err);
      ui.notifications.error(err.message);
    } finally {
      this.#running = false;
      this.#frozen = null;
      this.render();
    }
  }

  static #onClose() {
    this.close();
  }

  async close(options) {
    if (this.#running) return this;
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    if (SyncApp.instance === this) SyncApp.instance = null;
    return super.close?.(options);
  }
}

/**
 * At login of the active GM: when a character's target is above its sheet, ask
 * "Charaktere aktualisieren / Überspringen". Skip stores nothing; the next login asks again.
 */
export async function promptSyncOnLogin() {
  if (!isActiveGM()) return;
  if (!commitEnabled()) {
    console.info(`${MODULE_ID} | sync prompt skipped: world setting "commitInModule" is off`);
    return;
  }
  const rows = syncCandidates();
  if (!rows.length) {
    console.info(`${MODULE_ID} | sync prompt skipped: no group character has a target level above its sheet level`);
    return;
  }
  const content = html`<p>${t("PF2ECM.Sync.LoginText")}</p>
    <ul>${rows.map((r) => html`<li>${r.actor.name}: ${t("PF2ECM.Target.FromTo", { from: r.actual, to: r.to })}</li>`)}</ul>`.text;
  const choice = await DialogV2.wait({
    window: { title: t("PF2ECM.Sync.LoginTitle") },
    content,
    buttons: [
      { action: "update", label: t("PF2ECM.Sync.Update"), default: true },
      { action: "skip", label: t("PF2ECM.Sync.Skip") },
    ],
    rejectClose: false,
  });
  if (choice === "update") SyncApp.open();
}

/**
 * Macro "Stufenaufstieg": "Möchtest du [Charakter] oder der Gruppe einen Stufenaufstieg geben?"
 * Raises the target by one (core/target-level.js raiseTarget) and opens the sync window.
 */
export async function levelUpDialog() {
  if (!isActiveGM()) {
    ui.notifications.warn(t("PF2ECM.Sync.ActiveGMOnly"));
    return;
  }
  const actors = groupActors();
  if (!actors.length) {
    ui.notifications.warn(t("PF2ECM.Setup.NoCharacters"));
    return;
  }
  const content = html`<p>${t("PF2ECM.Macro.Question")}</p>
    <select name="who">
      <option value="" selected>${t("PF2ECM.Macro.Group")}</option>
      ${actors.map((a) => html`<option value="${a.uuid}">${a.name} (${t("PF2ECM.Level", { level: actorLevel(a) })})</option>`)}
    </select>`.text;
  const who = await DialogV2.wait({
    window: { title: t("PF2ECM.Macro.Name") },
    content,
    buttons: [
      { action: "yes", label: t("PF2ECM.Macro.Yes"), default: true, callback: (_event, button) => button.form?.elements?.who?.value ?? "" },
      { action: "no", label: t("PF2ECM.Macro.No") },
    ],
    rejectClose: false,
  });
  if (who === null || who === undefined || who === "no") return;
  const sheetLevels = Object.fromEntries(actors.map((a) => [a.uuid, actorLevel(a)]));
  const next = raiseTarget(getSetting(SETTING.SYNC_TARGET), { actorUuid: who || null, sheetLevels });
  await setSetting(SETTING.SYNC_TARGET, next);
  SyncApp.open();
}
