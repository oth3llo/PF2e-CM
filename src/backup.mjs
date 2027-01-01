// Charakter-Sicherung (ADR-005, Ebene 1). Snapshots liegen als komprimierte Flags am schreibenden Benutzer,
// je Charakter sechs feste Plätze: 3x vor einer Änderung, 2x täglich, 1x manuell. Ein Platz = ein Flag-Schlüssel,
// damit Foundry beim Schreiben nur diesen Schlüssel sendet. Nichts davon liegt am Actor selbst.
import {ID} from './adapter.mjs';
import {assertSetup} from './setup-gate.mjs';

export const SCHEMA = 1;
export const SLOTS = {pre: 3, day: 2, manual: 1};
export const MAX_BYTES = 150000;
export const ROUTINE_GAP_MS = 30 * 60 * 1000;
export const DAILY_GAP_MS = 24 * 60 * 60 * 1000;
const kinds = Object.keys(SLOTS);

export const slotKey = (actorId, kind, n) => `backup-${actorId}-${kind}${n}`;
export const slotNames = actorId => kinds.flatMap(k => Array.from({length: SLOTS[k]}, (_, n) => slotKey(actorId, k, n)));

function stripVolatile(data) {
  const copy = JSON.parse(JSON.stringify(data));
  delete copy._stats; delete copy._id; delete copy.flags?.[ID];
  if (copy.system?.attributes?.hp) { delete copy.system.attributes.hp.value; delete copy.system.attributes.hp.temp; }
  delete copy.system?.resources;
  for (const i of copy.items ?? []) { delete i._stats; delete i.ownership; }
  return copy;
}
// Kein crypto.subtle (fehlt über http im LAN): einfacher FNV-1a, nur zum Erkennen von Änderungen.
export function hashData(data) {
  const s = JSON.stringify(stripVolatile(data)); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0') + s.length.toString(16);
}

async function pipe(bytes, stream) {
  const out = await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(out);
}
export async function pack(data) {
  const gz = await pipe(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('gzip'));
  let bin = ''; for (let i = 0; i < gz.length; i += 8192) bin += String.fromCharCode(...gz.subarray(i, i + 8192));
  return btoa(bin);
}
export async function unpack(text) {
  const bin = atob(text); const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip'))));
}

// Alle Snapshots eines Charakters über alle Benutzer (der GM sieht damit auch die der Spieler).
export function listSnapshots(actorId, users = globalThis.game?.users) {
  const found = [];
  for (const user of users?.contents ?? users ?? []) {
    for (const key of slotNames(actorId)) {
      const v = user.getFlag?.(ID, key);
      if (v?.meta && typeof v.data === 'string') found.push({key, userId: user.id, userName: user.name, meta: v.meta, user});
    }
  }
  return found.sort((a, b) => b.meta.at - a.meta.at);
}
export const latest = (actorId, users) => listSnapshots(actorId, users)[0] ?? null;

function pickSlot(actorId, kind, user) {
  let oldest = null;
  for (let n = 0; n < SLOTS[kind]; n++) {
    const v = user.getFlag?.(ID, slotKey(actorId, kind, n));
    if (!v?.meta) return n;
    if (!oldest || v.meta.at < oldest.at) oldest = {n, at: v.meta.at};
  }
  return oldest.n;
}

export function canBackup(actor, user = globalThis.game?.user) {
  return !!(actor?.id && typeof actor.toObject === 'function' && typeof user?.setFlag === 'function' && typeof CompressionStream === 'function');
}

export async function takeSnapshot(actor, {reason = 'manual', kind = 'pre', now = Date.now(), user = globalThis.game?.user} = {}) {
  if (!canBackup(actor, user)) throw Error('Backup unavailable.');
  if (!SLOTS[kind]) throw Error('Backup unavailable.');
  const data = actor.toObject();
  const text = await pack(data);
  if (text.length > MAX_BYTES) throw Error('Backup too large.');
  const meta = {at: now, reason, kind, level: data.system?.details?.level?.value ?? null, hash: hashData(data), schema: SCHEMA,
    items: (data.items ?? []).length, by: user.id, actorName: data.name};
  const key = slotKey(actor.id, kind, pickSlot(actor.id, kind, user));
  await user.setFlag(ID, key, {meta, data: text});
  return {key, meta};
}

// risk 'risky': immer einen Snapshot vor dem Schreiben, scheitert er, wird nicht geschrieben.
// risk 'routine': höchstens alle 30 Minuten, scheitert er, wird trotzdem geschrieben (Warnung über onWarn).
export async function guardedWrite(actor, {reason, risk = 'routine', now = Date.now(), onWarn, users} = {}, fn) {
  assertSetup();
  const last = latest(actor?.id, users)?.meta;
  const due = risk === 'risky' || !last || now - last.at >= ROUTINE_GAP_MS;
  if (due) {
    try { await takeSnapshot(actor, {reason, kind: 'pre', now}); }
    catch (e) { if (risk === 'risky') throw Error('Backup failed, nothing was written.'); onWarn?.(e); }
  }
  return fn();
}

// Beim Öffnen des Bogens: Tagesstand, wenn der letzte Snapshot älter als 24 h ist und sich der Inhalt geändert hat.
export async function dailyIfDue(actor, {now = Date.now(), users} = {}) {
  if (!canBackup(actor)) return null;
  const last = latest(actor.id, users)?.meta;
  const hash = hashData(actor.toObject());
  if (last && (now - last.at < DAILY_GAP_MS || last.hash === hash)) return null;
  return takeSnapshot(actor, {reason: 'daily', kind: 'day', now});
}

// Vorschau vor dem Zurückspielen: kein Feldvergleich, nur was ein Spieler wissen will.
export function diffSummary(current, snap) {
  const mine = new Map((current.items ?? []).map(i => [i._id, i]));
  const theirs = new Map((snap.items ?? []).map(i => [i._id, i]));
  const back = [], gone = [], quantity = [];
  for (const [id, i] of theirs) { if (!mine.has(id)) back.push(i.name); else if (mine.get(id).system?.quantity !== i.system?.quantity && i.system?.quantity !== undefined) quantity.push({name: i.name, from: mine.get(id).system?.quantity, to: i.system.quantity}); }
  for (const [id, i] of mine) if (!theirs.has(id)) gone.push(i.name);
  const level = [current.system?.details?.level?.value ?? null, snap.system?.details?.level?.value ?? null];
  return {back, gone, quantity, level, levelChanged: level[0] !== level[1]};
}

// Zurückspielen als Vollersatz (importFromJSON, diff:false): Item-Ids, grantedBy und Übersetzungen bleiben,
// es laufen keine Grants oder Dialoge neu. Name, Bild, Token, Besitzrechte und Ordner bleiben die aktuellen.
export function restoreData(current, snap, {keepVitals = true} = {}) {
  const data = JSON.parse(JSON.stringify(snap));
  for (const k of ['name', 'img', 'prototypeToken', 'ownership', 'folder', 'sort']) if (k in current) data[k] = JSON.parse(JSON.stringify(current[k])); else delete data[k];
  delete data._id;
  if (keepVitals) {
    const hp = current.system?.attributes?.hp;
    if (hp && data.system?.attributes?.hp) { data.system.attributes.hp.value = Math.min(hp.value, data.system.attributes.hp.max ?? hp.value); data.system.attributes.hp.temp = hp.temp; }
    if (current.system?.resources) data.system.resources = JSON.parse(JSON.stringify(current.system.resources));
  }
  return data;
}

export async function restoreSnapshot(actor, entry, {now = Date.now(), keepVitals = true} = {}) {
  assertSetup();
  if (!actor?.isOwner && !globalThis.game?.user?.isGM) throw Error('Character is not editable.');
  if (typeof actor.importFromJSON !== 'function') throw Error('Backup unavailable.');
  const snap = await unpack(entry.user.getFlag(ID, entry.key).data);
  if (snap.type !== actor.type) throw Error('Backup does not fit this character.');
  // Ist-Zustand zuerst sichern; scheitert das, wird nichts zurückgespielt.
  try { await takeSnapshot(actor, {reason: 'before-restore', kind: 'pre', now}); } catch { throw Error('Backup failed, nothing was written.'); }
  const data = restoreData(actor.toObject(), snap, {keepVitals});
  await actor.importFromJSON(JSON.stringify(data));
  const ids = new Set((actor.toObject().items ?? []).map(i => i._id));
  const missing = (snap.items ?? []).filter(i => !ids.has(i._id)).length;
  if (missing || ids.size !== (snap.items ?? []).length) throw Error('Restore incomplete. Check the character.');
  return {items: ids.size};
}

export function downloadName(entry) {
  const d = new Date(entry.meta.at).toISOString().replace(/[:T]/g, '-').slice(0, 16);
  return `${String(entry.meta.actorName ?? 'character').replace(/[^\w-]+/g, '_')}-${d}.json`;
}
