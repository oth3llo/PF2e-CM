// Gruppeninventar (PF2e-Party-Actor): ansehen, Gegenstände und Münzen zwischen Charakter und Gruppe bewegen,
// Gegenstände der Gruppe verkaufen. Die Clients schreiben direkt, ein GM muss nicht online sein.
// Rechte: PF2e lässt Spieler die Gruppe nur verändern, wenn sie OWNER der Gruppe sind (sonst läuft der
// Transfer über den GM-Socket). Das Modul setzt dafür einzelne Besitzrechte (planPartyAccess), nie ownership.default.
// Gleichzeitigkeit: PF2e schreibt Mengen absolut aus dem lokalen Stand und Quelle und Ziel nacheinander.
// Darum wird pro Client nacheinander geschrieben, vor jedem Schritt frisch gelesen und nach jedem Schritt geprüft.
import {owned, ID, isBackupCopy, partyStashEnabled} from './adapter.mjs';
import {t} from './i18n.mjs';
import {guardedWrite} from './backup.mjs';
import {DENOMS, cleanCoins, coinCounts, coinsToCopper, coinText, removeProblem} from './equipment.mjs';

export const PHYSICAL = ['weapon', 'armor', 'shield', 'equipment', 'consumable', 'treasure', 'backpack', 'book', 'ammo'];
const qtyOf = i => Number(i?.quantity ?? i?.system?.quantity ?? 1);

// ------------------------------------------------------------------ Rechte (rein)

/** Die Gruppe, die ein Charakter sieht: die Gruppe, in der er Mitglied ist, sonst die aktive Gruppe der Welt. */
export function partyOf(a, actors = globalThis.game?.actors) {
  const all = (actors?.contents ?? []).filter(x => x.type === 'party');
  const member = all.find(p => (p.members ?? []).some?.(m => m.id === a?.id));
  return member ?? actors?.party ?? all[0] ?? null;
}
/** 'none' | 'view' | 'write' für den aktuellen Benutzer. */
export function partyAccess(party, user = globalThis.game?.user) {
  if (!party || !user) return 'none';
  if (user.isGM) return 'write';
  if ((party.testUserPermission?.(user, 'OWNER') ?? party.isOwner) && partyStashEnabled()) return 'write';
  if (party.testUserPermission?.(user, 'OWNER') ?? party.isOwner) return 'view';
  if (party.testUserPermission?.(user, 'OBSERVER') ?? party.isObserver) return 'view';
  return 'none';
}

/**
 * Plan für die Besitzrechte. enabled: Einstellung; party: {id, ownership}; users: [{id,isGM,ownsCharacter}];
 * grant: {[partyId]: {[userId]: alter Wert (Zahl) oder null = Eintrag fehlte}} (Welteinstellung).
 * Setzt OWNER (3) für jeden Nicht-GM mit eigenem Charakter und merkt sich den alten Wert. Nimmt nur zurück, was das
 * Modul selbst gesetzt hat und was noch 3 ist.
 */
export function planPartyAccess({enabled, party, users, grant}) {
  const own = {...(party?.ownership ?? {})};
  const mine = {...(grant?.[party?.id] ?? {})};
  const set = {}, remove = [];
  const nextMine = {};
  for (const u of users ?? []) {
    if (u.isGM) continue;
    const cur = Number.isInteger(own[u.id]) ? own[u.id] : null;
    const had = Object.hasOwn(mine, u.id);
    if (enabled && u.ownsCharacter) {
      if ((cur ?? 0) >= 3) { if (had) nextMine[u.id] = mine[u.id]; continue; }
      set[u.id] = 3;
      nextMine[u.id] = had ? mine[u.id] : cur;
    } else if (had) {
      if (cur === 3) { if (mine[u.id] === null) remove.push(u.id); else set[u.id] = mine[u.id]; }
    }
  }
  // Einträge von Benutzern, die es nicht mehr gibt, fallen weg.
  const changed = Object.keys(set).length > 0 || remove.length > 0 || JSON.stringify(nextMine) !== JSON.stringify(mine);
  return {set, remove, grant: {...(grant ?? {}), ...(party?.id ? {[party.id]: nextMine} : {})}, changed};
}
/** Vollständiges neues ownership-Objekt aus dem Plan (wird mit recursive:false geschrieben; "-=id" ist in Party-Daten ungültig). */
export function ownershipUpdate(plan, current = {}) {
  const next = {...current, ...plan.set};
  for (const id of plan.remove) delete next[id];
  return next;
}

// ------------------------------------------------------------------ Lesen

export const stashItems = party => (party?.items?.contents ?? []).filter(i => PHYSICAL.includes(i.type) && !i.isCoinage && !i.parentItem);
export const stashCoins = party => coinCounts(party);

/** Leerer Text, wenn der Gegenstand verschoben werden darf; sonst der Grund (Textschlüssel). */
export function moveProblem(holder, i) {
  const why = removeProblem(holder, i);
  if (why === 'Container is not empty.') return 'Empty the container first.';
  if (why) return why;
  if (i.type === 'backpack' && (holder?.items?.contents ?? []).some(x => x.system?.containerId === i.id)) return 'Empty the container first.';
  return '';
}

// ------------------------------------------------------------------ Schreiben

let chain = Promise.resolve();
/** Pro Client nacheinander: zwei Taps hintereinander laufen nie ineinander. */
function serial(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}
function assertWritable(party, a) {
  if (!party || party.type !== 'party') throw Error('Group inventory unavailable.');
  if (partyAccess(party) !== 'write') throw Error('Group inventory is read-only for you.');
  if (a && !owned(a)) throw Error('Character is not editable.');
}
const sameKind = (x, y) => x.type === y.type && (x.slug ?? x._source?.name ?? x.name) === (y.slug ?? y._source?.name ?? y.name);
const totalKind = (holder, ref) => (holder?.items?.contents ?? []).filter(x => PHYSICAL.includes(x.type) && sameKind(x, ref)).reduce((s, x) => s + qtyOf(x), 0);

/** Meldung für den SL in den Chat (nur an GMs geflüstert), damit Fehlbuchungen auffallen. */
async function note(text) {
  text = `<p>${esc(text)}</p>`;
  try {
    const gms = (globalThis.game?.users?.contents ?? []).filter(u => u.isGM).map(u => u.id);
    if (gms.length) await globalThis.ChatMessage?.create?.({content: text, whisper: gms, speaker: {alias: 'PF2e Mobile Player'}});
  } catch { /* Protokoll ist nur eine Hilfe */ }
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

/**
 * Gegenstand zwischen zwei Actors bewegen (Charakter <-> Gruppe). PF2e macht es in zwei Schritten (Quelle, dann Ziel).
 * Nach einem Fehler wird geprüft, was angekommen ist, und nur das Fehlende ergänzt.
 * direction 'in': Charakter -> Gruppe, 'out': Gruppe -> Charakter.
 */
export async function moveItem(a, party, direction, itemId, amount) {
  return serial(async () => {
    assertWritable(party, a);
    if (!['in', 'out'].includes(direction)) throw Error('Invalid change.');
    const from = direction === 'in' ? a : party, to = direction === 'in' ? party : a;
    if (typeof from.transferItemToActor !== 'function') throw Error('Item operation unavailable.');
    const item = (from.items?.contents ?? []).find(x => x.id === itemId && PHYSICAL.includes(x.type));
    if (!item) throw Error('Item unavailable.');
    const why = moveProblem(from, item);
    if (why) throw Error(why);
    const qty = qtyOf(item), n = amount === undefined ? qty : amount;
    if (!Number.isSafeInteger(n) || n < 1 || n > qty) throw Error('Invalid quantity.');
    const snap = item.toObject();
    const run = async () => {
      // Stand erst jetzt lesen (die Sicherung davor kann dauern), dann sofort schreiben.
      const fresh = (from.items?.contents ?? []).find(x => x.id === itemId);
      if (!fresh || qtyOf(fresh) < n) throw Error('Item unavailable.');
      const fromBefore = totalKind(from, fresh), toBefore = totalKind(to, fresh);
      let moved = null, failure = null;
      try { moved = await from.transferItemToActor(to, fresh, n, undefined, false); } catch (e) { failure = e; }
      const left = fromBefore - totalKind(from, fresh), arrived = totalKind(to, fresh) - toBefore;
      if (!failure && moved && left === n && arrived === n) return;
      // Nur der eindeutige Fall wird repariert: genau unsere Menge fehlt an der Quelle und nichts kam an.
      // Alles andere (z. B. ein anderer Spieler hat gleichzeitig gleichartige Stücke bewegt) geht nur an die SL.
      if (left === n && arrived === 0) {
        const data = foundry.utils.deepClone(snap);
        data._id = foundry.utils.randomID();
        data.system.quantity = n;
        await to.createEmbeddedDocuments('Item', [data], {keepId: true});
        await note(t('{name}: {item} ×{count} from {from} to {to} was booked again after an incomplete transfer.', {name: a.name, item: snap.name, count: n, from: from.name, to: to.name}));
      } else if (left !== arrived) {
        await note(t('{name}: moving {item} ×{count} from {from} to {to} ended unclear (source {left}, target {arrived}). Please check.', {name: a.name, item: snap.name, count: n, from: from.name, to: to.name, left, arrived}));
      }
      if (failure) throw failure;
      if (!moved) throw Error('The change was refused.');
    };
    const done = await guardedWrite(a, {reason: 'party-stash', risk: 'routine'}, run);
    await note(t(direction === 'in' ? '{name} puts {item} ×{count} into the group inventory.' : '{name} takes {item} ×{count} from the group inventory.', {name: a.name, item: snap.name, count: n}));
    return done;
  });
}

/** Münzen einzahlen (Charakter -> Gruppe) oder abheben (Gruppe -> Charakter). */
export async function moveCoins(a, party, direction, input) {
  return serial(async () => {
    assertWritable(party, a);
    if (!['in', 'out'].includes(direction)) throw Error('Invalid change.');
    const from = direction === 'in' ? a : party, to = direction === 'in' ? party : a;
    if (typeof from.inventory?.removeCoins !== 'function' || typeof to.inventory?.addCoins !== 'function') throw Error('Item operation unavailable.');
    const coins = cleanCoins(input), want = coinsToCopper(coins);
    if (want > coinsToCopper(coinCounts(from))) throw Error('Not enough coins.');
    await guardedWrite(a, {reason: 'party-coins', risk: 'routine'}, async () => {
      // Die Mittel wurden oben frisch geprüft. Ein Fehlschlag von removeCoins heißt: nichts wurde abgezogen.
      if (!await from.inventory.removeCoins(coins)) throw Error('Not enough coins.');
      try { await to.inventory.addCoins(coins); } catch (e) { await from.inventory.addCoins(coins); throw e; }
    });
    await note(t(direction === 'in' ? '{name} pays {coins} into the group purse.' : '{name} takes {coins} from the group purse.', {name: a.name, coins: coinText(coins)}));
    return coinCounts(party);
  });
}

export {ID, isBackupCopy, DENOMS};
