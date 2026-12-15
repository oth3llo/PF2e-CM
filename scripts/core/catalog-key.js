/**
 * Key of the persistent feat catalog cache (L4b). The cached list is only valid for exactly
 * the world, system, module, language and compendium content it was built from; any change
 * produces another key and the old entry is replaced. Pure: the Foundry adapter gathers the input.
 */

/** Small, stable text hash (djb2), enough to tell two settings or module lists apart. */
export function hashText(text) {
  let hash = 5381;
  const value = String(text ?? "");
  for (let i = 0; i < value.length; i += 1) hash = ((hash * 33) ^ value.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

/**
 * input: { worldId, systemVersion, moduleVersion, lang, packs: [{ key, size }],
 *          settings (text that changes what a player may see), modules (["id@version", ...]) }.
 * Returns the key text, or null when the input is too incomplete to trust a cache
 * (no world id, no packs, a pack without a usable index size, or a world compendium that
 * holds feats: those can change without the index size changing, so nothing is cached then).
 */
export function catalogKey({ worldId, systemVersion, moduleVersion, lang, packs, settings = "", modules = [], names = "" } = {}) {
  if (!worldId || !Array.isArray(packs) || packs.length === 0) return null;
  const sizes = [];
  for (const pack of packs) {
    if (pack?.world) return null;
    const size = Number(pack?.size);
    if (!pack?.key || !Number.isFinite(size) || size < 0) return null;
    sizes.push(`${pack.key}:${size}`);
  }
  sizes.sort();
  return [
    worldId,
    systemVersion ?? "",
    moduleVersion ?? "",
    lang ?? "",
    hashText(sizes.join(",")),
    hashText(settings),
    hashText([...modules].sort().join(",")),
    // Sample of feat names from the in-memory index: changes once Babele has translated it.
    hashText(names),
  ].join("|");
}
