import { test } from "node:test";
import assert from "node:assert/strict";
import { html, raw, escapeHTML, stripTags } from "../scripts/core/html.js";

test("L4b html: normal values are escaped, raw() values are not", () => {
  const name = '<img src=x onerror="a">';
  assert.equal(html`<b>${name}</b>`.text, "<b>&lt;img src=x onerror=&quot;a&quot;&gt;</b>");
  assert.equal(html`<div>${raw("<p>ok</p>")}</div>`.text, "<div><p>ok</p></div>");
  assert.equal(html`<i>${html`<u>${"<"}</u>`}</i>`.text, "<i><u>&lt;</u></i>");
  assert.equal(escapeHTML("a&b"), "a&amp;b");
});

test("L4b stripTags: plain text from compendium HTML and Foundry enrichers", () => {
  assert.equal(stripTags("<p>Du <strong>wirst</strong> &amp; bleibst.</p><p>Zweiter&nbsp;Absatz</p>"), "Du wirst & bleibst. Zweiter Absatz");
  assert.equal(stripTags("Siehe @UUID[Compendium.x.y]{Fireball} und @Check[reflex|dc:20]"), "Siehe Fireball und");
  assert.equal(stripTags(null), "");
});
