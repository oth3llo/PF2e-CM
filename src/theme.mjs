// Darstellung (Eisen & Glut, Pergament & Leder). Pro Gerät gespeichert (Client-Einstellung `theme`), kein Actor- oder Welt-Zugriff.
// Das Thema steht als Attribut `data-mp-theme` am <html>-Element; die Werte liegen in styles/art-themes.css.
// Ein lokaler Zwischenspeicher (localStorage) setzt das Thema schon beim Laden des Moduls, vor dem Foundry-Init, damit der Start nicht kurz im falschen Design erscheint.
export const THEME_KEY = 'theme';
export const THEMES = ['eisen', 'pergament'];
export const DEFAULT_THEME = 'eisen';
export const THEME_CACHE = 'pf2emp-theme';
export function normalizeTheme(value) { return THEMES.includes(value) ? value : DEFAULT_THEME; }
export function readTheme(settings = globalThis.game?.settings, id = 'pf2e-mobile-player') {
  try { return normalizeTheme(settings?.get?.(id, THEME_KEY)); } catch { return DEFAULT_THEME; }
}
export function applyTheme(value, doc = globalThis.document, storage = globalThis.localStorage) {
  const theme = normalizeTheme(value);
  doc?.documentElement?.setAttribute?.('data-mp-theme', theme);
  try { storage?.setItem?.(THEME_CACHE, theme); } catch { /* Zwischenspeicher ist optional */ }
  return theme;
}
export function applyCachedTheme(doc = globalThis.document, storage = globalThis.localStorage) {
  let cached; try { cached = storage?.getItem?.(THEME_CACHE); } catch { cached = null; }
  return applyTheme(cached, doc, storage);
}
export async function saveTheme(value, settings = globalThis.game?.settings, id = 'pf2e-mobile-player') {
  const theme = normalizeTheme(value);
  await settings.set(id, THEME_KEY, theme);
  return theme;
}
applyCachedTheme();
