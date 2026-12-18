import { MODULE_ID, MAX_LEVEL } from "../core/constants.js";
import { html } from "../core/html.js";
import { SETTING, getSetting, setSetting } from "../foundry/settings.js";
import { characterActors, playerOwners, actorLevel } from "../foundry/actors.js";
import { syncPreviewFor } from "../foundry/planning.js";
import { onFeatChoicesLoaded } from "../foundry/feat-choices.js";
import { TARGET_MODE, normalizeTarget, targetLevelFor, withTarget } from "../core/target-level.js";
import { choiceLabel, selectionText } from "./choice-text.js";

const { ApplicationV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** The group: character actors with at least one player owner. */
export function groupActors() {
  return characterActors().filter((actor) => playerOwners(actor).length > 0);
}

/**
 * Target levels for the GM's sync (M3, S1, Jules 16.12.2026): one level for the group or one per
 * character, and a read-only preview of what the sync would write. Writes only the world setting.
 */
export class TargetApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-target`,
    classes: [MODULE_ID, `${MODULE_ID}-target`],
    tag: "section",
    window: { title: "PF2ECM.Target.Title", resizable: true },
    position: { width: 600, height: 720 },
  };

  /** The open window, so world changes and loaded feat choices redraw it. */
  static instance = null;
  #unsubscribe = null;

  async _prepareContext() {
    TargetApp.instance = this;
    // Feat choices are classified in the background; a planned feat missing its inner choice only
    // shows as open once that is known.
    this.#unsubscribe ??= onFeatChoicesLoaded(() => {
      if (this.rendered) this.render();
    });
    if (!game.user.isGM) return { target: normalizeTarget(null), rows: [], denied: true };
    const target = normalizeTarget(getSetting(SETTING.SYNC_TARGET));
    const rows = groupActors().map((actor) => {
      const actual = actorLevel(actor);
      const to = targetLevelFor(target, actor.uuid, actual);
      return { actor, actual, own: target.perActor[actor.uuid] ?? null, to, preview: to > actual ? syncPreviewFor(actor, to) : null };
    });
    return { target, rows };
  }

  #levelSelect(name, value, { actorUuid = "" } = {}) {
    const options = [html`<option value="" ${value == null ? "selected" : ""}>${t("PF2ECM.Target.None")}</option>`];
    for (let level = 1; level <= MAX_LEVEL; level += 1) {
      options.push(html`<option value="${level}" ${value === level ? "selected" : ""}>${t("PF2ECM.Level", { level })}</option>`);
    }
    return html`<select name="${name}" data-actor-uuid="${actorUuid}">${options}</select>`;
  }

  #renderPreview(row) {
    const p = row.preview;
    if (!p) return html`<p class="pf2e-cm-muted">${t("PF2ECM.Target.NothingToDo")}</p>`;
    if (p.error) return html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.Error", { error: p.error })}</p>`;
    if (!p.classKnown) return html`<p class="pf2e-cm-muted">${t("PF2ECM.Choices.NoClass")}</p>`;
    return html`<ul class="pf2e-cm-preview">${p.levels.map(
      (l) => html`<li><strong>${t("PF2ECM.Level", { level: l.level })}</strong>
        ${l.state ? html` <span class="pf2e-cm-tag is-${l.state}">${t(`PF2ECM.Slot.${l.state}`)}</span>` : ""}
        ${l.state === "invalid" || l.state === "stale" ? html`<p class="pf2e-cm-note">${t("PF2ECM.Target.CheckLevel")}</p>` : ""}
        <ul>
          ${l.picks.map((c) => html`<li>${choiceLabel(c)}: ${selectionText(c)}</li>`)}
          ${l.open.map((c) => html`<li class="pf2e-cm-open-choice">${t("PF2ECM.Target.Open", { label: choiceLabel(c) })}</li>`)}
          ${l.desktop.map((c) => html`<li class="pf2e-cm-muted">${t("PF2ECM.Target.Desktop", { label: choiceLabel(c) })}</li>`)}
          ${l.picks.length + l.open.length + l.desktop.length === 0 ? html`<li class="pf2e-cm-muted">${t("PF2ECM.Target.LevelOnly")}</li>` : ""}
        </ul></li>`,
    )}</ul>
    ${p.openCount ? html`<p class="pf2e-cm-note">${t("PF2ECM.Target.OpenNote", { count: p.openCount })}</p>` : ""}`;
  }

  async _renderHTML(ctx) {
    if (ctx.denied) return html`<div class="pf2e-cm-body"><p>${t("PF2ECM.Target.GMOnly")}</p></div>`.text;
    const { target, rows } = ctx;
    const group = target.mode === TARGET_MODE.GROUP;
    return html`<div class="pf2e-cm-body">
      <p class="pf2e-cm-note">${t("PF2ECM.Target.Intro")}</p>
      <fieldset class="pf2e-cm-mode">
        <label><input type="radio" name="mode" value="group" ${group ? "checked" : ""}> ${t("PF2ECM.Target.ModeGroup")}</label>
        <label><input type="radio" name="mode" value="character" ${group ? "" : "checked"}> ${t("PF2ECM.Target.ModeCharacter")}</label>
      </fieldset>
      ${group ? html`<label class="pf2e-cm-row">${t("PF2ECM.Target.GroupLevel")} ${this.#levelSelect("groupLevel", target.groupLevel)}</label>` : ""}
      ${rows.length
        ? html`<ul class="pf2e-cm-list pf2e-cm-targets">${rows.map(
            (row) => html`<li class="pf2e-cm-target">
              <div class="pf2e-cm-row">
                <span class="pf2e-cm-grow"><strong>${row.actor.name}</strong><br>
                  <span class="pf2e-cm-muted">${t("PF2ECM.Target.FromTo", { from: row.actual, to: row.to })}${row.preview?.user ? ` · ${t("PF2ECM.Target.PlanBy", { user: row.preview.user })}` : ""}</span></span>
                ${group ? "" : this.#levelSelect("actorLevel", row.own, { actorUuid: row.actor.uuid })}
              </div>
              ${this.#renderPreview(row)}
            </li>`,
          )}</ul>`
        : html`<p>${t("PF2ECM.Setup.NoCharacters")}</p>`}
      <p class="pf2e-cm-muted">${t("PF2ECM.Target.PreviewOnly")}</p>
    </div>`.text;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element?.querySelector?.(".pf2e-cm-body")?.addEventListener("change", (event) => this.#onChange(event));
  }

  #onChange(event) {
    const el = event.target;
    let change = null;
    if (el.name === "mode") change = { mode: el.value };
    else if (el.name === "groupLevel") change = { groupLevel: el.value };
    else if (el.name === "actorLevel") change = { actorUuid: el.dataset.actorUuid, level: el.value };
    if (!change) return;
    // One write at a time: a second change waits for the first, so it builds on the stored value.
    this.#writing = (this.#writing ?? Promise.resolve()).then(() => this.#write(change));
  }

  #writing = null;

  async #write(change) {
    const next = withTarget(getSetting(SETTING.SYNC_TARGET), change);
    try {
      await setSetting(SETTING.SYNC_TARGET, next);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      ui.notifications.error(err.message);
    }
    this.render();
  }

  async close(options) {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    if (TargetApp.instance === this) TargetApp.instance = null;
    return super.close?.(options);
  }
}
