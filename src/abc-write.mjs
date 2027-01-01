// Abstammung, Erbe, Hintergrund und Klasse auf einen Charakter schreiben (Paket 2 und 3, Entwurf).
// PF2e legt diese Items selbst an, löscht dabei vorhandene gleichen Typs samt verlinkter Merkmale und öffnet für jedes
// ChoiceSet einen Dialog (Befunde: plans/Neuanlage-und-Wechsel-Befunde.md). Das Modul legt das Item über PF2e an
// (`createEmbeddedDocuments`, so entstehen alle verlinkten Merkmale richtig) und beantwortet die Dialoge selbst:
// Attributswahlen stehen vorab im Item, ChoiceSet-Fragen reicht der Dialogwächter an die Modul-Oberfläche weiter.
// Abbruch oder Fehler: Wiederherstellung aus der Sicherung (Bestehender Charakter) oder Items entfernen (neuer Actor).
import {ID} from './adapter.mjs';
import {assertSetup} from './setup-gate.mjs';
import {classSpellcasting, spellNeeds, SPELLBOOK_CLASSES} from './spell-needs.mjs';
import {loreItemData} from './focus-spells.mjs';

export const KINDS = ['ancestry', 'heritage', 'background', 'class'];
export const ATTRS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const CANCEL = Symbol('cancel');
export const MARKER_TIMEOUT_MS = 10 * 60_000;
const clone = v => JSON.parse(JSON.stringify(v));
export const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const chooseFrom = (choices, value) => (choices ?? []).find(c => sameValue(c.value, value)) ?? null;

// ---- Attributswahlen im Item ----
// Offene Wahlplätze: Abstammung und Hintergrund `system.boosts.<n>` mit mehreren Optionen, Klasse `keyAbility`.
export function boostSlots(kind, source) {
  const s = source?.system ?? {};
  if (kind === 'class') {
    const k = s.keyAbility;
    return k && Array.isArray(k.value) && k.value.length > 1 ? [{key: 'key', options: [...k.value], selected: k.selected ?? null}] : [];
  }
  if (kind === 'ancestry' || kind === 'background') {
    return Object.entries(s.boosts ?? {}).filter(([, b]) => Array.isArray(b?.value) && b.value.length > 1)
      .map(([i, b]) => ({key: `boost${i}`, index: i, options: [...b.value], selected: b.selected ?? null}));
  }
  return [];
}
// Feste Steigerungen (genau eine Option) sperren diesen Wert für die freien Plätze desselben Items.
const lockedBoosts = source => Object.values(source?.system?.boosts ?? {}).filter(b => Array.isArray(b?.value) && b.value.length === 1).map(b => b.value[0]);
export function openPicks(kind, source, picks = {}) {
  return boostSlots(kind, source).filter(slot => !slot.options.includes(picks?.[slot.key]));
}
// Item-Quelle mit gesetzten Wahlen. Wirft bei unbekanntem Wert oder doppelter Steigerung.
export function applyPicks(kind, source, picks = {}) {
  const data = clone(source);
  const slots = boostSlots(kind, source), taken = new Set(lockedBoosts(source));
  for (const slot of slots) {
    const v = picks?.[slot.key];
    if (!slot.options.includes(v)) throw Error('Choice is not valid.');
    if (kind !== 'class') {
      if (taken.has(v)) throw Error('Choice is not valid.');
      taken.add(v);
      data.system.boosts[slot.index].selected = v;
    } else data.system.keyAbility.selected = v;
  }
  return data;
}

// ---- Dialogbeantwortung (rein) ----
// info: {sourceId, name, prompt, choices:[{value,label,img}], allowNoSelection, dropsOnly}
// Rückgabe der `ask`-Funktion: ein Wert aus `choices`, null (keine Auswahl) oder CANCEL.
export function promptInfo(app) {
  const choices = (app?.choices ?? []).map(c => ({value: c.value, label: String(c.label ?? ''), img: c.img ?? null}));
  return {sourceId: app?.item?.sourceId ?? app?.item?._stats?.compendiumSource ?? null, name: app?.item?.name ?? '', prompt: String(app?.prompt ?? ''), choices,
    allowNoSelection: !!app?.allowNoSelection, dropsOnly: !choices.length};
}
export async function answerPrompt(app, ask) {
  const info = promptInfo(app);
  if (info.dropsOnly) return {aborted: true, reason: 'desktop'};
  const v = await ask(info);
  if (v === CANCEL) return {aborted: true, reason: 'cancel'};
  if (v === null || v === undefined) return info.allowNoSelection ? {selection: null} : {aborted: true, reason: 'cancel'};
  const hit = chooseFrom(app.choices, v);
  return hit ? {selection: hit} : {aborted: true, reason: 'invalid'};
}

// Dialogwächter, der antwortet: jeder PF2e-Dialog wird unsichtbar gemacht, die Frage geht an `ask`, die Antwort setzt
// `app.selection` und schließt (PickAThingPrompt löst beim Schließen mit `selection` auf). Fragen laufen nacheinander.
export async function withChoiceDelegate(ask, fn) {
  const seen = new Set(), asked = [];
  let queue = Promise.resolve(), failure = null;
  const handler = app => {
    if (seen.has(app) || !String(app?.constructor?.name ?? '').endsWith('Prompt')) return;
    seen.add(app);
    try { if (app.element?.style) app.element.style.display = 'none'; } catch { /* egal */ }
    queue = queue.then(async () => {
      if (failure) { app.selection = null; }
      else {
        const r = await answerPrompt(app, ask).catch(e => ({aborted: true, reason: 'error', error: e}));
        if (r.aborted) { failure = r; app.selection = null; } else { app.selection = r.selection; asked.push(promptInfo(app).name); }
      }
      try { await app.close?.({animate: false}); } catch { /* egal */ }
    });
  };
  const H = globalThis.Hooks, ids = H ? [['renderPickAThingPrompt', H.on('renderPickAThingPrompt', handler)], ['renderApplicationV2', H.on('renderApplicationV2', handler)]] : [];
  try {
    const result = await fn();
    await queue;
    if (failure) throw Object.assign(Error(failure.reason === 'desktop' ? 'This choice cannot be made on the phone. Choose on the desktop sheet.' : 'Cancelled.'), {abc: failure.reason});
    return {result, asked};
  } catch (e) { await queue.catch(() => {}); throw e; }
  finally { for (const [name, id] of ids) H.off(name, id); }
}

// ---- Auswirkungen eines Wechsels (rein): was danach neu zu wählen ist ----
// items: Item-Quellen des Charakters. Rückgabe: {remove:[Namen die PF2e löscht], review:[Namen die bleiben und geprüft werden müssen], choose:[Schlüssel]}
export function changeImpact(kind, items = [], level = 1) {
  const list = Array.isArray(items) ? items : [];
  const feats = list.filter(i => i?.type === 'feat');
  const loc = i => String(i?.system?.location ?? '');
  const named = arr => arr.map(i => i.name);
  const out = {kind, remove: [], review: [], choose: [], leftover: []};
  if (kind === 'class') {
    out.remove = named(feats.filter(i => i.system?.category === 'classfeature' && !i.flags?.pf2e?.grantedBy));
    out.review = named(feats.filter(i => /^class-\d+$/.test(loc(i))));
    out.choose = ['keyAbility', 'classChoices', 'classSkills', 'classFeats'];
    if (list.some(i => i?.type === 'spellcastingEntry')) out.choose.push('spells');
    if (level > 1) out.choose.push('skillIncreases');
  } else if (kind === 'ancestry') {
    out.remove = named(feats.filter(i => i.system?.category === 'ancestryfeature'));
    out.review = named(feats.filter(i => /^ancestry-\d+$/.test(loc(i)) || loc(i).startsWith('ancestryparagon')));
    out.choose = ['ancestryBoosts', 'heritage', 'ancestryFeats', 'languages'];
  } else if (kind === 'heritage') {
    out.remove = [];
    out.choose = ['heritage'];
  } else if (kind === 'background') {
    out.remove = [];
    out.choose = ['backgroundBoosts', 'backgroundSkill'];
  }
  // Gegenstände, die ein wegfallendes Merkmal vergeben hat (z. B. Clan-Dolch): PF2e löst sie nur, sie bleiben liegen.
  const gone = new Set(feats.filter(i => out.remove.includes(i.name) && i._id).map(i => i._id));
  const PHYSICAL = new Set(['weapon', 'armor', 'shield', 'equipment', 'consumable', 'treasure', 'backpack', 'book', 'ammunition']);
  // Actions and effects a feature granted are deleted with it by PF2e (seen: Reactive Strike on Fighter to Rogue); only physical items stay.
  out.leftover = list.filter(i => PHYSICAL.has(i?.type) && gone.has(i?.flags?.pf2e?.grantedBy?.id)).map(i => i.name);
  return out;
}

// ---- Stufe 1: Talente und zusätzliche Fertigkeiten (rein) ----
export const SLOT_KINDS = ['ancestry', 'class', 'skill', 'general'];
// Talentplätze der Stufe 1 aus der Klasse (`<art>FeatLevels`). Location wie bei PF2e: `ancestry-1`, `class-1`, `skill-1`, `general-1`.
export function levelOneSlots(classSource) {
  const out = [];
  for (const kind of SLOT_KINDS) {
    const levels = classSource?.system?.[`${kind}FeatLevels`]?.value;
    if (Array.isArray(levels)) levels.filter(n => n === 1).forEach((_, i) => out.push({key: `${kind}:${i}`, kind, location: `${kind}-1`}));
  }
  return out;
}
// Zusätzliche geübte Fertigkeiten: Klasse plus Intelligenzmodifikator (nicht unter 0).
export const skillBudget = (classSource, intMod = 0) => Math.max(0, (Number(classSource?.system?.trainedSkills?.additional) || 0) + Math.max(0, Number(intMod) || 0));
// Passt ein Index-Eintrag (Talent) zu einem Platz? Nur häufige Talente bis Stufe 1; Voraussetzungen werden hier nicht geprüft.
export function featFits(kind, row, {ancestrySlug = null, classSlug = null, owned = new Set()} = {}) {
  const s = row?.system ?? {};
  if ((s.level?.value ?? 99) > 1) return false;
  if ((s.traits?.rarity ?? 'common') !== 'common') return false;
  const traits = s.traits?.value ?? [], cat = s.category;
  if (owned.has(s.slug ?? row?.name)) return false;
  if (kind === 'ancestry') return cat === 'ancestry' && !!ancestrySlug && traits.includes(ancestrySlug);
  if (kind === 'class') return cat === 'class' && !!classSlug && traits.includes(classSlug);
  if (kind === 'skill') return cat === 'skill';
  if (kind === 'general') return cat === 'general' || cat === 'skill';
  return false;
}
export function levelOneFeatData(source, kind) {
  const data = clone(source);
  delete data._id;
  data.system = {...data.system, location: `${kind}-1`, level: {...data.system?.level, taken: 1}};
  return data;
}


// ---- Zauber der Stufe 1 (rein) ----
export const TRADITIONS = ['arcane', 'divine', 'occult', 'primal'];
// Animist, Stufe 1 (PF2e 8.7.2, Klassenmerkmal Animist & Apparition Spellcasting): vorbereitet 2 Zaubertricks und ein Zauber des 1. Grades. Die Tabelle in spell-tables mischt die Apparitionsplätze darunter.
const ANIMIST_L1_SLOTS = {0: 2, 1: 1};
const NO_L1_SPELLS = new Set(['technomancer']); // nicht im PF2e-System 8.7.2
// Zauberbuch, Vertrautenwissen oder Dirge einer Stufe-1-Klasse (PF2e 8.7.2, Klassenmerkmal "Spellcasting"): Zaubertricks, Zauber des 1. Grades, feste Zauber.
const BOOKS = {wizard: {cantrips: 10, rank1: 5}, witch: {cantrips: 10, rank1: 5}, magus: {cantrips: 8, rank1: 5}, necromancer: {cantrips: 8, rank1: 5, mustHave: 'harm'}};
// Zaubereintrag und Zahl der Zauberwahlen für eine neue Stufe-1-Figur. null: Klasse ohne (unterstützten) Zaubereintrag.
// tradition: aus der Klassentabelle; bei Unterklassen-Traditionen (Blutlinie, Patron ...) muss der Spieler wählen (needsTradition).
export function spellSetup({classSlug, subclass = null, tradition = null} = {}) {
  const def = classSpellcasting(classSlug);
  if (!def || NO_L1_SPELLS.has(classSlug)) return null;
  const fixed = TRADITIONS.includes(def.tradition) ? def.tradition : null;
  const chosen = fixed ?? (TRADITIONS.includes(tradition) ? tradition : null);
  const row = ANIMIST_L1_SLOTS && classSlug === 'animist' ? ANIMIST_L1_SLOTS : (def.slots?.[1] ?? {});
  const slots = {};
  for (const [rank, n] of Object.entries(row)) slots[Number(rank)] = n;
  const needs = def.type === 'spontaneous' ? spellNeeds({classSlug, level: 1, subclass}) : null;
  const book = BOOKS[classSlug] ?? null;
  const cantrips = book?.cantrips ?? needs?.groups.find(g => g.cantrip)?.need ?? 0, rank1 = book?.rank1 ?? needs?.groups.find(g => g.rank === 1)?.need ?? 0;
  const setup = {classSlug, kind: def.type === 'spontaneous' ? 'spontaneous' : 'prepared', needsTradition: !fixed, tradition: chosen, slots, cantrips, rank1};
  if (book?.mustHave) setup.mustHave = book.mustHave;
  return setup;
}
export function spellFits(row, {tradition, cantrip, owned = new Set(), also = null}) {
  const s = row?.system ?? {}, traits = s.traits?.value ?? [];
  if ((s.traits?.rarity ?? 'common') !== 'common' || (s.category ?? 'spell') !== 'spell') return false;
  if (!tradition || !((s.traits?.traditions ?? []).includes(tradition) || (also && !cantrip && (s.slug ?? row?.name?.toLowerCase()) === also))) return false;
  if (owned.has(s.slug ?? row?.name)) return false;
  return cantrip ? traits.includes('cantrip') : (s.level?.value === 1 && !traits.includes('cantrip'));
}
// Quelle des Zaubereintrags (Form wie sie PF2e 8.7.2 an vorhandenen Actors zeigt).
export function entryData(setup, {name, ability, id}) {
  const slots = {};
  for (const [rank, n] of Object.entries(setup.slots)) {
    if (setup.kind === 'spontaneous' && Number(rank) === 0) continue;
    slots[`slot${rank}`] = {value: n, max: n, prepared: setup.kind === 'prepared' ? Array.from({length: n}, () => ({id: null, expended: false})) : []};
  }
  return {_id: id, type: 'spellcastingEntry', name, system: {ability: {value: ability}, prepared: {value: setup.kind, flexible: false}, tradition: {value: setup.tradition}, proficiency: {value: 1}, slots, showSlotlessLevels: {value: false}, autoHeightenLevel: {value: null}}};
}
export function spellItemData(source, entryId, newId) {
  const data = clone(source);
  data._id = newId; delete data.ownership; delete data.folder; delete data.sort;
  data.system = {...data.system, location: {...(data.system?.location ?? {}), value: entryId}};
  return data;
}

// ---- Foundry-Teil ----
const randomId = () => (globalThis.foundry?.utils?.randomID?.(16)) ?? Array.from({length: 16}, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const busy = new Set();
export const markerOf = a => { const m = (a?._source ?? a)?.flags?.[ID]?.abc; return m && typeof m === 'object' ? m : null; };
const hpOf = a => ({max: Number(a.system?.attributes?.hp?.max ?? 0), value: Number(a.system?.attributes?.hp?.value ?? 0)});

// Ein Item anlegen. PF2e löscht vorher das vorhandene gleichen Typs (und bei Abstammung/Klasse die verlinkten Merkmale).
export async function addItem(actor, kind, uuid, picks, ask) {
  if (!KINDS.includes(kind) || typeof uuid !== 'string' || !uuid.startsWith('Compendium.')) throw Error('Choice is not valid.');
  const doc = await fromUuid(uuid);
  if (!doc || doc.type !== kind) throw Error('Choice is not valid.');
  const source = doc.toObject();
  delete source._id;
  source._stats = {...(source._stats ?? {}), compendiumSource: uuid};
  const data = applyPicks(kind, source, picks);
  const r = await withChoiceDelegate(ask, () => actor.createEmbeddedDocuments('Item', [data]));
  const made = actor.items.filter(i => i.type === kind);
  if (made.length !== 1 || (made[0].sourceId ?? made[0]._stats?.compendiumSource) !== uuid) throw Error('Operation failed.');
  return {item: made[0], asked: r.asked};
}

// Mehrere Schritte als ein Vorgang. steps: [{kind, uuid, picks}]. deps: {snapshot, restore, ask, now}.
// Neuer Actor ohne Items: Rücknahme löscht alle Items. Sonst Wiederherstellung aus der Sicherung (ohne TP behalten).
export async function writeBuild(actor, steps, {ask, snapshot, restore, extraUpdate = {}, now = Date.now()} = {}) {
  assertSetup();
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  const old = markerOf(actor);
  if (old && now - (old.at ?? 0) < MARKER_TIMEOUT_MS) throw Error('A change is already running or was interrupted.');
  if (!Array.isArray(steps) || !steps.length || steps.some(s => !KINDS.includes(s?.kind))) throw Error('Choice is not valid.');
  busy.add(actor.id);
  const fresh = actor.items.size === 0;
  const hp = hpOf(actor), damage = Math.max(0, hp.max - hp.value);
  let marker = null;
  try {
    const snap = fresh ? null : await snapshot(actor);
    marker = {id: randomId(), at: now, kinds: steps.map(s => s.kind), fresh, snapshotKey: snap?.key ?? null};
    await actor.update({[`flags.${ID}.abc`]: marker});
    try {
      for (const s of steps) await addItem(actor, s.kind, s.uuid, s.picks ?? {}, ask);
      // PF2e addiert beim Anlegen die Differenz der TP, zieht beim Löschen aber nichts ab: Schaden erhalten, Ergebnis begrenzen.
      const max = Number(actor.system?.attributes?.hp?.max ?? 0);
      const target = Math.max(0, Math.min(max, max - damage));
      await actor.update({...extraUpdate, 'system.attributes.hp.value': target, [`flags.${ID}.abc`]: null}, {allowHPOverage: true});
    } catch (e) {
      try {
        if (fresh) { const ids = actor.items.map(i => i.id); if (ids.length) await actor.deleteEmbeddedDocuments('Item', ids); }
        else if (snap) await restore(actor, snap);
        await actor.update({[`flags.${ID}.abc`]: null});
      } catch (e2) { console.warn(ID, 'build rollback failed', e2); throw Error('Written partially. Check the character.'); }
      throw e;
    }
    return {ok: true};
  } finally { busy.delete(actor.id); }
}

// Talente und Fertigkeiten der Stufe 1 schreiben. feats: [{kind, uuid}], skills: [Kürzel]. Ein Vorgang, Sicherung vorab,
// bei Fehler Wiederherstellung. Fertigkeiten: Rang 0 auf 1, nur Grundfertigkeiten.
// Zauber per UUID laden. Die Verweise der PF2e-Beschreibungen nennen Namen statt Ids (Compendium.pf2e.spells-srd.Item.Name): erst fromUuid, dann Index nach Name.
export async function loadSpellDoc(uuid) {
  let doc = await fromUuid(uuid);
  if (!doc) {
    const m = /^Compendium\.([^.]+\.[^.]+)\.Item\.(.+)$/.exec(uuid);
    const pack = m ? globalThis.game?.packs?.get(m[1]) : null;
    const hit = pack ? (pack.index.getName?.(m[2]) ?? pack.index.find(e => e.name === m[2])) : null;
    if (hit) doc = await pack.getDocument(hit._id);
  }
  return doc;
}
// Zusätzliche Zaubereinträge (Fokus, Apparitionen): [{kind, name, tradition, ability, slots, uuids, signature}]. Gleiche Prüfung wie beim Haupteintrag.
export function validMore(more, actor = null) {
  if (!Array.isArray(more)) return false;
  const hasFocus = !!actor?.items?.some(i => i.type === 'spellcastingEntry' && i.system?.prepared?.value === 'focus');
  let focus = 0;
  for (const m of more) {
    if (!['focus', 'spontaneous'].includes(m?.kind) || !Array.isArray(m.uuids) || !TRADITIONS.includes(m.tradition)) return false;
    if (m.uuids.some(u => typeof u !== 'string' || !u.startsWith('Compendium.'))) return false;
    if (m.kind === 'focus' && (hasFocus || ++focus > 1)) return false;
  }
  return true;
}

/** Lores the background grants (PF2e: system.trainedSkills.lore). Only names the write path accepts. */
export const backgroundLores = actor => [...new Set((actor?.background?.system?.trainedSkills?.lore ?? []).filter(n => typeof n === 'string' && /^[\w' -]{3,60}Lore$/.test(n.trim())).map(n => n.trim()))];

export async function writeLevelOne(actor, {feats = [], skills = [], spell = null, more = [], lores = [], ask, snapshot, restore, extraUpdate = {}, now = Date.now()} = {}) {
  assertSetup();
  if (!actor?.isOwner || actor.type !== 'character') throw Error('Character is not editable.');
  if (busy.has(actor.id)) throw Error('Operation failed.');
  const old = markerOf(actor);
  if (old && now - (old.at ?? 0) < MARKER_TIMEOUT_MS) throw Error('A change is already running or was interrupted.');
  if (feats.some(f => !SLOT_KINDS.includes(f?.kind) || typeof f?.uuid !== 'string' || !f.uuid.startsWith('Compendium.'))) throw Error('Choice is not valid.');
  if (!validMore(more, actor)) throw Error('Choice is not valid.');
  if (!Array.isArray(lores) || lores.some(n => typeof n !== 'string' || !/^[\w' -]{3,60}Lore$/.test(n))) throw Error('Choice is not valid.');
  if (skills.some(k => !BASIC_SKILL_KEYS.includes(k) || (actor.skills?.[k]?.rank ?? 0) !== 0) || new Set(skills).size !== skills.length) throw Error('Choice is not valid.');
  busy.add(actor.id);
  try {
    const snap = await snapshot(actor);
    await actor.update({[`flags.${ID}.abc`]: {id: randomId(), at: now, kinds: ['level-one'], fresh: false, snapshotKey: snap?.key ?? null}});
    try {
      if (spell) {
        if (spell.uuids.some(u => typeof u !== 'string' || !u.startsWith('Compendium.'))) throw Error('Choice is not valid.');
        if (actor.items.some(i => i.type === 'spellcastingEntry' && i.system?.prepared?.value === spell.setup.kind)) throw Error('Choice is not valid.');
        const entryId = randomId(), creates = [entryData(spell.setup, {name: spell.name, ability: spell.ability, id: entryId})];
        for (const u of spell.uuids) {
          const doc = await fromUuid(u);
          if (!doc || doc.type !== 'spell') throw Error('Choice is not valid.');
          const item = spellItemData(doc.toObject(), entryId, randomId());
          item._stats = {...(item._stats ?? {}), compendiumSource: u};
          creates.push(item);
        }
        await actor.createEmbeddedDocuments('Item', creates, {keepId: true});
        if (!actor.items.get(entryId)) throw Error('Operation failed.');
      }
      for (const m of more) {
        const entryId = randomId(), creates = [entryData({kind: m.kind, slots: m.slots ?? {}, tradition: m.tradition}, {name: m.name, ability: m.ability, id: entryId})];
        for (const u of m.uuids) {
          const doc = await loadSpellDoc(u);
          if (!doc || doc.type !== 'spell') throw Error('Choice is not valid.');
          const item = spellItemData(doc.toObject(), entryId, randomId());
          if (m.signature && !(item.system?.traits?.value ?? []).includes('cantrip')) item.system.location.signature = true;
          item._stats = {...(item._stats ?? {}), compendiumSource: doc.uuid ?? u};
          creates.push(item);
        }
        await actor.createEmbeddedDocuments('Item', creates, {keepId: true});
        if (!actor.items.get(entryId)) throw Error('Operation failed.');
      }
      for (const f of feats) {
        const doc = await fromUuid(f.uuid);
        if (!doc || doc.type !== 'feat') throw Error('Choice is not valid.');
        const data = levelOneFeatData(doc.toObject(), f.kind);
        data._stats = {...(data._stats ?? {}), compendiumSource: f.uuid};
        const before = actor.items.size;
        await withChoiceDelegate(ask, () => actor.createEmbeddedDocuments('Item', [data]));
        if (actor.items.size <= before) throw Error('Operation failed.');
      }
      for (const n of lores) {
        if (actor.items.some(i => i.type === 'lore' && String(i.name).toLowerCase() === n.toLowerCase())) continue;
        await actor.createEmbeddedDocuments('Item', [loreItemData(n)]);
        if (!actor.items.some(i => i.type === 'lore' && i.name === n)) throw Error('Operation failed.');
      }
      if (more.some(m => m.kind === 'focus')) {
        // Der Fokuspool wächst mit den Fokuszaubern von selbst (max); aufgefüllt wird er nicht.
        const max = Number(actor.system?.resources?.focus?.max ?? 0);
        if (max > 0) extraUpdate = {...extraUpdate, 'system.resources.focus.value': max};
      }
      const update = {...extraUpdate, [`flags.${ID}.abc`]: null};
      for (const k of skills) update[`system.skills.${k}.rank`] = 1;
      await actor.update(update);
    } catch (e) {
      try { await restore(actor, snap); await actor.update({[`flags.${ID}.abc`]: null}); }
      catch (e2) { console.warn(ID, 'level one rollback failed', e2); throw Error('Written partially. Check the character.'); }
      throw e;
    }
    return {ok: true};
  } finally { busy.delete(actor.id); }
}
export const BASIC_SKILL_KEYS = ['acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy', 'intimidation', 'medicine', 'nature', 'occultism', 'performance', 'religion', 'society', 'stealth', 'survival', 'thievery'];
