// Gruppeninventar (PF2e-Party-Actor): ansehen, Gegenstände und Münzen zwischen Charakter und Gruppe bewegen,
// Gegenstände der Gruppe verkaufen. Die Clients schreiben direkt, ein GM muss nicht online sein.
// Rechte: PF2e lässt Spieler die Gruppe nur verändern, wenn sie OWNER der Gruppe sind (sonst läuft der
// Transfer über den GM-Socket). Das Modul setzt dafür einzelne Besitzrechte (planPartyAccess), nie ownership.default.
// Gleichzeitigkeit: PF2e schreibt Mengen absolut aus dem lokalen Stand und Quelle und Ziel nacheinander.
// Darum wird pro Client nacheinander geschrieben, vor jedem Schritt frisch gelesen und nach jedem Schritt geprüft.
import {owned, ID, isBackupCopy} from './adapter.mjs';
import {guardedWrite} from './backup.mjs';
import {DENOMS, cleanCoins, coinCounts, coinsToCopper, copperToCoins, coinText, sellValue, removeProblem, unidentified} from './equipment.mjs';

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
  if (party.testUserPermission?.(user, 'OWNER') ?? party.isOwner) return 'write';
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
/** Update-Objekt für party.update({ownership}) aus dem Plan: Foundry löscht Einträge mit dem Schlüssel "-=id". */
export function ownershipUpdate(plan) {
  return {...plan.set, ...Object.fromEntries(plan.remove.map(id => [`-=${id}`, null]))};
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
    const snap = item.toObject(), fromBefore = totalKind(from, item), toBefore = totalKind(to, item);
    const run = async () => {
      let moved = null, failure = null;
      try { moved = await from.transferItemToActor(to, item, n, undefined, false); } catch (e) { failure = e; }
      const fromNow = totalKind(from, item), toNow = totalKind(to, item);
      const left = fromBefore - fromNow, arrived = toNow - toBefore;
      if (!failure && moved && left === n && arrived === n) return;
      // Etwas ist schiefgegangen: nur das Fehlende ergänzen.
      if (left > arrived) {
        const lost = left - arrived;
        const data = foundry.utils.deepClone(snap);
        data._id = foundry.utils.randomID();
        data.system.quantity = lost;
        await to.createEmbeddedDocuments('Item', [data], {keepId: true});
        await note(`<p>PF2e Mobile Player: ${esc(snap.name)} ×${lost} ${esc(from.name)} → ${esc(to.name)} wurde nachgebucht (Übertragung unvollständig).</p>`);
      }
      if (failure) throw failure;
      if (!moved && left === 0) throw Error('The change was refused.');
    };
    const done = await guardedWrite(a, {reason: 'party-stash', risk: 'routine'}, run);
    await note(`<p>PF2e Mobile Player: ${esc(a.name)} ${direction === 'in' ? 'legt' : 'nimmt'} ${esc(snap.name)} ×${n} ${direction === 'in' ? 'in die Gruppe' : 'aus der Gruppe'}.</p>`);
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
      const before = coinsToCopper(coinCounts(from));
      let removed = false;
      try { removed = await from.inventory.removeCoins(coins); } catch (e) { removed = false; }
      const taken = before - coinsToCopper(coinCounts(from));
      // removeCoins kann true melden, obwohl weniger fehlt, und wechselt Geld: verbucht wird, was wirklich fehlt.
      if (!removed || taken !== want) {
        if (taken > 0) await from.inventory.addCoins(copperToCoins(taken, {pp: true}));
        throw Error('Not enough coins.');
      }
      try { await to.inventory.addCoins(coins); } catch (e) { await from.inventory.addCoins(coins); throw e; }
    });
    await note(`<p>PF2e Mobile Player: ${esc(a.name)} ${direction === 'in' ? 'zahlt' : 'hebt'} ${esc(coinText(coins))} ${direction === 'in' ? 'in die Gruppenkasse ein' : 'aus der Gruppenkasse ab'}.</p>`);
    return coinCounts(party);
  });
}

/** Gegenstand der Gruppe verkaufen; das Geld geht in die Gruppenkasse. */
export async function sellStashItem(party, itemId, amount) {
  return serial(async () => {
    assertWritable(party, null);
    if (typeof party.inventory?.addCoins !== 'function') throw Error('Item operation unavailable.');
    const item = (party.items?.contents ?? []).find(x => x.id === itemId && PHYSICAL.includes(x.type));
    if (!item) throw Error('Item unavailable.');
    const why = moveProblem(party, item);
    if (why) throw Error(why);
    if (unidentified(item)) throw Error('Identify the item first.');
    const qty = qtyOf(item), n = amount === undefined ? qty : amount;
    if (!Number.isSafeInteger(n) || n < 1 || n > qty) throw Error('Invalid quantity.');
    const copper = sellValue(item, n);
    if (copper <= 0) throw Error('This item has no sale value.');
    const coins = copperToCoins(copper), snap = item.toObject();
    if (n >= qty) {
      // PF2e übergeht fehlende Ids beim Löschen still: nur zahlen, wenn genau dieses Stück gelöscht wurde.
      const res = await party.deleteEmbeddedDocuments('Item', [itemId]);
      if (!Array.isArray(res) ? true : res.length !== 1) throw Error('The change was refused.');
    } else {
      await item.update({'system.quantity': qty - n});
      if (qtyOf((party.items?.contents ?? []).find(x => x.id === itemId) ?? {quantity: -1}) !== qty - n) throw Error('The change was refused.');
    }
    try { await party.inventory.addCoins(coins); } catch (e) {
      if (n >= qty) await party.createEmbeddedDocuments('Item', [snap], {keepId: true}); else await item.update({'system.quantity': qty});
      throw e;
    }
    await note(`<p>PF2e Mobile Player: ${esc(snap.name)} ×${n} aus der Gruppe für ${esc(coinText(coins))} verkauft.</p>`);
    return coins;
  });
}

export {ID, isBackupCopy, DENOMS};
