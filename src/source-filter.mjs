// Materialauswahl (0.18.0): Der GM legt fest, aus welchen Regelwerken/Büchern (Quellenangabe der PF2e-Inhalte) Spieler Material nutzen dürfen.
// Gespeichert in der Welteinstellung `sourceFilter` ({active, allowed, unknown}). Standard und Bestandswelten: inaktiv = alles sichtbar.
// Der GM sieht immer alles. Was schon auf einem Charakter liegt, bleibt dort sichtbar (nur Auswahllisten und Kompendium werden gefiltert).
import {ID} from './adapter.mjs';

export const FILTER_KEY = 'sourceFilter';
export const DEFAULT_FILTER = {active: false, allowed: [], unknown: true};
const norm = v => String(v ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
export const sourceKey = v => norm(v).toLocaleLowerCase();

// Quellenangabe einer Indexzeile oder eines Dokuments: PF2e 8.x system.publication.title, ältere Daten system.source.value.
export function sourceTitle(item) {
  const s = item?.system ?? {};
  const t = s.publication?.title ?? item?.['system.publication.title'] ?? s.source?.value ?? item?.['system.source.value'];
  return norm(t);
}

export function cleanFilter(raw) {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_FILTER, allowed: []};
  const allowed = [...new Set((Array.isArray(raw.allowed) ? raw.allowed : []).map(norm).filter(Boolean))];
  return {active: raw.active === true, allowed, unknown: raw.unknown !== false};
}
export function readFilter(game = globalThis.game) {
  try { return cleanFilter(game?.settings?.get?.(ID, FILTER_KEY)); } catch { return cleanFilter(null); }
}

// Reine Entscheidung. GM und inaktiver Filter: immer sichtbar.
export function sourceAllowed(item, filter, isGM = false) {
  if (isGM || !filter?.active) return true;
  const title = sourceTitle(item);
  if (!title) return filter.unknown !== false;
  const keys = filter._keys ?? new Set((filter.allowed ?? []).map(sourceKey));
  return keys.has(sourceKey(title));
}
export function filterBySource(rows, filter, isGM = false) {
  if (isGM || !filter?.active) return rows;
  const keys = new Set((filter.allowed ?? []).map(sourceKey));
  const f = {...filter, _keys: keys};
  return rows.filter(r => sourceAllowed(r, f, false));
}
// Der Filter der laufenden Sitzung (liest Welteinstellung und Benutzer).
export function currentFilter(game = globalThis.game) { return {filter: readFilter(game), isGM: game?.user?.isGM === true}; }
export function visibleRows(rows, game = globalThis.game) { const {filter, isGM} = currentFilter(game); return filterBySource(rows, filter, isGM); }
export function docVisible(doc, game = globalThis.game) { const {filter, isGM} = currentFilter(game); return sourceAllowed(doc, filter, isGM); }

// Für den Assistenten: Quellen mit Anzahl, sortiert nach Titel; Einträge ohne Angabe getrennt gezählt.
export function collectSources(rows) {
  const map = new Map(); let unknown = 0;
  for (const r of rows) {
    const title = sourceTitle(r);
    if (!title) { unknown++; continue; }
    const k = sourceKey(title), e = map.get(k);
    if (e) e.count++; else map.set(k, {title, count: 1});
  }
  return {sources: [...map.values()].sort((a, b) => a.title.localeCompare(b.title)), unknown};
}
// Aus den Häkchen den zu speichernden Wert bauen. Alles angehakt und Unbekanntes erlaubt = kein Filter (neue Bücher bleiben sichtbar).
export function buildFilter(allTitles, checkedTitles, unknownAllowed) {
  const checked = new Set(checkedTitles.map(sourceKey));
  const all = allTitles.every(t => checked.has(sourceKey(t)));
  if (all && unknownAllowed) return {...DEFAULT_FILTER, allowed: []};
  return {active: true, allowed: allTitles.filter(t => checked.has(sourceKey(t))), unknown: !!unknownAllowed};
}
