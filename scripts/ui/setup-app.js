import { MODULE_ID } from "../core/constants.js";
import { html } from "../core/html.js";
import { SETTING, getSetting, setSetting } from "../foundry/settings.js";
import { characterActors, playerOwners, actorLevel } from "../foundry/actors.js";
import { recordLevels } from "../foundry/gm.js";

const { ApplicationV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/**
 * GM setup (SET-001, SET-003). Reads users and actors, changes neither.
 * Source and variant selection (SET-004, SET-005) follows in a later gate.
 */
export class SetupApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-setup`,
    classes: [MODULE_ID, `${MODULE_ID}-setup`],
    tag: "section",
    window: { title: "PF2ECM.Setup.Title", resizable: true },
    position: { width: 560, height: 640 },
    actions: {
      complete: SetupApp.#onComplete,
      reopen: SetupApp.#onReopen,
    },
  };

  async _prepareContext() {
    const users = game.users.filter((u) => !u.isGM);
    const actors = characterActors().map((actor) => ({
      name: actor.name,
      level: actorLevel(actor),
      owners: playerOwners(actor).map((u) => u.name),
    }));
    const usersWithout = users.filter((u) => !characterActors().some((a) => playerOwners(a).includes(u)));
    return { setup: getSetting(SETTING.SETUP), users, actors, usersWithout };
  }

  async _renderHTML(ctx) {
    const done = ctx.setup.complete;
    return html`
      <div class="pf2e-cm-body">
        <p class="pf2e-cm-note">${t("PF2ECM.Setup.Intro")}</p>
        <h2>${t("PF2ECM.Setup.Sources")}</h2>
        <p class="pf2e-cm-muted">${t("PF2ECM.Setup.SourcesLater")}</p>
        <h2>${t("PF2ECM.Setup.Characters")}</h2>
        ${ctx.actors.length
          ? html`<ul class="pf2e-cm-list">
              ${ctx.actors.map(
                (a) => html`<li>
                  <span class="pf2e-cm-grow">${a.name}</span>
                  <span>${t("PF2ECM.Level", { level: a.level })}</span>
                  <span class="pf2e-cm-muted">${a.owners.join(", ") || t("PF2ECM.Setup.NoOwner")}</span>
                </li>`,
              )}
            </ul>`
          : html`<p>${t("PF2ECM.Setup.NoCharacters")}</p>`}
        ${ctx.usersWithout.length
          ? html`<p class="pf2e-cm-note">${t("PF2ECM.Setup.UsersWithout", { names: ctx.usersWithout.map((u) => u.name).join(", ") })}</p>`
          : ""}
        <h2>${t("PF2ECM.Setup.Finish")}</h2>
        <p>${t("PF2ECM.Setup.FinishHint")}</p>
        <div class="pf2e-cm-actions">
          ${done
            ? html`<p class="pf2e-cm-ok">${t("PF2ECM.Setup.Done")}</p>
                <button type="button" data-action="reopen">${t("PF2ECM.Setup.Reopen")}</button>`
            : html`<button type="button" class="pf2e-cm-primary" data-action="complete">${t("PF2ECM.Setup.Complete")}</button>`}
        </div>
      </div>`.text;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  static async #onComplete() {
    await recordLevels();
    const setup = getSetting(SETTING.SETUP);
    await setSetting(SETTING.SETUP, { ...setup, complete: true, revision: setup.revision + 1, completedAt: Date.now() });
    ui.notifications.info(t("PF2ECM.Setup.Done"));
    this.render();
  }

  static async #onReopen() {
    const setup = getSetting(SETTING.SETUP);
    await setSetting(SETTING.SETUP, { ...setup, complete: false, revision: setup.revision + 1 });
    this.render();
  }
}
