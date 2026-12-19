/**
 * Smoke test for the Foundry UI layer with minimal stubs. It proves that every
 * view renders without runtime errors and escapes actor names. It does NOT
 * prove Foundry compatibility; that is POC-MOB in a real world.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lang = JSON.parse(readFileSync(new URL("../lang/de.json", import.meta.url), "utf8"));
const lookup = (key) => key.split(".").reduce((o, k) => o?.[k], lang) ?? `MISSING:${key}`;

const settings = new Map();
function makeActor(id, name, level, owners) {
  return {
    id,
    uuid: `Actor.${id}`,
    name,
    img: "icons/x.webp",
    type: "character",
    level,
    flags: {},
    isOwner: owners.includes("p1"),
    class: { name: "Alchemist", slug: "alchemist", system: { classFeatLevels: { value: [2, 4, 6] }, skillFeatLevels: { value: [2, 4, 6] }, skillIncreaseLevels: { value: [3, 5] } } },
    system: { details: { level: { value: level } }, skills: {}, abilities: {}, build: { attributes: { boosts: {}, flaws: { ancestry: [] } } } },
    items: [],
    getFlag(scope, key) {
      return this.flags[scope]?.[key];
    },
    testUserPermission: (user) => user.isGM || owners.includes(user.id),
  };
}
const player = { id: "p1", name: "Spielerin", isGM: false, getFlag: () => null, character: null };
const gm = { id: "gm", name: "SL", isGM: true, getFlag: () => null, character: null, can: () => true, get isSelf() { return game.user === gm; } };
const actors = [makeActor("a1", "Amiri <b>", 3, ["p1"]), makeActor("a2", "Valeros", 5, ["p1"]), makeActor("a3", "Ezren", 20, [])];

before(async () => {
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } };
  globalThis.foundry = {
    applications: {
      api: {
        ApplicationV2: class { render() {} },
        // M2: the confirmation dialog; tests read the last call and set the answer.
        DialogV2: { confirm: async (options) => { globalThis.confirmCalls.push(options); return globalThis.confirmAnswer; } },
      },
    },
    utils: { randomID: () => Math.random().toString(36).slice(2) },
  };
  globalThis.game = {
    user: player,
    users: Object.assign([player, gm], { activeGM: gm }),
    actors: Object.assign(actors, { get: (id) => actors.find((a) => a.id === id) }),
    modules: new Map([["pf2e-cm", { version: "0.1.0" }]]),
    system: { id: "pf2e", version: "8.7.2" },
    version: "14.000",
    i18n: {
      localize: lookup,
      format: (key, data) => lookup(key).replace(/\{(\w+)\}/g, (_, k) => data[k]),
    },
    settings: {
      get: (_m, key) => settings.get(key),
      set: async (_m, key, value) => settings.set(key, value),
    },
  };
  // Compendium documents for the feat choices (L5a): by default a feat without rules.
  globalThis.featDocs = new Map();
  globalThis.confirmCalls = [];
  globalThis.confirmAnswer = true;
  globalThis.fromUuid = async (uuid) => globalThis.featDocs.get(uuid) ?? { uuid, name: uuid, system: { rules: [] }, toObject() { return { name: uuid, system: { rules: [] } }; } };
  globalThis.ui = { notifications: { warn() {}, error() {}, info() {} } };
  settings.set("setup", { complete: true, revision: 1 });
  settings.set("syncTarget", { mode: "character", groupLevel: null, perActor: { "Actor.a2": 6 } });
  settings.set("levelLedger", { "Actor.a1": 3, "Actor.a2": 5, "Actor.a3": 19 });
  settings.set("commitInModule", false);
});

async function renderAs(user, tab, actorId = null, { open = null } = {}) {
  game.user = user;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = new MobileShell();
  app.tab = tab;
  app.actorId = actorId;
  if (open) {
    // Expanded levels in the Entwicklung list (M1); without this only the reached level is open.
    app.levelOpenFor = `${actorId}@${actors.find((a) => a.id === actorId).system.details.level.value}`;
    app.levelOpen = new Set(open);
  }
  const ctx = await app._prepareContext();
  const out = await app._renderHTML(ctx);
  assert.equal(typeof out, "string");
  assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
  return out;
}

test("player with two characters gets the selection, names escaped", async () => {
  const out = await renderAs(player, "character");
  assert.ok(out.includes("Amiri &lt;b&gt;"));
  assert.ok(!out.includes("Amiri <b>"));
  assert.ok(out.includes('data-action="selectActor"'));
});

test("player views for an opened character render", async () => {
  assert.ok((await renderAs(player, "character", "a2")).includes("Valeros"));
  const dev = await renderAs(player, "development", "a2");
  // M3-S2: the target from the GM's setting, no apply button (ADR-003).
  assert.ok(dev.includes("Zielstufe: 6."));
  assert.ok(dev.includes("Plane bis Stufe 6"));
  assert.ok(!dev.includes('data-action="applyLevel"'));
  await renderAs(player, "more", "a2");
});

test("player cannot open an actor they do not own", async () => {
  const out = await renderAs(player, "character", "a3");
  assert.ok(!out.includes("Ezren"));
});

test("M3-S2 GM overview shows untracked change and the sync button, no approve button", async () => {
  const out = await renderAs(gm, "character");
  assert.ok(out.includes("Stufe außerhalb des Abgleichs geändert: 19 auf 20"));
  assert.ok(out.includes('data-action="openSync"'));
  assert.ok(!out.includes('data-action="approve"'));
  await renderAs(gm, "development");
  await renderAs(gm, "more");
});

test("setup view renders for the GM", async () => {
  game.user = gm;
  const { SetupApp } = await import("../scripts/ui/setup-app.js");
  const app = new SetupApp();
  const out = await app._renderHTML(await app._prepareContext());
  assert.ok(out.includes("Valeros"));
  assert.ok(!out.includes("MISSING:"));
});

test("M3-S2 player whose sheet reached the target sees no target hint", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  a2.level = 6;
  try {
    const dev = await renderAs(player, "development", "a2");
    assert.ok(dev.includes("noch keine neue Stufe festgelegt"));
    assert.ok(!dev.includes("Zielstufe: "));
  } finally {
    a2.level = 5;
  }
});

test("review: reopening setup hides an already opened character from the player", async () => {
  game.user = player;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = new MobileShell();
  app.actorId = "a2";
  settings.set("setup", { complete: false, revision: 2 });
  try {
    const out = await app._renderHTML(await app._prepareContext());
    assert.ok(!out.includes("Valeros"));
    assert.ok(out.includes("noch nicht eingerichtet"));
  } finally {
    settings.set("setup", { complete: true, revision: 3 });
  }
});

test("review: inactive tabs carry aria-selected=false", async () => {
  const out = await renderAs(player, "more", "a2");
  assert.ok(out.includes('aria-selected="false"'));
  assert.ok(!out.includes('aria-selected=""'));
});

test("Foundry test 15.12.: shell actions avoid names ApplicationV2 handles itself", async () => {
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const { SetupApp } = await import("../scripts/ui/setup-app.js");
  // ApplicationV2 routes data-action="tab" to _onClickTab, which needs a tab group.
  const reserved = ["tab", "close", "toggleControls", "copyUuid", "minimize", "maximize"];
  for (const cls of [MobileShell, SetupApp]) {
    const clash = Object.keys(cls.DEFAULT_OPTIONS.actions).filter((a) => reserved.includes(a));
    assert.deepEqual(clash, [], cls.name);
  }
  const out = await renderAs(player, "character", "a2");
  assert.ok(!out.includes('data-action="tab"'));
});

test("Foundry test 15.12. M7: no link to the desktop sheet on phones (PROD-005)", async () => {
  globalThis.matchMedia = () => ({ matches: true });
  const mobile = await renderAs(player, "character", "a2");
  assert.ok(!mobile.includes('data-action="openSheet"'));
  globalThis.matchMedia = () => ({ matches: false });
  const desktop = await renderAs(player, "character", "a2");
  assert.ok(desktop.includes('data-action="openSheet"'));
  delete globalThis.matchMedia;
});

test("M3-S2 sync window: an unplanned level is not ready (locked, with reason), names escaped, off without the world setting", async () => {
  game.user = gm;
  const previous = settings.get("syncTarget");
  settings.set("syncTarget", { mode: "group", groupLevel: 6, perActor: {} });
  settings.set("commitInModule", true);
  try {
    const { SyncApp } = await import("../scripts/ui/sync-app.js");
    const app = new SyncApp();
    const out = await app._renderHTML(await app._prepareContext());
    assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(out.includes("Amiri &lt;b&gt;"), "name escaped");
    // Nothing planned: required choices are open, so the first level is not ready (Jules 18.12.):
    // the character is unticked and locked, with the reason.
    assert.ok(out.includes('name="tick" data-actor-uuid="Actor.a1"  disabled') || out.includes('data-actor-uuid="Actor.a1"   disabled'), "locked");
    assert.ok(!out.includes('data-actor-uuid="Actor.a1" checked'));
    assert.ok(out.includes("ist nicht bereit"));
    assert.ok(out.includes("Nichts wird geschrieben, bis der Spieler sie vervollständigt hat"));
    assert.ok(out.includes('data-action="runSync"'));
    assert.ok(!out.includes("Ezren"), "not in the group");
    settings.set("commitInModule", false);
    const off = await new SyncApp()._renderHTML(await new SyncApp()._prepareContext());
    assert.ok(off.includes("Schreiben ist aus"));
  } finally {
    settings.set("syncTarget", previous);
    settings.set("commitInModule", false);
    game.user = player;
  }
});

test("REV-30 revision window: off without both world settings, lists the group with escaped names, no write button before a pick", async () => {
  game.user = gm;
  const { RevisionApp } = await import("../scripts/ui/revision-app.js");
  try {
    settings.set("commitInModule", true);
    settings.set("reachedEdits", false);
    const off = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!off.includes("MISSING:"), off.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(off.includes("Aus."), "off message");
    settings.set("reachedEdits", true);
    const on = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!on.includes("MISSING:"), on.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(on.includes("Amiri &lt;b&gt;"), "name escaped");
    assert.ok(on.includes('data-action="pickActor"'));
    assert.ok(!on.includes('data-action="applyRevision"'));
    game.user = player;
    const denied = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!denied.includes('data-action="pickActor"'), "only the active GM");
  } finally {
    settings.set("commitInModule", false);
    settings.set("reachedEdits", false);
    game.user = player;
  }
});

test("REV-31 GM revision window lists player drafts with escaped text; the shell offers Ändern only with both settings", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  const feat = { id: "f1", type: "feat", name: "Slot <i>Feat</i>", _source: { system: { location: "class-4" } }, system: { location: "class-4" } };
  const feat2 = { id: "f2", type: "feat", name: "Other", _source: { system: { location: "class-4" } }, system: { location: "class-4" } };
  a2.items = Object.assign([feat, feat2], { get: (id) => [feat, feat2].find((i) => i.id === id) });
  const plan = { schema: 1, baseLevel: 5, levels: {}, updatedAt: 1, revisions: [
    { kind: "featSwap", level: 4, oldItemId: "f1", oldName: "Slot <i>Feat</i>", newFeat: { uuid: "Compendium.x.Item.n", key: "classFeat", name: "Neu <b>" }, at: 1 },
    { kind: "levelDown", level: 4, oldItemId: "zz", oldName: "junk" },
  ] };
  const getFlag = player.getFlag;
  player.getFlag = (_scope, key) => (key === "plans" ? { a2: JSON.stringify(plan) } : null);
  try {
    game.user = gm;
    settings.set("commitInModule", true);
    settings.set("reachedEdits", true);
    const { RevisionApp } = await import("../scripts/ui/revision-app.js");
    const gmView = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!gmView.includes("MISSING:"), gmView.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(gmView.includes('data-action="checkDraft"'));
    assert.ok(gmView.includes("Neu &lt;b&gt;"), "new name escaped");
    assert.ok(!gmView.includes("Neu <b>"));
    assert.ok(!gmView.includes("junk"), "malformed draft dropped");
    const on = await renderAs(player, "development", "a2", { open: [4] });
    assert.ok(on.includes('data-action="draftChange"'), "slot with Ändern");
    assert.ok(on.includes("Slot &lt;i&gt;Feat&lt;/i&gt;"));
    assert.ok(on.includes('data-action="draftDiscard"'), "stored draft can be withdrawn");
    assert.ok(on.includes('data-action="draftRemove" data-item="f2"'), "slot without draft offers Entfernen");
    settings.set("reachedEdits", false);
    const off = await renderAs(player, "development", "a2", { open: [4] });
    assert.ok(!off.includes('data-action="draftChange"'), "off by default");
  } finally {
    player.getFlag = getFlag;
    a2.items = [];
    settings.set("commitInModule", false);
    settings.set("reachedEdits", false);
    game.user = player;
  }
});

test("REV-32 a stuck revision marker shows the way back in the GM window, also with the switch off; a running one only waits", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  const marker = { kind: "revision", startedAt: 0, phase: "RB4", level: 4, change: { kind: "featSwap", oldItemId: "f1", newFeat: { name: "Neu <b>" } }, journal: { deleted: [{ _id: "f1", name: "Alt" }] } };
  a2.flags["pf2e-cm"] = { pendingRevision: marker };
  const { RevisionApp } = await import("../scripts/ui/revision-app.js");
  try {
    game.user = gm;
    settings.set("commitInModule", true);
    settings.set("reachedEdits", false);
    const off = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!off.includes("MISSING:"), off.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(off.includes('data-action="recoverRevision"'), "recovery stays available when the switch is off");
    assert.ok(off.includes("Neu &lt;b&gt;"));
    a2.flags["pf2e-cm"].pendingRevision = { ...marker, startedAt: Date.now() };
    const running = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!running.includes('data-action="recoverRevision"'), "running: wait");
    assert.ok(running.includes("Läuft noch"));
  } finally {
    a2.flags = {};
    settings.set("commitInModule", false);
    game.user = player;
  }
});

test("LUN-20 GM window: the level undo list needs its own switch; the review says why a level cannot be taken back", async () => {
  const { RevisionApp } = await import("../scripts/ui/revision-app.js");
  try {
    game.user = gm;
    settings.set("commitInModule", true);
    settings.set("reachedEdits", false);
    settings.set("levelUndo", false);
    const off = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!off.includes('data-action="pickUndo"'));
    settings.set("levelUndo", true);
    const app = new RevisionApp();
    const on = await app._renderHTML(await app._prepareContext());
    assert.ok(!on.includes("MISSING:"), on.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(on.includes('data-action="pickUndo"'), "list with its own switch");
    assert.ok(on.includes("Amiri &lt;b&gt;"));
    assert.ok(!on.includes('data-action="pickActor"'), "feat edits stay off");
  } finally {
    settings.set("commitInModule", false);
    settings.set("levelUndo", false);
    game.user = player;
  }
});

test("RSK-20 GM window: the skill swap entry appears only with the feat edit switches", async () => {
  const { RevisionApp } = await import("../scripts/ui/revision-app.js");
  try {
    game.user = gm;
    settings.set("commitInModule", true);
    settings.set("reachedEdits", false);
    const off = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!off.includes('data-action="pickSkillActor"'));
    settings.set("reachedEdits", true);
    const on = await new RevisionApp()._renderHTML(await new RevisionApp()._prepareContext());
    assert.ok(!on.includes("MISSING:"), on.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(on.includes('data-action="pickSkillActor"'));
  } finally {
    settings.set("commitInModule", false);
    settings.set("reachedEdits", false);
    game.user = player;
  }
});

test("POC-TXN (M3-S2): a stuck operation shows the player a note without button; the GM sees it in the overview", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  a2.flags["pf2e-cm"] = { pendingOperation: { operationId: "op", fromLevel: 5, toLevel: 6, startedAt: 0 } };
  try {
    const dev = await renderAs(player, "development", "a2");
    assert.ok(!dev.includes('data-action="abortTxn"'), "only the GM clears it (ADR-003)");
    assert.ok(dev.includes("nicht abgeschlossen"));
    const gmView = await renderAs(gm, "character");
    assert.ok(gmView.includes("Abgleich in den Bogen offen: nicht abgeschlossen, Stufe unverändert"));
  } finally {
    a2.flags = {};
  }
});

test("RULE-001 development tab lists the choices of the next level", async () => {
  const dev = await renderAs(player, "development", "a2", { open: [6] });
  assert.ok(dev.includes("Klassentalent"));
  assert.ok(dev.includes("Fertigkeitstalent"));
  assert.ok(dev.includes('data-action="pickChoice" data-choice="classFeat" data-level="6"'));
  const a2 = actors.find((a) => a.id === "a2");
  const cls = a2.class;
  a2.class = null;
  try {
    assert.ok((await renderAs(player, "development", "a2")).includes("keine Klasse"));
  } finally {
    a2.class = cls;
  }
});

test("L4 Foundry test 0.1.9: tabs render without waiting for the feat catalog", async () => {
  const planning = await import("../scripts/foundry/planning.js");
  planning.resetFeatCatalog();
  planning.setFeatLoaderForTests(() => new Promise(() => {})); // never loads
  try {
    const { MobileShell } = await import("../scripts/ui/shell.js");
    const settle = (p) => Promise.race([p.then(() => "done"), new Promise((r) => setTimeout(() => r("hung"), 500))]);
    game.user = player;
    const app = new MobileShell();
    app.tab = "development";
    app.actorId = "a2";
    assert.equal(await settle(app._prepareContext()), "done");
    app.picker = { id: "skillFeat" };
    assert.equal(await settle(app._prepareContext()), "done");
    game.user = gm;
    assert.equal(await settle(new MobileShell()._prepareContext()), "done");
  } finally {
    planning.setFeatLoaderForTests(null);
    planning.resetFeatCatalog();
    game.user = player;
  }
});

test("L4: feat picker lists feats with blocked and review markers, names escaped", async () => {
  const { setCachedFeatsForTests } = await import("../scripts/core/leveler/feats/feat-cache.js");
  const mk = (name, prerequisites) => ({
    uuid: `Compendium.t.feats.Item.${name.length}`,
    name,
    slug: name.toLowerCase().replace(/[^a-z]+/g, "-"),
    system: { level: { value: 2 }, traits: { value: ["general", "skill"], rarity: "common" }, category: "skill",
      prerequisites: { value: prerequisites.map((value) => ({ value })) }, description: { value: "" }, maxTakable: 1 },
  });
  setCachedFeatsForTests([mk("Quiet <i>Allies</i>", ["expert in Stealth"]), mk("Familiar Friend", ["you have a familiar"])]);
  (await import("../scripts/foundry/planning.js")).resetFeatCatalog();
  game.user = player;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = new MobileShell();
  app.tab = "development";
  app.actorId = "a2";
  app.picker = { id: "skillFeat" };
  // First render: loading note, the catalog loads in the background (like Leveler's picker).
  const loading = await app._renderHTML(await app._prepareContext());
  assert.ok(loading.includes("Talente werden geladen"), loading);
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0));
  const out = await app._renderHTML(await app._prepareContext());
  assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
  assert.ok(out.includes("Quiet &lt;i&gt;Allies&lt;/i&gt;"));
  assert.ok(out.includes("Voraussetzung fehlt: expert in Stealth"));
  assert.ok(out.includes("bitte prüfen"));
  assert.ok(out.includes('name="pf2e-cm-search"'));
  app.search = "nothing matches this";
  const empty = await app._renderHTML(await app._prepareContext());
  assert.ok(empty.includes("Keine Treffer. Für diesen Platz gibt es 2 Talente"), empty.match(/Keine[^<]*/)?.[0]);
  assert.ok(empty.includes("&quot;alchemist&quot;") || empty.includes('"alchemist"'));
  setCachedFeatsForTests(null);
  (await import("../scripts/foundry/planning.js")).resetFeatCatalog();
});

test("L4 Foundry test 0.1.10: German client checks translated prerequisites without the babele module id", async () => {
  const { setCachedFeatsForTests } = await import("../scripts/core/leveler/feats/feat-cache.js");
  const planning = await import("../scripts/foundry/planning.js");
  const { clearFeatNames } = await import("../scripts/core/leveler/prerequisites/feat-names.js");
  setCachedFeatsForTests([{
    uuid: "Compendium.t.feats.Item.ef", name: "Vertrauten-Freund", slug: null,
    system: { slug: null, level: { value: 2 }, traits: { value: ["general", "skill"], rarity: "common" }, category: "skill",
      prerequisites: { value: [{ value: "Ein Vertrauter" }] }, description: { value: "" }, maxTakable: 1 },
  }]);
  planning.resetFeatCatalog();
  const lang = game.i18n.lang;
  game.i18n.lang = "de";
  try {
    game.user = player;
    const { MobileShell } = await import("../scripts/ui/shell.js");
    const app = new MobileShell();
    app.tab = "development";
    app.actorId = "a2";
    app.picker = { id: "skillFeat" };
    await app._prepareContext();
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0));
    const out = await app._renderHTML(await app._prepareContext());
    assert.ok(out.includes("Vertrauten-Freund"), out);
    assert.ok(!out.includes("Voraussetzung fehlt: Ein Vertrauter"), out);
    assert.ok(out.includes("bitte prüfen"), out);
  } finally {
    game.i18n.lang = lang;
    setCachedFeatsForTests(null);
    planning.resetFeatCatalog();
    clearFeatNames();
  }
});

test("L4: skill increase and boost pickers render", async () => {
  game.user = player;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const a1 = actors.find((a) => a.id === "a1"); // level 3 -> 4: class + skill feat only
  const app = new MobileShell();
  app.tab = "development";
  app.actorId = "a2"; // level 5 -> 6
  const a2 = actors.find((a) => a.id === "a2");
  a2.level = 4;
  a2.system.details.level.value = 4;
  try {
    app.picker = { id: "skillIncrease" };
    let out = await app._renderHTML(await app._prepareContext());
    assert.ok(out.includes('data-action="chooseSkill"'), out.slice(0, 400));
    app.picker = { id: "abilityBoosts" };
    out = await app._renderHTML(await app._prepareContext());
    assert.ok(out.includes('data-action="toggleDraft" data-kind="boosts"'));
    assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
  } finally {
    a2.level = 5;
    a2.system.details.level.value = 5;
  }
  assert.ok(a1);
});

test("L4: GM overview shows the player's plan and review list", async () => {
  const plan = {
    schema: 1, baseLevel: 3, classSlug: "alchemist", updatedAt: 1,
    levels: { 4: { decisions: { classFeats: [{ uuid: "x", name: "X", slug: "x" }], skillFeats: [{ uuid: "f", name: "Familiar Friend", slug: "familiar-friend", system: { prerequisites: { value: [{ value: "you have a familiar" }] } } }] }, state: "incomplete", stale: false, revision: 1 } },
  };
  const previous = player.getFlag;
  player.getFlag = (_scope, key) => (key === "plans" ? { a1: JSON.stringify(plan) } : null);
  try {
    const out = await renderAs(gm, "character");
    assert.ok(out.includes("Plan für Stufe 4"), out.match(/Amiri[\s\S]{0,600}/)?.[0]);
    assert.ok(out.includes("Familiar Friend"));
    assert.ok(out.includes("you have a familiar"));
  } finally {
    player.getFlag = previous;
  }
});

// ------------------------------------------------------------------ L4b feat picker

const pickerFeat = (name, { level = 2, traits = ["alchemist"], prerequisites = [], rarity = "common", title = "Player Core" } = {}) => ({
  uuid: `Compendium.t.feats.Item.${name.replace(/\W/g, "")}`,
  name,
  slug: name.toLowerCase().replace(/[^a-z]+/g, "-"),
  system: { level: { value: level }, traits: { value: traits, rarity }, category: "class",
    prerequisites: { value: prerequisites.map((value) => ({ value })) }, publication: { title },
    description: { value: `<p>Beschreibung ${name}</p>` }, maxTakable: 1 },
});

async function openClassFeatPicker(feats) {
  const { setCachedFeatsForTests } = await import("../scripts/core/leveler/feats/feat-cache.js");
  const planning = await import("../scripts/foundry/planning.js");
  setCachedFeatsForTests(feats);
  planning.resetFeatCatalog();
  game.user = player;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = new MobileShell();
  app.tab = "development";
  app.actorId = "a2"; // level 5 -> 6: class feat
  app.picker = { id: "classFeat" };
  await app._prepareContext();
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 0));
  return app;
}

async function closePicker() {
  const { setCachedFeatsForTests } = await import("../scripts/core/leveler/feats/feat-cache.js");
  setCachedFeatsForTests(null);
  (await import("../scripts/foundry/planning.js")).resetFeatCatalog();
}

const render = async (app) => {
  const out = await app._renderHTML(await app._prepareContext());
  assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
  return out;
};
const uuidOf = (name) => `Compendium.t.feats.Item.${name.replace(/\W/g, "")}`;

test("L4b: class feat picker shows tabs and the fixed bar, Übernehmen is disabled without a mark", async () => {
  const app = await openClassFeatPicker([
    pickerFeat("Quick Bomber"),
    pickerFeat("Familiar Trick", { level: 4, prerequisites: ["a familiar"] }),
    pickerFeat("Fighter Dedication", { traits: ["archetype", "dedication", "multiclass"] }),
  ]);
  try {
    const out = await render(app);
    assert.ok(out.includes('data-pick="tab" data-value="class"'), out.slice(0, 300));
    assert.ok(out.includes('data-pick="tab" data-value="archetype"'));
    assert.ok(out.includes('data-pick="tab" data-value="all"'));
    assert.ok(out.includes("pf2e-cm-pickerbar"));
    assert.ok(out.includes('data-action="closePicker"') && out.includes("Abbrechen"));
    assert.match(out, /data-action="chooseFeat" disabled/);
    assert.ok(out.includes("Übernehmen"));
    // Start tab: class feats only; the dedication sits under "Archetyp". Group headings are gone.
    assert.ok(out.includes("Quick Bomber") && !out.includes("Fighter Dedication"));
    assert.ok(!out.includes("pf2e-cm-group"));
    app.applyPickerAction("tab", { value: "archetype" });
    const archetype = await render(app);
    assert.ok(archetype.includes("Fighter Dedication") && !archetype.includes("Quick Bomber"));
    app.applyPickerAction("tab", { value: "all" });
    const all = await render(app);
    assert.ok(all.includes("Quick Bomber") && all.includes("Fighter Dedication"));
  } finally {
    await closePicker();
  }
});

test("L4b: tap opens and marks, second tap closes and keeps the mark, another feat moves it, blocked ones open without a mark", async () => {
  const app = await openClassFeatPicker([
    pickerFeat("Quick Bomber"),
    pickerFeat("Poison Resistance"),
    pickerFeat("Familiar Trick", { prerequisites: ["expert in Stealth"] }),
  ]);
  try {
    await render(app);
    assert.equal(app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") }), "expanded");
    let out = await render(app);
    assert.ok(out.includes("Beschreibung wird geladen"), "the description loads after the render, not in it");
    assert.match(out, /pf2e-cm-feat\s+is-marked|pf2e-cm-feat\s+\S*\s*\S*\s*is-marked/);
    assert.ok(out.includes("Quelle: Player Core"));
    assert.ok(!/data-action="chooseFeat" disabled/.test(out));
    assert.equal(app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") }), "collapsed");
    out = await render(app);
    assert.ok(!out.includes("Quelle: Player Core"));
    assert.ok(out.includes("is-marked"));
    app.applyPickerAction("row", { uuid: uuidOf("Poison Resistance") });
    out = await render(app);
    assert.equal(out.split("is-marked").length - 1, 1);
    assert.equal(app.marked, uuidOf("Poison Resistance"));
    // blocked: readable, no mark change, reason in the opened row
    assert.equal(app.applyPickerAction("row", { uuid: uuidOf("Familiar Trick") }), "expanded");
    out = await render(app);
    assert.equal(app.marked, uuidOf("Poison Resistance"));
    assert.ok(out.includes("Voraussetzungen: expert in Stealth"), out.match(/pf2e-cm-detail[\s\S]{0,400}/)?.[0]);
    // blocked rows come after the pickable ones
    assert.ok(out.indexOf("Familiar Trick") > out.indexOf("Poison Resistance"));
    assert.ok(out.indexOf("Familiar Trick") > out.indexOf("Quick Bomber"));
    assert.equal(app.applyPickerAction("nonsense"), null);
    app.resetPicker();
    assert.deepEqual([app.picker, app.pickerTab, app.marked, app.expanded.size, app.search], [null, "class", undefined, 0, ""]);
  } finally {
    await closePicker();
  }
});

test("L4b: a feat already chosen is pre-marked and Übernehmen is active", async () => {
  const stored = { uuid: uuidOf("Quick Bomber"), name: "Quick Bomber", slug: "quick-bomber", level: 2, traits: ["alchemist"] };
  const plan = { schema: 1, baseLevel: 5, classSlug: "alchemist", updatedAt: 1, levels: { 6: { decisions: { classFeats: [stored] }, state: "incomplete", stale: false, revision: 1 } } };
  const previous = player.getFlag;
  player.getFlag = (_scope, key) => (key === "plans" ? { a2: JSON.stringify(plan) } : null);
  const app = await openClassFeatPicker([pickerFeat("Quick Bomber"), pickerFeat("Poison Resistance")]);
  try {
    const out = await render(app);
    assert.equal(app.marked, undefined);
    assert.ok(out.includes("is-marked"), out.slice(0, 300));
    assert.ok(!/data-action="chooseFeat" disabled/.test(out));
    assert.ok(out.includes('data-action="clearChoice"'));
  } finally {
    player.getFlag = previous;
    await closePicker();
  }
});

test("L4b: filters combine, the count line follows the filtered result", async () => {
  const app = await openClassFeatPicker([
    pickerFeat("Quick Bomber", { traits: ["alchemist", "bomb"] }),
    pickerFeat("Powerful Alchemy", { level: 4, traits: ["alchemist"], rarity: "uncommon" }),
    pickerFeat("Familiar Trick", { prerequisites: ["expert in Stealth"], traits: ["alchemist", "bomb"] }),
  ]);
  try {
    let out = await render(app);
    assert.ok(out.includes("3 von 3 Talenten"));
    assert.ok(out.includes('data-pick="level" data-value="1"') && out.includes("Nur Stufe 4"));
    assert.ok(out.includes('data-pick="rarity" data-value="uncommon"'));
    assert.ok(out.includes('data-pick="traits-open"'));
    app.applyPickerAction("level", { value: "1" });
    out = await render(app);
    assert.ok(out.includes("1 von 1 Talenten") && out.includes("Powerful Alchemy") && !out.includes("Quick Bomber"));
    app.applyPickerAction("level", { value: "" });
    app.applyPickerAction("rarity", { value: "uncommon" });
    assert.ok((await render(app)).includes("1 von 1 Talenten"));
    app.applyPickerAction("rarity", { value: "" });
    app.applyPickerAction("traits-open");
    out = await render(app);
    // class names are no filter traits; "bomb" is
    assert.ok(out.includes('data-pick="trait" data-value="bomb"'));
    assert.ok(!out.includes('data-pick="trait" data-value="alchemist"'));
    app.applyPickerAction("trait", { value: "bomb" });
    out = await render(app);
    assert.ok(out.includes("2 von 2 Talenten"));
    app.applyPickerAction("eligible");
    assert.ok((await render(app)).includes("1 von 1 Talenten"));
  } finally {
    app.resetPicker();
    app.eligibleOnly = false;
    await closePicker();
  }
});

test("L4b: the render path never waits for the description enrichment", async () => {
  const app = await openClassFeatPicker([pickerFeat("Quick Bomber")]);
  const previous = globalThis.foundry.applications.ux;
  globalThis.foundry.applications.ux = { TextEditor: { implementation: { enrichHTML: () => new Promise(() => {}) } } };
  try {
    await render(app);
    app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") });
    const out = await Promise.race([render(app), new Promise((r) => setTimeout(() => r("hung"), 500))]);
    assert.notEqual(out, "hung");
    assert.ok(out.includes("pf2e-cm-desc"));
  } finally {
    globalThis.foundry.applications.ux = previous;
    await closePicker();
  }
});

test("L4b (geändert 0.3.1): open required places show once, as rows marked not chosen, without extra tiles", async () => {
  const dev = await renderAs(player, "development", "a2", { open: [6] });
  assert.ok(!dev.includes("pf2e-cm-tile"), "no tile box above the rows (Jules, test 0.3.0)");
  assert.equal(dev.split('data-choice="classFeat" data-level="6"').length - 1, 1, "class feat offered once");
  assert.ok(dev.includes("Nicht gewählt"));
  assert.ok(dev.includes("is-missing"));
});

test("UX-001 tablet: upright, sideways and iPad in desktop mode count as mobile, a desktop does not", async () => {
  const { isMobileViewport } = await import("../scripts/ui/shell.js");
  const mm = globalThis.matchMedia;
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const setNav = (value) => Object.defineProperty(globalThis, "navigator", { value, configurable: true });
  // matching: the single conditions that hold, e.g. "pointer: coarse". A query holds when any
  // comma-separated part holds, and a part when every "and" term of it holds.
  const media = (matching) => (query) => ({
    matches: query.split(",").some((part) => part.split(/\band\b/).every((term) => matching.includes(term.replace(/[()]/g, "").trim()))),
  });
  try {
    setNav({ platform: "Win32", maxTouchPoints: 0 });
    globalThis.matchMedia = media([]);
    assert.equal(isMobileViewport(), false, "desktop");
    globalThis.matchMedia = media(["pointer: coarse", "any-pointer: coarse", "hover: none"]); // tablet sideways, wide
    assert.equal(isMobileViewport(), true, "tablet sideways");
    globalThis.matchMedia = media(["pointer: fine", "any-pointer: coarse", "any-pointer: fine", "hover: none"]); // tablet with keyboard cover
    assert.equal(isMobileViewport(), true, "tablet with cover");
    globalThis.matchMedia = media(["max-width: 900px", "pointer: fine", "hover: hover"]); // narrow window
    assert.equal(isMobileViewport(), true, "narrow window");
    // desktop with a touch screen: any-pointer coarse, but mouse as main pointer with hover
    globalThis.matchMedia = media(["any-pointer: coarse", "any-pointer: fine", "pointer: fine", "hover: hover"]);
    assert.equal(isMobileViewport(), false, "desktop with touch screen");
    globalThis.matchMedia = media([]);
    setNav({ platform: "MacIntel", maxTouchPoints: 5 }); // iPad reporting as Mac
    assert.equal(isMobileViewport(), true, "iPad desktop mode");
    setNav({ platform: "MacIntel", maxTouchPoints: 0 }); // real Mac
    assert.equal(isMobileViewport(), false, "Mac");
  } finally {
    globalThis.matchMedia = mm;
    if (nav) Object.defineProperty(globalThis, "navigator", nav); else delete globalThis.navigator;
  }
});

test("L4b: mark B while A is stored, Übernehmen stores B", async () => {
  const stored = { uuid: uuidOf("Quick Bomber"), name: "Quick Bomber", slug: "quick-bomber", level: 2, traits: ["alchemist"] };
  const plan = { schema: 1, baseLevel: 5, classSlug: "alchemist", updatedAt: 1, levels: { 6: { decisions: { classFeats: [stored] }, state: "incomplete", stale: false, revision: 1 } } };
  const previousGet = player.getFlag;
  const previousSet = player.setFlag;
  const saved = [];
  player.getFlag = (_scope, key) => (key === "plans" ? { a2: JSON.stringify(plan) } : null);
  player.setFlag = async (scope, key, value) => { saved.push({ scope, key, value }); };
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = await openClassFeatPicker([pickerFeat("Quick Bomber"), pickerFeat("Poison Resistance")]);
  try {
    await render(app);
    assert.equal(app.applyPickerAction("row", { uuid: uuidOf("Poison Resistance") }), "expanded");
    globalThis.confirmCalls = [];
    await MobileShell.DEFAULT_OPTIONS.actions.chooseFeat.call(app);
    assert.equal(globalThis.confirmCalls.length, 1, "replacing a chosen feat asks first (M2)");
    assert.ok(globalThis.confirmCalls[0].content.includes("Quick Bomber"));
    assert.ok(globalThis.confirmCalls[0].content.includes("Poison Resistance"));
    assert.equal(saved.length, 1);
    assert.match(saved[0].key, /a2$/);
    const written = JSON.parse(saved[0].value);
    assert.deepEqual(written.levels[6].decisions.classFeats.map((f) => f.uuid), [uuidOf("Poison Resistance")]);
    assert.equal(app.picker, null, "picker closed after saving");
  } finally {
    player.getFlag = previousGet;
    player.setFlag = previousSet;
    await closePicker();
  }
});

test("L4b: a tab or filter that hides the marked feat removes the mark and disables Übernehmen", async () => {
  const app = await openClassFeatPicker([
    pickerFeat("Quick Bomber"),
    pickerFeat("Fighter Dedication", { traits: ["archetype", "dedication", "multiclass"] }),
    pickerFeat("Poison Resistance", { level: 4, traits: ["alchemist", "poison"] }),
  ]);
  try {
    await render(app);
    app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") });
    assert.equal(app.marked, uuidOf("Quick Bomber"));
    // tab switch to Archetyp hides it
    app.applyPickerAction("tab", { value: "archetype" });
    assert.equal(app.marked, null);
    let out = await render(app);
    assert.ok(!out.includes("is-marked"));
    assert.match(out, /data-action="chooseFeat" disabled/);
    // marking something visible works again; a filter that hides it clears the mark
    app.applyPickerAction("tab", { value: "all" });
    app.expanded.clear();
    app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") });
    app.applyPickerAction("rarity", { value: "" });
    assert.equal(app.marked, uuidOf("Quick Bomber"), "a filter that keeps it keeps the mark");
    app.applyPickerAction("trait", { value: "poison" });
    assert.equal(app.marked, null);
    out = await render(app);
    assert.match(out, /data-action="chooseFeat" disabled/);
  } finally {
    await closePicker();
  }
});

// ------------------------------------------------------------------ L5a choices inside feats

const choiceFeatDoc = (rules) => ({ system: { rules }, toObject: () => ({ name: "F", system: { rules: structuredClone(rules) } }) });
const ASSURANCE = { key: "ChoiceSet", flag: "assurance", prompt: "PF2ECM.Plan.Choose", choices: { config: "skills" } };

/** Stand-ins for PF2e's item and rule elements, as in tests/feat-choices-foundry.test.js. */
function withPf2eStandIns(optionsByFlag) {
  const a2 = actors.find((a) => a.id === "a2");
  const saved = { CONFIG: globalThis.CONFIG, clone: a2.clone };
  a2.clone = () => ({ getRollOptions: () => [] });
  globalThis.CONFIG = {
    Item: {
      documentClass: class {
        constructor(source, { parent }) { this._source = source; this.actor = parent; }
        prepareActorData() {}
        getRollOptions() { return []; }
        prepareRuleElements() {
          return this._source.system.rules.map((data, sourceIndex) => ({
            sourceIndex, key: data.key, flag: data.flag, prompt: data.prompt, predicate: [],
            resolveInjectedProperties: () => ({ test: () => true }),
            inflateChoices: async () => optionsByFlag[data.flag] ?? [],
          }));
        }
      },
    },
  };
  return () => { globalThis.CONFIG = saved.CONFIG; a2.clone = saved.clone; };
}

async function resetChoiceCache() {
  (await import("../scripts/foundry/feat-choices.js")).resetFeatChoices();
  globalThis.featDocs.clear();
}

function withPlanFlag(plan) {
  const previous = { get: player.getFlag, set: player.setFlag };
  const saved = [];
  player.getFlag = (_s, key) => (key === "plans" && plan ? { a2: JSON.stringify(plan) } : null);
  player.setFlag = async (scope, key, value) => { saved.push({ scope, key, value }); };
  return { saved, restore: () => { player.getFlag = previous.get; player.setFlag = previous.set; } };
}

test("L5A-30 picker: a feat whose choice only works on the desktop is blocked with the reason and sits below the pickable ones", async () => {
  await resetChoiceCache();
  const { classifyFeats } = await import("../scripts/foundry/feat-choices.js");
  globalThis.featDocs.set(uuidOf("Aaa Desktop"), choiceFeatDoc([{ key: "ChoiceSet", flag: "x", choices: { ownedItems: true, types: ["weapon"] } }]));
  const feats = [pickerFeat("Aaa Desktop"), pickerFeat("Bbb Plain")];
  // Before the classification arrives a row counts as pickable (the picker never waits for it);
  // the Foundry hook then updates the rows in place (applyChoiceModes, L5A-13).
  await classifyFeats(actors[1], feats.map((f) => f.uuid));
  const app = await openClassFeatPicker(feats);
  try {
    let out = await render(app);
    assert.ok(out.includes("Auswahl nur am Desktop möglich"), out.slice(0, 400));
    assert.ok(out.indexOf("Bbb Plain") < out.indexOf("Aaa Desktop"), "blocked row after pickable row");
    assert.equal(app.applyPickerAction("row", { uuid: uuidOf("Aaa Desktop") }), "expanded");
    assert.match(await render(app), /data-action="chooseFeat" disabled/);
  } finally {
    await closePicker();
    await resetChoiceCache();
  }
});

test("L5A-31 Übernehmen on a feat with a choice opens the choice step; the pick is stored typed with label and flag", async () => {
  await resetChoiceCache();
  const restoreCfg = withPf2eStandIns({
    assurance: [{ value: "athletics", label: "Athletik", img: "a.webp" }, { value: 3, label: "Drei", img: null }, { value: { id: "x" }, label: "Objekt", img: null }],
  });
  const p = withPlanFlag(null);
  const feat = pickerFeat("Bbb Assurance");
  globalThis.featDocs.set(feat.uuid, choiceFeatDoc([ASSURANCE]));
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const actions = MobileShell.DEFAULT_OPTIONS.actions;
  const app = await openClassFeatPicker([feat]);
  try {
    await render(app);
    app.applyPickerAction("row", { uuid: feat.uuid });
    await actions.chooseFeat.call(app);
    assert.equal(p.saved.length, 0, "nothing is stored before the choice is made");
    assert.ok(app.choiceStep?.current, "choice step open");
    let out = await render(app);
    assert.ok(out.includes("Wählen"), "prompt of the rule is the heading");
    assert.ok(out.includes("Athletik") && out.includes("Drei") && out.includes('data-action="markOption"'));
    assert.match(out, /data-action="applyOption" disabled/);
    assert.ok(out.includes('data-action="cancelChoice"'));
    actions.markOption.call(app, null, { dataset: { option: "1" } });
    assert.match(await render(app), /data-action="applyOption"\s*>/);
    await actions.applyOption.call(app);
    assert.equal(p.saved.length, 1);
    const stored = JSON.parse(p.saved[0].value).levels[6].decisions.classFeats[0];
    assert.strictEqual(stored.choices.assurance, 3, "number stays a number");
    assert.deepEqual(stored.choiceSelections[0], { flag: "assurance", value: 3, label: "Drei" });
    assert.equal(app.picker, null);
  } finally {
    p.restore();
    restoreCfg();
    await closePicker();
    await resetChoiceCache();
  }
});

test("L5A-32 Abbrechen in the choice step drops the feat and keeps the stored plan", async () => {
  await resetChoiceCache();
  const restoreCfg = withPf2eStandIns({ assurance: [{ value: "athletics", label: "Athletik", img: null }] });
  const p = withPlanFlag(null);
  const feat = pickerFeat("Bbb Assurance");
  globalThis.featDocs.set(feat.uuid, choiceFeatDoc([ASSURANCE]));
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const actions = MobileShell.DEFAULT_OPTIONS.actions;
  const app = await openClassFeatPicker([feat]);
  try {
    await render(app);
    app.applyPickerAction("row", { uuid: feat.uuid });
    await actions.chooseFeat.call(app);
    assert.ok(app.choiceStep);
    actions.cancelChoice.call(app);
    assert.equal(app.choiceStep, null);
    assert.ok(app.picker, "back at the feat list");
    assert.equal(p.saved.length, 0);
    assert.ok((await render(app)).includes('name="pf2e-cm-search"'));
  } finally {
    p.restore();
    restoreCfg();
    await closePicker();
    await resetChoiceCache();
  }
});

test("L5A-33 a feat with two dependent rules asks twice; one without choices is stored right away", async () => {
  await resetChoiceCache();
  const restoreCfg = withPf2eStandIns({ first: [{ value: "a", label: "Erste", img: null }], second: [{ value: "b", label: "Zweite", img: null }] });
  const p = withPlanFlag(null);
  const two = pickerFeat("Bbb Two");
  const plain = pickerFeat("Ccc Plain");
  globalThis.featDocs.set(two.uuid, choiceFeatDoc([{ ...ASSURANCE, flag: "first" }, { ...ASSURANCE, flag: "second", prompt: "PF2ECM.Plan.Change" }]));
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const actions = MobileShell.DEFAULT_OPTIONS.actions;
  const app = await openClassFeatPicker([two, plain]);
  try {
    await render(app);
    app.applyPickerAction("row", { uuid: two.uuid });
    await actions.chooseFeat.call(app);
    assert.equal(app.choiceStep.current.flag, "first");
    actions.markOption.call(app, null, { dataset: { option: "0" } });
    await actions.applyOption.call(app);
    assert.equal(app.choiceStep.current.flag, "second");
    actions.markOption.call(app, null, { dataset: { option: "0" } });
    await actions.applyOption.call(app);
    const stored = JSON.parse(p.saved[0].value).levels[6].decisions.classFeats[0];
    assert.deepEqual(stored.choices, { first: "a", second: "b" });
    assert.equal(Object.keys(stored.choiceSelections).length, 2);

    const app2 = await openClassFeatPicker([plain]);
    await render(app2);
    app2.applyPickerAction("row", { uuid: plain.uuid });
    await actions.chooseFeat.call(app2);
    assert.equal(app2.choiceStep, null);
    assert.deepEqual(JSON.parse(p.saved[1].value).levels[6].decisions.classFeats[0].choices, {});
  } finally {
    p.restore();
    restoreCfg();
    await closePicker();
    await resetChoiceCache();
  }
});

test("L5A-34 plan overview shows the choice behind the feat name; a feat missing its choice says so and the level is incomplete", async () => {
  await resetChoiceCache();
  const { classifyFeats } = await import("../scripts/foundry/feat-choices.js");
  const done = { uuid: "Compendium.t.feats.Item.done", name: "Fertigkeitsgewissheit", slug: "assurance", choices: { assurance: "athletics" },
    choiceSelections: { 0: { flag: "assurance", value: "athletics", label: "Athletik" } } };
  const old = { uuid: "Compendium.t.feats.Item.old", name: "Alter Plan", slug: "old", choices: {} };
  globalThis.featDocs.set(done.uuid, choiceFeatDoc([ASSURANCE]));
  globalThis.featDocs.set(old.uuid, choiceFeatDoc([ASSURANCE]));
  await classifyFeats(actors[1], [done.uuid, old.uuid]);
  const mkPlan = (feat) => ({ schema: 1, baseLevel: 5, classSlug: "alchemist", updatedAt: 1, levels: { 6: { decisions: { classFeats: [feat] }, state: "valid", stale: false, revision: 1 } } });
  const p = withPlanFlag(mkPlan(done));
  try {
    const out = await renderAs(player, "development", "a2", { open: [6] });
    assert.ok(out.includes("Fertigkeitsgewissheit (Athletik)"), out.match(/Klassentalent[\s\S]{0,300}/)?.[0]);
    assert.ok(!out.includes("Auswahl fehlt"));
    p.restore();
    const p2 = withPlanFlag(mkPlan(old));
    try {
      const out2 = await renderAs(player, "development", "a2", { open: [6] });
      assert.ok(out2.includes("Auswahl fehlt"), out2.match(/Klassentalent[\s\S]{0,300}/)?.[0]);
      assert.ok(out2.includes("unvollständig"), "level counts as incomplete");
    } finally {
      p2.restore();
    }
  } finally {
    await resetChoiceCache();
  }
});

test("L5A-35 GM overview lists the planned feats with their choice", async () => {
  await resetChoiceCache();
  const plan = {
    schema: 1, baseLevel: 3, classSlug: "alchemist", updatedAt: 1,
    levels: { 4: { decisions: { skillFeats: [{ uuid: "f", name: "Fertigkeitsgewissheit", slug: "assurance", choices: { assurance: "athletics" },
      choiceSelections: { 0: { flag: "assurance", value: "athletics", label: "Athletik" } } }] }, state: "incomplete", stale: false, revision: 1 } },
  };
  const previous = player.getFlag;
  player.getFlag = (_scope, key) => (key === "plans" ? { a1: JSON.stringify(plan) } : null);
  try {
    const out = await renderAs(gm, "character");
    assert.ok(out.includes("Fertigkeitsgewissheit (Athletik)"), out.match(/Plan für Stufe 4[\s\S]{0,500}/)?.[0]);
  } finally {
    player.getFlag = previous;
    await resetChoiceCache();
  }
});

test("M1: Entwicklung lists levels 1 to 20, only the reached level is expanded and highlighted", async () => {
  const dev = await renderAs(player, "development", "a2"); // level 5
  for (let level = 1; level <= 20; level += 1) assert.ok(dev.includes(`data-action="toggleLevel" data-level="${level}"`), `level ${level}`);
  const current = dev.match(/<section class="pf2e-cm-level is-current[^"]*">/g) ?? [];
  assert.equal(current.length, 1);
  assert.match(dev, /is-current is-open">\s*<button[^>]*data-level="5" aria-expanded="true"/);
  assert.match(dev, /data-level="6" aria-expanded="false"/);
  assert.equal(dev.split("aktuelle Stufe").length - 1, 1);
  assert.match(dev, /data-level="6" aria-expanded="false"[\s\S]*?<div class="pf2e-cm-level-body" hidden>/, "level 6 body hidden");
});

test("M2: a level far ahead can be planned; the picker stores into that level", async () => {
  const app = await openClassFeatPicker([pickerFeat("Quick Bomber")]);
  const p = withPlanFlag(null);
  try {
    app.picker = { id: "classFeat", level: 10 };
    const out = await render(app);
    assert.ok(out.includes("Stufe 10"), "picker head names level 10");
    app.applyPickerAction("row", { uuid: uuidOf("Quick Bomber") });
    globalThis.confirmCalls = [];
    const { MobileShell } = await import("../scripts/ui/shell.js");
    await MobileShell.DEFAULT_OPTIONS.actions.chooseFeat.call(app);
    assert.equal(globalThis.confirmCalls.length, 0, "a first pick without consequences does not ask");
    const written = JSON.parse(p.saved[0].value);
    assert.deepEqual(written.levels[10].decisions.classFeats.map((f) => f.name), ["Quick Bomber"]);
    assert.equal(written.levels[6], undefined);
  } finally {
    p.restore();
    await closePicker();
  }
});

test("M2: removing always asks; Abbrechen stores nothing and keeps the picker open", async () => {
  const stored = { uuid: uuidOf("Quick Bomber"), name: "Quick Bomber", slug: "quick-bomber", level: 2, traits: ["alchemist"] };
  const p = withPlanFlag({ schema: 1, baseLevel: 5, classSlug: "alchemist", updatedAt: 1, levels: { 6: { decisions: { classFeats: [stored] }, state: "incomplete", stale: false, revision: 1 } } });
  const app = await openClassFeatPicker([pickerFeat("Quick Bomber")]);
  const { MobileShell } = await import("../scripts/ui/shell.js");
  try {
    await render(app);
    globalThis.confirmCalls = [];
    globalThis.confirmAnswer = false;
    await MobileShell.DEFAULT_OPTIONS.actions.clearChoice.call(app);
    assert.equal(globalThis.confirmCalls.length, 1);
    assert.ok(globalThis.confirmCalls[0].content.includes("wird entfernt"));
    assert.ok(!globalThis.confirmCalls[0].content.includes("geleert"), "no consequence list without consequences");
    assert.equal(p.saved.length, 0);
    assert.notEqual(app.picker, null);
    globalThis.confirmAnswer = true;
    await MobileShell.DEFAULT_OPTIONS.actions.clearChoice.call(app);
    assert.equal(p.saved.length, 1);
    assert.deepEqual(JSON.parse(p.saved[0].value).levels[6].decisions.classFeats, []);
  } finally {
    globalThis.confirmAnswer = true;
    p.restore();
    await closePicker();
  }
});

test("M3-S1: target window shows group mode, the sheet → target line and the planned picks", async () => {
  game.user = gm;
  const stored = { uuid: "Compendium.t.feats.Item.QuickBomber", name: "Quick <b>Bomber</b>", slug: "quick-bomber", level: 2, traits: ["alchemist"] };
  const p = withPlanFlag({ schema: 1, baseLevel: 5, classSlug: "alchemist", updatedAt: 1, levels: { 6: { decisions: { classFeats: [stored] }, state: "incomplete", stale: false, revision: 1 } } });
  const previous = settings.get("syncTarget");
  settings.set("syncTarget", { mode: "group", groupLevel: 6, perActor: {} });
  try {
    const { TargetApp } = await import("../scripts/ui/target-app.js");
    const app = new TargetApp();
    const out = await app._renderHTML(await app._prepareContext());
    assert.ok(!out.includes("MISSING:"), out.match(/MISSING:[^<"]*/)?.[0]);
    assert.ok(out.includes('value="group" checked'));
    assert.ok(out.includes("Bogen: Stufe 5 → Ziel: Stufe 6"));
    assert.ok(out.includes("Klassentalent: Quick &lt;b&gt;Bomber&lt;/b&gt;"), "pick shown, name escaped");
    assert.ok(out.includes("offen: Fertigkeitstalent"));
    assert.ok(!out.includes('name="actorLevel"'), "no per-character dropdowns in group mode");
    settings.set("syncTarget", { mode: "character", groupLevel: null, perActor: {} });
    const per = await app._renderHTML(await app._prepareContext());
    assert.ok(per.includes('name="actorLevel"'));
    assert.ok(per.includes("Nichts zu tun"));
  } finally {
    settings.set("syncTarget", previous);
    p.restore();
    game.user = player;
  }
});
