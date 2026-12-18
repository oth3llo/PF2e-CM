import { shellAllowed } from "../core/shell-access.js";
import { MODULE_ID } from "../core/constants.js";
import { html, raw } from "../core/html.js";
import { resolveEntry, ROUTE } from "../core/entry.js";
import { ACTOR_STATUS, isApprovalCurrent } from "../core/approval.js";
import { SETTING, getSetting } from "../foundry/settings.js";
import { descriptionHtml } from "../foundry/enrich.js";
import { ClassRegistry } from "../core/leveler/classes/registry.js";
import { ownedCharacters, readDraft, actorLevel, actorRevision, lastOpened } from "../foundry/actors.js";
import { planContext, previewChange, storeLevels, reachedLevels, featCatalog, archetypeGates, languageList, prepareFeatNames, featNamesReady } from "../foundry/planning.js";
import {
  featOptions,
  skillIncreaseOptions,
  applyChoice,
  intBonusCount,
  intBonusSkillOptions,
  intBonusLanguageOptions,
  filterRows,
  maxRowLevel,
  rowRarities,
  rowTraits,
  BOOST_ATTRIBUTES,
} from "../core/level-choices.js";
import { CHOICE_MODE, applyChoiceModes } from "../core/feat-choices.js";
import { needsConfirmation } from "../core/plan-consequences.js";
import { choiceLabel, selectionText, rankLabel, configLabel, skillLabel, attributeLabel } from "./choice-text.js";
import { englishPrerequisitesInfo } from "../core/leveler/prerequisites/english-prerequisites.js";
import {
  cachedFeatChoices,
  inspectFeatChoices,
  choiceOptions,
  classifyFeats,
  unclassified,
  markFeatDesktop,
  onFeatChoicesLoaded,
} from "../foundry/feat-choices.js";
import { overviewRows, approve, revoke, recordLevels, bookApplied } from "../foundry/gm.js";
import { TXN_STATE, canAbort, PENDING_TIMEOUT_MS } from "../core/transaction.js";
import { commitEnabled, operationState, applyApprovedLevel, abortOperation, previewCommit, now } from "../foundry/commit.js";

const { ApplicationV2 } = foundry.applications.api;
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

const TABS = ["character", "development", "more"];
/** Feat rows shown at once; the search narrows the rest. */
const FEAT_LIST_LIMIT = 80;
const MOBILE_QUERY = "(max-width: 900px), (pointer: coarse)";

/**
 * Phone or tablet, upright or sideways. A narrow window or a touch screen as main pointer
 * counts; an iPad that reports itself as a Mac (Safari desktop mode, or a trackpad attached)
 * counts through its touch points. No user-agent sniffing beyond that.
 */
export function isMobileViewport() {
  if (globalThis.matchMedia?.(MOBILE_QUERY).matches) return true;
  if (globalThis.matchMedia?.(TABLET_QUERY).matches) return true;
  const nav = globalThis.navigator;
  return nav?.platform === "MacIntel" && Number(nav?.maxTouchPoints ?? 0) > 1;
}

// Touch screen present and no mouse able to hover (tablet with a keyboard cover).
const TABLET_QUERY = "(any-pointer: coarse) and (hover: none)";

/**
 * Mobile application shell (UX-001, POC-MOB). One window with three tabs.
 * GM actions only write world settings. The only actor writes are the
 * level-only commit and its abort in foundry/commit.js, off by default.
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
      openTargets: MobileShell.#onOpenTargets,
      approve: MobileShell.#onApprove,
      revoke: MobileShell.#onRevoke,
      acknowledge: MobileShell.#onAcknowledge,
      book: MobileShell.#onBook,
      applyLevel: MobileShell.#onApplyLevel,
      abortTxn: MobileShell.#onAbortTxn,
      pickChoice: MobileShell.#onPickChoice,
      closePicker: MobileShell.#onClosePicker,
      chooseFeat: MobileShell.#onChooseFeat,
      markOption: MobileShell.#onMarkOption,
      applyOption: MobileShell.#onApplyOption,
      cancelChoice: MobileShell.#onCancelChoice,
      clearChoice: MobileShell.#onClearChoice,
      chooseSkill: MobileShell.#onChooseSkill,
      toggleDraft: MobileShell.#onToggleDraft,
      saveBoosts: MobileShell.#onSaveBoosts,
      toggleLevel: MobileShell.#onToggleLevel,
      logout: MobileShell.#onLogout,
    },
  };

  tab = "character";
  #loadingCatalog = null;
  actorId = null;
  /** Open choice picker: { id, level } or null. */
  picker = null;
  /** Levels expanded in the Entwicklung list; starts with the level the character has (M1). */
  levelOpen = new Set();
  levelOpenFor = null;
  search = "";
  eligibleOnly = false;
  /** Feat picker state; all of it is reset when the picker closes (resetPicker). */
  pickerTab = "class";
  /** Marked feat uuid; undefined = untouched, then the stored selection counts as marked. */
  marked = undefined;
  expanded = new Set();
  levelOnly = false;
  rarity = "";
  traitFilter = [];
  traitsOpen = false;
  /** Enriched descriptions by feat uuid (trusted HTML), so a second look is instant. */
  #descriptions = new Map();
  #currentUuid = "";
  /**
   * Choice step after "Übernehmen" of a feat with choices of its own (L5a):
   * { uuid, feat, selections, current: { index, flag, prompt, options } | null, marked, loading } or null.
   */
  choiceStep = null;
  #classifying = null;
  #choicesSubscribed = false;
  /** Boost picker draft: { boosts, intBonusSkills, intBonusLanguages }. */
  draft = null;
  /** Feat rows of the open picker and the key they were computed for (search filters them in place). */
  #featRows = [];
  #catalog = null;
  #catalogLoad = null;
  #catalogError = null;
  #featRowsKey = null;
  /** For the empty-list hint: feats loaded in total and the class they were filtered for. */
  #catalogInfo = { size: 0, classSlug: "" };

  static #instance = null;
  static get instance() {
    return (MobileShell.#instance ??= new MobileShell());
  }

  /** Open full-screen on phones and tablets, as a normal window elsewhere. */
  static async open() {
    if (!shellAllowed({ isGM: game.user.isGM, isMobile: isMobileViewport() })) return;
    const app = MobileShell.instance;
    if (!app.#choicesSubscribed) {
      app.#choicesSubscribed = true;
      onFeatChoicesLoaded(() => app.#onChoicesLoaded());
    }
    await app.render({ force: true });
    app.#fitViewport();
    if (!app.#onResize) {
      // Rotating a tablet or resizing a window: keep full screen in step (CSS sizes it).
      app.#onResize = () => {
        if (!app.rendered) return;
        const wasMobile = app.element.classList.contains("pf2e-cm-fullscreen");
        app.#fitViewport();
        if (wasMobile !== isMobileViewport()) app.render();
      };
      globalThis.addEventListener?.("resize", app.#onResize);
      globalThis.addEventListener?.("orientationchange", app.#onResize);
    }
    return app;
  }

  #onResize = null;

  /** New classifications of feat choices arrived: rows change in place, other views draw again. */
  #onChoicesLoaded() {
    if (!this.rendered) return;
    if (this.picker) {
      const root = this.element?.querySelector?.(".pf2e-cm-picker");
      if (root && this.#applyModes()) {
        this.#refreshList(root);
        this.#syncMarks(root);
      }
      return;
    }
    this.render()?.catch?.((err) => console.error(`${MODULE_ID} |`, err));
  }

  /** Feats whose choices only work on the desktop become blocked rows (known classifications only). */
  #applyModes() {
    return applyChoiceModes(this.#featRows, (uuid) => cachedFeatChoices(uuid)?.mode ?? null);
  }

  /** Classify the listed feats in the background; the rows change when results arrive. Never blocks the picker. */
  #classifyVisible() {
    if (this.#classifying || !this.picker || this.choiceStep) return;
    const actor = this.actorId ? game.actors.get(this.actorId) : null;
    if (!actor) return;
    const shown = filterRows(this.#featRows, this.#filterOptions()).slice(0, FEAT_LIST_LIMIT).filter((r) => r.selectable);
    const todo = unclassified(shown.map((r) => r.uuid));
    if (!todo.length) return;
    this.#classifying = classifyFeats(actor, todo)
      .catch((err) => console.debug(`${MODULE_ID} | feat choices`, err))
      .finally(() => {
        this.#classifying = null;
        this.#classifyVisible();
      });
  }

  #fitViewport() {
    const mobile = isMobileViewport();
    const wasFullscreen = Boolean(this.element?.classList.contains("pf2e-cm-fullscreen"));
    this.element?.classList.toggle("pf2e-cm-fullscreen", mobile);
    if (mobile) {
      this.setPosition({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
    } else if (wasFullscreen) {
      // Back from full screen to a window: default size, centred (not stuck at the screen size).
      const { width, height } = MobileShell.DEFAULT_OPTIONS.position;
      this.setPosition({
        width,
        height,
        left: Math.max(0, Math.round((window.innerWidth - width) / 2)),
        top: Math.max(0, Math.round((window.innerHeight - height) / 2)),
      });
    }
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
    const ctx = { entry, owned, actor, isGM: game.user.isGM, version: game.modules.get(MODULE_ID)?.version };
    // Translated prerequisites (planner, GM plan overview) are read correctly once the feat
    // catalog is loaded. Never wait for it here: loading takes seconds on a phone, and
    // ApplicationV2 queues every later render (tab switches) behind this one (0.1.9 bug).
    // Render now, render again when it is there.
    const gmOverview = ctx.isGM && entry.route !== ROUTE.GM_SETUP;
    if ((gmOverview || (actor && !ctx.isGM && this.tab === "development")) && !featNamesReady() && !this.#loadingCatalog) {
      this.#loadingCatalog = prepareFeatNames().then(() => {
        if (this.rendered && !this.picker) this.render()?.catch?.((err) => console.error(`${MODULE_ID} |`, err));
      });
    }
    if (actor && !ctx.isGM && this.tab === "development") ctx.planner = await this.#preparePlanner(actor);
    return ctx;
  }

  async #preparePlanner(actor) {
    let planner;
    try {
      planner = planContext(actor);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      return { error: err.message };
    }
    const picked = this.picker ? pickedLevel(planner, this.picker.level) : null;
    const choice = picked ? picked.choices.find((c) => c.id === this.picker.id && c.supported) : null;
    if (!choice) {
      if (this.picker) this.resetPicker();
      return planner;
    }
    // The picker works on the level it was opened for; planner.level/decisions/choices are that level's.
    planner = { ...planner, ...picked };
    planner.choice = choice;
    const base = { actor, levelerPlan: planner.levelerPlan, level: planner.level, choice };
    try {
      if (choice.key) {
        // Recompute only when actor, plan or choice changed, not on every search or foreign update
        // (or when the English prerequisite table arrived after the rows were built).
        const key = [actor.id, actorRevision(actor), planner.level, choice.id, JSON.stringify(planner.levelerPlan.levels), englishPrerequisitesInfo().count].join("|");
        if (key !== this.#featRowsKey && !this.#catalog) {
          // Like Leveler's feat picker: show a loading note, load in the background and render
          // again. Waiting here would hold every other render (tabs, "Zurück") until it is done.
          if (this.#catalogError) {
            planner.pickerError = this.#catalogError;
            this.#catalogError = null;
            return planner;
          }
          this.#catalogLoad ??= Promise.all([featCatalog(), archetypeGates()])
            .then(([feats, gates]) => { this.#catalog = { feats, gates }; })
            .catch((err) => {
              console.error(`${MODULE_ID} |`, err);
              this.#catalogError = err.message;
            })
            .finally(() => {
              this.#catalogLoad = null;
              if (this.rendered) this.render()?.catch?.((err) => console.error(`${MODULE_ID} |`, err));
            });
          planner.featLoading = true;
          return planner;
        }
        if (key !== this.#featRowsKey) {
          const { feats, gates } = this.#catalog;
          this.#featRows = featOptions({ ...base, feats, gates, classDef: planner.classDef });
          this.#applyModes();
          this.#featRowsKey = key;
          this.#catalogInfo = { size: feats.length, classSlug: planner.classDef?.slug ?? "" };
        }
        planner.featRows = this.#featRows;
      } else if (choice.type === "skillIncrease") {
        planner.skillRows = skillIncreaseOptions(base);
      } else if (choice.type === "abilityBoosts") {
        this.draft ??= {
          boosts: [...(planner.decisions.abilityBoosts ?? [])],
          intBonusSkills: [...(planner.decisions.intBonusSkills ?? [])],
          intBonusLanguages: [...(planner.decisions.intBonusLanguages ?? [])],
        };
        const draftDecisions = applyChoice(planner.decisions, choice, this.draft.boosts);
        const draftPlan = structuredClone(planner.levelerPlan);
        draftPlan.levels[planner.level] = draftDecisions;
        planner.intCount = intBonusCount({ actor, levelerPlan: draftPlan, level: planner.level });
        planner.intSkills = planner.intCount ? intBonusSkillOptions({ actor, levelerPlan: draftPlan, level: planner.level }) : [];
        planner.languages = planner.intCount
          ? intBonusLanguageOptions({ actor, levelerPlan: draftPlan, level: planner.level, languages: languageList() })
          : [];
      }
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      planner.pickerError = err.message;
    }
    return planner;
  }

  #blockContentLinks = (event) => {
    const link = event.target?.closest?.(".pf2e-cm-desc a.content-link");
    if (!link || !isMobileViewport()) return;
    event.preventDefault();
    event.stopPropagation();
  };

  _onRender(context, options) {
    super._onRender?.(context, options);
    // A @UUID link in an opened description would open a sheet behind the full-screen shell on a
    // phone. Same function every render: the browser ignores a duplicate listener.
    this.element?.addEventListener?.("click", this.#blockContentLinks, true);
    const root = this.element?.querySelector?.(".pf2e-cm-picker");
    const input = root?.querySelector?.("input[name='pf2e-cm-search']");
    if (!root || !input) return;
    this.#classifyVisible();
    // Everything in the picker changes in place: a full render would steal focus (and close the
    // keyboard on iOS) and throw away the scroll position.
    let timer = null;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.search = input.value;
        this.#dropHiddenMark();
        this.#refreshList(root);
        this.#syncMarks(root);
      }, 150);
    });
    root.addEventListener("click", (event) => this.#onPickerClick(event, root));
    this.#hydrate(root);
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
    // Keep the scroll position when the same view is drawn again (world updates, back from a
    // dialog); a new tab or another picker starts at the top.
    const key = `${this.tab}|${this.picker ? `${this.picker.level}:${this.picker.id}` : ""}`;
    const scrollers = [content, content.querySelector?.(".pf2e-cm-body")].filter(Boolean);
    const tops = key === this.#scrollKey ? scrollers.map((el) => el.scrollTop) : null;
    const [prevTab, prevPicker] = (this.#scrollKey ?? "|").split("|");
    const [tab, picker] = key.split("|");
    // Opening a picker: remember where the list was. Leaving it (Übernehmen or Zurück): go back there.
    if (picker && !prevPicker && tab === prevTab) this.#listTops = scrollers.map((el) => el.scrollTop);
    const back = !picker && prevPicker && tab === prevTab ? this.#listTops : null;
    if (!picker && !prevPicker) this.#listTops = null;
    content.innerHTML = result;
    this.#scrollKey = key;
    const restore = tops ?? back;
    if (!restore) return;
    const after = [content, content.querySelector?.(".pf2e-cm-body")].filter(Boolean);
    after.forEach((el, i) => {
      if (restore[i]) el.scrollTop = restore[i];
    });
    if (back) this.#listTops = null;
  }

  #listTops = null;
  #scrollKey = null;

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

  // Phones and tablets get no link to the desktop PF2e sheet: it cannot be scrolled there
  // (Foundry test 15.12.2026). A mobile sheet is a later stage (PROD-005).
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
        ${isMobileViewport() ? "" : html`<button type="button" data-action="openSheet">${t("PF2ECM.OpenSheet")}</button>`}
        ${canSwitch ? html`<button type="button" data-action="switchActor">${t("PF2ECM.SwitchCharacter")}</button>` : ""}
      </div>`;
  }

  #renderDevelopment(ctx) {
    const { actor, planner } = ctx;
    if (!actor) return html`<p class="pf2e-cm-muted">${t("PF2ECM.Development.NoActor")}</p>`;
    if (planner?.choice) return this.#renderPicker(planner);
    const level = actorLevel(actor);
    const stored = getSetting(SETTING.APPROVALS)[actor.uuid] ?? null;
    // An approval the actor already reached stays until a GM client books it (ADR-001).
    const reached = Boolean(stored) && level >= stored.toLevel;
    const approval = stored && isApprovalCurrent(stored, level) ? stored : null;
    return html`<h2>${t("PF2ECM.Development.LevelUp")}</h2>
      ${this.#renderLevelUp(actor, { stored, approval, reached })}
      ${this.#renderLevels(actor, planner)}`;
  }

  // ------------------------------------------------------- levels 1 to 20 (M1, M2)

  /**
   * Levels 1 to 20 one below the other, collapsed; the level the character has is expanded and
   * highlighted. Reached levels show what the sheet holds, later levels are planned here.
   */
  #renderLevels(actor, planner) {
    const actual = actorLevel(actor);
    // Reset to the reached level when the character or its level changes (after a level-up the new level opens).
    if (this.levelOpenFor !== `${actor.id}@${actual}`) {
      this.levelOpenFor = `${actor.id}@${actual}`;
      this.levelOpen = new Set([actual]);
    }
    if (planner?.error) return html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.Error", { error: planner.error })}</p>`;
    const reachedList = reachedLevels(actor);
    const planned = new Map((planner?.levels ?? []).map((l) => [l.level, l]));
    const rows = [];
    for (let level = 1; level <= 20; level += 1) {
      const reached = level <= actual ? reachedList[level - 1] ?? { level, choices: [], extraFeats: [] } : null;
      rows.push(this.#renderLevel(actor, level, actual, reached, planned.get(level) ?? null, planner));
    }
    return html`<h2>${t("PF2ECM.Plan.LevelsHeading")}</h2>
      ${planner && !planner.classDef ? html`<p class="pf2e-cm-muted">${t("PF2ECM.Choices.NoClass")}</p>` : ""}
      <div class="pf2e-cm-levels">${rows}</div>
      <p class="pf2e-cm-muted">${t("PF2ECM.Plan.Hint")}</p>`;
  }

  #renderLevel(actor, level, actual, reached, planned, planner) {
    const open = this.levelOpen.has(level);
    const current = level === actual;
    let badge = "";
    if (current) badge = html`<span class="pf2e-cm-tag is-current">${t("PF2ECM.Plan.CurrentLevel")}</span>`;
    else if (reached) badge = html`<span class="pf2e-cm-tag">${t("PF2ECM.Slot.actual")}</span>`;
    else if (planned) {
      const missing = planned.choices.filter((c) => c.supported && (c.choiceMissing || (!c.selection && !c.optional))).length;
      const state = planned.state ?? (planned.choices.length ? "open" : "valid");
      badge = html`<span class="pf2e-cm-tag is-${state}">${t(`PF2ECM.Slot.${state}`)}</span>
        ${missing ? html`<span class="pf2e-cm-tag is-review">${t("PF2ECM.Plan.OpenCount", { count: missing })}</span>` : ""}`;
    }
    // Every body is rendered, closed ones hidden: toggling then works in place and keeps the scroll position.
    const body = reached ? this.#renderReachedBody(actor, reached) : this.#renderPlannedBody(planned, planner);
    return html`<section class="pf2e-cm-level ${current ? "is-current" : ""} ${open ? "is-open" : ""}">
      <button type="button" class="pf2e-cm-level-head" data-action="toggleLevel" data-level="${level}" aria-expanded="${String(open)}">
        <span class="pf2e-cm-level-title">${t("PF2ECM.Level", { level })}</span>
        <span class="pf2e-cm-grow">${badge}</span>
        <i class="pf2e-cm-chevron fa-solid ${open ? "fa-chevron-down" : "fa-chevron-right"}" aria-hidden="true"></i>
      </button>
      <div class="pf2e-cm-level-body" ${open ? "" : "hidden"}>${body}</div>
    </section>`;
  }

  /** A reached level: read only, from the sheet (changing it comes with the sync, M3). */
  #renderReachedBody(actor, reached) {
    const intro = reached.level === 1
      ? html`<p class="pf2e-cm-muted">${[actor.ancestry?.name, actor.heritage?.name, actor.background?.name, actor.class?.name].filter(Boolean).join(" · ")}</p>`
      : "";
    const rows = reached.choices.map((c) => {
      let value;
      if (c.unknownHistory) value = html`<span class="pf2e-cm-muted">${t("PF2ECM.Plan.HistoryUnknown")}</span>`;
      else if (!c.supported && !c.selection) value = html`<span class="pf2e-cm-muted">${t("PF2ECM.Plan.Desktop")}</span>`;
      else value = html`<strong>${c.selection ? this.#selectionText(c) : t("PF2ECM.Plan.NotOnSheet")}</strong>`;
      return html`<li class="pf2e-cm-plan-row is-reached"><span class="pf2e-cm-grow"><span class="pf2e-cm-muted">${this.#choiceLabel(c)}</span><br>${value}</span></li>`;
    });
    const extras = reached.extraFeats.map((f) => html`<li class="pf2e-cm-plan-row is-reached"><span class="pf2e-cm-grow"><span class="pf2e-cm-muted">${t("PF2ECM.Plan.ExtraFeat")}</span><br><strong>${f.name}</strong></span></li>`);
    const list = rows.length || extras.length
      ? html`<ul class="pf2e-cm-list pf2e-cm-plan">${rows}${extras}</ul>`
      : html`<p class="pf2e-cm-muted">${t("PF2ECM.Plan.NothingOnLevel")}</p>`;
    return html`${intro}${list}<p class="pf2e-cm-muted">${t("PF2ECM.Plan.ReachedReadOnly")}</p>`;
  }

  /** A level above the character's: plan it here, any level up to 20 (M2). */
  #renderPlannedBody(planned, planner) {
    if (!planned || !planner?.classDef) return html`<p class="pf2e-cm-muted">${t("PF2ECM.Choices.NoClass")}</p>`;
    const { level, choices, state, validation, review } = planned;
    const issues = (validation?.issues ?? [])
      .map((i) => (typeof i === "string" ? i : i?.message))
      .filter(Boolean);
    const missingNote = planned.missingChoices?.length
      ? html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.ChoicesMissingNote", { feats: planned.missingChoices.map((f) => f.name ?? "?").join("; ") })}</p>`
      : "";
    return html`${missingNote}
      ${planned.spellsOnDesktop ? html`<p class="pf2e-cm-muted">${t("PF2ECM.Plan.SpellsDesktopNote")}</p>` : ""}
      ${choices.length
        ? html`<ul class="pf2e-cm-list pf2e-cm-plan">${choices.map((c) => this.#renderChoiceRow(c, level))}</ul>`
        : html`<p class="pf2e-cm-muted">${t("PF2ECM.Choices.None", { level })}</p>`}
      ${state && issues.length
        ? html`<details class="pf2e-cm-issues"><summary>${t("PF2ECM.Plan.Issues", { count: issues.length })}</summary>
            <ul>${issues.map((m) => html`<li>${m}</li>`)}</ul></details>`
        : ""}
      ${review.length
        ? html`<div class="pf2e-cm-note"><p>${t("PF2ECM.Plan.Review")}</p>
            <ul>${review.map((r) => html`<li><strong>${nameWithChoice(r)}</strong>: ${r.prerequisites.join("; ")}</li>`)}</ul></div>`
        : ""}`;
  }

  #choiceLabel(c) {
    return choiceLabel(c);
  }

  #selectionText(c) {
    return selectionText(c);
  }

  #renderChoiceRow(c, level) {
    if (!c.supported) {
      return html`<li class="pf2e-cm-plan-row is-unsupported">
        <span class="pf2e-cm-grow">${this.#choiceLabel(c)}</span>
        <span class="pf2e-cm-muted">${t("PF2ECM.Plan.Desktop")}</span>
      </li>`;
    }
    const state = c.choiceMissing ? "is-open is-missing" : c.selection ? "is-set" : c.optional ? "is-open" : "is-open is-missing";
    return html`<li class="pf2e-cm-plan-row ${state}">
      <span class="pf2e-cm-grow"><span class="pf2e-cm-muted">${this.#choiceLabel(c)}</span><br>
        <strong>${this.#selectionText(c)}</strong>
        ${c.choiceMissing ? html`<br><span class="pf2e-cm-tag is-review">${t("PF2ECM.Plan.ChoiceMissing")}</span>` : ""}</span>
      <button type="button" data-action="pickChoice" data-choice="${c.id}" data-level="${level}">${t(c.selection ? "PF2ECM.Plan.Change" : "PF2ECM.Plan.Choose")}</button>
    </li>`;
  }

  #renderPicker(planner) {
    const c = planner.choice;
    const head = html`<div class="pf2e-cm-picker-head">
        <button type="button" data-action="closePicker">${t("PF2ECM.Plan.Back")}</button>
        <h2 class="pf2e-cm-grow">${this.#choiceLabel(c)} · ${t("PF2ECM.Level", { level: planner.level })}</h2>
      </div>`;
    if (this.choiceStep) return this.#renderChoiceStep(planner);
    if (planner.pickerError) return html`${head}<p class="pf2e-cm-note">${t("PF2ECM.Plan.Error", { error: planner.pickerError })}</p>`;
    if (planner.featLoading) return html`${head}<p class="pf2e-cm-note">${t("PF2ECM.Plan.Loading")}</p>`;
    if (c.key) return html`${head}${this.#renderFeatPicker(c, planner.featRows ?? [])}`;
    if (c.type === "skillIncrease") return html`${head}${this.#renderSkillPicker(c, planner.skillRows ?? [])}`;
    return html`${head}${this.#renderBoostPicker(c, planner)}`;
  }

  /** Choice inside the feat just taken (L5a): the prompt, the options, the same fixed bar as the feat list. */
  #renderChoiceStep(planner) {
    const step = this.choiceStep;
    const current = step.current;
    return html`<div class="pf2e-cm-picker-head">
        <button type="button" data-action="cancelChoice">${t("PF2ECM.Plan.Back")}</button>
        <h2 class="pf2e-cm-grow">${current?.prompt ?? step.feat.name}</h2>
      </div>
      <div class="pf2e-cm-choicestep">
        <p class="pf2e-cm-muted">${t("PF2ECM.Plan.ChoiceFor", { feat: step.feat.name, level: planner.level })}</p>
        ${current
          ? html`<ul class="pf2e-cm-list pf2e-cm-options">
              ${current.options.map((o, i) => html`<li>
                <button type="button" class="pf2e-cm-row ${step.marked === i ? "is-marked" : ""}" data-action="markOption" data-option="${i}"
                  aria-pressed="${String(step.marked === i)}">
                  ${o.img ? html`<img src="${o.img}" alt="" width="32" height="32">` : ""}
                  <span class="pf2e-cm-grow">${o.label}</span>
                </button>
              </li>`)}
            </ul>`
          : html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.ChoiceLoading")}</p>`}
        <div class="pf2e-cm-pickerbar">
          <button type="button" data-action="cancelChoice">${t("PF2ECM.Plan.Cancel")}</button>
          <button type="button" class="pf2e-cm-primary" data-action="applyOption" ${current && step.marked !== null ? "" : "disabled"}>${t("PF2ECM.Plan.Apply")}</button>
        </div>
      </div>`;
  }

  #renderFeatPicker(c, rows) {
    this.#currentUuid = c.selection?.uuid ?? "";
    const ready = rows === this.#featRows;
    return html`<div class="pf2e-cm-picker">
      <div class="pf2e-cm-picker-tools">
        <input type="search" name="pf2e-cm-search" value="${this.search}" placeholder="${t("PF2ECM.Plan.Search")}" autocomplete="off">
      </div>
      <div class="pf2e-cm-filters">${ready ? this.#filters() : ""}</div>
      ${c.selection ? html`<button type="button" data-action="clearChoice">${t("PF2ECM.Plan.Clear")}</button>` : ""}
      <div class="pf2e-cm-featlist">${ready ? this.#featList() : ""}</div>
      <div class="pf2e-cm-pickerbar">
        <button type="button" data-action="closePicker">${t("PF2ECM.Plan.Cancel")}</button>
        <button type="button" class="pf2e-cm-primary" data-action="chooseFeat" ${this.#canApply() ? "" : "disabled"}>${t("PF2ECM.Plan.Apply")}</button>
      </div>
    </div>`;
  }

  // ------------------------------------------------- feat picker state (in place)

  /** Close the picker and forget everything it held. */
  resetPicker() {
    this.picker = null;
    this.choiceStep = null;
    this.draft = null;
    this.search = "";
    this.pickerTab = "class";
    this.marked = undefined;
    this.expanded = new Set();
    this.levelOnly = false;
    this.rarity = "";
    this.traitFilter = [];
    this.traitsOpen = false;
  }

  /** The marked feat: the one tapped, else the one already stored for this place. */
  #markedUuid() {
    return this.marked === undefined ? this.#currentUuid : this.marked;
  }

  /** A marked feat that the tab, filters or search now hide loses its mark (Übernehmen is off). */
  #dropHiddenMark() {
    const uuid = this.#markedUuid();
    if (!uuid) return;
    const shown = filterRows(this.#featRows, this.#filterOptions()).slice(0, FEAT_LIST_LIMIT);
    if (!shown.some((r) => r.uuid === uuid)) this.marked = null;
  }

  #canApply() {
    const uuid = this.#markedUuid();
    return Boolean(uuid) && this.#featRows.some((r) => r.uuid === uuid && r.selectable);
  }

  /** Tabs exist only where rows carry groups (class feats: own class and archetype). */
  #tab() {
    return this.#featRows.some((r) => r.group) ? this.pickerTab : "all";
  }

  #tabRows() {
    const tab = this.#tab();
    return tab === "all" ? this.#featRows : this.#featRows.filter((r) => r.group === tab);
  }

  /** Class names are traits too; they say nothing in a filter, nor do "general" and "skill". */
  #excludedTraits() {
    const config = globalThis.CONFIG?.PF2E?.classTraits;
    return [...ClassRegistry.getSlugs(), ...(config ? Object.keys(config) : [])];
  }

  /** Options for filterRows; a filter whose chips are hidden (nothing to choose from) is not applied. */
  #filterOptions() {
    const rows = this.#tabRows();
    const levels = new Set(rows.map((r) => r.level));
    return {
      eligibleOnly: this.eligibleOnly,
      levelOnly: this.levelOnly && levels.size > 1 ? maxRowLevel(rows) : null,
      rarity: rowRarities(rows).length > 1 ? this.rarity : "",
      traits: this.traitFilter,
      tab: this.#tab(),
      search: this.search,
    };
  }

  /**
   * State change of a picker control; the page is then updated in place (#onPickerClick).
   * Returns "expanded", "collapsed" (a feat row), "filters" (list and chips change) or null.
   */
  applyPickerAction(kind, args = {}) {
    const result = this.#applyPickerAction(kind, args);
    if (result === "filters" && kind !== "traits-open") this.#dropHiddenMark();
    return result;
  }

  #applyPickerAction(kind, { value = "", uuid = "" } = {}) {
    switch (kind) {
      case "row": {
        const row = this.#featRows.find((r) => r.uuid === uuid);
        if (!row) return null;
        if (this.expanded.has(uuid)) {
          // Collapsing keeps the mark.
          this.expanded.delete(uuid);
          return "collapsed";
        }
        this.expanded.add(uuid);
        if (row.selectable) this.marked = uuid;
        return "expanded";
      }
      case "tab":
        this.pickerTab = value;
        return "filters";
      case "eligible":
        this.eligibleOnly = !this.eligibleOnly;
        return "filters";
      case "level":
        this.levelOnly = value === "1";
        return "filters";
      case "rarity":
        this.rarity = value;
        return "filters";
      case "trait":
        this.traitFilter = this.traitFilter.includes(value) ? this.traitFilter.filter((x) => x !== value) : [...this.traitFilter, value];
        return "filters";
      case "traits-open":
        this.traitsOpen = !this.traitsOpen;
        return "filters";
      default:
        return null;
    }
  }

  #onPickerClick(event, root) {
    const el = event.target?.closest?.("[data-pick]");
    if (!el || !root.contains(el)) return;
    const result = this.applyPickerAction(el.dataset.pick, { value: el.dataset.value ?? "", uuid: el.dataset.uuid ?? "" });
    if (result === "filters") {
      this.#refreshPicker(root);
    } else if (result) {
      const item = [...root.querySelectorAll(".pf2e-cm-featitem")].find((li) => li.dataset.uuid === el.dataset.uuid);
      const button = item?.querySelector(".pf2e-cm-feat");
      if (item && button) {
        item.querySelector(".pf2e-cm-detail")?.remove();
        const open = result === "expanded";
        item.classList.toggle("is-expanded", open);
        button.setAttribute("aria-expanded", String(open));
        if (open) {
          item.insertAdjacentHTML("beforeend", this.#featDetail(this.#featRows.find((r) => r.uuid === el.dataset.uuid)).text);
          this.#hydrate(item);
        }
      }
    }
    this.#syncMarks(root);
  }

  /** Mark and the apply button follow the state without redrawing rows. */
  #syncMarks(root) {
    const marked = this.#markedUuid();
    for (const button of root.querySelectorAll(".pf2e-cm-feat")) {
      const on = Boolean(marked) && button.dataset.uuid === marked;
      button.classList.toggle("is-marked", on);
      button.setAttribute("aria-current", String(on));
    }
    const apply = root.querySelector("[data-action='chooseFeat']");
    if (apply) apply.disabled = !this.#canApply();
  }

  #refreshList(root) {
    const list = root.querySelector(".pf2e-cm-featlist");
    if (!list) return;
    list.innerHTML = this.#featList().text;
    this.#hydrate(list);
    this.#classifyVisible();
  }

  #refreshPicker(root) {
    // Replacing the chips would reset the scroll position of the trait list and drop the focus.
    const traitScroll = root.querySelector(".pf2e-cm-traitlist")?.scrollTop ?? 0;
    const active = root.ownerDocument?.activeElement;
    const focused = active && root.contains(active) && active.dataset?.pick
      ? { pick: active.dataset.pick, value: active.dataset.value ?? "" }
      : null;
    const filters = root.querySelector(".pf2e-cm-filters");
    if (filters) filters.innerHTML = this.#filters().text;
    this.#refreshList(root);
    const list = root.querySelector(".pf2e-cm-traitlist");
    if (list) list.scrollTop = traitScroll;
    if (focused) {
      const again = [...root.querySelectorAll("[data-pick]")]
        .find((el) => el.dataset.pick === focused.pick && (el.dataset.value ?? "") === focused.value);
      again?.focus?.({ preventScroll: true });
    }
  }

  /** Load the descriptions of expanded rows that are still showing their loading note. */
  #hydrate(scope) {
    for (const el of scope.querySelectorAll(".pf2e-cm-desc[data-state='loading']")) {
      const uuid = el.dataset.uuid;
      const row = this.#featRows.find((r) => r.uuid === uuid);
      const known = this.#descriptions.get(uuid);
      const ready = known !== undefined
        ? Promise.resolve(known)
        : descriptionHtml(row?.feat?.system?.description?.value).then((text) => {
            this.#descriptions.set(uuid, text);
            return text;
          });
      ready.then((text) => {
        if (!el.isConnected) return;
        el.innerHTML = text || html`<span class="pf2e-cm-muted">${t("PF2ECM.Plan.Detail.NoDescription")}</span>`.text;
        el.dataset.state = "ready";
      });
    }
  }

  /** Tabs and filter chips of the feat picker. */
  #filters() {
    const rows = this.#tabRows();
    const options = this.#filterOptions();
    const chip = (kind, value, label, pressed) => html`<button type="button" class="pf2e-cm-chip ${pressed ? "active" : ""}"
      data-pick="${kind}" data-value="${value}" aria-pressed="${String(pressed)}">${label}</button>`;
    const tabs = this.#featRows.some((r) => r.group)
      ? html`<div class="pf2e-cm-subtabs" role="tablist">${["class", "archetype", "all"].map(
          (id) => html`<button type="button" role="tab" data-pick="tab" data-value="${id}"
            aria-selected="${String(this.#tab() === id)}" class="${this.#tab() === id ? "active" : ""}">${t(`PF2ECM.Plan.Tab.${id}`)}</button>`,
        )}</div>`
      : "";
    const levels = new Set(rows.map((r) => r.level));
    const rarities = rowRarities(rows);
    const available = rowTraits(rows, { tab: "all", exclude: this.#excludedTraits() });
    const traits = [...new Set([...available, ...this.traitFilter])].sort((a, b) => traitLabel(a).localeCompare(traitLabel(b)));
    return html`${tabs}<div class="pf2e-cm-chips">
        ${chip("eligible", "", t("PF2ECM.Plan.EligibleOnly"), this.eligibleOnly)}
        ${levels.size > 1
          ? html`<span class="pf2e-cm-chipgroup" role="group" aria-label="${t("PF2ECM.Plan.Filter.Level")}">
              ${chip("level", "", t("PF2ECM.Plan.Filter.All"), options.levelOnly === null)}
              ${chip("level", "1", t("PF2ECM.Plan.Filter.OnlyLevel", { level: maxRowLevel(rows) }), options.levelOnly !== null)}</span>`
          : ""}
        ${rarities.length > 1
          ? html`<span class="pf2e-cm-chipgroup" role="group" aria-label="${t("PF2ECM.Plan.Filter.Rarity")}">
              ${chip("rarity", "", t("PF2ECM.Plan.Filter.All"), !options.rarity)}
              ${rarities.map((r) => chip("rarity", r, rarityLabel(r), options.rarity === r))}</span>`
          : ""}
        ${traits.length
          ? html`<button type="button" class="pf2e-cm-chip ${this.traitFilter.length ? "active" : ""}" data-pick="traits-open"
              aria-expanded="${String(this.traitsOpen)}">${this.traitFilter.length
                ? t("PF2ECM.Plan.Filter.TraitsCount", { count: this.traitFilter.length })
                : t("PF2ECM.Plan.Filter.Traits")}</button>`
          : ""}
      </div>
      ${this.traitsOpen && traits.length
        ? html`<div class="pf2e-cm-traitlist">${traits.map((tr) => chip("trait", tr, traitLabel(tr), this.traitFilter.includes(tr)))}</div>`
        : ""}`;
  }

  /** Count line and feat rows for the current search and filters; also used to filter in place. */
  #featList() {
    const current = this.#currentUuid;
    const marked = this.#markedUuid();
    const visible = filterRows(this.#featRows, this.#filterOptions());
    const shown = visible.slice(0, FEAT_LIST_LIMIT);
    // An empty list says what was searched in, so a test report shows whether feats loaded at all.
    const empty = visible.length === 0
      ? html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.Empty", {
          rows: this.#featRows.length,
          catalog: this.#catalogInfo.size,
          cls: this.#catalogInfo.classSlug || "-",
        })}</p>`
      : "";
    return html`<p class="pf2e-cm-muted">${t("PF2ECM.Plan.Count", { shown: shown.length, total: visible.length })}</p>${empty}
      <ul class="pf2e-cm-list pf2e-cm-feats">
        ${shown.map((r) => {
          const open = this.expanded.has(r.uuid);
          return html`<li class="pf2e-cm-featitem ${open ? "is-expanded" : ""}" data-uuid="${r.uuid}">
          <button type="button" class="pf2e-cm-feat ${r.selectable ? "" : "is-blocked"} ${r.uuid === current ? "is-current" : ""} ${r.uuid === marked ? "is-marked" : ""}"
            data-pick="row" data-uuid="${r.uuid}" aria-expanded="${String(open)}" aria-current="${String(r.uuid === marked)}">
            <span class="pf2e-cm-feat-head"><strong class="pf2e-cm-grow">${r.name}</strong>
              <span class="pf2e-cm-badge">${t("PF2ECM.Level", { level: r.level })}</span></span>
            ${r.rarity !== "common" ? html`<span class="pf2e-cm-tag rarity-${r.rarity}">${rarityLabel(r.rarity)}</span>` : ""}
            ${r.review ? html`<span class="pf2e-cm-tag is-review">${t("PF2ECM.Plan.CheckTag")}</span>
              <span class="pf2e-cm-muted">${r.unknown.join("; ")}</span>` : ""}
            ${r.selectable ? "" : html`<span class="pf2e-cm-reason">${r.blocked.map(blockedText).join("; ")}</span>`}
          </button>${open ? this.#featDetail(r) : ""}
        </li>`;
        })}
      </ul>`;
  }

  /** Opened feat row: source, prerequisites, traits, why it is blocked, and the (enriched) description. */
  #featDetail(r) {
    const system = r.feat?.system ?? {};
    const prerequisites = (system.prerequisites?.value ?? [])
      .map((e) => (typeof e === "string" ? e : e?.value))
      .filter((v) => typeof v === "string" && v.trim());
    const source = system.publication?.title;
    const description = this.#descriptions.get(r.uuid);
    return html`<div class="pf2e-cm-detail">
      ${r.traits?.length
        ? html`<p class="pf2e-cm-detail-traits"><span class="pf2e-cm-muted">${t("PF2ECM.Plan.Detail.Traits")}</span>
            ${r.traits.map((tr) => html`<span class="pf2e-cm-tag">${traitLabel(tr)}</span> `)}</p>`
        : ""}
      ${source ? html`<p class="pf2e-cm-muted">${t("PF2ECM.Plan.Detail.Source", { title: source })}</p>` : ""}
      ${prerequisites.length ? html`<p>${t("PF2ECM.Plan.Detail.Prerequisites", { text: prerequisites.join("; ") })}</p>` : ""}
      ${r.selectable ? "" : html`<p class="pf2e-cm-reason">${r.blocked.map(blockedText).join("; ")}</p>`}
      ${r.review ? html`<p class="pf2e-cm-note">${t("PF2ECM.Plan.Detail.Review", { text: r.unknown.join("; ") })}</p>` : ""}
      <div class="pf2e-cm-desc" data-uuid="${r.uuid}" data-state="${description === undefined ? "loading" : "ready"}">${description === undefined
        ? html`<span class="pf2e-cm-muted">${t("PF2ECM.Plan.Detail.Loading")}</span>`
        : description
          ? raw(description)
          : html`<span class="pf2e-cm-muted">${t("PF2ECM.Plan.Detail.NoDescription")}</span>`}</div>
    </div>`;
  }

  #renderSkillPicker(c, rows) {
    const current = c.selection?.skill ?? null;
    return html`${c.selection ? html`<button type="button" data-action="clearChoice">${t("PF2ECM.Plan.Clear")}</button>` : ""}
      <ul class="pf2e-cm-list">
        ${rows.map((r) => html`<li>
          <button type="button" class="pf2e-cm-row ${r.skill === current ? "is-current" : ""}" data-action="chooseSkill"
            data-skill="${r.skill}" ${r.selectable ? "" : "disabled"}>
            <span class="pf2e-cm-grow">${skillLabel(r.skill)}</span>
            <span>${rankLabel(r.rank)} → ${rankLabel(r.toRank)}</span>
          </button>
        </li>`)}
      </ul>`;
  }

  #renderBoostPicker(c, planner) {
    const d = this.draft;
    const toggles = (kind, options, selected, label) => html`<div class="pf2e-cm-toggles">
      ${options.map((o) => html`<button type="button" data-action="toggleDraft" data-kind="${kind}" data-value="${o}"
        aria-pressed="${String(selected.includes(o))}" class="${selected.includes(o) ? "active" : ""}">${label(o)}</button>`)}
    </div>`;
    const intCount = planner.intCount ?? 0;
    const complete =
      d.boosts.length === c.count &&
      (intCount === 0 || (d.intBonusSkills.length === intCount && d.intBonusLanguages.length === intCount));
    const languageLabels = new Map((planner.languages ?? []).map((l) => [l.slug, l.label]));
    return html`<p>${t("PF2ECM.Plan.BoostHint", { count: c.count, selected: d.boosts.length })}</p>
      ${toggles("boosts", BOOST_ATTRIBUTES, d.boosts, attributeLabel)}
      ${intCount
        ? html`<p>${t("PF2ECM.Plan.IntSkills", { count: intCount })}</p>
          ${toggles("intBonusSkills", planner.intSkills, d.intBonusSkills, skillLabel)}
          <p>${t("PF2ECM.Plan.IntLanguages", { count: intCount })}</p>
          ${toggles("intBonusLanguages", [...languageLabels.keys()], d.intBonusLanguages, (s) => languageLabels.get(s) ?? s)}`
        : ""}
      <div class="pf2e-cm-actions">
        <button type="button" class="pf2e-cm-primary" data-action="saveBoosts" ${complete ? "" : "disabled"}>${t("PF2ECM.Plan.Save")}</button>
      </div>`;
  }

  #rerenderTimer = null;
  #scheduleRerender(ms) {
    if (this.#rerenderTimer) return;
    this.#rerenderTimer = setTimeout(() => {
      this.#rerenderTimer = null;
      if (this.rendered) this.render();
    }, Math.max(ms, 500));
  }

  #renderLevelUp(actor, { stored, approval, reached }) {
    const txn = operationState(actor);
    if (txn.state === TXN_STATE.IN_PROGRESS) {
      // Nothing else re-renders when a stuck marker times out; check again once it has.
      this.#scheduleRerender(txn.pending.startedAt + PENDING_TIMEOUT_MS - now() + 500);
      return html`<p>${t("PF2ECM.Development.InProgress")}</p>`;
    }
    if (canAbort(txn.state)) {
      return html`<p class="pf2e-cm-note">${t(`PF2ECM.Development.Txn.${txn.state}`)}</p>
        <div class="pf2e-cm-actions">
          <button type="button" data-action="abortTxn">${t("PF2ECM.Development.Abort")}</button>
        </div>`;
    }
    if (reached) return html`<p>${t("PF2ECM.Development.Reached", { level: stored.toLevel })}</p>`;
    if (!approval) {
      return html`<p>${t("PF2ECM.Development.NotApproved")}</p>
        <button type="button" disabled>${t("PF2ECM.Development.Apply")}</button>
        ${commitEnabled() ? "" : html`<p class="pf2e-cm-muted">${t("PF2ECM.Development.ApplyLater")}</p>`}`;
    }
    if (!commitEnabled()) {
      return html`<p>${t("PF2ECM.Development.Approved", { level: approval.toLevel })}</p>
        <button type="button" disabled>${t("PF2ECM.Development.Apply")}</button>
        <p class="pf2e-cm-muted">${t("PF2ECM.Development.ApplyManually")}</p>`;
    }
    return html`<p>${t("PF2ECM.Development.Approved", { level: approval.toLevel })}</p>
      <button type="button" class="pf2e-cm-primary" data-action="applyLevel">${t("PF2ECM.Development.Apply")}</button>
      <p class="pf2e-cm-muted">${t("PF2ECM.Development.ApplyHint")}</p>`;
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
    return html`<div class="pf2e-cm-actions"><button type="button" data-action="openTargets">${t("PF2ECM.Settings.TargetMenu.Label")}</button></div>
      <ul class="pf2e-cm-list pf2e-cm-gm">
      ${rows.map((r) => html`<li class="pf2e-cm-gm-row status-${r.status}">
        <div class="pf2e-cm-gm-head">
          <img src="${r.img}" alt="" width="40" height="40">
          <span class="pf2e-cm-grow"><strong>${r.name}</strong><br>
            <span class="pf2e-cm-muted">${r.owners.join(", ") || t("PF2ECM.Setup.NoOwner")}</span></span>
          <span>${t("PF2ECM.Level", { level: r.level })}</span>
        </div>
        <p class="pf2e-cm-status">${t(`PF2ECM.Status.${r.status}`, { level: r.toLevel ?? "", from: r.from ?? "", to: r.to ?? "" })}</p>
        ${r.txn === TXN_STATE.IDLE ? "" : html`<p class="pf2e-cm-note">${t("PF2ECM.GM.Txn", { state: t(`PF2ECM.TxnState.${r.txn}`) })}</p>`}
        ${r.plan ? this.#gmPlan(r.plan) : ""}
        <div class="pf2e-cm-actions">${this.#gmActions(r)}</div>
      </li>`)}
    </ul>`;
  }

  #gmPlan(plan) {
    return html`<p class="pf2e-cm-muted">${t("PF2ECM.GM.Plan", { level: plan.level, user: plan.user, state: t(`PF2ECM.Slot.${plan.state ?? "unknown"}`) })}</p>
      ${plan.review.length
        ? html`<div class="pf2e-cm-note"><p>${t("PF2ECM.GM.PlanReview")}</p>
            <ul>${plan.review.map((f) => html`<li><strong>${nameWithChoice(f)}</strong>: ${f.prerequisites.join("; ")}</li>`)}</ul></div>`
        : ""}
      ${plan.feats?.length
        ? html`<p class="pf2e-cm-muted">${t("PF2ECM.GM.PlanFeats", { feats: plan.feats.map(nameWithChoice).join("; ") })}</p>`
        : ""}
      ${plan.missingChoices?.length
        ? html`<p class="pf2e-cm-note">${t("PF2ECM.GM.PlanChoicesMissing", { feats: plan.missingChoices.map((f) => f.name ?? "?").join("; ") })}</p>`
        : ""}
      ${plan.spellsOnDesktop ? html`<p class="pf2e-cm-muted">${t("PF2ECM.GM.PlanSpellsDesktop")}</p>` : ""}`;
  }

  #gmActions(r) {
    const uuid = r.uuid;
    const abort = canAbort(r.txn)
      ? html`<button type="button" data-action="abortTxn" data-uuid="${uuid}">${t("PF2ECM.Development.Abort")}</button>`
      : "";
    return html`${abort}${this.#gmLevelActions(r)}`;
  }

  #gmLevelActions(r) {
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
    this.resetPicker();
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

  static async #onOpenTargets() {
    const { TargetApp } = await import("./target-app.js");
    new TargetApp().render({ force: true });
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

  static async #onApplyLevel() {
    const actor = game.actors.get(this.actorId);
    if (!actor) return;
    // Conflicts while the dialog is open are caught by comparing this revision (LVL-002).
    const baseRevision = actorRevision(actor);
    const level = actorLevel(actor) + 1;
    let preview;
    try {
      preview = await previewCommit(actor);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
      ui.notifications.error(err.message);
      return;
    }
    if (preview.full) {
      const refusal = preview.unsupported[0] ?? preview.blocker?.reason;
      if (refusal) {
        reportFailure({ reasons: [refusal], items: preview.blocker?.items });
        return;
      }
    }
    const spellsLater = spellsLeftForDesktop(actor);
    const content = preview.full
      ? html`<p>${t("PF2ECM.Development.ConfirmFull", { name: actor.name, level })}</p>
          <ul>${summaryRows(preview.summary).map((row) => html`<li>${row}</li>`)}</ul>
          <p>${t("PF2ECM.Development.ConfirmFullNote")}</p>
          ${spellsLater ? html`<p>${t("PF2ECM.Development.ConfirmSpellsNote")}</p>` : ""}`.text
      : html`<p>${t("PF2ECM.Development.ConfirmText", { name: actor.name, level })}</p>`.text;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: t("PF2ECM.Development.ConfirmTitle", { level }) },
      content,
      rejectClose: false,
    });
    if (!confirmed) return;
    const result = await applyApprovedLevel(actor.uuid, { baseRevision, confirmed: true });
    if (result.ok) {
      ui.notifications.info(t("PF2ECM.Development.Applied", { name: actor.name, level: result.toLevel }));
    } else {
      reportFailure(result);
    }
    this.render();
  }

  static async #onAbortTxn(_event, target) {
    const uuid = target?.dataset?.uuid ?? game.actors.get(this.actorId)?.uuid;
    if (uuid) {
      await guarded(async () => {
        if ((await abortOperation(uuid)) === false) ui.notifications.error(t("PF2ECM.Development.AbortFailed"));
      });
    }
    this.render();
  }

  #currentChoice() {
    const actor = game.actors.get(this.actorId);
    if (!actor || !this.picker) return null;
    const base = planContext(actor);
    const picked = pickedLevel(base, this.picker.level);
    const choice = picked?.choices.find((c) => c.id === this.picker.id && c.supported);
    return choice ? { actor, planner: { ...base, ...picked }, choice } : null;
  }

  /**
   * Store a changed choice (M2). Changing or removing something already chosen, or a pick that
   * empties other choices, asks first and lists what gets emptied; those levels open so the player
   * sees the gaps. Cancel keeps the picker open and stores nothing.
   */
  async #store(decisionsFn, { removing = false } = {}) {
    const current = this.#currentChoice();
    if (!current) return;
    const { actor, planner, choice } = current;
    let stored = false;
    await guarded(async () => {
      const change = previewChange(actor, planner.level, choice.id, decisionsFn(current));
      if ((removing || needsConfirmation(change)) && !(await this.#confirmChange(planner.level, choice, change, removing))) return;
      await storeLevels(actor, change.levels);
      for (const key of Object.keys(change.levels)) this.levelOpen.add(Number(key));
      stored = true;
    });
    if (stored) this.resetPicker();
    else this.choiceStep = null;
    this.render();
  }

  /** The confirmation of M2: what changes, and which later or same-level choices are emptied by it. */
  async #confirmChange(level, choice, change, removing) {
    const label = this.#choiceLabel(choice);
    const text = (selection) => this.#selectionText({ ...choice, selection });
    let what;
    if (removing || change.next == null) what = t("PF2ECM.Plan.Confirm.Remove", { level, label, old: text(change.previous) });
    else if (change.previous == null) what = t("PF2ECM.Plan.Confirm.New", { level, label, new: text(change.next) });
    else what = t("PF2ECM.Plan.Confirm.Replace", { level, label, old: text(change.previous), new: text(change.next) });
    const languages = new Map(languageList().map((l) => [l.slug, l.label]));
    const clearedText = (c) => {
      const w = c.what;
      if (w.kind === "feat") return w.choice ? `${w.name} (${w.choice})` : w.name;
      if (w.kind === "skillIncrease") return t("PF2ECM.Plan.SkillTo", { skill: skillLabel(w.skill), rank: rankLabel(w.toRank) });
      if (w.kind === "intBonus") return [...w.skills.map(skillLabel), ...w.languages.map((l) => languages.get(l) ?? l)].join(", ");
      return (w.boosts ?? []).map(attributeLabel).join(", ");
    };
    const clearedLabel = (c) => (c.what.kind === "intBonus" ? t("PF2ECM.Plan.Confirm.IntBonus") : this.#choiceLabel(c));
    const content = html`<p>${what}</p>
      ${change.cleared.length
        ? html`<p>${t("PF2ECM.Plan.Confirm.Consequences")}</p>
          <ul>${change.cleared.map((c) => html`<li>${t("PF2ECM.Level", { level: c.level })} · ${clearedLabel(c)}: <strong>${clearedText(c)}</strong></li>`)}</ul>`
        : ""}`.text;
    return foundry.applications.api.DialogV2.confirm({
      window: { title: t(removing || change.next == null ? "PF2ECM.Plan.Confirm.TitleRemove" : "PF2ECM.Plan.Confirm.Title") },
      content,
      rejectClose: false,
    });
  }

  static #onPickChoice(_event, target) {
    this.resetPicker();
    const level = Number(target.dataset.level);
    this.picker = { id: target.dataset.choice, level };
    this.levelOpen.add(level);
    this.render();
  }

  static #onToggleLevel(_event, target) {
    const level = Number(target.dataset.level);
    const open = !this.levelOpen.has(level);
    if (open) this.levelOpen.add(level);
    else this.levelOpen.delete(level);
    // In place: a full render rebuilt the list and jumped to the top (Foundry test 0.3.0).
    const section = target.closest?.(".pf2e-cm-level");
    const body = section?.querySelector?.(".pf2e-cm-level-body");
    if (!section || !body) return this.render();
    section.classList.toggle("is-open", open);
    target.setAttribute("aria-expanded", String(open));
    const chevron = target.querySelector(".pf2e-cm-chevron");
    chevron?.classList.toggle("fa-chevron-down", open);
    chevron?.classList.toggle("fa-chevron-right", !open);
    body.hidden = !open;
  }

  static #onClosePicker() {
    this.resetPicker();
    this.render();
  }

  /** "Übernehmen": store the marked feat. */
  static async #onChooseFeat() {
    const uuid = this.#markedUuid();
    const row = this.#featRows.find((r) => r.uuid === uuid);
    if (!row?.selectable || this.choiceStep) return;
    const feat = row.feat;
    const actor = game.actors.get(this.actorId);
    // Feats with choices of their own (ChoiceSet) ask right here, so the desktop sheet does not have to (L5a).
    const pickerId = this.picker?.id;
    const classification = actor ? await inspectFeatChoices(actor, uuid) : null;
    if (!this.picker || this.picker.id !== pickerId) return;
    if (classification?.mode === CHOICE_MODE.DESKTOP) {
      this.#applyModes();
      ui.notifications.warn(t("PF2ECM.Plan.ChoiceDesktop"));
      const root = this.element?.querySelector?.(".pf2e-cm-picker");
      if (root) {
        this.#refreshList(root);
        this.#syncMarks(root);
      }
      return;
    }
    if (classification?.mode === CHOICE_MODE.PICK) {
      this.choiceStep = { uuid, feat, selections: {}, current: null, marked: null };
      await this.#advanceChoice();
      return;
    }
    await this.#store(({ planner, choice }) => applyChoice(planner.decisions, choice, feat));
  }

  /** Fetch the next open choice of the feat; when none is left, store the feat with its choices. */
  async #advanceChoice() {
    const step = this.choiceStep;
    const actor = game.actors.get(this.actorId);
    if (!step || !actor) return;
    step.current = null;
    step.marked = null;
    this.render();
    const result = await choiceOptions(actor, step.uuid, step.selections);
    if (this.choiceStep !== step) return;
    if (result.desktop) {
      markFeatDesktop(step.uuid, result.reason);
      this.#applyModes();
      this.choiceStep = null;
      ui.notifications.warn(t("PF2ECM.Plan.ChoiceDesktop"));
      this.render();
      return;
    }
    Object.assign(step.selections, result.skipped);
    if (result.next) {
      step.current = result.next;
      this.render();
      return;
    }
    const { feat, selections } = step;
    await this.#store(({ planner, choice }) => applyChoice(planner.decisions, choice, feat, { selections }));
  }

  static #onMarkOption(_event, target) {
    const step = this.choiceStep;
    const index = Number(target.dataset.option);
    if (!step?.current?.options[index]) return;
    step.marked = index;
    // Toggle in place: a re-render would rebuild the scrolling body and jump to the top.
    const root = this.element?.querySelector?.(".pf2e-cm-choicestep");
    if (!root) return this.render();
    for (const button of root.querySelectorAll('[data-action="markOption"]')) {
      const on = Number(button.dataset.option) === index;
      button.classList.toggle("is-marked", on);
      button.setAttribute("aria-pressed", String(on));
    }
    const apply = this.element.querySelector('[data-action="applyOption"]');
    if (apply) apply.disabled = false;
  }

  static async #onApplyOption() {
    const step = this.choiceStep;
    const option = step?.current?.options[step.marked];
    if (!option) return;
    step.selections[step.current.index] = { flag: step.current.flag, value: option.value, label: option.label };
    await this.#advanceChoice();
  }

  /** Back to the feat list: the feat and its choices are dropped, the stored plan stays as it was. */
  static #onCancelChoice() {
    this.choiceStep = null;
    this.render();
  }

  static async #onClearChoice() {
    await this.#store(({ planner, choice }) => applyChoice(planner.decisions, choice, null), { removing: true });
  }

  static async #onChooseSkill(_event, target) {
    const skill = target.dataset.skill;
    await this.#store(({ actor, planner, choice }) => {
      // Rank from the current plan, not from the rendered button: another device may have changed it.
      const option = skillIncreaseOptions({ actor, levelerPlan: planner.levelerPlan, level: planner.level, choice })
        .find((o) => o.skill === skill);
      if (!option?.selectable) throw new Error(t("PF2ECM.Plan.NotSelectable"));
      return applyChoice(planner.decisions, choice, skill, { rank: option.rank });
    });
  }

  static #onToggleDraft(_event, target) {
    if (!this.draft) return;
    const { kind, value } = target.dataset;
    const list = this.draft[kind];
    const index = list.indexOf(value);
    if (index >= 0) list.splice(index, 1);
    else list.push(value);
    if (kind === "boosts" && !this.draft.boosts.includes("int")) {
      this.draft.intBonusSkills = [];
      this.draft.intBonusLanguages = [];
    }
    this.render();
  }

  static async #onSaveBoosts() {
    const draft = this.draft;
    if (!draft) return;
    await this.#store(({ planner, choice }) => {
      const withBoosts = applyChoice(planner.decisions, choice, draft.boosts);
      return applyChoice(withBoosts, choice, { intBonusSkills: draft.intBonusSkills, intBonusLanguages: draft.intBonusLanguages });
    });
  }

  static #onLogout() {
    if (typeof game.logOut === "function") game.logOut();
    else window.location.href = foundry.utils.getRoute("join");
  }
}

/** The planned level a picker was opened for (planContext().levels), or null. Without a level: the next one. */
function pickedLevel(planner, level) {
  const wanted = Number.isInteger(Number(level)) && level != null ? Number(level) : planner.level;
  return (planner.levels ?? []).find((l) => l.level === wanted) ?? null;
}

async function guarded(fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`${MODULE_ID} |`, err);
    ui.notifications.error(err.message);
  }
}

/** One line per entry of the commit summary (core/commit-plan.js), as plain texts for the confirmation dialog. */
function summaryRows(summary) {
  return summary.map((entry) => {
    const kind = t(`PF2ECM.Development.Summary.${entry.kind}`);
    switch (entry.kind) {
      case "feat":
        return `${kind}: ${entry.detail ? `${entry.label} (${entry.detail})` : entry.label}`;
      case "skill":
        return `${kind}: ${skillLabel(entry.label)}, ${rankLabel(entry.rank)}`;
      case "lore":
        return `${kind}: ${entry.label}, ${rankLabel(entry.rank)}`;
      case "boost":
        return `${kind}: ${attributeLabel(entry.label)}`;
      case "language":
        return `${kind}: ${configLabel("languages", entry.label)}`;
      default:
        return String(entry.label);
    }
  });
}

/** Error message for a refused or failed commit; names the feats and says what was undone. */
function reportFailure(result) {
  let reason = result.reasons?.length
    ? result.reasons.map((r) => t(`PF2ECM.Reason.${r}`)).join(" ")
    : (result.error?.message ?? "?");
  if (result.items?.length) reason += ` ${t("PF2ECM.Development.FailedItems", { items: result.items.join(", ") })}`;
  if (result.rolledBack === true) reason += ` ${t(result.classFeatures ? "PF2ECM.Development.RolledBackClassFeatures" : "PF2ECM.Development.RolledBack")}`;
  if (result.rolledBack === false) reason += ` ${t("PF2ECM.Development.RollbackFailed")}`;
  ui.notifications.error(t("PF2ECM.Development.Failed", { reason }));
}

/** Planned feat as "Name (choice)". */
const nameWithChoice = (feat) => (feat?.choice ? `${feat.name} (${feat.choice})` : String(feat?.name ?? ""));

const rarityLabel = (slug) => configLabel("rarityTraits", slug);
const traitLabel = (slug) => {
  const label = configLabel("featTraits", slug);
  return label === slug ? configLabel("actionTraits", slug) : label;
};

/** Why a feat cannot be picked: prerequisite text, or a marker from featOptions. */
function blockedText(reason) {
  if (typeof reason === "string") return t("PF2ECM.Plan.Blocked.Prerequisite", { text: reason });
  if (reason?.taken) return t("PF2ECM.Plan.Blocked.Taken");
  if (reason?.dedicationLock) return t("PF2ECM.Plan.Blocked.Dedication");
  if (reason?.restriction) return t("PF2ECM.Plan.Blocked.Restriction", { skills: reason.restriction.map(skillLabel).join(", ") });
  if (reason?.choiceDesktop) return t("PF2ECM.Plan.ChoiceDesktop");
  if (reason?.prerequisite) return t("PF2ECM.Plan.Blocked.PrerequisiteUnknown");
  return "?";
}

/** Whether the next level leaves spell choices for the desktop (shown in the confirmation). Never throws. */
function spellsLeftForDesktop(actor) {
  try {
    return planContext(actor).spellsOnDesktop === true;
  } catch (err) {
    console.debug(`${MODULE_ID} | spells check`, err);
    return false;
  }
}
