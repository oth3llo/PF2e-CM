// GM-Fenster "Zielstufen" (ADR-005 Paket 6, S1): eine Stufe für die Gruppe oder eine je Charakter.
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {currentLevel} from './planner.mjs';
import {TARGET_MODE,MAX_LEVEL,normalizeTarget,readTarget,saveTarget,levelCharacters} from './target-level.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export function createTargetApp(Base = foundry.applications.api.ApplicationV2) {
  return class TargetLevelApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-target', classes: ['pf2e-mp-target'], window: {title: 'Target levels', resizable: true}, position: {width: 480, height: 'auto'}};
    message = '';
    get title() { return t('Target levels'); }
    async _renderHTML() { return this.build(); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
    async save(next) {
      try { await saveTarget(next); this.message = t('Updated'); } catch (e) { this.message = t(e?.message ?? 'Operation failed.'); console.error(ID, e); }
      this.render();
    }
    build() {
      const root = el('div'); root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:70vh';
      if (!game.user?.isGM) { root.append(el('p', t('Only the GM can change this.'))); return root; }
      const target = readTarget();
      root.append(el('p', t('Characters may advance up to the target level. The module never lowers a level. Players apply the level themselves.')));
      const mode = el('select'); mode.setAttribute('aria-label', t('Mode'));
      for (const [v, label] of [[TARGET_MODE.GROUP, 'Group level'], [TARGET_MODE.CHARACTER, 'Level per character']]) { const o = el('option', t(label)); o.value = v; o.selected = target.mode === v; mode.append(o); }
      mode.addEventListener('change', () => this.save({...readTarget(), mode: mode.value}));
      root.append(mode);
      const levelSelect = (value, onChange, label) => {
        const s = el('select'); s.setAttribute('aria-label', label);
        const none = el('option', '–'); none.value = ''; none.selected = value == null; s.append(none);
        for (let n = 1; n <= MAX_LEVEL; n++) { const o = el('option', String(n)); o.value = String(n); o.selected = value === n; s.append(o); }
        s.addEventListener('change', () => onChange(s.value === '' ? null : Number(s.value)));
        return s;
      };
      if (target.mode === TARGET_MODE.GROUP) {
        const row = el('label', `${t('Group level')} `); row.append(levelSelect(target.groupLevel, v => this.save({...readTarget(), groupLevel: v}), t('Group level'))); root.append(row);
      } else {
        for (const a of levelCharacters()) {
          const row = el('label', `${a.name} (${t('Level')} ${currentLevel(a) ?? '?'}) `);
          row.append(levelSelect(target.perActor[a.id] ?? null, v => { const cur = readTarget(); const perActor = {...cur.perActor}; if (v === null) delete perActor[a.id]; else perActor[a.id] = v; this.save({...cur, perActor}); }, a.name));
          root.append(row);
        }
      }
      if (this.message) root.append(el('p', this.message));
      return root;
    }
  };
}
