// Erfahrungspunkte (XP). Die Stufe ergibt sich aus XP: PF2e speichert `system.details.xp.value` (Rest in der Stufe) und
// `xp.max` (Standard 1000) und erhöht die Stufe nie selbst. Das Modul lässt `value` über `max` hinauswachsen; je volle
// `max` steht dem Charakter eine Stufe zu. Beim Anwenden einer Stufe (levelup.mjs) wird einmal `max` abgezogen.
// Ohne Freigabe des GM (Zielstufe) steigt niemand auf: die abgeleitete Stufe ist nur ein Vorschlag für den GM.
import {ID, owned} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {guardedWrite} from './backup.mjs';
import {currentLevel} from './planner.mjs';
import {targetLevelFor, normalizeTarget, TARGET_MODE, MAX_LEVEL} from './target-level.mjs';

export const XP_PATH = 'system.details.xp.value';
export const MAX_GAIN = 5000;
const sourceOf = a => a?._source ?? (typeof a?.toObject === 'function' ? a.toObject() : a) ?? {};
const num = v => (Number.isFinite(Number(v)) ? Number(v) : null);

export const xpEnabled = () => { try { return setupComplete() && globalThis.game?.settings?.get?.(ID, 'writeXp') === true; } catch { return false; } };

// {value, max, level, pending, derived}; pending/derived null, wenn max oder Stufe fehlen.
export function xpState(actor) {
  const xp = sourceOf(actor).system?.details?.xp ?? {};
  const value = Math.max(0, Math.trunc(num(xp.value) ?? 0)), max = Math.trunc(num(xp.max) ?? 0), level = currentLevel(actor);
  if (!(max > 0) || !Number.isInteger(level)) return {value, max: max > 0 ? max : null, level: Number.isInteger(level) ? level : null, pending: null, derived: null};
  const derived = Math.min(MAX_LEVEL, level + Math.floor(value / max));
  return {value, max, level, pending: derived - level, derived};
}

// Abzug für eine angewendete Stufe: nur wenn mindestens `max` XP da sind (sonst hat der GM ohne XP angehoben).
export function xpDeduction(actor) {
  const s = xpState(actor);
  if (!s.max || s.value < s.max) return null;
  return {path: XP_PATH, value: s.value - s.max, taken: s.max};
}

export const parseGain = raw => {
  const n = typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : Number(raw);
  return Number.isInteger(n) && n !== 0 && Math.abs(n) <= MAX_GAIN ? n : null;
};

const busy = new Set();
// Besitzer trägt XP ein (negativ = Korrektur). Wert wird erst im Schutz gelesen; bei laufendem Aufstieg abgelehnt.
export async function addXp(actor, raw, {now = Date.now()} = {}) {
  if (!xpEnabled()) throw Error('Writing is switched off.');
  const gain = parseGain(raw);
  if (gain === null) throw Error('Enter a whole number of XP.');
  if (!owned(actor) || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  try {
    if (sourceOf(actor).flags?.[ID]?.levelup) throw Error('A level up is already running or was interrupted.');
    await guardedWrite(actor, {reason: 'xp', risk: 'routine', now}, async () => {
      const before = xpState(actor);
      await actor.update({[XP_PATH]: Math.max(0, before.value + gain)});
    });
    return xpState(actor);
  } finally { busy.delete(actor.id); }
}

// Welche Charaktere haben mehr XP-Stufen, als der GM freigegeben hat? [{id, name, level, target, derived}]
export function pendingApprovals(actors, rawTarget) {
  const out = [];
  for (const a of actors) {
    const s = xpState(a);
    if (s.derived === null || !a.id) continue;
    const target = targetLevelFor(rawTarget, a.id, s.level);
    if (s.derived > target) out.push({id: a.id, name: a.name ?? a.id, level: s.level, target, derived: s.derived});
  }
  return out;
}

// Freigabe: die Zielstufe der genannten Charaktere auf ihre XP-Stufe heben, nie senken. Im Gruppenmodus wird auf
// "je Charakter" umgestellt und jeder andere behält seine bisherige Zielstufe, damit die Freigabe niemand sonst betrifft.
export function approveTarget(rawTarget, actors, approvals) {
  const t = normalizeTarget(rawTarget);
  const perActor = t.mode === TARGET_MODE.CHARACTER ? {...t.perActor} : {};
  if (t.mode === TARGET_MODE.GROUP) for (const a of actors) { const lv = currentLevel(a); if (a.id && Number.isInteger(lv)) { const eff = targetLevelFor(t, a.id, lv); if (eff > lv) perActor[a.id] = eff; } }
  for (const x of approvals) perActor[x.id] = Math.max(perActor[x.id] ?? 0, x.derived);
  return {...t, mode: TARGET_MODE.CHARACTER, perActor};
}
