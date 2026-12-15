import { runtimeRoot } from '../context.js';
export function localize(key) {
  const i18n = runtimeRoot().game?.i18n;
  return i18n ? i18n.localize(`PF2E_LEVELER.${key}`) : `PF2E_LEVELER.${key}`;
}

export function format(key, data = {}) {
  const i18n = runtimeRoot().game?.i18n;
  return i18n
    ? i18n.format(`PF2E_LEVELER.${key}`, data)
    : Object.entries(data).reduce((r, [k, v]) => r.replace(`{${k}}`, v), `PF2E_LEVELER.${key}`);
}
