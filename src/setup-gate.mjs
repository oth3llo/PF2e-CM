// Tor der Einrichtung: Solange der GM den Einrichtungsassistenten nicht abgeschlossen hat (Welteinstellung setupDone),
// schreibt das Modul nichts auf Bögen, legt keine Charaktere an und ändert keine Foundry-Rechte.
// Spielstand (Trefferpunkte, Ressourcen, Zustände, Würfe) bleibt bedienbar.
import {ID} from './adapter.mjs';

export const DONE_KEY = 'setupDone';
// Ohne Foundry (Tests) gibt es kein Tor. In Foundry gilt: Lesefehler = nicht abgeschlossen.
export function setupComplete(game = globalThis.game) {
  if (!game?.settings) return true;
  try { return game.settings.get(ID, DONE_KEY) === true; } catch { return false; }
}
export function assertSetup(game = globalThis.game) {
  if (!setupComplete(game)) throw Error('Setup not finished.');
}
