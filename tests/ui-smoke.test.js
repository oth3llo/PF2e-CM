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
    class: { system: { classFeatLevels: { value: [2, 4, 6] }, skillFeatLevels: { value: [2, 4, 6] }, skillIncreaseLevels: { value: [3, 5] } } },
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
  assert.ok(dev.includes("Stufe 6 bringt:"));
  assert.ok(dev.includes("Klassentalent"));
  assert.ok(dev.includes("Fertigkeitstalent"));
  const a2 = actors.find((a) => a.id === "a2");
  const cls = a2.class;
  a2.class = null;
  try {
    assert.ok((await renderAs(player, "development", "a2")).includes("keine Klasse"));
  } finally {
    a2.class = cls;
  }
});
