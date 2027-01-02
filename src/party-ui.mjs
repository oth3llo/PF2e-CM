// Gruppeninventar: Bausteine für den eigenen Tab "Group" und für den Charakter-Tab "Gear".
// Der Tab selbst ist inventoryView aus main.mjs, aufgerufen mit dem Party-Actor; hier liegen nur die Ergänzungen.
import {t} from './i18n.mjs';
import {DENOMS} from './equipment.mjs';
import {partyOf, partyAccess, moveProblem, moveItem, moveCoins} from './party-stash.mjs';
import {partyStashOn} from './party-wire.mjs';
import {loadOfParty, lightText} from './party-load.mjs';

const qtyOf = i => Number(i.quantity ?? i.system?.quantity ?? 1);
const num = (el, label, value, min = 1) => { const i = el('input'); i.type = 'number'; i.inputMode = 'numeric'; i.min = String(min); i.step = '1'; if (value !== undefined) i.value = String(value); i.setAttribute('aria-label', label); return i; };
const field = (el, label, input) => { const w = el('label', 'mp-field'); w.append(el('small', 'mp-muted', label), input); return w; };

/** Hat dieser Charakter einen Gruppen-Tab? (Gruppe sichtbar) */
export const hasGroupTab = a => { try { return partyAccess(partyOf(a)) !== 'none'; } catch { return false; } };

// ------------------------------------------------------------------ Last

/** Lastwerte aus dem PF2e-Inventar (nur lesen). limited: false bei Gruppen, die keine Grenze haben. */
export function loadInfo(a, pf2e = globalThis.game?.pf2e) {
  const b = a?.inventory?.bulk;
  if (!b) return null;
  const text = typeof b.value === 'number' || typeof b.value === 'string' ? String(b.value) : b.value?.toString?.() ?? null;
  const after = Number(b.encumberedAfter), max = Number(b.max);
  const limited = Number.isFinite(after) && Number.isFinite(max);
  return {
    text, limited, encumberedAfter: limited ? after : null, max: limited ? max : null,
    percent: limited ? Math.max(0, Math.min(100, Number(b.maxPercentageInteger ?? b.maxPercentage) || 0)) : 0,
    mark: limited ? Math.min(100, Math.round((after * 10 + 10) / (max * 10 + 10) * 100)) : 0,
    encumbered: limited && !!b.isEncumbered, overMax: limited && !!b.isOverMax,
    automation: !!pf2e?.settings?.encumbrance,
  };
}
/** Lastanzeige: Balken mit Marke bei "belastet", Zahlen und ein Satz, was die Regeln daraus machen. */
export function loadMeter(parent, a, {el, label = 'Load'}) {
  const info = loadInfo(a);
  if (!info || info.text == null) return;
  const box = el('div', 'mp-load');
  const head = el('div', 'mp-line');
  head.append(el('span', '', t(label)), el('strong', '', info.limited ? `${info.text} / ${info.max}` : info.text));
  box.append(head);
  if (info.limited) {
    const bar = el('div', 'mp-load-bar'); bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', t('Load {value}, encumbered after {after}, maximum {max}', {value: info.text, after: info.encumberedAfter, max: info.max}));
    const fill = el('div', 'mp-load-fill' + (info.overMax ? ' over' : info.encumbered ? ' heavy' : '')); fill.style.width = `${info.percent}%`;
    const mark = el('div', 'mp-load-mark'); mark.style.left = `${info.mark}%`;
    bar.append(fill, mark);
    box.append(bar, el('small', 'mp-muted', t('Encumbered after more than {after} Bulk, maximum {max} Bulk', {after: info.encumberedAfter, max: info.max})));
    if (info.overMax) box.append(el('small', 'mp-load-note', t('Above the maximum. You cannot carry this much.')));
    else if (info.encumbered) box.append(el('small', 'mp-load-note', t(info.automation ? 'Encumbered: Clumsy 1 and Speed −10 feet. PF2e applies this automatically.' : 'Encumbered: Clumsy 1 and Speed −10 feet. The PF2e automation for encumbrance is off, so nothing is applied.')));
  }
  parent.append(box);
}

// ------------------------------------------------------------------ Bewegen

/** Im Charakter-Tab: "In die Gruppe legen" im geöffneten Gegenstand. */
export function partyGiveRow(detail, i, a, {el, button, act, busy}) {
  const party = partyOf(a);
  if (!party || partyAccess(party) !== 'write' || moveProblem(a, i)) return;
  const qty = qtyOf(i);
  const form = el('form', 'mp-hp-form'); form.addEventListener('submit', e => e.preventDefault());
  const amount = qty > 1 ? num(el, t('Amount'), 1, 1) : null;
  if (amount) { amount.max = String(qty); amount.required = true; form.append(field(el, `${t('Amount')} (1–${qty})`, amount)); }
  const b = button(t('Put in group inventory'), () => { if (amount && !form.reportValidity()) return; act(() => moveItem(a, party, 'in', i.id, amount ? amount.valueAsNumber : undefined)); });
  b.disabled = busy; form.append(b); detail.append(form);
}

/** Im Gruppen-Tab: "Nehmen" im geöffneten Gegenstand der Gruppe. */
export function partyTakeRow(detail, i, party, character, {el, button, act, busy}) {
  if (!character || partyAccess(party) !== 'write' || moveProblem(party, i)) return;
  const qty = qtyOf(i);
  const form = el('form', 'mp-hp-form'); form.addEventListener('submit', e => e.preventDefault());
  const amount = qty > 1 ? num(el, t('Amount'), 1, 1) : null;
  if (amount) { amount.max = String(qty); amount.required = true; form.append(field(el, `${t('Amount')} (1–${qty})`, amount)); }
  const b = button(t('Take'), () => { if (amount && !form.reportValidity()) return; act(() => moveItem(character, party, 'out', i.id, amount ? amount.valueAsNumber : undefined)); }, 'mp-primary');
  b.disabled = busy; form.append(b); detail.append(form);
}

/** Im Gruppen-Tab: Münzen zwischen Charakter und Gruppenkasse. */
export function partyCoinMove(parent, party, character, {el, button, act, busy}) {
  if (!character || partyAccess(party) !== 'write') return;
  const wrap = el('details', 'mp-defense-options'); wrap.append(el('summary', '', t('Pay in or withdraw coins')));
  const form = el('form', 'mp-hp-form mp-coin-form'); form.addEventListener('submit', e => e.preventDefault());
  const inputs = Object.fromEntries(DENOMS.map(d => [d, num(el, d.toUpperCase(), undefined, 0)]));
  const read = () => Object.fromEntries(DENOMS.map(d => [d, inputs[d].value]));
  const put = button(t('Pay in'), () => { if (form.reportValidity()) act(() => moveCoins(character, party, 'in', read())); }, 'mp-primary');
  const take = button(t('Withdraw'), () => { if (form.reportValidity()) act(() => moveCoins(character, party, 'out', read())); });
  put.disabled = busy; take.disabled = busy;
  form.append(...DENOMS.map(d => field(el, d.toUpperCase(), inputs[d])), put, take);
  wrap.append(form); parent.append(wrap);
}

/** Hinweis über dem Gruppen-Tab, wenn nur gelesen werden darf. */
export function readOnlyNote(parent, {el}) {
  parent.append(el('p', 'mp-muted', t(partyStashOn() ? 'The group inventory is read-only for you. Ask the GM for access.' : 'The GM has switched off group inventory editing.')));
}

// ------------------------------------------------------------------ Gruppenlast

const groupNotes = (load, automation, enabled) => {
  const out = [];
  if (load.overMax) out.push('The group inventory is more than the members can carry together.');
  if (load.encumbered) out.push(!automation ? 'The group is encumbered. The PF2e automation for encumbrance is off, so nothing is applied.' : !enabled ? 'The group is encumbered. The GM has switched off applying it to all members.' : 'The group is encumbered: every member gets Encumbered (Clumsy 1, Speed −10 feet).');
  return out;
};
const partyLoadOn = () => { try { return globalThis.game.settings.get('pf2e-mobile-player', 'partyLoad') !== false; } catch { return true; } };

/** Gruppenlast: was alle Mitglieder zusammen noch bis zur Belastungsschwelle tragen können, abzüglich des Gruppeninventars. Ohne Mitglieder nichts. */
export function groupLoadMeter(parent, party, {el}) {
  const load = loadOfParty(party);
  if (!load) return;
  const box = el('div', 'mp-load mp-group-load');
  const head = el('div', 'mp-line'); head.append(el('span', '', t('Group capacity left')), el('strong', '', load.encumbered ? `−${lightText(-load.poolAfter)}` : load.freeText));
  const bar = el('div', 'mp-load-bar'); bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', t('Group inventory {stash} of {free} Bulk capacity', {stash: lightText(load.stash), free: lightText(load.freeAfter)}));
  const fill = el('div', 'mp-load-fill' + (load.overMax ? ' over' : load.encumbered ? ' heavy' : '')); fill.style.width = `${load.percent}%`;
  bar.append(fill);
  box.append(head, bar, el('small', 'mp-muted', t('The members can still carry {free} Bulk together before they are encumbered. The group inventory uses {stash}.', {free: lightText(load.freeAfter), stash: lightText(load.stash)})));
  box.append(el('small', 'mp-muted', t('Left until the maximum: {free} Bulk', {free: lightText(Math.max(0, load.poolMax))})));
  for (const note of groupNotes(load, !!globalThis.game?.pf2e?.settings?.encumbrance, partyLoadOn())) box.append(el('small', 'mp-load-note', t(note)));
  const d = el('details', 'mp-defense-options'); d.append(el('summary', '', t('Who carries what')));
  for (const m of load.members) { const r = el('div', 'mp-line'); r.append(el('span', '', `${m.name} (${lightText(m.light)})`), el('strong', '', lightText(m.freeAfter))); d.append(r); }
  box.append(d); parent.append(box);
}
/** Eine Zeile im Charakter-Tab, wenn die Gruppe belastet ist. */
export function groupLoadLine(parent, a, {el}) {
  const party = partyOf(a), load = party && partyAccess(party) !== 'none' ? loadOfParty(party) : null;
  if (!load || !load.members.some(m => m.id === a.id) || !(load.encumbered || load.overMax)) return;
  for (const note of groupNotes(load, !!globalThis.game?.pf2e?.settings?.encumbrance, partyLoadOn())) parent.append(el('small', 'mp-load-note', t(note)));
}
