/**
 * Whether the mobile shell may be opened (Jules, 18.12.2026): never for a GM on a phone or
 * tablet. A GM on a desktop viewport keeps the GM overview and approvals.
 * @param {{isGM: boolean, isMobile: boolean}} input
 * @returns {boolean}
 */
export function shellAllowed({ isGM, isMobile }) {
  return !(isGM && isMobile);
}
