import { MODULE_ID } from "../core/constants.js";
import { setEnglishPrerequisites } from "../core/leveler/prerequisites/english-prerequisites.js";

/**
 * Load data/prerequisites-en.json (English prerequisite texts of the PF2e feats, made by
 * tools/extract_prerequisites.py) and register it. Never throws and never blocks: checks that run
 * before the table arrives behave as before. Failures are only logged as warnings.
 * deps: { fetchFn, route(path), systemVersion, version, log, warn }. Returns the number of feats (0 on failure).
 */
export async function loadEnglishPrerequisites({
  fetchFn = globalThis.fetch,
  route = (path) => foundry.utils.getRoute(path),
  systemVersion = globalThis.game?.system?.version,
  version = globalThis.game?.modules?.get(MODULE_ID)?.version,
  log = (message) => console.info(message),
  warn = (message, err) => console.warn(message, err),
} = {}) {
  try {
    const query = version ? `?v=${encodeURIComponent(version)}` : "";
    const response = await fetchFn(`${route(`modules/${MODULE_ID}/data/prerequisites-en.json`)}${query}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const table = await response.json();
    const count = setEnglishPrerequisites(table);
    if (count === 0) throw new Error("table is empty or malformed");
    log(`${MODULE_ID} | english prerequisites: ${count} feats (PF2e ${table.pf2eVersion})`);
    if (systemVersion && table.pf2eVersion && systemVersion !== table.pf2eVersion) {
      warn(`${MODULE_ID} | english prerequisites are from PF2e ${table.pf2eVersion}, this world runs ${systemVersion} (feats added later fall back to the translated texts)`);
    }
    return count;
  } catch (err) {
    warn(`${MODULE_ID} | english prerequisites not loaded, translated texts are used`, err);
    return 0;
  }
}
