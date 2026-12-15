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
const gm = { id: "gm", name: "SL", isGM: true, getFlag: () => null, character: null, can: () => true };
const actors = [makeActor("a1", "Amiri <b>", 3, ["p1"]), makeActor("a2", "Valeros", 5, ["p1"]), makeActor("a3", "Ezren", 20, [])];

before(async () => {
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } };
  globalThis.foundry = {
    applications: { api: { ApplicationV2: class { render() {} } } },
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
  settings.set("setup", { complete: true, revision: 1 });
  settings.set("approvals", { "Actor.a2": { toLevel: 6, operationId: "op" } });
  settings.set("levelLedger", { "Actor.a1": 3, "Actor.a2": 5, "Actor.a3": 19 });
  settings.set("commitInModule", false);
});

async function renderAs(user, tab, actorId = null) {
  game.user = user;
  const { MobileShell } = await import("../scripts/ui/shell.js");
  const app = new MobileShell();
  app.tab = tab;
  app.actorId = actorId;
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
  assert.ok(dev.includes("Stufe 6 ist von der Spielleitung freigegeben"));
  // UX: no "not validly planned" error while no plan editor exists.
  assert.ok(!dev.includes("nicht vollständig und gültig geplant"));
  assert.ok(dev.includes("am Rechner im PF2e-Charakterbogen"));
  await renderAs(player, "more", "a2");
});

test("player cannot open an actor they do not own", async () => {
  const out = await renderAs(player, "character", "a3");
  assert.ok(!out.includes("Ezren"));
});

test("GM overview shows approval, untracked change and approve button", async () => {
  const out = await renderAs(gm, "character");
  assert.ok(out.includes("Stufe 6 freigegeben, noch nicht übernommen"));
  assert.ok(out.includes("Stufe ohne Freigabe geändert: 19 auf 20"));
  assert.ok(out.includes('data-action="approve" data-uuid="Actor.a1"'));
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

test("review: GM sees a book button for a reached approval", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  a2.level = 6;
  try {
    const out = await renderAs(gm, "character");
    assert.ok(out.includes('data-action="book" data-uuid="Actor.a2"'));
  } finally {
    a2.level = 5;
  }
});

test("UX: player with a reached but unbooked approval is not told to change the level again", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  a2.level = 6;
  try {
    const dev = await renderAs(player, "development", "a2");
    assert.ok(dev.includes("Stufe 6 ist übernommen"));
    assert.ok(!dev.includes("am Rechner im PF2e-Charakterbogen"));
    assert.ok(!dev.includes("ist von der Spielleitung freigegeben"));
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

test("POC-TXN: with the world setting on, an approved level gets an active apply button", async () => {
  settings.set("commitInModule", true);
  try {
    const dev = await renderAs(player, "development", "a2");
    assert.ok(dev.includes('data-action="applyLevel"'));
    assert.ok(dev.includes("Talente und Steigerungen wählst du danach"));
    assert.ok(!dev.includes("noch in Arbeit"));
  } finally {
    settings.set("commitInModule", false);
  }
  const off = await renderAs(player, "development", "a2");
  assert.ok(!off.includes('data-action="applyLevel"'));
});

test("POC-TXN: a stuck operation shows the abort button to the player and a note to the GM", async () => {
  const a2 = actors.find((a) => a.id === "a2");
  a2.flags["pf2e-cm"] = { pendingOperation: { operationId: "op", fromLevel: 5, toLevel: 6, startedAt: 0 } };
  try {
    const dev = await renderAs(player, "development", "a2");
    assert.ok(dev.includes('data-action="abortTxn"'));
    assert.ok(dev.includes("nicht abgeschlossen"));
    assert.ok(!dev.includes('data-action="applyLevel"'));
    const gmView = await renderAs(gm, "character");
    assert.ok(gmView.includes("Übernahme im Modul offen: nicht abgeschlossen, Stufe unverändert"));
  } finally {
    a2.flags = {};
  }
});

test("RULE-001 development tab lists the choices of the next level", async () => {
  const dev = await renderAs(player, "development", "a2");
  assert.ok(dev.includes("Stufe 6 planen"));
  assert.ok(dev.includes("Klassentalent"));
  assert.ok(dev.includes("Fertigkeitstalent"));
  assert.ok(dev.includes('data-action="pickChoice" data-choice="classFeat"'));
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

test("L4b: planner shows tiles for open required places and marks them as not chosen", async () => {
  const dev = await renderAs(player, "development", "a2");
  assert.match(dev, /class="pf2e-cm-tile" data-action="pickChoice" data-choice="classFeat"><span>Klassentalent<\/span>\s*<strong>1<\/strong>/);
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
    await MobileShell.DEFAULT_OPTIONS.actions.chooseFeat.call(app);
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
