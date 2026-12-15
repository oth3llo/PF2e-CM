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
    getFlag: () => undefined,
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
  assert.ok(dev.includes("nicht vollständig und gültig geplant"));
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

test("Foundry test 15.12. M7: mobile shell marks the body so opened sheets fit the screen", async () => {
  const { MobileShell, MOBILE_BODY_CLASS } = await import("../scripts/ui/shell.js");
  const classes = new Set();
  const classList = { add: (c) => classes.add(c), remove: (c) => classes.delete(c) };
  globalThis.document = { body: { classList } };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.window = { innerWidth: 390, innerHeight: 844 };
  const app = MobileShell.instance;
  app.element = { classList };
  app.setPosition = () => {};
  game.user = player;
  await MobileShell.open();
  assert.ok(classes.has(MOBILE_BODY_CLASS));
  app._onClose({});
  assert.ok(!classes.has(MOBILE_BODY_CLASS));
  const css = readFileSync(new URL("../styles/pf2e-cm.css", import.meta.url), "utf8");
  assert.ok(css.includes(`body.${MOBILE_BODY_CLASS} .window-app.sheet`));
  assert.ok(css.includes(`body.${MOBILE_BODY_CLASS} .application.sheet`));
});
