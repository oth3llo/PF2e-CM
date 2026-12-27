// Übersicht beim GM-Login (ADR-005 Paket 4). Nur Lesen und Vergleichen, schreibt nie auf einen Actor.
// Zwei Stände: `base` (zuletzt vom Modul geschrieben, steht im Ledger am Actor) und `gmSeen` (zuletzt dem GM gezeigt,
// Welteinstellung). Dieser Kern rechnet aus dem Bogen eine flache Faktenliste, vergleicht sie mit `gmSeen` und
// sucht Unstimmigkeiten. Erster Lauf je Charakter: still anlegen, nur Unstimmigkeiten zeigen.
import {normalizeTarget,TARGET_MODE} from './target-level.mjs';

export const ID = 'pf2e-mobile-player';
export const SCHEMA = 1;
const sourceOf = a => a?._source ?? (typeof a?.toObject === 'function' ? a.toObject() : a) ?? {};
const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const str = v => (v === undefined || v === null ? '' : String(v));
const slugOf = i => str(i?.system?.slug || i?.name);

// Flache Faktenliste aus den Quelldaten: Schlüssel "art.name" → Text. `plan`: {slot: Name} der Planeinträge (optional).
export function sheetFacts(actor, {plan = null} = {}) {
  const src = sourceOf(actor), sys = src.system ?? {}, items = Array.isArray(src.items) ? src.items : [];
  const f = {};
  f.level = str(sys.details?.level?.value);
  for (const type of ['class', 'ancestry', 'heritage', 'background']) {
    const it = items.find(i => i?.type === type);
    if (it) f[type] = slugOf(it);
  }
  f.manual = Object.keys(sys.abilities ?? {}).length > 0 ? 'manual' : '';
  for (const [level, v] of Object.entries(sys.build?.attributes?.boosts ?? {})) {
    if (v === null || v === undefined) continue;
    f[`boost.${level}`] = (Array.isArray(v) ? [...v] : [str(v)]).sort().join(',');
  }
  for (const [k, v] of Object.entries(sys.skills ?? {})) { const r = v?.rank; if (Number.isInteger(r) && r > 0) f[`rank.${k}`] = String(r); }
  for (const it of items) if (it?.type === 'lore') f[`lore.${str(it.name)}`] = str(it.system?.proficient?.value ?? 0);
  const languages = sys.details?.languages?.value;
  if (Array.isArray(languages) && languages.length) f.languages = [...languages].sort().join(',');
  const used = new Map();
  for (const it of items) {
    if (it?.type !== 'feat') continue;
    const base = slugOf(it), n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    f[`feat.${n > 1 ? `${base}#${n}` : base}`] = `${str(it.system?.location)}|${str(it.system?.level?.taken)}`;
  }
  for (const it of items) {
    if (it?.type !== 'spellcastingEntry') continue;
    const slots = Object.entries(it.system?.slots ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([, s]) => s?.max ?? 0).join(',');
    f[`spellentry.${str(it.name)}`] = `${str(it.system?.tradition?.value)}/${str(it.system?.prepared?.value)}/${slots}`;
  }
  if (plan && typeof plan === 'object') for (const [slot, name] of Object.entries(plan)) f[`plan.${slot}`] = str(name);
  return f;
}

export const kindOf = key => key.split('.')[0];
// Unterschiede zweier Faktenlisten: [{kind, key, from, to}], `from`/`to` undefined = neu bzw. entfernt.
export function diffFacts(prev = {}, now = {}) {
  const out = [];
  for (const key of [...new Set([...Object.keys(prev), ...Object.keys(now)])].sort()) {
    const from = prev[key], to = now[key];
    if (from !== to && !(from === undefined && to === '') && !(from === '' && to === undefined)) out.push({kind: kindOf(key), key, from, to});
  }
  return out;
}

// Unstimmigkeiten eines Charakters: [{code, ...}]. Gründe: marker-open, ledger-base-differs, above-target.
export function sheetAnomalies(actor, {target = null} = {}) {
  const src = sourceOf(actor), out = [];
  if (src.flags?.[ID]?.levelup && typeof src.flags[ID].levelup === 'object') out.push({code: 'marker-open'});
  const ledger = src.flags?.[ID]?.ledger, last = Array.isArray(ledger) ? ledger[0] : null;
  if (last && Array.isArray(last.changes)) {
    const off = last.changes.filter(c => typeof c?.path === 'string' && c.after !== undefined && JSON.stringify(get(src, c.path)) !== JSON.stringify(c.after));
    if (off.length) out.push({code: 'ledger-base-differs', count: off.length, paths: off.map(c => c.path)});
  }
  const t = normalizeTarget(target), wanted = t.mode === TARGET_MODE.GROUP ? t.groupLevel : t.perActor[actor?.id] ?? null;
  const level = Number(src.system?.details?.level?.value);
  if (wanted && Number.isInteger(level) && level > wanted) out.push({code: 'above-target', level, target: wanted});
  return out;
}

// actors: Spielerfiguren. seen: gespeicherter Stand je Actor-Id {v, at, sys, facts}. Rückgabe: {entries, notes, next, hasContent}.
// `next` ist der neue gmSeen-Stand (nur aktuelle Charaktere), er wird erst beim Schließen der Übersicht gespeichert.
export function buildOverview({actors = [], seen = {}, now = Date.now(), sys = null, planOf = () => null, target = null} = {}) {
  const entries = [], next = {};
  let systemChanged = null;
  for (const actor of actors) {
    const facts = sheetFacts(actor, {plan: planOf(actor)});
    const prev = seen?.[actor.id], known = !!prev && prev.v === SCHEMA && prev.facts && typeof prev.facts === 'object';
    const changes = known ? diffFacts(prev.facts, facts) : [];
    const anomalies = sheetAnomalies(actor, {target});
    if (known && prev.sys && sys && prev.sys !== sys && !systemChanged) systemChanged = {from: prev.sys, to: sys};
    entries.push({id: actor.id, name: actor.name ?? actor.id, first: !known, changes, anomalies});
    next[actor.id] = {v: SCHEMA, at: now, sys: sys ?? prev?.sys ?? null, facts};
  }
  const notes = systemChanged ? [{code: 'system-changed', ...systemChanged}] : [];
  const visible = entries.filter(e => e.changes.length || e.anomalies.length);
  return {entries: visible, all: entries, notes, next, hasContent: visible.length > 0 || notes.length > 0};
}
