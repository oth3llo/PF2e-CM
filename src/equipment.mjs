// Ausrüstung und Münzen: wegwerfen, verkaufen, kaufen, Münzen ändern, Schild heben und Schild-TP,
// Aktivierung, Runen, Material, eigene Namen und eigene Gegenstände.
// Kleine Änderungen werden sofort geschrieben (Jules, 28.12.2026) und lassen sich mit "Rückgängig" zurücknehmen.
// Der Rückgängig-Stapel liegt nur im Speicher. Ein Eintrag gilt nur, solange der Charakter noch genau so aussieht,
// wie die Änderung ihn hinterlassen hat (`still`); sonst wird nichts zurückgeschrieben.
import {owned, stash} from './adapter.mjs';
import {guardedWrite} from './backup.mjs';
import {assertSetup} from './setup-gate.mjs';
import {inventoryItems} from './inventory.mjs';

export const DENOMS = ['pp', 'gp', 'sp', 'cp'];
const RATE = {pp: 1000, gp: 100, sp: 10, cp: 1};
const COIN_SLUGS = {'platinum-pieces': 'pp', 'gold-pieces': 'gp', 'silver-pieces': 'sp', 'copper-pieces': 'cp'};
/** PF2e 8.7.2 hat kein `item.denomination`; die Münzart steckt im Slug. */
export const denominationOf = i => i?.denomination ?? COIN_SLUGS[i?.slug] ?? null;
export const GRADES = ['low', 'standard', 'high'];
export const RAISE_SLUG = 'effect-raise-a-shield';
const UNDO_LIMIT = 10;

function assertOwned(a) { if (!owned(a) && !stash(a)) throw Error('Character is not editable.'); }
// Die Gruppe hat keine Sicherung (nur Charaktere werden gesichert).
const write = (a, reason, fn) => a?.type === 'party' ? (assertSetup(), fn()) : guardedWrite(a, {reason, risk: 'routine'}, fn);

// ------------------------------------------------------------------ Münzrechnung (rein)

export function coinsToCopper(c) {
  return DENOMS.reduce((s, d) => s + (Number(c?.[d]) || 0) * RATE[d], 0);
}
/** Kupfer in gp/sp/cp (Platin nur, wenn verlangt). */
export function copperToCoins(copper, {pp = false} = {}) {
  let r = Math.max(0, Math.floor(copper));
  const out = {pp: 0, gp: 0, sp: 0, cp: 0};
  if (pp) { out.pp = Math.floor(r / 1000); r %= 1000; }
  out.gp = Math.floor(r / 100); r %= 100;
  out.sp = Math.floor(r / 10); out.cp = r % 10;
  return out;
}
/** Prüft eine Eingabe: nur ganze Zahlen >= 0, mindestens ein Betrag > 0. */
export function cleanCoins(input) {
  const out = {};
  for (const d of DENOMS) {
    const raw = input?.[d];
    const v = raw === undefined || raw === null || raw === '' ? 0 : Number(raw);
    if (!Number.isSafeInteger(v) || v < 0) throw Error('Invalid coin amount.');
    out[d] = v;
  }
  if (!DENOMS.some(d => out[d] > 0)) throw Error('Enter an amount.');
  return out;
}
export function coinText(c) {
  return DENOMS.filter(d => Number(c?.[d]) > 0).map(d => `${c[d]} ${d}`).join(' ') || '0';
}
export function coinCounts(a) {
  const c = a?.inventory?.coins;
  return Object.fromEntries(DENOMS.map(d => [d, Number.isFinite(c?.[d]) ? c[d] : 0]));
}
const sameCounts = (x, y) => DENOMS.every(d => (x[d] ?? 0) === (y[d] ?? 0));

// ------------------------------------------------------------------ Rückgängig-Stapel

const stacks = new Map();
function push(a, entry) {
  const s = stacks.get(a.id) ?? [];
  s.push(entry);
  while (s.length > UNDO_LIMIT) s.shift();
  stacks.set(a.id, s);
}
export const undoSize = a => stacks.get(a?.id)?.length ?? 0;
export const undoLabel = a => stacks.get(a?.id)?.at(-1)?.label ?? '';
export function clearUndo(a) { stacks.delete(a?.id); }
export async function undoLast(a) {
  assertOwned(a);
  const s = stacks.get(a.id) ?? [];
  const entry = s.at(-1);
  if (!entry) throw Error('Nothing to undo.');
  let ok = false;
  try { ok = entry.still(); } catch { ok = false; }
  if (!ok) { s.pop(); throw Error('Changed in the meantime, cannot undo.'); }
  await write(a, 'undo-equipment', () => entry.undo());
  s.pop();
  return entry.label;
}

// ------------------------------------------------------------------ Münzen schreiben

async function setCounts(a, target) {
  const items = (a.items?.contents ?? []).filter(i => i.type === 'treasure' && i.isCoinage);
  const updates = [], deletes = [], missing = {};
  for (const d of DENOMS) {
    const mine = items.filter(i => denominationOf(i) === d);
    const want = target[d] ?? 0;
    if (want === 0) { deletes.push(...mine.map(i => i.id)); continue; }
    if (!mine.length) { missing[d] = want; continue; }
    updates.push({_id: mine[0].id, 'system.quantity': want});
    deletes.push(...mine.slice(1).map(i => i.id));
  }
  if (updates.length) await a.updateEmbeddedDocuments('Item', updates);
  if (deletes.length) await a.deleteEmbeddedDocuments('Item', deletes);
  if (DENOMS.some(d => missing[d])) await a.inventory.addCoins(missing);
}
export const restoreCoins = setCounts;

export async function receiveCoins(a, input) {
  assertOwned(a);
  const coins = cleanCoins(input);
  if (typeof a.inventory?.addCoins !== 'function') throw Error('Item operation unavailable.');
  let before;
  await write(a, 'coins', async () => { before = coinCounts(a); try { await a.inventory.addCoins(coins); } catch (e) { await setCounts(a, before); throw e; } });
  const after = coinCounts(a);
  push(a, {label: 'Receive coins', still: () => sameCounts(coinCounts(a), after), undo: () => setCounts(a, before)});
  return after;
}
export async function spendCoins(a, input) {
  assertOwned(a);
  const coins = cleanCoins(input);
  if (typeof a.inventory?.removeCoins !== 'function') throw Error('Item operation unavailable.');
  if (coinsToCopper(coins) > coinsToCopper(coinCounts(a))) throw Error('Not enough coins.');
  let before;
  await write(a, 'coins', async () => {
    before = coinCounts(a);
    try { if (!await a.inventory.removeCoins(coins)) throw Error('Not enough coins.'); } catch (e) { await setCounts(a, before); throw e; }
  });
  const after = coinCounts(a);
  push(a, {label: 'Spend coins', still: () => sameCounts(coinCounts(a), after), undo: () => setCounts(a, before)});
  return after;
}

// ------------------------------------------------------------------ Gegenstände

function getItem(a, id) {
  const i = inventoryItems(a).find(x => x.id === id);
  if (!i) throw Error('Item unavailable.');
  return i;
}
const qtyOf = i => Number(i.quantity ?? i.system?.quantity ?? 1);

/** Leerer Text, wenn der Gegenstand weg darf; sonst der Grund (Textschlüssel). */
export function removeProblem(a, i) {
  if (i.isCoinage) return 'Coins are changed in the coin panel.';
  if (i.parentItem) return 'This item is part of another item.';
  if (i.flags?.pf2e?.grantedBy) return 'This item comes from a feature and cannot be removed here.';
  if (Array.isArray(i.flags?.pf2e?.itemGrants) ? i.flags.pf2e.itemGrants.length : Object.keys(i.flags?.pf2e?.itemGrants ?? {}).length) return 'This item comes from a feature and cannot be removed here.';
  if (i.type === 'backpack' && inventoryItems(a).some(x => x.system?.containerId === i.id)) return 'Container is not empty.';
  return '';
}
export const unidentified = i => i?.isIdentified === false || (!!i?.system?.identification?.status && i.system.identification.status !== 'identified');
function checkAmount(i, amount) {
  const qty = qtyOf(i);
  const n = amount === undefined ? qty : amount;
  if (!Number.isSafeInteger(n) || n < 1 || n > qty) throw Error('Invalid quantity.');
  return {qty, n};
}
/** Verkaufswert in Kupfer: Schätze zum vollen Preis, alles andere zur Hälfte, abgerundet. */
export function sellValue(i, amount) {
  const qty = qtyOf(i);
  const n = amount === undefined ? qty : amount;
  if (!(qty > 0) || !Number.isFinite(n)) return 0;
  const stack = i.assetValue ?? i.system?.price?.value;
  const total = coinsToCopper(stack) * (i.assetValue ? 1 : qty / Math.max(1, Number(i.system?.price?.per) || 1));
  const rate = i.type === 'treasure' ? 1 : 0.5;
  return Math.floor(total / qty * n * rate);
}

async function removeStack(a, i, amount) {
  const {qty, n} = checkAmount(i, amount);
  const id = i.id;
  if (n >= qty) {
    const data = i.toObject();
    // PF2e übergeht fehlende Ids beim Löschen still: nur gelten lassen, wenn genau dieses Stück gelöscht wurde.
    const deleted = await a.deleteEmbeddedDocuments('Item', [id]);
    if (Array.isArray(deleted) && deleted.length !== 1) throw Error('The change was refused.');
    if (inventoryItems(a).some(x => x.id === id)) throw Error('The change was refused.');
    return {
      still: () => !inventoryItems(a).some(x => x.id === id),
      undo: async () => { await a.createEmbeddedDocuments('Item', [data], {keepId: true}); if (!inventoryItems(a).some(x => x.id === id)) throw Error('The change was refused.'); },
    };
  }
  await i.update({'system.quantity': qty - n});
  return {
    still: () => qtyOf(inventoryItems(a).find(x => x.id === id) ?? {quantity: -1}) === qty - n,
    undo: () => inventoryItems(a).find(x => x.id === id).update({'system.quantity': qty}),
  };
}

export async function discardItem(a, id, amount) {
  assertOwned(a);
  const i = getItem(a, id);
  const why = removeProblem(a, i);
  if (why) throw Error(why);
  const done = await write(a, 'discard-item', () => removeStack(a, i, amount));
  push(a, {label: 'Discard item', ...done});
}

export async function sellItem(a, id, amount) {
  assertOwned(a);
  const i = getItem(a, id);
  const why = removeProblem(a, i);
  if (why) throw Error(why);
  if (typeof a.inventory?.addCoins !== 'function') throw Error('Item operation unavailable.');
  if (unidentified(i)) throw Error('Identify the item first.');
  checkAmount(i, amount);
  const copper = sellValue(i, amount);
  if (copper <= 0) throw Error('This item has no sale value.');
  const coins = copperToCoins(copper);
  let before;
  const done = await write(a, 'sell-item', async () => {
    before = coinCounts(a);
    const removed = await removeStack(a, i, amount);
    // Bei der Gruppe nie die ganze Kasse zurückschreiben (fremde Buchungen gehen sonst verloren), nur den Gegenstand.
    try { await a.inventory.addCoins(coins); } catch (e) { if (a.type !== 'party') await setCounts(a, before); await removed.undo(); throw e; }
    return removed;
  });
  const after = coinCounts(a);
  push(a, {
    label: 'Sell item',
    still: () => done.still() && sameCounts(coinCounts(a), after),
    undo: async () => { await done.undo(); await setCounts(a, before); },
  });
  return coins;
}

/** Preis aus einem Compendium-Dokument: {copper, per}. Wirft, wenn der Preis nicht lesbar ist. */
export function priceOf(doc) {
  const p = doc?.system?.price;
  if (!p || typeof p.value !== 'object' || p.value === null) throw Error('Price unknown.');
  const copper = coinsToCopper(p.value);
  if (copper <= 0) throw Error('Price unknown.');
  return {copper, per: Math.max(1, Number(p.per) || 1)};
}
export function costFor(doc, quantity) {
  const {copper, per} = priceOf(doc);
  return Math.ceil(copper * quantity / per);
}

export async function buyItem(a, doc, quantity = 1) {
  assertOwned(a);
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw Error('Invalid quantity.');
  const cost = costFor(doc, quantity);
  if (cost > coinsToCopper(coinCounts(a))) throw Error('Not enough coins.');
  const price = copperToCoins(cost);
  const data = doc.toObject();
  delete data._id;
  data.system = {...data.system, quantity};
  let created = null, stacked = null, before;
  await write(a, 'buy-item', async () => {
    before = coinCounts(a);
    try {
      if (!await a.inventory.removeCoins(price)) throw Error('Not enough coins.');
      const same = a.inventory?.findStackableItem?.(data) ?? null;
      if (same) { stacked = {id: same.id, from: qtyOf(same)}; await same.update({'system.quantity': stacked.from + quantity}); }
      else {
        const made = await a.createEmbeddedDocuments('Item', [data]);
        if (!made?.length) throw Error('The change was refused.');
        created = made.map(x => ({id: x.id, qty: qtyOf(x)}));
      }
    } catch (e) { await setCounts(a, before); throw e; }
  });
  const after = coinCounts(a);
  push(a, {
    label: 'Buy item',
    still: () => sameCounts(coinCounts(a), after) && (stacked
      ? qtyOf(inventoryItems(a).find(x => x.id === stacked.id) ?? {quantity: -1}) === stacked.from + quantity
      : created.every(c => qtyOf(inventoryItems(a).find(x => x.id === c.id) ?? {quantity: -1}) === c.qty)),
    undo: async () => {
      if (stacked) await inventoryItems(a).find(x => x.id === stacked.id).update({'system.quantity': stacked.from});
      else await a.deleteEmbeddedDocuments('Item', created.map(c => c.id));
      await setCounts(a, before);
    },
  });
  return {cost: price};
}

// ------------------------------------------------------------------ Eigener Gegenstand, Name

export function customItemData({name, price, bulk, quantity = 1, description = ''} = {}) {
  const n = String(name ?? '').trim();
  if (!n || n.length > 80) throw Error('Enter a name.');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 9999) throw Error('Invalid quantity.');
  const coins = {};
  for (const d of DENOMS) {
    const v = price?.[d] === undefined || price?.[d] === '' ? 0 : Number(price[d]);
    if (!Number.isSafeInteger(v) || v < 0) throw Error('Invalid coin amount.');
    if (v) coins[d] = v;
  }
  const b = bulk === 'L' ? 0.1 : bulk === undefined || bulk === '' ? 0 : Number(bulk);
  if (!Number.isFinite(b) || b < 0 || (b !== 0.1 && !Number.isInteger(b))) throw Error('Invalid bulk.');
  const text = String(description ?? '').trim().slice(0, 2000);
  return {name: n, type: 'equipment', system: {quantity, price: {value: coins}, bulk: {value: b}, description: {value: text ? `<p>${text.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])).replace(/\n/g, '<br>')}</p>` : ''}}};
}
export async function createCustomItem(a, input) {
  assertOwned(a);
  const data = customItemData(input);
  let made = [];
  await write(a, 'custom-item', async () => {
    const docs = await a.createEmbeddedDocuments('Item', [data]);
    if (!docs?.length) throw Error('The change was refused.');
    made = docs.map(x => ({id: x.id, qty: qtyOf(x)}));
  });
  push(a, {
    label: 'Create custom item',
    still: () => made.every(c => qtyOf(inventoryItems(a).find(x => x.id === c.id) ?? {quantity: -1}) === c.qty),
    undo: () => a.deleteEmbeddedDocuments('Item', made.map(c => c.id)),
  });
}
/** Gespeicherter Name; `item.name` kann von PF2e um Runen oder Platzhalter ergänzt sein. */
export const sourceName = i => i?._source?.name ?? i?.name ?? '';
export async function renameItem(a, id, name) {
  assertOwned(a);
  const i = getItem(a, id);
  if (unidentified(i)) throw Error('Identify the item first.');
  const n = String(name ?? '').trim();
  if (!n || n.length > 80) throw Error('Enter a name.');
  const old = sourceName(i);
  if (n === old) return;
  await write(a, 'rename-item', () => i.update({name: n}));
  push(a, {label: 'Rename item', still: () => sourceName(getItem(a, id)) === n, undo: () => getItem(a, id).update({name: old})});
}

// ------------------------------------------------------------------ Runen und Material

export const RUNE_FIELDS = {weapon: ['potency', 'striking'], armor: ['potency', 'resilient'], shield: ['reinforcing']};
export const RUNE_MAX = {potency: 4, striking: 4, resilient: 4, reinforcing: 6};

export function runeState(i) {
  const src = i?._source?.system ?? i?.system ?? {};
  const r = src.runes ?? {};
  const fields = RUNE_FIELDS[i?.type];
  if (!fields) return null;
  return {
    values: Object.fromEntries(fields.map(f => [f, Number(r[f]) || 0])),
    property: Array.isArray(r.property) ? [...r.property] : [],
    material: {type: src.material?.type ?? null, grade: src.material?.grade ?? null},
    specific: !!src.specific,
  };
}
/** Anzahl freier Eigenschaftsrunen-Plätze: Stärkungsrune plus 1 bei Orichalcum, bei Automatic Bonus Progression frei (4). */
export function propertySlots(state, {abp = false} = {}) {
  if (abp) return 4;
  return (state.values.potency ?? 0) + (state.material.type === 'orichalcum' ? 1 : 0);
}
/**
 * Prüft eine Rune-Eingabe und liefert die Update-Daten.
 * input: {potency?, striking?, resilient?, reinforcing?, property?: string[]}
 * tables: {property: Set|string[] gültige Schlüssel}
 */
export function planRunes(i, input, {propertyKeys = null, abp = false} = {}) {
  const state = runeState(i);
  if (!state) throw Error('Item has no runes.');
  if (state.specific) throw Error('This is a specific magic item. Its runes are fixed.');
  const update = {};
  const next = {...state.values};
  for (const f of RUNE_FIELDS[i.type]) {
    if (input[f] === undefined) continue;
    const v = Number(input[f]);
    if (!Number.isInteger(v) || v < 0 || v > RUNE_MAX[f]) throw Error('Invalid rune value.');
    next[f] = v; if (v !== state.values[f]) update[`system.runes.${f}`] = v;
  }
  if (input.property !== undefined) {
    if (i.type === 'shield') throw Error('Item has no runes.');
    const list = [...new Set(input.property)];
    const allowed = propertyKeys ? new Set(propertyKeys) : null;
    if (list.some(k => typeof k !== 'string' || !k || (allowed && !allowed.has(k)))) throw Error('Invalid rune value.');
    if (JSON.stringify(list) !== JSON.stringify(state.property)) update['system.runes.property'] = list;
    state.property = list;
  }
  const slots = i.type === 'shield' ? 0 : propertySlots({...state, values: next}, {abp});
  if (i.type !== 'shield' && state.property.length > slots) throw Error('Not enough property rune slots.');
  return update;
}
export function planMaterial(i, input, {types = null, grades = null} = {}) {
  if (!runeState(i)) throw Error('Item has no runes.');
  if (runeState(i).specific) throw Error('This is a specific magic item. Its runes are fixed.');
  const type = input.type || null;
  if (!type) return {'system.material.type': null, 'system.material.grade': null};
  if (types && !new Set(types).has(type)) throw Error('Invalid material.');
  if (!GRADES.includes(input.grade)) throw Error('Invalid material.');
  const allowed = grades?.[type];
  if (Array.isArray(allowed) && allowed.length && !allowed.includes(input.grade)) throw Error('Invalid material.');
  return {'system.material.type': type, 'system.material.grade': input.grade};
}
async function applyItemUpdate(a, id, update, label) {
  const i = getItem(a, id);
  const keys = Object.keys(update);
  const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
  const src = i.toObject?.() ?? i;
  const old = Object.fromEntries(keys.map(k => [k, get(src, k) ?? null]));
  const hp = get(src, 'system.hp.value');
  if (i.type === 'shield' && Number.isFinite(hp)) old['system.hp.value'] = hp;
  await write(a, 'edit-item', () => i.update(update));
  const same = vals => keys.every(k => JSON.stringify(get(getItem(a, id).toObject?.() ?? getItem(a, id), k) ?? null) === JSON.stringify(vals[k] ?? null));
  push(a, {label, still: () => same(update), undo: () => getItem(a, id).update(old, {checkHP: false})});
}
export async function editRunes(a, id, input, opts) {
  assertOwned(a);
  const update = planRunes(getItem(a, id), input, opts);
  if (!Object.keys(update).length) return;
  await applyItemUpdate(a, id, update, 'Edit runes');
}
export async function editMaterial(a, id, input, opts) {
  assertOwned(a);
  await applyItemUpdate(a, id, planMaterial(getItem(a, id), input, opts), 'Edit material');
}

// ------------------------------------------------------------------ Schild

export function shieldState(a) {
  const s = a?.system?.attributes?.shield;
  if (!s) return null;
  return {itemId: s.itemId ?? null, raised: !!s.raised, broken: !!s.broken, destroyed: !!s.destroyed,
    hp: Number(s.hp?.value) || 0, max: Number(s.hp?.max) || 0};
}
const raiseEffects = a => (a.items?.contents ?? []).filter(i => i.type === 'effect' && i.slug === RAISE_SLUG);
export const isRaised = a => raiseEffects(a).length > 0 || !!shieldState(a)?.raised;

async function raiseEffectSource() {
  const pack = globalThis.game?.packs?.get?.('pf2e.equipment-effects');
  if (!pack) throw Error('Item operation unavailable.');
  const index = await pack.getIndex({fields: ['system.slug']});
  const entry = [...index].find(e => e.system?.slug === RAISE_SLUG);
  const doc = entry ? await pack.getDocument(entry._id) : null;
  if (!doc) throw Error('Item operation unavailable.');
  const data = doc.toObject();
  delete data._id;
  return data;
}
export async function raiseShield(a) {
  assertOwned(a);
  if (!a.heldShield) throw Error('No shield in hand.');
  const s = shieldState(a);
  if (s?.broken || s?.destroyed) throw Error('The shield is broken.');
  if (isRaised(a)) return;
  const data = await raiseEffectSource();
  await write(a, 'raise-shield', () => a.createEmbeddedDocuments('Item', [data]));
}
export async function lowerShield(a) {
  assertOwned(a);
  const ids = raiseEffects(a).map(e => e.id);
  if (!ids.length) return;
  await write(a, 'lower-shield', () => a.deleteEmbeddedDocuments('Item', ids));
}

/** delta < 0: Schaden am Schild, delta > 0: Reparatur. Das Ergebnis bleibt zwischen 0 und max. */
export async function changeShieldHp(a, id, delta) {
  assertOwned(a);
  const i = getItem(a, id);
  if (i.type !== 'shield' || !Number.isSafeInteger(delta) || delta === 0) throw Error('Invalid quantity.');
  const max = Number(i.system?.hp?.max), cur = Number(i.system?.hp?.value);
  if (!Number.isFinite(max) || !Number.isFinite(cur)) throw Error('Item operation unavailable.');
  const next = Math.min(max, Math.max(0, cur + delta));
  if (next === cur) return next;
  await write(a, 'shield-hp', () => i.update({'system.hp.value': next}));
  push(a, {
    label: 'Shield hit points',
    still: () => Number(getItem(a, id).system?.hp?.value) === next,
    undo: () => getItem(a, id).update({'system.hp.value': cur}),
  });
  return next;
}

// ------------------------------------------------------------------ Aktivierung

export function activationsOf(i) {
  return Object.entries(i?.system?.activations ?? {}).map(([id, act]) => {
    const f = act?.frequency;
    const uses = Number.isFinite(Number(f?.max)) && f?.max > 0 ? {value: Number(f.value) || 0, max: Number(f.max), per: f.per ?? ''} : null;
    return {id, name: act?.name ?? '', cost: act?.actionCost ?? null, uses};
  });
}
// Der Zähler von Aktivierungen wird nicht geändert: PF2e füllt ihn bei der Rast nicht wieder auf.
export async function activateItem(a, id, activationId) {
  assertOwned(a);
  const i = getItem(a, id);
  if (unidentified(i)) throw Error('Identify the item first.');
  if (!activationsOf(i).some(x => x.id === activationId)) throw Error('Item operation unavailable.');
  if (typeof i.toMessage !== 'function') throw Error('Item operation unavailable.');
  return i.toMessage();
}

// ------------------------------------------------------------------ SL-Felder (Schaden, Rüstungswerte, Schild)

/** Felder je Gegenstandsart, die nur der SL ändert (Jules, 02.01.2027): Pfad, Art, Grenzen. */
export const GM_FIELDS = {
  weapon: [
    {key: 'damageDice', path: 'system.damage.dice', kind: 'int', min: 0, max: 20},
    {key: 'damageDie', path: 'system.damage.die', kind: 'enum', values: ['d4', 'd6', 'd8', 'd10', 'd12']},
    {key: 'damageType', path: 'system.damage.damageType', kind: 'enum', values: null},
    {key: 'bonusDamage', path: 'system.bonusDamage.value', kind: 'int', min: 0, max: 20},
    {key: 'splashDamage', path: 'system.splashDamage.value', kind: 'int', min: 0, max: 20},
    {key: 'range', path: 'system.range', kind: 'int', min: 5, max: 1000, nullable: true},
    {key: 'reload', path: 'system.reload.value', kind: 'enum', values: null, nullable: true}
  ],
  armor: [
    {key: 'acBonus', path: 'system.acBonus', kind: 'int', min: 0, max: 12},
    {key: 'dexCap', path: 'system.dexCap', kind: 'int', min: 0, max: 10, nullable: true},
    {key: 'checkPenalty', path: 'system.checkPenalty', kind: 'int', min: -10, max: 0},
    {key: 'speedPenalty', path: 'system.speedPenalty', kind: 'int', min: -20, max: 0}
  ],
  shield: [
    {key: 'hardness', path: 'system.hardness', kind: 'int', min: 0, max: 40},
    {key: 'hpMax', path: 'system.hp.max', kind: 'int', min: 1, max: 999}
  ]
};
const isGM = () => !!globalThis.game?.user?.isGM;
/** input: {key: Wert}; enums: {key: erlaubte Werte} für Felder mit values null. Liefert Update-Daten, wirft bei Ungültigem. */
export function planFields(i, input, {enums = {}} = {}) {
  const defs = GM_FIELDS[i?.type];
  if (!defs) throw Error('Item has no runes.');
  const src = i._source ?? i;
  const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
  const update = {};
  for (const d of defs) {
    if (input[d.key] === undefined) continue;
    let v = input[d.key];
    if (v === '' || v === null) { if (!d.nullable) throw Error('Invalid rune value.'); v = null; }
    else if (d.kind === 'int') {
      v = Number(v);
      if (!Number.isInteger(v) || v < d.min || v > d.max) throw Error('Invalid rune value.');
    } else {
      const ok = d.values ?? enums[d.key];
      if (!Array.isArray(ok) || !ok.includes(v)) throw Error('Invalid rune value.');
    }
    if (JSON.stringify(v) !== JSON.stringify(get(src, d.path) ?? null)) update[d.path] = v;
  }
  return update;
}
export async function editFields(a, id, input, opts) {
  assertOwned(a);
  if (!isGM()) throw Error('Only the GM can change this.');
  const update = planFields(getItem(a, id), input, opts);
  if (!Object.keys(update).length) return;
  await applyItemUpdate(a, id, update, 'Edit item');
}
