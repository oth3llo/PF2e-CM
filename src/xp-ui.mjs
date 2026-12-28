// GM-Fenster "Stufe durch XP erreicht": zeigt Charaktere, deren XP für eine höhere Stufe reichen, als freigegeben ist,
// und hebt auf Knopfdruck die Zielstufe an (Welteinstellung `levelTarget`, nie ein Actor).
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {levelCharacters, readTarget, saveTarget} from './target-level.mjs';
import {pendingApprovals, approveTarget} from './xp.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export const currentApprovals = (game = globalThis.game) => pendingApprovals(levelCharacters(game), readTarget(game));

export async function approveLevels(ids, game = globalThis.game) {
  if (!game.user?.isGM) throw Error('Only the GM can change this.');
  const list = currentApprovals(game).filter(x => ids.includes(x.id));
  if (!list.length) return 0;
  await saveTarget(approveTarget(readTarget(game), levelCharacters(game), list), game);
  return list.length;
}

export function createXpApproveApp(Base = foundry.applications.api.ApplicationV2) {
  return class XpApproveApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-xp-approve', classes: ['pf2e-mp-xp-approve'], window: {title: 'Level reached through XP', resizable: true}, position: {width: 480, height: 'auto'}};
    message = '';
    get title() { return t('Level reached through XP'); }
    async _renderHTML() { return this.build(); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
    async approve(ids) {
      try { await approveLevels(ids); this.message = t('Updated'); } catch (e) { this.message = t(e?.message ?? 'Operation failed.'); console.error(ID, e); }
      this.render();
    }
    build() {
      const root = el('div'); root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:70vh';
      if (!game.user?.isGM) { root.append(el('p', t('Only the GM can change this.'))); return root; }
      const list = currentApprovals();
      if (!list.length) root.append(el('p', t('No character has more XP than its approved level.')));
      for (const x of list) {
        const row = el('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:space-between';
        row.append(el('span', t('{name}: level {level}, XP for level {derived}', {name: x.name, level: x.level, derived: x.derived})));
        const b = el('button', t('Approve')); b.type = 'button'; b.addEventListener('click', () => this.approve([x.id])); row.append(b); root.append(row);
      }
      if (list.length > 1) { const all = el('button', t('Approve all')); all.type = 'button'; all.addEventListener('click', () => this.approve(list.map(x => x.id))); root.append(all); }
      if (list.length) root.append(el('p', t('Approving raises the target level. Players apply the level themselves.')));
      if (this.message) root.append(el('p', this.message));
      return root;
    }
  };
}

// Beim Login des GM und wenn ein Spieler XP einträgt: Fenster nur zeigen, wenn es etwas freizugeben gibt.
let app = null;
export function showXpNotice(App, game = globalThis.game) {
  if (!game.user?.isGM || !currentApprovals(game).length) { if (app?.rendered) app.render(); return null; }
  app ??= new App(); app.render(true); return app;
}
