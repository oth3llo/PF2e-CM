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
// Neuanlage ist immer möglich (Jules, 29.12.2026): mit dem Recht direkt, sonst über eine Anfrage an den GM.
export function startOptions({ownedCount = 0, canCreate = false} = {}) {
  return {load: ownedCount > 0, create: canCreate ? 'direct' : 'request'};
}

// Beim Start direkt in den zuletzt benutzten Charakter, sofern er noch existiert und im Startmenü ladbar ist (Jules, 31.12.2026).
// Rückgabe: Actor-ID oder null (dann erscheint das Startmenü).
export function resumeActorId(list = [], lastId = null) {
  if (!lastId) return null;
  return list.some(a => a?.id === lastId) ? lastId : null;
}
