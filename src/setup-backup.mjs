// Einrichtungsassistent, Logik: Welche Actors gesichert werden, wie die Kopie aussieht, wann die Einrichtung gilt.
// Kopien liegen als eigene Actors in einem GM-Ordner (keine Spielerrechte). Markiert sind sie nur über
// flags.<ID>.backupCopy; alle anderen Modul-Flags des Originals werden entfernt, damit Anfragen und Zuordnungen
// des Moduls die Kopie nie für das Original halten. Reine Logik, Foundry-Zugriffe kommen über deps.
import {ID, isBackupCopy} from './adapter.mjs';
import {hashData} from './backup.mjs';

export const SCHEMA = 1;
export const FOLDER_NAME = 'PF2e Mobile Player Sicherung';
export {DONE_KEY, setupComplete, assertSetup} from './setup-gate.mjs';

const ownerLevel = 3;
const companionMaster = a => a?.system?.master?.id || a?.flags?.[ID]?.companion?.masterId || a?.flags?.[ID]?.companionLink?.masterId || null;

// Welche Actors sind Spielern zugewiesen? Besitzer-Recht eines Nicht-GM, Foundry-Charakter eines Nicht-GM,
// "Standard: Besitzer" (nur Charaktere und Vertraute), dazu Begleiter und Vertraute eines solchen Charakters.
// Rückgabe: Hauptcharaktere zuerst, Begleiter danach (deren Meister-Kopie muss zuerst existieren).
export function findSources(actors = [], users = []) {
  const players = users.filter(u => !u.isGM);
  const playerIds = new Set(players.map(u => u.id));
  const charOf = new Set(players.map(u => u.character?.id ?? u.character).filter(Boolean));
  const list = actors.filter(a => a && !isBackupCopy(a));
  const direct = new Map();
  for (const a of list) {
    const own = a.ownership ?? {};
    const owners = Object.entries(own).filter(([id, l]) => id !== 'default' && l >= ownerLevel && playerIds.has(id)).map(([id]) => id);
    const viaDefault = (own.default ?? 0) >= ownerLevel && ['character', 'familiar'].includes(a.type) && players.length > 0;
    if (owners.length || charOf.has(a.id) || viaDefault) direct.set(a.id, a);
  }
  const dependent = new Map();
  for (const a of list) {
    if (direct.has(a.id)) continue;
    const m = companionMaster(a);
    if (m && direct.has(m)) dependent.set(a.id, a);
  }
  const mark = (a, role) => ({actor: a, id: a.id, name: a.name, type: a.type, role, masterId: companionMaster(a) || null,
    owners: players.filter(u => (a.ownership?.[u.id] ?? 0) >= ownerLevel).map(u => u.name)});
  const mains = [...direct.values()].filter(a => !(companionMaster(a) && direct.has(companionMaster(a))));
  const direcCompanions = [...direct.values()].filter(a => companionMaster(a) && direct.has(companionMaster(a)));
  return [...mains.map(a => mark(a, 'main')), ...direcCompanions.map(a => mark(a, 'companion')), ...[...dependent.values()].map(a => mark(a, 'companion'))];
}

export function copiesBySource(actors = []) {
  const map = new Map();
  for (const a of actors) if (isBackupCopy(a)) { const id = a.flags[ID].backupCopy.sourceId; if (!map.has(id)) map.set(id, a); }
  return map;
}

// Zustand je Quelle: 'done' (Kopie vorhanden), 'todo', 'busy' (laufender Stufenaufstieg oder Umbau, Kopie wäre unstimmig).
export function planCopies(sources, copies) {
  return sources.map(s => {
    const marker = s.actor?.flags?.[ID]?.levelup || s.actor?.flags?.[ID]?.abc;
    const copy = copies.get(s.id) ?? null;
    return {...s, copy, status: copy ? 'done' : (marker && typeof marker === 'object' ? 'busy' : 'todo')};
  });
}
export const canFinish = plan => plan.every(p => p.status === 'done');

// Daten der Kopie. masterCopyId: Id der Kopie des Meisters (Vertraute), sonst null.
export function buildCopyData(source, {folderId, masterCopyId = null, now = Date.now(), label = n => `${n} (backup)`} = {}) {
  const data = JSON.parse(JSON.stringify(source.toObject()));
  const hash = hashData(data);
  delete data._id; delete data._stats;
  data.name = label(data.name);
  data.folder = folderId ?? null;
  data.ownership = {default: 0};
  data.flags = data.flags ?? {};
  data.flags[ID] = {backupCopy: {schema: SCHEMA, sourceId: source.id, sourceName: source.name, at: now, hash, level: data.system?.details?.level?.value ?? null}};
  if (data.type === 'familiar' && data.system?.master) data.system.master.id = masterCopyId;
  return data;
}

const itemKey = i => `${i.type}:${i.system?.slug ?? i.name}:${i.name}`;
export function verifyCopy(copyData, sourceData) {
  const a = (copyData.items ?? []).map(itemKey).sort(), b = (sourceData.items ?? []).map(itemKey).sort();
  if (a.length !== b.length || a.some((k, i) => k !== b[i])) return {ok: false, reason: 'items'};
  if ((copyData.system?.details?.level?.value ?? null) !== (sourceData.system?.details?.level?.value ?? null)) return {ok: false, reason: 'level'};
  if (copyData.type !== sourceData.type) return {ok: false, reason: 'type'};
  return {ok: true};
}

// Legt fehlende Kopien an. deps: {findCopy(sourceId), folderId, createActor(data), deleteActor(actor), label, now}.
// findCopy wird vor jedem Anlegen erneut gefragt (zweiter Tab, zweiter GM). Fehler einer Kopie stoppen die anderen nicht.
export async function runCopies(plan, deps) {
  const made = new Map();
  const results = [];
  for (const p of plan) {
    if (p.status === 'busy') { results.push({id: p.id, name: p.name, state: 'busy'}); continue; }
    const existing = deps.findCopy(p.id);
    if (existing) { made.set(p.id, existing); results.push({id: p.id, name: p.name, state: 'skipped'}); continue; }
    try {
      const masterCopy = p.masterId ? (made.get(p.masterId) ?? deps.findCopy(p.masterId)) : null;
      const data = buildCopyData(p.actor, {folderId: deps.folderId, masterCopyId: masterCopy?.id ?? null, now: deps.now, label: deps.label});
      const actor = await deps.createActor(data);
      // PF2e gibt neuen Charakteren das Standardrecht "Eingeschränkt"; die Kopie soll für Spieler unsichtbar sein.
      if ((actor.ownership?.default ?? 0) !== 0 && deps.lockOwnership) await deps.lockOwnership(actor);
      const check = verifyCopy(actor.toObject(), p.actor.toObject());
      if (check.ok && (actor.ownership?.default ?? 0) !== 0) check.ok = false, check.reason = 'ownership';
      if (!check.ok) { try { await deps.deleteActor(actor); } catch { /* bleibt als Hinweis im Ordner */ } results.push({id: p.id, name: p.name, state: 'failed', reason: check.reason}); continue; }
      made.set(p.id, actor); results.push({id: p.id, name: p.name, state: 'created'});
    } catch (e) { results.push({id: p.id, name: p.name, state: 'failed', reason: String(e?.message ?? e)}); }
  }
  return results;
}
