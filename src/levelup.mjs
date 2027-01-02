// Stufenaufstieg schreiben (ADR-005 Paket 6, S3b). Der Spieler-Client führt den Aufstieg nach "Übernehmen" aus.
// Ablauf: Prüfung (levelup-check) → Sicherung → Marker (Schritt A) → Talente anlegen unter dem Dialogwächter (B1)
// → ein Abschluss-Update mit Stufe, Boosts, Rängen, Ledger und ohne Marker (B2) → Nachlesen. Fehler: Rücknahme.
// Hinter der Welteinstellung `writeLevelUp` (Standard aus). Schreibt nie hp.value, PF2e passt TP beim Stufenwechsel selbst an.
import {classFeatureSource} from './class-choices.mjs';
import {withChoiceDelegate} from './abc-write.mjs';
import {prepareSpellStep,verifySpellWrites,revertSpellWrites} from './spell-write.mjs';
import {ID} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {currentLevel,variantState,readPlan,levelSlots} from './planner.mjs';
import {intSkillOwed} from './historical-state.mjs';
import {knownLanguages} from './languages.mjs';
import {advancement,gradualGroupBefore,boostCount,boostChoices,gradualKey,gradualIndex,sourceBoostBucket,isManual,manualMod,manualBoostWrites} from './advancement.mjs';
import {guardedWrite} from './backup.mjs';
import {xpDeduction, XP_PATH} from './xp.mjs';
import {checkLevelUp} from './levelup-check.mjs';
import {LEDGER_MAX} from './build-write.mjs';
import {readTarget} from './target-level.mjs';

export const MARKER_TIMEOUT_MS = 60_000;
const sourceOf = a => a?._source ?? (typeof a?.toObject === 'function' ? a.toObject() : a) ?? {};
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
export const levelUpEnabled = () => { try { return setupComplete() && globalThis.game?.settings?.get?.(ID, 'writeLevelUp') === true; } catch { return false; } };
export const markerOf = a => { const m = sourceOf(a).flags?.[ID]?.levelup; return m && typeof m === 'object' ? m : null; };
const busy = new Set();
const randomId = () => (globalThis.foundry?.utils?.randomID?.(16)) ?? Array.from({length: 16}, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

// PF2e ordnet ein Talent über `system.location` einem Platz zu (Gruppe-Stufe). Paragon-Zusatzplätze bekommen die Gruppe
// `ancestryParagon`, wenn der GM einen solchen Kampagnen-Abschnitt angelegt hat, sonst `bonus` (PF2e 8.7.2 collection.ts: ein
// zweites Talent auf `ancestry-1` fände keinen freien Platz). Der Mythic-Ruf hat in PF2e die Platz-ID `mythic-calling`.
export function featLocation(actor, slotKey, kind, level, variants = variantState()) {
  if (kind === 'mythic-calling') return 'mythic-calling';
  const slot = levelSlots(actor, level, variants).find(s => s.key === slotKey);
  if (slot?.variant === 'paragon') {
    const sections = globalThis.game?.pf2e?.settings?.campaign?.feats?.sections;
    const has = Array.isArray(sections) && sections.some(x => x?.id === 'ancestryParagon');
    return `${has ? 'ancestryParagon' : 'bonus'}-${level}`;
  }
  return `${kind}-${level}`;
}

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
    data.system = {...data.system, location: featLocation(actor, entry.slot, kind, level, variants), level: {...data.system?.level, taken: level}};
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
    // Gradual boosts: one boost per level into the bucket of the group (key 5, 10, 15, 20), in order of the group's levels.
    const gradual = variants.gab && level > 1;
    const path = `system.build.attributes.boosts.${gradual ? gradualKey(level) : level}`;
    before.boosts = get(src, path) ?? null; before.boostPath = path;
    update[path] = gradual ? [...(gradualGroupBefore(actor, plan, level, variants) ?? sourceBoostBucket(actor, gradualKey(level)).slice(0, gradualIndex(level))), ...boostChoices(actor, plan, level, variants)] : boostChoices(actor, plan, level, variants);
    // Manuelle Attribute: PF2e rechnet die Boosts nicht ein (das Feld oben ist nur der Spiegel), also die Mods selbst anheben, als absolute Werte.
    if (isManual(actor)) {
      before.abilities = {};
      for (const w of manualBoostWrites(actor, boostChoices(actor, plan, level, variants))) { before.abilities[w.key] = w.before; update[w.path] = w.after; }
    }
  }
  // Intelligence-Fertigkeiten (vom Check geprüft: genau so viele wie geschuldet, ungeübt, nicht zugleich gesteigert).
  if (boostCount(level, variants.gab) && boostChoices(actor, plan, level, variants).includes('int') && (intSkillOwed(actor, plan, level, variants) ?? 0) > 0) {
    for (const k of plan.intSkills?.[level] ?? []) {
      const path = `system.skills.${k}.rank`;
      before.ranks[k] = get(src, path) ?? null;
      update[path] = 1;
    }
    const langs = plan.intLanguages?.[level] ?? [];
    if (langs.length) {
      const have = knownLanguages(actor);
      before.languages = [...have];
      update['system.details.languages.value'] = [...have, ...langs.filter(l => !have.includes(l))];
    }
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

// Mit `ask` beantwortet das Modul die Fragen, die PF2e beim Anlegen stellt (verschachtelte Wahlen in gewährten Merkmalen,
// Wahlen, die vom Charakter abhängen), in seiner eigenen Oberfläche. Ohne `ask` bleibt es beim Abbruch beim ersten Dialog.
// Rückgabe wie withPromptGuard: {result, prompts} (prompts leer, wenn alles beantwortet wurde).
let liveAsk = null;
// Die Oberfläche (main.mjs) meldet hier einmal ihre Fragemaske an; Schreibwege ohne eigenes `ask` (Eidolon, Begleiter,
// Vertrauter) nutzen sie ebenfalls, statt beim ersten PF2e-Dialog abzubrechen.
export const setLiveAsk = fn => { liveAsk = typeof fn === 'function' ? fn : null; };
export async function withLevelUpPrompts(ask, fn) {
  ask = ask ?? liveAsk;
  if (typeof ask !== 'function') return withPromptGuard(fn);
  const {result} = await withChoiceDelegate(ask, fn);
  return {result, prompts: []};
}

const clearMarker = {[`flags.${ID}.levelup`]: null};
const LEDGER2 = 'levelupLedger';
export const levelUpLedgerOf = a => { const v = sourceOf(a).flags?.[ID]?.[LEDGER2]; return Array.isArray(v) ? v : []; };
// game.time.serverTime is not epoch time on Foundry 14.371 (about 20 minutes on the test server), so backups and ledger entries showed 1970. Use the client clock.
const clock = () => Date.now();

// Rücknahme über den Marker. Löscht zuerst die Items (scheitert das, bleibt der Marker, damit aufgeräumt werden kann),
// stellt dann Stufe, Boosts und Ränge her, nimmt den Protokolleintrag zurück und löscht den Marker zuletzt.
async function revertSpells(actor, journal, skipIds = new Set()) {
  const rev = revertSpellWrites(actor, journal);
  const keep = rev.itemUpdates.filter(u => actor.items?.get?.(u._id) && !skipIds.has(u._id));
  if (rev.conflicts.length) console.warn(ID, 'spell slots changed since the level up, not restored', rev.conflicts);
  if (keep.length) { try { await actor.updateEmbeddedDocuments('Item', keep); } catch (e) { console.warn(ID, 'level up rollback spells', e); throw Error('Written partially. Check the character.'); } }
}
async function rollBack(actor, marker, {restoreLevel}) {
  // Phase R: die Rücknahme läuft. Bricht sie ab, setzt recoverLevelUp sie fort, statt "Stufe behalten" anzunehmen.
  if (marker.phase !== 'R') { marker = {...marker, phase: 'R', heartbeat: clock()}; try { await actor.update({[`flags.${ID}.levelup`]: marker}); } catch (e) { console.warn(ID, 'level up rollback marker', e); } }
  const pre = new Set(marker.preIds ?? []);
  const sources = new Set(marker.featureSources ?? []);
  const ids = new Set((marker.createdItemIds ?? []).filter(id => actor.items?.get?.(id)));
  // Zauberplätze und Signaturzauber zuerst zurück (nur wenn der Bogen noch dem geschriebenen Wert entspricht), dann die Items löschen.
  if (marker.spell) await revertSpells(actor, marker.spell, ids);
  // Klassenmerkmale, die PF2e in seinem eigenen Stufen-Update angelegt hat (Id unbekannt): nur bekannte Quellen, nur neue Items.
  if (restoreLevel) for (const item of actor.items?.contents ?? []) if (!pre.has(item.id) && sources.has(item.sourceId ?? item._stats?.compendiumSource)) ids.add(item.id);
  if (ids.size) {
    try { await actor.deleteEmbeddedDocuments('Item', [...ids]); }
    catch (e) { console.warn(ID, 'level up rollback items', e); throw Error('Written partially. Check the character.'); }
    if ([...ids].some(id => actor.items?.get?.(id))) throw Error('Written partially. Check the character.');
  }
  const back = {};
  if (restoreLevel) {
    back['system.details.level.value'] = marker.snapshot.level;
    if (marker.snapshot.touchedBoosts) back[marker.snapshot.boostPath ?? `system.build.attributes.boosts.${marker.to}`] = marker.snapshot.boosts ?? [];
    if (Number.isInteger(marker.snapshot.xpTaken) && marker.snapshot.xpTaken > 0) back[XP_PATH] = (Number(get(sourceOf(actor), XP_PATH)) || 0) + marker.snapshot.xpTaken;
    for (const [k, v] of Object.entries(marker.snapshot.ranks ?? {})) back[`system.skills.${k}.rank`] = v ?? 0;
    if (Array.isArray(marker.snapshot.languages)) back['system.details.languages.value'] = marker.snapshot.languages;
    // Nur wenn der Bogen noch manuell ist: sonst würde ein Punktpfad-Update ihn unbemerkt auf manuell stellen.
    if (marker.snapshot.abilities && isManual(actor)) for (const [k, v] of Object.entries(marker.snapshot.abilities)) back[`system.abilities.${k}.mod`] = v ?? 0;
  }
  back[`flags.${ID}.${LEDGER2}`] = levelUpLedgerOf(actor).filter(e => e.id !== marker.id);
  try { await actor.update({...back, ...clearMarker}); } catch (e) { console.warn(ID, 'level up rollback update', e); throw Error('Written partially. Check the character.'); }
  if (markerOf(actor)) throw Error('Written partially. Check the character.');
}

export async function applyLevelUp(actor, {user = globalThis.game?.user, now = clock(), deps = {}, ask = null, wait = ms => new Promise(r => setTimeout(r, ms))} = {}) {
  if (!levelUpEnabled()) throw Error('Writing is switched off.');
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  let marker = null, step = null, level = null;
  const mine = () => markerOf(actor)?.attempt === marker?.attempt;
  const lost = () => { throw Object.assign(Error('Another device or the GM is already applying this level. Check the sheet before trying again.'), {lostMarker: true}); };
  try {
    if (markerOf(actor)) throw Error('A level up is already running or was interrupted.');
    const check = await checkLevelUp(actor, {user, target: readTarget(), deps: deps.check});
    if (check.status !== 'ready') throw Error('Level up is not ready.');
    level = check.level;
    const plan = advancement(actor, user), entries = readPlan(actor, user).filter(e => e.level === level);
    const docs = {};
    for (const e of entries) docs[e.slot] = await (deps.resolveDoc ?? defaultResolve)(e);
    step = buildStep(actor, level, plan, entries, docs, deps.newId);
    // Zauberschritt (Plätze, gewählte Zauber, Signaturzauber): liefert nur Daten, der Kern schreibt.
    const prepare = (extra = {}) => (deps.prepareSpell ?? prepareSpellStep)(actor, level, {user, plannedFeats: step.creates.filter(c => c?.type === 'feat'), ...extra});
    let spell = await prepare();
    // Advanced Domain bei mehreren Domänen: PF2e fragt nicht, das Modul fragt, zu welcher Domäne der fortgeschrittene Zauber gehört.
    const domainNote = spell.notes?.find(n => n?.code === 'domain-choice-needed' && n.domains?.length > 1);
    const askNow = ask ?? liveAsk;
    if (domainNote && typeof askNow === 'function') {
      const {t} = await import('./i18n.mjs');
      const label = d => String(d).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
      const pick = await askNow({name: t('Advanced domain'), prompt: t('Which domain does the advanced spell belong to?'), choices: domainNote.domains.map(d => ({value: d, label: label(d), img: null})), allowNoSelection: false});
      if (pick === null || pick === undefined || typeof pick === 'symbol') throw Error('Cancelled.');
      spell = await prepare({domainChoice: pick});
    }
    if (spell.status === 'blocked') throw Error('Level up is not ready.');
    step.creates.push(...(spell.creates ?? [])); step.createdIds.push(...(spell.creates ?? []).map(c => c._id));
    for (const {feature, stored} of check.featureCreates ?? []) {
      const src = classFeatureSource(feature, stored, deps.newId ?? (() => randomId()));
      step.creates.push(src); step.createdIds.push(src._id);
    }
    const hp = actor.system?.attributes?.hp;
    marker = {id: `${now.toString(36)}-${randomId().slice(0, 4)}`, attempt: randomId(), from: step.before.level, to: level, userId: user?.id ?? null, startedAt: now, heartbeat: now, phase: 'A',
      createdItemIds: step.createdIds, featureSources: (check.preview.classFeatures ?? []).map(f => f.sourceId).filter(Boolean), preIds: (actor.items?.contents ?? []).map(i => i.id),
      spell: spell.status === 'ok' ? spell.journal : null, snapshot: {abilities: step.before.abilities ?? null, languages: step.before.languages ?? null, level: step.before.level, boosts: step.before.boosts, touchedBoosts: !!step.before.boostPath && step.before.boostPath in step.update, boostPath: step.before.boostPath ?? null, ranks: step.before.ranks, hp: hp ? {value: hp.value, max: hp.max} : null}};
    await guardedWrite(actor, {reason: 'levelup', risk: 'risky', now}, async () => {
      // Ein anderes Gerät war schneller (Marker oder neue Stufe): nichts schreiben, vor allem keinen zweiten XP-Abzug.
      if (markerOf(actor) || currentLevel(actor) !== marker.from) throw Error('Operation failed.');
      await actor.update({[`flags.${ID}.levelup`]: marker});
      await wait(300);
      if (!mine()) lost();
      // B1: Talente mit vorbelegten Wahlen
      if (step.creates.length) {
        const {prompts} = await withLevelUpPrompts(ask, () => actor.createEmbeddedDocuments('Item', step.creates, {keepId: true}));
        if (prompts.length) throw Error('The level up opened a dialog. Nothing was changed.');
        if (step.createdIds.some(id => !actor.items?.get?.(id))) throw Error('Nothing was written.');
      }
      if (!mine()) lost();
      marker = {...marker, phase: 'B1', heartbeat: clock()};
      await actor.update({[`flags.${ID}.levelup`]: marker});
      if (!mine()) lost();
      if (spell.itemUpdates?.length) {
        await actor.updateEmbeddedDocuments('Item', spell.itemUpdates);
        if (!mine()) lost();
      }
      // B2: ein Abschluss-Update. Der Marker bleibt stehen (Phase B2), damit bei einem Fehler danach noch zurückgenommen werden kann.
      // XP frisch lesen (zwischen Plan und Schreiben kann der Spieler XP eingetragen haben): eine Stufe kostet einmal `max`.
      // Manueller Bogen: Modus und Ausgangswerte müssen noch so stehen, sonst würde ein Punktpfad-Update den Bogen umstellen oder falsch anheben.
      if (marker.snapshot.abilities && (!isManual(actor) || Object.entries(marker.snapshot.abilities).some(([k, v]) => manualMod(actor, k) !== v))) throw Error('Operation failed.');
      const xp = xpDeduction(actor);
      if (xp) step.update[XP_PATH] = xp.value;
      marker = {...marker, phase: 'B2', heartbeat: clock(), snapshot: {...marker.snapshot, xpTaken: xp?.taken ?? null}};
      const entry = {id: marker.id, kind: 'levelup', at: now, by: user?.id ?? null, level, from: marker.from, hp: marker.snapshot.hp, createdItemIds: step.createdIds, changes: Object.entries(step.update).filter(([path]) => path !== XP_PATH).map(([path, after]) => ({path, after})), spells: spell.preview ?? [], notes: spell.notes ?? []};
      const {prompts} = await withLevelUpPrompts(ask, () => actor.update({...step.update, [`flags.${ID}.levelup`]: marker, [`flags.${ID}.${LEDGER2}`]: [entry, ...levelUpLedgerOf(actor)].slice(0, LEDGER_MAX)}));
      if (prompts.length) throw Error('The level up opened a dialog. Nothing was changed.');
      const src = sourceOf(actor);
      const ok = get(src, 'system.details.level.value') === level && step.createdIds.every(id => actor.items?.get?.(id)) && (marker.preIds ?? []).every(id => actor.items?.get?.(id))
        && Object.entries(step.update).every(([p, v]) => p === XP_PATH || JSON.stringify(get(src, p)) === JSON.stringify(v));
      if (!ok || (spell.status === 'ok' && !verifySpellWrites(actor, spell).ok)) throw Error('Written partially. Check the character.');
      await actor.update(clearMarker);
      if (markerOf(actor)) throw Error('Written partially. Check the character.');
    });
    try { await chat(actor, `${level}`, user); } catch (e) { console.warn(ID, 'level up chat failed', e); }
    return {level, createdItemIds: step.createdIds};
  } catch (e) {
    if (marker && mine()) { await rollBack(actor, markerOf(actor), {restoreLevel: currentLevel(actor) !== marker.from}); }
    else if (marker && (step?.createdIds?.length || marker.spell)) {
      // Ein anderes Gerät hat den Marker übernommen: nur die eigenen Talente entfernen, fremden Marker nie anfassen.
      // Ohne Marker und auf der alten Stufe hat ein anderes Gerät aufgeräumt, unser verspätetes Platz-Update gehört zurück.
      if (marker.spell && !markerOf(actor) && currentLevel(actor) === marker.from) { try { await revertSpells(actor, marker.spell); } catch (e2) { console.warn(ID, 'late spell cleanup', e2); } }
      const own = step.createdIds.filter(id => actor.items?.get?.(id));
      if (own.length) { try { await actor.deleteEmbeddedDocuments('Item', own); } catch (e2) { console.warn(ID, 'level up cleanup', e2); } }
    }
    throw e;
  } finally { busy.delete(actor.id); }
}

// Aufräumen nach Abbruch (Besitzer oder GM): Marker ohne Lebenszeichen älter als MARKER_TIMEOUT_MS.
export async function recoverLevelUp(actor, {user = globalThis.game?.user, now = clock()} = {}) {
  if (!actor?.isOwner) throw Error('Character is not editable.');
  const m = markerOf(actor);
  if (!m) throw Error('Nothing to write.');
  if (now - (m.heartbeat ?? m.startedAt ?? 0) < MARKER_TIMEOUT_MS) throw Error('A level up is already running or was interrupted.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  busy.add(actor.id);
  try {
    // Phase B2: Das Abschluss-Update ist ein Aufruf, steht der Marker mit B2, lief es ganz. Nur der Marker bleibt, also wegräumen.
    if (m.phase === 'B2' && currentLevel(actor) === m.to) {
      await actor.update(clearMarker);
      if (markerOf(actor)) throw Error('Written partially. Check the character.');
      return {recovered: 'level-kept'};
    }
    await rollBack(actor, m, {restoreLevel: m.phase === 'R' && currentLevel(actor) !== m.from});
    return {recovered: 'rolled-back'};
  } finally { busy.delete(actor.id); }
}

async function defaultResolve(entry) {
  const {readablePacks, getChoice} = await import('./compendium.mjs');
  const pack = readablePacks().find(p => p.collection === entry.pack);
  if (!pack) return null;
  try { return await getChoice(pack, entry.id, ['feat'], true); } catch { return null; }
}
