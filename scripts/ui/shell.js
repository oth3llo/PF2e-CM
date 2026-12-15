import { MODULE_ID } from "../core/constants.js";
import { html } from "../core/html.js";
import { resolveEntry, ROUTE } from "../core/entry.js";
import { levelSlots, frontierLevel } from "../core/plan.js";
import { checkCommit, ACTOR_STATUS } from "../core/approval.js";
import { SETTING, getSetting } from "../foundry/settings.js";
import { ownedCharacters, readDraft, readPlan, actorLevel, lastOpened } from "../foundry/actors.js";
import { overviewRows, approve, revoke, recordLevels, bookApplied } from "../foundry/gm.js";

const { ApplicationV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const TABS = ["character", "development", "more"];
const MOBILE_QUERY = "(max-width: 900px), (pointer: coarse)";
/** Body class while the shell runs full-screen; styles/pf2e-cm.css fits sheets opened from it to the screen. */
export const MOBILE_BODY_CLASS = "pf2e-cm-mobile";

export function isMobileViewport() {
  return globalThis.matchMedia?.(MOBILE_QUERY).matches ?? false;
}

/**
 * Mobile application shell (UX-001, POC-MOB). One window with three tabs.
 * The shell never writes to an actor. GM actions only write world settings.
 */
export class MobileShell extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-shell`,
    classes: [MODULE_ID, `${MODULE_ID}-shell`],
    tag: "section",
    window: { title: "PF2ECM.Title", resizable: true },
    position: { width: 480, height: 760 },
    actions: {
      // Not "tab": ApplicationV2 handles data-action="tab" itself and needs a tab group.
      switchTab: MobileShell.#onTab,
      selectActor: MobileShell.#onSelectActor,
      switchActor: MobileShell.#onSwitchActor,
      openSheet: MobileShell.#onOpenSheet,
      openSetup: MobileShell.#onOpenSetup,
      approve: MobileShell.#onApprove,
      revoke: MobileShell.#onRevoke,
      acknowledge: MobileShell.#onAcknowledge,
      book: MobileShell.#onBook,
      logout: MobileShell.#onLogout,
    },
  };

  tab = "character";
  actorId = null;

  static #instance = null;
  static get instance() {
    return (MobileShell.#instance ??= new MobileShell());
  }

  /** Open full-screen on phones and tablets, as a normal window elsewhere. */
  static async open() {
    const app = MobileShell.instance;
    await app.render({ force: true });
    if (isMobileViewport()) {
      app.element.classList.add("pf2e-cm-fullscreen");
      document.body.classList.add(MOBILE_BODY_CLASS);
      app.setPosition({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
    }
    return app;
  }

  _onClose(options) {
    super._onClose?.(options);
    document.body.classList.remove(MOBILE_BODY_CLASS);
  }

  async _prepareContext() {
    const setup = getSetting(SETTING.SETUP);
    const owned = ownedCharacters();
    const entry = resolveEntry({
      isGM: game.user.isGM,
      setupComplete: setup.complete,
      ownedCharacters: owned,
      assignedCharacterId: game.user.character?.id ?? null,
      draft: readDraft(),
      lastOpenedId: lastOpened.get(),
    });
    if (entry.route === ROUTE.OPEN) this.actorId = entry.actorId;
    else if (entry.route !== ROUTE.SELECT) this.actorId = null;
    if (this.actorId && !owned.some((a) => a.id === this.actorId)) this.actorId = null;
    const actor = this.actorId ? game.actors.get(this.actorId) : null;
    return { entry, owned, actor, isGM: game.user.isGM, version: game.modules.get(MODULE_ID)?.version };
  }

  async _renderHTML(ctx) {
    const nav = html`<nav class="pf2e-cm-tabs" role="tablist">
      ${TABS.map(
        (id) => html`<button type="button" role="tab" data-action="switchTab" data-tab="${id}"
          aria-selected="${String(this.tab === id)}" class="${this.tab === id ? "active" : ""}">${t(`PF2ECM.Tab.${id}`)}</button>`,
      )}
    </nav>`;
    let body;
    if (this.tab === "more") body = this.#renderMore(ctx);
    else if (ctx.isGM) body = this.tab === "character" ? this.#renderGM(ctx) : this.#renderGMDevelopment();
    else if (this.tab === "development") body = this.#renderDevelopment(ctx);
    else body = this.#renderCharacter(ctx);
    return html`${nav}<div class="pf2e-cm-body">${body}</div>`.text;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  // ---------------------------------------------------------------- player

  #renderCharacter(ctx) {
    const { entry, owned, actor } = ctx;
    if (actor) return this.#renderActorCard(actor, owned.length > 1);
    switch (entry.route) {
      case ROUTE.SETUP_PENDING:
        return html`<p class="pf2e-cm-note">${t("PF2ECM.Entry.SetupPending")}</p>`;
      case ROUTE.OFFER_CREATION:
        return html`<h2>${t("PF2ECM.Entry.NoCharacter")}</h2>
          <p>${t("PF2ECM.Entry.CreationLater")}</p>`;
      case ROUTE.RESUME_DRAFT:
        return html`<h2>${t("PF2ECM.Entry.NoCharacter")}</h2>
          <p>${t("PF2ECM.Entry.DraftFound")}</p>
          <p class="pf2e-cm-muted">${t("PF2ECM.Entry.CreationLater")}</p>`;
      case ROUTE.SELECT:
        return html`<h2>${t("PF2ECM.Entry.Select")}</h2>
          <ul class="pf2e-cm-list">
            ${owned.map(
              (a) => html`<li>
                <button type="button" class="pf2e-cm-row ${a.id === entry.preselectId ? "preselected" : ""}"
                  data-action="selectActor" data-actor-id="${a.id}">
                  <img src="${a.img}" alt="" width="40" height="40">
                  <span class="pf2e-cm-grow">${a.name}</span>
                  <span>${t("PF2ECM.Level", { level: a.level })}</span>
                </button>
              </li>`,
            )}
          </ul>`;
      default:
        return html`<p>${t("PF2ECM.Entry.Unknown")}</p>`;
    }
  }

  #renderActorCard(actor, canSwitch) {
    return html`<div class="pf2e-cm-card">
        <img src="${actor.img}" alt="" width="96" height="96">
        <div>
          <h2>${actor.name}</h2>
          <p>${t("PF2ECM.Level", { level: actorLevel(actor) })}</p>
          <p class="pf2e-cm-muted">${[actor.ancestry?.name, actor.class?.name].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div class="pf2e-cm-actions">
        <button type="button" data-action="openSheet">${t("PF2ECM.OpenSheet")}</button>
        ${canSwitch ? html`<button type="button" data-action="switchActor">${t("PF2ECM.SwitchCharacter")}</button>` : ""}
      </div>`;
  }

  #renderDevelopment(ctx) {
    const { actor } = ctx;
    if (!actor) return html`<p class="pf2e-cm-muted">${t("PF2ECM.Development.NoActor")}</p>`;
    const level = actorLevel(actor);
    const plan = readPlan(actor);
    const slots = levelSlots(plan, level).filter((s) => s.level > level);
    const approval = getSetting(SETTING.APPROVALS)[actor.uuid] ?? null;
    const gate = checkCommit({
      approval,
      actualLevel: level,
      plan,
      appliedOperations: actor.getFlag(MODULE_ID, "appliedOperations") ?? [],
      // Preview only: conflict, confirmation and ownership are checked again at commit time (LVL-002).
      baseRevision: 0,
      currentRevision: 0,
      playerConfirmed: true,
      isOwner: actor.isOwner,
    });
    return html`<h2>${t("PF2ECM.Development.Plan")}</h2>
      <p class="pf2e-cm-muted">${t("PF2ECM.Development.Frontier", { level: frontierLevel(plan, level) ?? "-" })}</p>
      <ol class="pf2e-cm-levels">
        ${slots.map(
          (s) => html`<li class="pf2e-cm-slot is-${s.status}">
            <span class="pf2e-cm-slot-level">${s.level}</span>
            <span>${t(`PF2ECM.Slot.${s.status}`)}</span>
          </li>`,
        )}
      </ol>
      <p class="pf2e-cm-muted">${t("PF2ECM.Development.EditorLater")}</p>
      <h2>${t("PF2ECM.Development.LevelUp")}</h2>
      ${approval
        ? html`<p>${t("PF2ECM.Development.Approved", { level: approval.toLevel })}</p>`
        : html`<p>${t("PF2ECM.Development.NotApproved")}</p>`}
      <ul class="pf2e-cm-reasons">
        ${gate.reasons.map((r) => html`<li>${t(`PF2ECM.Reason.${r}`)}</li>`)}
      </ul>
      <button type="button" disabled>${t("PF2ECM.Development.Apply")}</button>
      <p class="pf2e-cm-muted">${t("PF2ECM.Development.ApplyLater")}</p>`;
  }

  // -------------------------------------------------------------------- GM

  #renderGM(ctx) {
    if (ctx.entry.route === ROUTE.GM_SETUP) {
      return html`<h2>${t("PF2ECM.Setup.Title")}</h2>
        <p>${t("PF2ECM.GM.SetupFirst")}</p>
        <button type="button" class="pf2e-cm-primary" data-action="openSetup">${t("PF2ECM.Settings.SetupMenu.Label")}</button>`;
    }
    const rows = overviewRows();
    if (!rows.length) return html`<p>${t("PF2ECM.Setup.NoCharacters")}</p>`;
    return html`<ul class="pf2e-cm-list pf2e-cm-gm">
      ${rows.map((r) => html`<li class="pf2e-cm-gm-row status-${r.status}">
        <div class="pf2e-cm-gm-head">
          <img src="${r.img}" alt="" width="40" height="40">
          <span class="pf2e-cm-grow"><strong>${r.name}</strong><br>
            <span class="pf2e-cm-muted">${r.owners.join(", ") || t("PF2ECM.Setup.NoOwner")}</span></span>
          <span>${t("PF2ECM.Level", { level: r.level })}</span>
        </div>
        <p class="pf2e-cm-status">${t(`PF2ECM.Status.${r.status}`, { level: r.toLevel ?? "", from: r.from ?? "", to: r.to ?? "" })}</p>
        <div class="pf2e-cm-actions">${this.#gmActions(r)}</div>
      </li>`)}
    </ul>`;
  }

  #gmActions(r) {
    const uuid = r.uuid;
    switch (r.status) {
      case ACTOR_STATUS.UNRECORDED:
      case ACTOR_STATUS.UNTRACKED_CHANGE:
        return html`<button type="button" data-action="acknowledge" data-uuid="${uuid}">${t("PF2ECM.GM.Acknowledge")}</button>`;
      case ACTOR_STATUS.APPROVAL_APPLIED:
        return html`<button type="button" data-action="book" data-uuid="${uuid}">${t("PF2ECM.GM.Book")}</button>`;
      case ACTOR_STATUS.APPROVAL_OPEN:
        return html`<button type="button" data-action="revoke" data-uuid="${uuid}">${t("PF2ECM.GM.Revoke")}</button>`;
      case ACTOR_STATUS.IN_SYNC:
        return r.level < 20
          ? html`<button type="button" class="pf2e-cm-primary" data-action="approve" data-uuid="${uuid}">${t("PF2ECM.GM.Approve", { level: r.level + 1 })}</button>`
          : "";
      default:
        return "";
    }
  }

  #renderGMDevelopment() {
    return html`<p class="pf2e-cm-muted">${t("PF2ECM.GM.DevelopmentLater")}</p>`;
  }

  // ------------------------------------------------------------------ more

  #renderMore(ctx) {
    return html`<dl class="pf2e-cm-facts">
        <dt>${t("PF2ECM.More.User")}</dt><dd>${game.user.name}</dd>
        <dt>${t("PF2ECM.More.Version")}</dt><dd>${ctx.version ?? "?"}</dd>
        <dt>PF2e</dt><dd>${game.system.version}</dd>
        <dt>Foundry</dt><dd>${game.version}</dd>
      </dl>
      <p class="pf2e-cm-muted">${t("PF2ECM.More.Scope")}</p>
      <div class="pf2e-cm-actions">
        ${ctx.isGM ? html`<button type="button" data-action="openSetup">${t("PF2ECM.Settings.SetupMenu.Label")}</button>` : ""}
        <button type="button" data-action="logout">${t("PF2ECM.More.Logout")}</button>
      </div>`;
  }

  // --------------------------------------------------------------- actions

  static #onTab(_event, target) {
    this.tab = target.dataset.tab;
    this.render();
  }

  static #onSelectActor(_event, target) {
    this.actorId = target.dataset.actorId;
    lastOpened.set(this.actorId);
    this.render();
  }

  static #onSwitchActor() {
    this.actorId = null;
    this.tab = "character";
    this.render();
  }

  static #onOpenSheet() {
    game.actors.get(this.actorId)?.sheet.render(true);
  }

  static async #onOpenSetup() {
    const { SetupApp } = await import("./setup-app.js");
    new SetupApp().render({ force: true });
  }

  static async #onApprove(_event, target) {
    await guarded(() => approve(target.dataset.uuid));
  }

  static async #onRevoke(_event, target) {
    await guarded(() => revoke(target.dataset.uuid));
  }

  static async #onAcknowledge(_event, target) {
    await guarded(() => recordLevels({ actorUuids: [target.dataset.uuid] }));
  }

  static async #onBook(_event, target) {
    await guarded(async () => bookApplied(await fromUuid(target.dataset.uuid)));
  }

  static #onLogout() {
    if (typeof game.logOut === "function") game.logOut();
    else window.location.href = foundry.utils.getRoute("join");
  }
}

async function guarded(fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`${MODULE_ID} |`, err);
    ui.notifications.error(err.message);
  }
}
