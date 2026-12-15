import { MODULE_ID } from "../core/constants.js";
import { html, stripTags } from "../core/html.js";

/**
 * Compendium description as HTML that is safe to insert. The text comes from compendium
 * entries and also from world items (world feats are part of the catalog). Both are inserted
 * as enriched HTML at the same trust level as the PF2e item sheet: whoever can edit an item
 * can put markup into it. Foundry enriches it so links, inline rolls and @UUID references
 * render. If enrichment is not available or fails, the plain text without tags is returned,
 * escaped. Always resolves to a string of HTML.
 */
export async function descriptionHtml(text) {
  const source = String(text ?? "");
  if (!source.trim()) return "";
  try {
    const editor = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    if (typeof editor?.enrichHTML !== "function") throw new Error("TextEditor.enrichHTML not available");
    const enriched = await editor.enrichHTML(source, { async: true });
    if (typeof enriched !== "string") throw new Error("enrichHTML returned no text");
    return enriched;
  } catch (err) {
    console.warn(`${MODULE_ID} | description not enriched`, err);
    return html`<p>${stripTags(source)}</p>`.text;
  }
}
