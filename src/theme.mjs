// Darstellung (Dunkel/Hell). Pro Gerät gespeichert (Client-Einstellung `theme`), kein Actor- oder Welt-Zugriff.
// Das Thema steht als Attribut `data-mp-theme` am <html>-Element; die Tokens kommen aus tokens.css (dunkel) und theme-light.css (hell).
export const THEME_KEY = 'theme';
export const THEMES = ['dark', 'light'];
export const DEFAULT_THEME = 'dark';
export function normalizeTheme(value) { return THEMES.includes(value) ? value : DEFAULT_THEME; }
export function readTheme(settings = globalThis.game?.settings, id = 'pf2e-mobile-player') {
  try { return normalizeTheme(settings?.get?.(id, THEME_KEY)); } catch { return DEFAULT_THEME; }
}
export function applyTheme(value, doc = globalThis.document) {
  const theme = normalizeTheme(value);
  doc?.documentElement?.setAttribute?.('data-mp-theme', theme);
  return theme;
}
export async function saveTheme(value, settings = globalThis.game?.settings, id = 'pf2e-mobile-player') {
  const theme = normalizeTheme(value);
  await settings.set(id, THEME_KEY, theme);
  return theme;
}
