// Porträt: Der Spieler wählt ein Bild im Modul, es wird verkleinert und als geparkte Kopie am eigenen User abgelegt (Flag je Charakter).
// Im Modul ist es sofort und auf jedem Gerät sichtbar. Ein GM-Knopf lädt die Datei hoch und schreibt sie in Bogen, Prototype-Token und platzierte Tokens.
// Spieler brauchen dafür kein Upload-Recht. Reihenfolge beim Veröffentlichen: Upload, Actor, Tokens, erst dann Flag löschen (bei Fehlern bleibt das Bild geparkt).
import {guardedWrite} from './backup.mjs';
import {assertSetup} from './setup-gate.mjs';

export const ID = 'pf2e-mobile-player';
export const MAX_CHARS = 140000; // Länge der data-URL, wie bei den Sicherungen (150000 je Flag)
export const MAX_EDGE = 512;
export const DEFAULT_TOKEN_IMAGES = ['', 'icons/svg/mystery-man.svg', 'systems/pf2e/icons/default-icons/character.svg'];
export const portraitKey = actorId => `portrait-${actorId}`;
export const DATA_URL = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
export const isSafeDataUrl = s => typeof s === 'string' && s.length <= MAX_CHARS && DATA_URL.test(s);
export const extensionOf = dataUrl => ({webp: 'webp', jpeg: 'jpg', png: 'png'})[DATA_URL.exec(dataUrl)?.[1]] ?? null;

const ownsActor = (user, actor) => typeof actor?.testUserPermission === 'function' ? actor.testUserPermission(user, 'OWNER') : !!actor?.ownership?.[user?.id] && actor.ownership[user.id] >= 3;

/** Geparkte Kopie zu einem Charakter: gültige Einträge von Usern, die den Charakter besitzen, das neueste gewinnt. */
export function parkedPortrait(actor, users = globalThis.game?.users ?? []) {
  if (!actor?.id) return null;
  let best = null;
  for (const user of Array.from(users?.contents ?? users)) {
    const v = user?.getFlag?.(ID, portraitKey(actor.id));
    if (!v || !isSafeDataUrl(v.data) || !Number.isFinite(v.at)) continue;
    if (!user.isGM && !ownsActor(user, actor)) continue;
    if (!best || v.at > best.at) best = {data: v.data, at: v.at, userId: user.id, name: v.name ?? ''};
  }
  return best;
}
/** Bild, das das Modul zeigt: geparkte Kopie, sonst Bild des Bogens. */
export const portraitSrc = (actor, users) => parkedPortrait(actor, users)?.data ?? actor?.img ?? '';

export async function parkPortrait(user, actor, dataUrl, {now = Date.now(), name = ''} = {}) {
  if (!isSafeDataUrl(dataUrl)) throw Error('Picture unavailable.');
  if (!actor?.id || !ownsActor(user, actor)) throw Error('Character is not editable.');
  await user.setFlag(ID, portraitKey(actor.id), {data: dataUrl, at: now, name: String(name).slice(0, 80), base: actor.img ?? ''});
}
export async function discardPortrait(user, actor) {
  if (!actor?.id) return;
  await user.unsetFlag(ID, portraitKey(actor.id));
}

/** Alle wartenden Porträts aller User mit gültigem Charakter. */
export function pendingPortraits({users = globalThis.game?.users, actors = globalThis.game?.actors} = {}) {
  const out = [];
  for (const actor of Array.from(actors?.contents ?? actors ?? [])) {
    if (actor?.type !== 'character') continue;
    for (const user of Array.from(users?.contents ?? users ?? [])) {
      const v = user?.getFlag?.(ID, portraitKey(actor.id));
      if (!v || !isSafeDataUrl(v.data) || !Number.isFinite(v.at)) continue;
      if (!user.isGM && !ownsActor(user, actor)) continue;
      out.push({actor, user, entry: v});
    }
  }
  // Mehrere Besitzer: je Charakter gewinnt der neueste Eintrag, die anderen gelten als überholt.
  const newest = new Map();
  for (const p of out) if (!newest.has(p.actor.id) || p.entry.at > newest.get(p.actor.id).entry.at) newest.set(p.actor.id, p);
  // conflict: Das Bild des Bogens wurde seit dem Auswählen geändert (z. B. von der SL in Foundry): nicht still überschreiben.
  return out.map(p => ({...p, superseded: newest.get(p.actor.id) !== p, conflict: typeof p.entry.base === 'string' && p.entry.base !== (p.actor.img ?? '')}));
}

/** Ein platziertes Token bekommt das neue Bild nur, wenn es das Standardbild oder das alte Bild des Charakters zeigt (eigene Token-Kunst bleibt). */
export const tokenReplaceable = (tokenSrc, oldImages) => {
  const src = tokenSrc ?? '';
  return DEFAULT_TOKEN_IMAGES.includes(src) || oldImages.filter(Boolean).includes(src);
};

/**
 * Lädt die geparkte Kopie hoch und schreibt sie. deps: {upload(file)->path, reencode(dataUrl)->{blob,ext}, scenes, guard}.
 * Gibt {path, tokens, keptTokens} zurück. Das Flag wird erst nach Erfolg gelöscht und nur, wenn kein neueres Bild dazukam.
 */
export async function publishPortrait({actor, user, entry}, {upload, reencode, scenes = globalThis.game?.scenes, guard = guardedWrite} = {}) {
  assertSetup();
  if (!isSafeDataUrl(entry?.data)) throw Error('Picture unavailable.');
  const {blob, ext} = await reencode(entry.data);
  const file = new File([blob], `${actor.id}-${entry.at}.${ext}`, {type: blob.type});
  const path = await upload(file);
  if (!path || typeof path !== 'string') throw Error('Upload failed.');
  const oldImg = actor.img, oldProto = actor.prototypeToken?.texture?.src;
  await guard(actor, {reason: 'portrait', risk: 'routine'}, () => actor.update({img: path, 'prototypeToken.texture.src': path}));
  let tokens = 0, keptTokens = 0;
  for (const scene of Array.from(scenes?.contents ?? scenes ?? [])) {
    const updates = [];
    for (const token of Array.from(scene.tokens?.contents ?? scene.tokens ?? [])) {
      if (token.actorId !== actor.id) continue;
      const src = token.texture?.src ?? token._source?.texture?.src;
      if (src === path) continue; // verknüpfte Token folgen dem Bogen schon von selbst
      if (tokenReplaceable(src, [oldImg, oldProto])) updates.push({_id: token.id, 'texture.src': path}); else keptTokens++;
    }
    if (updates.length) { await scene.updateEmbeddedDocuments('Token', updates); tokens += updates.length; }
  }
  const now = user.getFlag?.(ID, portraitKey(actor.id));
  if (now?.at === entry.at) await user.unsetFlag(ID, portraitKey(actor.id));
  return {path, tokens, keptTokens};
}

// --- Browser-Teil (nicht in Unit-Tests) ---

/** Datei oder Blob auf höchstens MAX_EDGE Pixel verkleinern und als data-URL (webp oder jpeg) unter MAX_CHARS liefern. */
export async function shrinkToDataUrl(file, {maxEdge = MAX_EDGE, maxChars = MAX_CHARS} = {}) {
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file?.type ?? '')) throw Error('Choose a picture (JPG, PNG or WebP).');
  const bitmap = await createImageBitmap(file);
  let edge = Math.min(maxEdge, Math.max(bitmap.width, bitmap.height));
  for (let round = 0; round < 6; round++) {
    const scale = edge / Math.max(bitmap.width, bitmap.height);
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    for (const q of [0.88, 0.78, 0.66]) {
      for (const type of ['image/webp', 'image/jpeg']) {
        const url = canvas.toDataURL(type, q);
        if (url.startsWith(`data:${type}`) && isSafeDataUrl(url)) { bitmap.close?.(); return url; }
      }
    }
    edge = Math.round(edge * 0.8);
  }
  bitmap.close?.();
  throw Error('Picture too large.');
}

/** GM-Seite: die geparkte Kopie entschlüsseln und neu kodieren (nur echte Bilddaten werden Datei). */
export async function reencodeDataUrl(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0); bitmap.close?.();
  for (const type of ['image/webp', 'image/jpeg']) {
    const out = await new Promise(r => canvas.toBlob(r, type, 0.9));
    if (out && out.type === type) return {blob: out, ext: type === 'image/webp' ? 'webp' : 'jpg'};
  }
  throw Error('Picture unavailable.');
}

/** Upload in den Weltordner; gibt den Pfad zurück, den der Server gemeldet hat. */
export async function uploadPortrait(file, {world = globalThis.game?.world?.id} = {}) {
  const FP = foundry.applications.apps.FilePicker.implementation;
  const dir = `worlds/${world}/pf2emp-portraits`;
  try { await FP.createDirectory('data', dir); } catch (e) { if (!/exist|EEXIST/i.test(String(e?.message ?? e))) console.warn(ID, 'createDirectory', e); }
  const response = await FP.upload('data', dir, file, {}, {notify: false});
  return response?.path ?? '';
}
