// Foundry-Recht "Actors erstellen" (ACTOR_CREATE) für die Spielerrollen mit der Moduleinstellung koppeln.
// Reine Logik: roles = Rollen, die das Recht heute haben; granted = Rollen, die das Modul selbst ergänzt hat.
// Beim Ausschalten wird nur zurückgenommen, was das Modul selbst gesetzt hat (Jules, 29.12.2026).
export const PLAYER_ROLES = [1, 2, 3, 4];
const norm = v => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 4))].sort();

export function planPermission({enabled, roles, granted}) {
  const cur = norm(roles), mine = norm(granted);
  if (enabled) {
    const add = PLAYER_ROLES.filter(r => !cur.includes(r));
    const nextGranted = norm([...mine.filter(r => cur.includes(r) || add.includes(r)), ...add]);
    const nextRoles = norm([...cur, ...add]);
    return {roles: nextRoles, granted: nextGranted, changed: add.length > 0 || nextGranted.length !== mine.length};
  }
  const keep = cur.filter(r => !mine.includes(r));
  return {roles: keep, granted: [], changed: keep.length !== cur.length || mine.length > 0};
}
