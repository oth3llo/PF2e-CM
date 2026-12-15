import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { descriptionHtml } from "../scripts/foundry/enrich.js";

const saved = { foundry: globalThis.foundry, TextEditor: globalThis.TextEditor };
const warn = console.warn;
afterEach(() => {
  globalThis.foundry = saved.foundry;
  globalThis.TextEditor = saved.TextEditor;
  console.warn = warn;
});

test("L4b enrich: v14 TextEditor.implementation is used with async option", async () => {
  let seen;
  globalThis.foundry = { applications: { ux: { TextEditor: { implementation: { enrichHTML: async (text, options) => { seen = options; return `<p>E:${text}</p>`; } } } } } };
  assert.equal(await descriptionHtml("<p>x</p>"), "<p>E:<p>x</p></p>");
  assert.equal(seen.async, true);
});

test("L4b enrich: falls back to globalThis.TextEditor", async () => {
  globalThis.foundry = {};
  globalThis.TextEditor = { enrichHTML: async () => "<b>old</b>" };
  assert.equal(await descriptionHtml("x"), "<b>old</b>");
});

test("L4b enrich: failure or missing editor gives escaped plain text without tags", async () => {
  console.warn = () => {};
  globalThis.foundry = { applications: { ux: { TextEditor: { implementation: { enrichHTML: async () => { throw new Error("boom"); } } } } } };
  assert.equal(await descriptionHtml("<p>Du <b>bist</b> <script>x</script> @UUID[a.b]{Link} &lt;</p>"), "<p>Du bist x Link &lt;</p>");
  globalThis.foundry = {};
  globalThis.TextEditor = undefined;
  assert.equal(await descriptionHtml("<i>a</i>"), "<p>a</p>");
  assert.equal(await descriptionHtml("   "), "");
});
