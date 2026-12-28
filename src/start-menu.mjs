// Startmenü wie bei Pathbuilder: "Neuer Charakter" und "Charakter laden". Reine Logik ohne Foundry-Zugriff, Anbindung in main.mjs.
// Das Menü erscheint bei jedem Start der mobilen Ansicht und ersetzt die automatische Übernahme (Jules, 28.12.2026).

// Zuletzt benutzter Charakter zuerst, der Rest nach Name. Leere oder fehlende Namen sortieren ans Ende.
export function orderCharacters(list = [], lastId = null) {
  const name = a => String(a?.name ?? '');
  const rest = list.filter(a => a?.id !== lastId).sort((a, b) => name(a).localeCompare(name(b), 'de', {sensitivity: 'base'}));
  const last = list.find(a => a?.id === lastId);
  return last ? [last, ...rest] : rest;
}

// Was können die beiden Knöpfe? create: 'direct' (Spieler darf Actors anlegen), 'request' (GM legt den leeren Actor an),
// 'off' (Einstellung writeCharacterBuild aus: Anlegen in der App nicht möglich, GM informieren).
export function startOptions({ownedCount = 0, buildWrite = false, canCreate = false} = {}) {
  return {load: ownedCount > 0, create: !buildWrite ? 'off' : canCreate ? 'direct' : 'request'};
}
