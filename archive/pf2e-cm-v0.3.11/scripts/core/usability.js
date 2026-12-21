/**
 * Foundry's core warning about a too small window ("requires a usable window
 * dimensions of 1024px by 768px"). The text is not in the language files of
 * v14 and carries the measured size, so it is recognised by its fixed parts.
 */
const LOW_RESOLUTION = /usable window dimensions? of \d+px by \d+px/i;

export function isLowResolutionWarning(message) {
  return typeof message === "string" && LOW_RESOLUTION.test(message);
}
