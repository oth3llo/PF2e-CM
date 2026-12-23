// Stufenaufstieg schreiben (ADR-005 Paket 6, S3b). Der Spieler-Client führt den Aufstieg nach "Übernehmen" aus.
// Ablauf: Prüfung (levelup-check) → Sicherung → Marker (Schritt A) → Talente anlegen unter dem Dialogwächter (B1)
// → ein Abschluss-Update mit Stufe, Boosts, Rängen, Ledger und ohne Marker (B2) → Nachlesen. Fehler: Rücknahme.
// Hinter der Welteinstellung `writeLevelUp` (Standard aus). Schreibt nie hp.value, PF2e passt TP beim Stufenwechsel selbst an.
import {ID} from './adapter.mjs';
import {currentLevel,variantState,readPlan} from './planner.mjs';
import {advancement,boostCount,boostChoices} from './advancement.mjs';
import {guardedWrite} from './backup.mjs';
import {checkLevelUp} from './levelup-check.mjs';
import {ledgerOf,LEDGER_MAX} from './build-write.mjs';
import {readTarget} from './target-level.mjs';

export const MARKER_TIMEOUT_MS = 60_000;
const sourceOf = a => a?._source ?? (typeof a?.toObject === 'function' ? a.toObject() : a) ?? {};
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
export const levelUpEnabled = () => { try { return globalThis.game?.settings?.get?.(ID, 'writeLevelUp') === true; } catch { return false; } };
export const markerOf = a => { const m = sourceOf(a).flags?.[ID]?.levelup; return m && typeof m === 'object' ? m : null; };
const busy = new Set();
const randomId = () => (globalThis.foundry?.utils?.randomID?.(16)) ?? Array.from({length: 16}, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

// Rein: was für Stufe `level` geschrieben wird. entries: Planeinträge dieser Stufe, docs: Slot → Kompendium-Item.
export function buildStep(actor, level, plan, entries, docs, newId = randomId) {
  const variants = variantState(), src = sourceOf(actor);
  const creates = [], createdIds = [];
  for (const entry of entries) {
    const doc = docs[entry.slot];
    if (!doc) throw Error('Level up is not ready.');
    const data = JSON.parse(JSON.stringify(typeof doc.toObject === 'function' ? doc.toObject() : doc));
    const kind = entry.slot.split(':')[1];
    data._id = newId();
    data.system = {...data.system, location: `${kind}-${level}`, level: {...data.system?.level, taken: level}};
    if (entry.choices && typeof entry.choices === 'object') {
      for (const [flag, value] of Object.entries(entry.choices)) {
        const rule = (data.system.rules ?? []).find(r => r?.key === 'ChoiceSet' && r.flag === flag);
        if (rule && (rule.selection === undefined || rule.selection === null)) rule.selection = value;
        data.flags = {...data.flags, system: {...data.flags?.system, rulesSelections: {...data.flags?.system?.rulesSelections, [flag]: value}}};
      }
    }
    creates.push(data); createdIds.push(data._id);
  }
  const update = {'system.details.level.value': level};
  const before = {level: currentLevel(actor), boosts: null, ranks: {}};
  if (boostCount(level, variants.gab)) {
    const path = `system.build.attributes.boosts.${level}`;
    before.boosts = get(src, path) ?? null;
    update[path] = boostChoices(actor, plan, level, variants);
  }
  for (const k of plan.skills?.[level] ?? []) {
    const path = `system.skills.${k}.rank`, now = actor.skills?.[k]?.rank ?? 0;
    before.ranks[k] = get(src, path) ?? null;
    update[path] = now + 1;
  }
  return {creates, createdIds, update, before};
}

function chat(actor, text, user) {
  try {
    const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
    const whisper = (globalThis.game?.users?.contents ?? []).filter(u => u.isGM).map(u => u.id);
    if (!whisper.length) return;
    return globalThis.ChatMessage?.create?.({whisper, content: `<p><strong>${esc(user?.name ?? '?')}</strong>: ${esc(actor.name)}, ${esc(text)}</p>`});
  } catch (e) { console.warn(ID, 'level up chat failed', e); }
}

// Dialogwächter: PF2e öffnet Wahldialoge für Items ohne vorbelegte Auswahl, die schließen wir sofort und merken sie uns.
export async function withPromptGuard(fn) {
  const prompts = [], seen = new Set();
  const handler = app => {
    if (seen.has(app) || !String(app?.constructor?.name ?? '').endsWith('Prompt')) return;
    seen.add(app); prompts.push(app?.item?.name ?? app?.options?.item?.name ?? null);
    try { app.close?.({animate: false})?.catch?.(() => {}); } catch { /* ignorieren */ }
  };
  const H = globalThis.Hooks, ids = H ? [['renderPickAThingPrompt', H.on('renderPickAThingPrompt', handler)], ['renderApplicationV2', H.on('renderApplicationV2', handler)]] : [];
  try { const result = await fn(); return {result, prompts}; }
  finally { for (const [name, id] of ids) H.off(name, id); }
}

const clearMarker = {[`flags.${ID}.-=levelup`]: null};
async function rollBack(actor, marker, {restoreLevel}) {
  const problems = [];
  const have = (marker.createdItemIds ?? []).filter(id => actor.items?.get?.(id));
  if (have.length) { try { await actor.deleteEmbeddedDocuments('Item', have); } catch (e) { problems.push('items'); console.warn(ID, 'level up rollback items', e); } }
  const back = {};
  if (restoreLevel) {
    back['system.details.level.value'] = marker.snapshot.level;
    const bp = `system.build.attributes.boosts.${marker.to}`;
    if (marker.snapshot.boosts !== undefined && marker.snapshot.touchedBoosts) back[bp] = marker.snapshot.boosts ?? [];
    for (const [k, v] of Object.entries(marker.snapshot.ranks ?? {})) back[`system.skills.${k}.rank`] = v ?? 0;
  }
  try { await actor.update({...back, ...clearMarker}); } catch (e) { problems.push('actor'); console.warn(ID, 'level up rollback update', e); }
  const left = (marker.createdItemIds ?? []).some(id => actor.items?.get?.(id));
  if (problems.length || left || markerOf(actor)) throw Error('Written partially. Check the character.');
}

export async function applyLevelUp(actor, {user = globalThis.game?.user, now = Date.now(), deps = {}, wait = ms => new Promise(r => setTimeout(r, ms))} = {}) {
  if (!levelUpEnabled()) throw Error('Writing is switched off.');
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  let marker = null, level = null;
  try {
    const existing = markerOf(actor);
    if (existing) throw Error('A level up is already running or was interrupted.');
    const check = await checkLevelUp(actor, {user, target: readTarget(), deps: deps.check});
    if (check.status !== 'ready') throw Error('Level up is not ready.');
    level = check.level;
    const plan = advancement(actor, user), entries = readPlan(actor, user).filter(e => e.level === level);
    const docs = {};
    for (const e of entries) docs[e.slot] = await (deps.resolveDoc ?? defaultResolve)(e);
    const step = buildStep(actor, level, plan, entries, docs, deps.newId);
    const hp = actor.system?.attributes?.hp;
    marker = {id: `${now.toString(36)}-${randomId().slice(0, 4)}`, attempt: randomId(), from: step.before.level, to: level, userId: user?.id ?? null, startedAt: now, heartbeat: now, phase: 'A',
      createdItemIds: step.createdIds, snapshot: {level: step.before.level, boosts: step.before.boosts, touchedBoosts: `system.build.attributes.boosts.${level}` in step.update, ranks: step.before.ranks, hp: hp ? {value: hp.value, max: hp.max} : null}};
    await guardedWrite(actor, {reason: 'levelup', risk: 'risky', now}, async () => {
      await actor.update({[`flags.${ID}.levelup`]: marker});
      await wait(300);
      if (markerOf(actor)?.attempt !== marker.attempt) { marker = null; throw Error('Operation failed.'); }
      // B1
      if (step.creates.length) {
        const {prompts} = await withPromptGuard(() => actor.createEmbeddedDocuments('Item', step.creates, {keepId: true}));
        if (prompts.length) throw Error('The level up opened a dialog. Nothing was changed.');
        if (step.createdIds.some(id => !actor.items?.get?.(id))) throw Error('Nothing was written.');
      }
      if (markerOf(actor)?.attempt !== marker.attempt) { marker = null; throw Error('Operation failed.'); }
      marker = {...marker, phase: 'B1', heartbeat: Date.now()};
      await actor.update({[`flags.${ID}.levelup`]: marker});
      // B2
      const entry = {id: marker.id, kind: 'levelup', at: now, by: user?.id ?? null, level, from: marker.from, hp: marker.snapshot.hp, createdItemIds: step.createdIds,
        changes: Object.entries(step.update).map(([path, after]) => ({path, after, before: path === 'system.details.level.value' ? marker.from : null, label: path}))};
      const ledger = [entry, ...ledgerOf(actor)].slice(0, LEDGER_MAX);
      const {prompts} = await withPromptGuard(() => actor.update({...step.update, [`flags.${ID}.ledger`]: ledger, ...clearMarker}));
      if (prompts.length) throw Error('The level up opened a dialog. Nothing was changed.');
      const src = sourceOf(actor);
      const ok = get(src, 'system.details.level.value') === level && !markerOf(actor) && step.createdIds.every(id => actor.items?.get?.(id))
        && Object.entries(step.update).every(([p, v]) => JSON.stringify(get(src, p)) === JSON.stringify(v));
      if (!ok) throw Error('Written partially. Check the character.');
    });
    await chat(actor, `${level}`, user);
    return {level, createdItemIds: step.createdIds};
  } catch (e) {
    const m = marker && markerOf(actor)?.attempt === marker.attempt ? markerOf(actor) : null;
    if (m) {
      try { await rollBack(actor, m, {restoreLevel: m.phase === 'B1' && currentLevel(actor) !== m.from}); }
      catch (e2) { console.error(ID, 'level up rollback failed', e2); throw e2; }
    }
    throw e;
  } finally { busy.delete(actor.id); }
}

// Aufräumen nach Abbruch (Besitzer oder GM): Marker ohne Lebenszeichen älter als MARKER_TIMEOUT_MS.
export async function recoverLevelUp(actor, {user = globalThis.game?.user, now = Date.now()} = {}) {
  if (!actor?.isOwner) throw Error('Character is not editable.');
  const m = markerOf(actor);
  if (!m) throw Error('Nothing to write.');
  if (now - (m.heartbeat ?? m.startedAt ?? 0) < MARKER_TIMEOUT_MS) throw Error('A level up is already running or was interrupted.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  try {
    if (currentLevel(actor) === m.to) {
      // Stufe ist erreicht (Abschluss-Update lief), nur der Marker blieb: Talente und Stufe bleiben, der Marker geht.
      await actor.update(clearMarker);
      if (markerOf(actor)) throw Error('Written partially. Check the character.');
      return {recovered: 'level-kept'};
    }
    await rollBack(actor, m, {restoreLevel: false});
    return {recovered: 'rolled-back'};
  } finally { busy.delete(actor.id); }
}

async function defaultResolve(entry) {
  const {readablePacks, getChoice} = await import('./compendium.mjs');
  const pack = readablePacks().find(p => p.collection === entry.pack);
  if (!pack) return null;
  try { return await getChoice(pack, entry.id, ['feat']); } catch { return null; }
}
