import { MODULE_ID } from "../core/constants.js";
import { reportHtml } from "../core/sync-ledger.js";
import { reportLabels } from "../ui/choice-text.js";

/**
 * The sync log (ADR-003 point 6, Jules 16.12.2026): one journal "PF2e-CM Protokoll", visible to the
 * GM only, with one text page per character of the group, created on the first write. Every sync
 * appends an entry: date, player, per level what was written.
 */

const LOG_NAME = "PF2e-CM Protokoll";
const NONE = () => globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.NONE ?? 0;
const TEXT_HTML = () => globalThis.CONST?.JOURNAL_ENTRY_PAGE_FORMATS?.HTML ?? 1;

async function logJournal() {
  const found = game.journal.find((j) => j.getFlag(MODULE_ID, "log") === true);
  if (found) return found;
  return JournalEntry.create({ name: LOG_NAME, ownership: { default: NONE() }, flags: { [MODULE_ID]: { log: true } } });
}

async function actorPage(journal, actor) {
  const page = journal.pages.find((p) => p.getFlag(MODULE_ID, "actorUuid") === actor.uuid);
  if (page) return page;
  const [made] = await journal.createEmbeddedDocuments("JournalEntryPage", [
    { name: actor.name, type: "text", text: { content: "", format: TEXT_HTML() }, flags: { [MODULE_ID]: { actorUuid: actor.uuid } } },
  ]);
  return made;
}

/** Append one sync report to the character's page. */
export async function appendLog(actor, report) {
  const journal = await logJournal();
  const page = await actorPage(journal, actor);
  const at = new Date().toLocaleString(game.i18n.lang);
  const entry = reportHtml(report, reportLabels(), { heading: false, at: report.user ? `${at} · ${report.user}` : at });
  const before = page.text?.content ?? "";
  await page.update({ "text.content": `${before}<section class="pf2e-cm-log-entry">${entry}</section><hr>` });
}
