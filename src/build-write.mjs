// Übernahme des Plans auf den Bogen (ADR-005, Paket 5): offene Fertigkeitsränge und freie Attributsplätze erreichter Stufen.
// Der Spieler-Client schreibt nach Tipp auf "Übernehmen". Hinter der Welteinstellung `writeBuild` (Standard aus).
// Kern (`planBuildWrites`, `undoUpdate`) ohne Foundry-Aufrufe, Anpassung an Foundry in `applyBuild` und `undoLast`.
import {ID} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {currentLevel,variantState} from './planner.mjs';
import {advancement,boostCount,validateBoosts,normalizeBoostBucket,boostChoices,sourceBoostChoices} from './advancement.mjs';
import {exactSkillRanks,intSkillOwed} from './historical-state.mjs';
import {guardedWrite} from './backup.mjs';

export const BASIC_SKILLS = ['acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy', 'intimidation', 'medicine', 'nature', 'occultism', 'performance', 'religion', 'society', 'stealth', 'survival', 'thievery'];
export const LEDGER_MAX = 20;
const POTS = [1, 5, 10, 15, 20];
const sourceOf = a => a?._source ?? (typeof a?.toObject === 'function' ? a.toObject() : a) ?? {};
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);

// Was der Plan an erreichten Stufen gegenüber dem Bogen (Quelldaten) noch einzutragen hat.
// Rückgabe: {writes:[{kind,level|skill,path,before,after}], blocked:[{kind,level|skill,reason}]}.
// Gründe (reason): manual, gradual, int (Int-Änderung ohne vollständig benannte Gratis-Fertigkeiten oder Rang eilt dem Bogen voraus), lore (Kenntnis-Rang, nicht schreibbar), swap, draft, incomplete, invalid, deviation.
export function planBuildWrites(a, plan, {variants = variantState(), live = currentLevel(a)} = {}) {
  const writes = [], blocked = [];
  if (!Number.isInteger(live)) return {writes, blocked};
  const src = sourceOf(a);
  const drafts = Object.values(plan.creation?.items ?? {}).some(Boolean) || Object.values(plan.creation?.boosts ?? {}).some(v => v && Object.keys(v).length > 0) || Object.values(plan.retraining ?? {}).some(Boolean);
  const manual = Object.keys(src.system?.abilities ?? {}).length > 0;

  const exactPlan = !drafts && !!exactSkillRanks(a, plan, live, {live});
  // Freie Attributsplätze: Topf je Stufe 1/5/10/15/20, nur wenn der Bogen noch Plätze offen hat.
  for (const level of POTS.filter(n => n <= live)) {
    const wanted = plan.boosts?.[level];
    if (!Array.isArray(wanted)) continue;
    const have = normalizeBoostBucket(get(src, `system.build.attributes.boosts.${level}`));
    const same = have.length === wanted.length && have.every(k => wanted.includes(k));
    if (same) continue;
    const fail = reason => blocked.push({kind: 'boost', level, reason});
    if (drafts) { fail('draft'); continue; }
    if (manual) { fail('manual'); continue; }
    if (variants.gab) { fail('gradual'); continue; }
    const count = boostCount(level, false);
    if (!count || have.length >= count || !have.every(k => wanted.includes(k))) { fail(have.length >= count ? 'swap' : 'invalid'); continue; }
    // An Intelligence change moves the owed free skills: only when the plan names them all and replays to exact ranks.
    if (wanted.includes('int') !== have.includes('int')) {
      // Only basic skills can be written (a Lore needs its own item), so a Lore pick keeps the boost back as well.
      const complete = exactPlan && [...Array(Math.max(0, live - 1)).keys()].every(i => { const n = i + 2, owed = intSkillOwed(a, plan, n), picks = owed ? (plan.intSkills?.[n] ?? []) : []; return owed !== null && picks.length === owed && picks.every(k => BASIC_SKILLS.includes(k)); });
      if (!complete) { fail('int'); continue; }
    }
    try { validateBoosts(a, plan, level, wanted, variants); } catch { fail('invalid'); continue; }
    if (wanted.length !== count) { fail('invalid'); continue; }
    writes.push({kind: 'boost', level, path: `system.build.attributes.boosts.${level}`, before: have, after: [...wanted]});
  }

  // Fertigkeitsränge: nur Anhebungen auf den Rang, den der lückenlose Plan für die aktuelle Stufe ergibt.
  const exact = drafts ? null : exactSkillRanks(a, plan, live, {live});
  const wantsSkills = Object.entries(plan.skills ?? {}).some(([n, v]) => Number(n) <= live && Array.isArray(v) && v.length) || Array.isArray(plan.creation?.skills);
  // The ranks of the plan rest on its Intelligence boosts. If one of them differs from the sheet and is not written in this
  // run (swap, gradual level, blocked), the ranks would run ahead of the sheet: then no rank is written.
  const writtenLevels = new Set(writes.filter(w => w.kind === 'boost').map(w => w.level));
  const intAhead = exact && [...Array(Math.max(0, live)).keys()].some(i => { const n = i + 1; return !writtenLevels.has(n) && boostChoices(a, plan, n, variants).includes('int') !== sourceBoostChoices(a, n, variants).values.includes('int'); });
  if (!exact) { if (wantsSkills) blocked.push({kind: 'rank', reason: drafts ? 'draft' : 'incomplete'}); }
  else if (intAhead) blocked.push({kind: 'rank', reason: 'int'});
  else for (const skill of Object.keys(exact)) {
    const target = exact[skill], now = a.skills?.[skill]?.rank;
    if (!Number.isInteger(target) || !Number.isInteger(now)) continue;
    if (!BASIC_SKILLS.includes(skill)) { if (target > now) blocked.push({kind: 'rank', skill, reason: 'lore'}); continue; }
    if (target > now) writes.push({kind: 'rank', skill, path: `system.skills.${skill}.rank`, before: get(src, `system.skills.${skill}.rank`) ?? 0, after: target});
    else if (target < now) blocked.push({kind: 'rank', skill, reason: 'deviation'});
  }
  return {writes, blocked};
}

export const updateOf = writes => Object.fromEntries(writes.map(w => [w.path, w.after]));

// Rückgängig: alte Werte zurück, nur wenn jeder geschriebene Wert noch so auf dem Bogen steht.
export function undoUpdate(entry, a) {
  const src = sourceOf(a);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const c of entry.changes) {
    const now = get(src, c.path);
    if (!same(c.after, now ?? (Array.isArray(c.after) ? [] : 0))) return null;
  }
  return Object.fromEntries(entry.changes.map(c => [c.path, c.before]));
}

export const ledgerOf = a => { const v = a?.getFlag?.(ID, 'ledger') ?? a?._source?.flags?.[ID]?.ledger; return Array.isArray(v) ? v : []; };
export const writeEnabled = () => { try { return setupComplete() && globalThis.game?.settings?.get?.(ID, 'writeBuild') === true; } catch { return false; } };

const busy = new Set();
const sameValue = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// Nach dem Update neu lesen: alles neu = geschrieben, alles alt = nichts geschrieben, gemischt = melden.
function verify(a, changes, ledgerId) {
  const src = sourceOf(a);
  const ledgerOk = (src.flags?.[ID]?.ledger ?? []).some(e => e.id === ledgerId);
  const hits = changes.map(c => sameValue(get(src, c.path) ?? (Array.isArray(c.after) ? [] : 0), c.after));
  if (ledgerOk && hits.every(Boolean)) return 'written';
  if (!ledgerOk && !hits.some(Boolean)) return 'nothing';
  return 'partial';
}
function chat(a, entry, user) {
  try {
    const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
    const lines = entry.changes.map(c => `${esc(c.label ?? c.path)}: ${esc(JSON.stringify(c.before))} → ${esc(JSON.stringify(c.after))}`).join('<br>');
    const whisper = (globalThis.game?.users?.contents ?? []).filter(u => u.isGM).map(u => u.id);
    if (!whisper.length) return;
    return globalThis.ChatMessage?.create?.({whisper, content: `<p><strong>${esc(user?.name ?? '?')}</strong>: ${esc(a.name)}, ${esc(entry.level)}</p><p>${lines}</p>`});
  } catch (e) { console.warn(ID, 'ledger chat failed', e); }
}

// Schreibt alles, was `planBuildWrites` freigibt, in einem einzigen actor.update samt Ledger-Eintrag.
export async function applyBuild(actor, {user = globalThis.game?.user, now = Date.now(), label = k => k} = {}) {
  if (!writeEnabled()) throw Error('Writing is switched off.');
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  try {
    const plan = advancement(actor, user), {writes} = planBuildWrites(actor, plan);
    if (!writes.length) throw Error('Nothing to write.');
    const hp = actor.system?.attributes?.hp;
    const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const level = currentLevel(actor);
    const entry = {id, at: now, by: user?.id ?? null, level, hp: hp ? {value: hp.value, max: hp.max} : null,
      changes: writes.map(w => ({path: w.path, before: w.before, after: w.after, label: w.kind === 'rank' ? label(w.skill) : `${w.level}`}))};
    const ledger = [entry, ...ledgerOf(actor)].slice(0, LEDGER_MAX);
    const update = {...updateOf(writes), [`flags.${ID}.ledger`]: ledger};
    let state;
    await guardedWrite(actor, {reason: 'build', risk: 'risky', now}, async () => {
      try { await actor.update(update); } catch (e) { console.warn(ID, 'build update failed', e); }
      state = verify(actor, entry.changes, id);
    });
    if (state === 'nothing') throw Error('Nothing was written.');
    if (state === 'partial') throw Error('Written partially. Check the character.');
    await chat(actor, entry, user);
    return entry;
  } finally { busy.delete(actor.id); }
}

export async function undoLast(actor, {user = globalThis.game?.user, now = Date.now()} = {}) {
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  const [entry, ...rest] = ledgerOf(actor);
  if (!entry) throw Error('Nothing to write.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  try {
    const restore = undoUpdate(entry, actor);
    if (!restore) throw Error('The character changed since this entry.');
    const update = {...restore, [`flags.${ID}.ledger`]: rest};
    let state;
    await guardedWrite(actor, {reason: 'build-undo', risk: 'risky', now}, async () => {
      try { await actor.update(update); } catch (e) { console.warn(ID, 'undo failed', e); }
      const src = sourceOf(actor);
      const back = entry.changes.every(c => sameValue(get(src, c.path) ?? (Array.isArray(c.before) ? [] : 0), c.before ?? (Array.isArray(c.after) ? [] : 0)));
      state = back && !(src.flags?.[ID]?.ledger ?? []).some(e => e.id === entry.id) ? 'written' : 'partial';
    });
    if (state !== 'written') throw Error('Written partially. Check the character.');
    return entry;
  } finally { busy.delete(actor.id); }
}
