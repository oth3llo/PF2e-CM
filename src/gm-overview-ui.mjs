// GM-Fenster "Änderungen seit dem letzten Login" (ADR-005 Paket 4). Zeigt Unterschiede und Unstimmigkeiten,
// schreibt beim Schließen nur die Welteinstellung `gmSeen`, nie einen Actor.
import {ID} from './adapter.mjs';
import {t,rankName} from './i18n.mjs';
import {buildOverview} from './gm-overview.mjs';
import {levelCharacters,readTarget} from './target-level.mjs';
import {readPlan} from './planner.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KIND_LABEL = {level: 'Level', class: 'Class', ancestry: 'Ancestry', heritage: 'Heritage', background: 'Background', manual: 'Attribute mode', boost: 'Ability boosts', rank: 'Skill rank', lore: 'Lore', languages: 'Languages', feat: 'Feat', spellentry: 'Spellcasting', plan: 'Plan'};

export function changeLine(c) {
  const name = c.key.includes('.') ? c.key.slice(c.key.indexOf('.') + 1) : '';
  // Talente stehen intern als "Herkunft|Stufe": gezeigt wird die Stufe oder ein Haken, nie der Rohwert.
  const featVal = v => { const lvl = String(v).split('|')[1]; return lvl ? `${t('Level')} ${lvl}` : '✓'; };
  const val = v => (v === undefined || v === '' ? '–' : c.kind === 'rank' ? rankName(Number(v)) : c.kind === 'feat' ? featVal(v) : v);
  const head = t(KIND_LABEL[c.kind] ?? c.kind) + (name ? ` ${name}` : '');
  return `${head}: ${val(c.from)} → ${val(c.to)}`;
}
export function anomalyLine(a) {
  switch (a.code) {
    case 'marker-open': return t('A level up was interrupted and is still marked open.');
    case 'ledger-base-differs': return t('The sheet differs from what the module wrote last ({count} fields).', {count: a.count});
    default: return t('Operation failed.');
  }
}
export const noteLine = n => t('PF2e was updated from {from} to {to}.', {from: n.from, to: n.to});

export function currentOverview(game = globalThis.game) {
  let seen = {}; try { seen = game.settings.get(ID, 'gmSeen') ?? {}; } catch { /* nichts gespeichert */ }
  const planOf = actor => {
    const out = {};
    for (const [uid, level] of Object.entries(actor.ownership ?? {})) {
      const user = game.users?.get?.(uid);
      if (uid === 'default' || level < 3 || !user || user.isGM) continue;
      try { for (const e of readPlan(actor, user)) out[`${uid.slice(0, 4)}:${e.slot}`] = e.name; } catch { /* kein Plan lesbar */ }
    }
    return out;
  };
  return buildOverview({actors: levelCharacters(game), seen, sys: game.system?.version ?? null, planOf, target: readTarget(game)});
}
export async function saveSeen(next, game = globalThis.game) {
  if (!game.user?.isGM) throw Error('Only the GM can change this.');
  await game.settings.set(ID, 'gmSeen', next);
}

export function createGmOverviewApp(Base = foundry.applications.api.ApplicationV2) {
  return class GmOverviewApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-gm-overview', classes: ['pf2e-mp-gm-overview'], window: {title: 'Changes since the last login', resizable: true}, position: {width: 520, height: 'auto'}};
    overview = null;
    get title() { return t('Changes since the last login'); }
    async _renderHTML() { this.overview ??= currentOverview(); return this.build(this.overview); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
    async close(options) {
      // Der gezeigte Stand gilt beim Schließen als gesehen (ADR-005); ein Speicherfehler hält das Fenster nicht auf.
      if (this.overview && game.user?.isGM) { try { await saveSeen(this.overview.next); } catch (e) { console.warn(ID, 'gmSeen save failed', e); } }
      return super.close(options);
    }
    build(o) {
      const root = el('div'); root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:10px;overflow:auto;max-height:70vh';
      if (!game.user?.isGM) { root.append(el('p', t('Only the GM can change this.'))); return root; }
      if (!o.hasContent) root.append(el('p', t('No changes since the last login.')));
      for (const n of o.notes) root.append(el('p', noteLine(n)));
      for (const e of o.entries) {
        const box = el('section'); box.append(el('h3', e.name));
        if (e.anomalies.length) { const ul = el('ul'); for (const a of e.anomalies) ul.append(el('li', anomalyLine(a))); box.append(el('p', t('Needs a look')), ul); }
        if (e.changes.length) { const ul = el('ul'); for (const c of e.changes) ul.append(el('li', changeLine(c))); box.append(el('p', t('Changed')), ul); }
        root.append(box);
      }
      const done = el('button', t('Mark as seen')); done.type = 'button'; done.addEventListener('click', () => this.close());
      root.append(done);
      return root;
    }
  };
}

// Beim Login des GM: erste Läufe still speichern, Fenster nur zeigen, wenn es etwas zu zeigen gibt.
export async function showOverviewOnLogin(App, game = globalThis.game) {
  if (!game.user?.isGM) return null;
  const o = currentOverview(game);
  if (!o.hasContent) { await saveSeen(o.next, game); return null; }
  const app = new App(); app.overview = o; app.render(true); return app;
}
