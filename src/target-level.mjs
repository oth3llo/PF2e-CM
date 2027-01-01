// Zielstufe (ADR-005 Paket 6, S1): Der GM legt fest, bis zu welcher Stufe Charaktere aufsteigen dürfen,
// entweder eine Stufe für die ganze Gruppe oder eine je Charakter. Das Modul senkt nie eine Stufe.
// Gespeichert als Welteinstellung `levelTarget`. Clientseitiger Fehlerschutz, keine Absicherung:
// nur der GM kann die Einstellung schreiben, aber ein Spieler-Client könnte die Prüfung umgehen.
import {ID, isBackupCopy} from './adapter.mjs';
import {currentLevel} from './planner.mjs';
import {isCompanion} from './companions.mjs';

export const TARGET_MODE = Object.freeze({GROUP: 'group', CHARACTER: 'character'});
export const MAX_LEVEL = 20;
const clamp = v => {
  if (v === null || v === undefined || v === '' || (typeof v !== 'number' && typeof v !== 'string')) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? Math.min(MAX_LEVEL, n) : null;
};

export function normalizeTarget(raw) {
  const mode = raw?.mode === TARGET_MODE.CHARACTER ? TARGET_MODE.CHARACTER : TARGET_MODE.GROUP;
  const perActor = {};
  for (const [id, level] of Object.entries(raw?.perActor ?? {})) { const l = clamp(level); if (l && /^[\w-]+$/.test(id)) perActor[id] = l; }
  return {mode, groupLevel: clamp(raw?.groupLevel), perActor};
}

// Stufe, bis zu der dieser Charakter aufsteigen darf. Ohne Wert oder unter dem Bogen: die Stufe des Bogens.
export function targetLevelFor(raw, actorId, level) {
  const t = normalizeTarget(raw);
  const wanted = t.mode === TARGET_MODE.GROUP ? t.groupLevel : t.perActor[actorId] ?? null;
  return Math.max(level, wanted ?? level);
}

// Charaktere, für die eine Zielstufe gilt: Spielerfiguren (mindestens ein Spieler ist Besitzer), keine Begleiter.
export function levelCharacters(game = globalThis.game) {
  const levelOwners = a => Object.entries(a.ownership ?? {}).some(([uid, lvl]) => lvl >= 3 && uid !== 'default' && game.users?.get?.(uid) && !game.users.get(uid).isGM);
  return (game.actors?.contents ?? []).filter(a => a.type === 'character' && !isBackupCopy(a) && a.class && !isCompanion(a) && levelOwners(a));
}

export const readTarget = (game = globalThis.game) => { try { return normalizeTarget(game.settings.get(ID, 'levelTarget')); } catch { return normalizeTarget(null); } };

// Wie viele Stufen dem Charakter noch zustehen: 0 = nichts zu tun.
export function levelsPending(actor, raw = readTarget()) {
  const level = currentLevel(actor);
  if (!Number.isInteger(level) || !actor?.id) return 0;
  return Math.max(0, targetLevelFor(raw, actor.id, level) - level);
}

export async function saveTarget(next, game = globalThis.game) {
  if (!game.user?.isGM) throw Error('Only the GM can change this.');
  await game.settings.set(ID, 'levelTarget', normalizeTarget(next));
}
