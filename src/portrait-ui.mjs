// GM-Fenster "Porträts übernehmen": zeigt wartende Porträts der Spieler und schreibt sie in Bogen und Token.
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {pendingPortraits,publishPortrait,reencodeDataUrl,uploadPortrait,discardPortrait} from './portrait.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export function createPortraitApp(Base = foundry.applications.api.ApplicationV2) {
  return class PortraitPublishApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-portraits', classes: ['pf2e-mp-portraits'], window: {title: 'Adopt portraits', resizable: true}, position: {width: 520, height: 'auto'}};
    message = '';
    busy = false;
    get title() { return t('Adopt portraits'); }
    async _renderHTML() { return this.build(); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
    async run(items) {
      if (this.busy) return;
      if (game.users.activeGM?.id !== game.user.id) { this.message = t('Only the active GM adopts portraits.'); this.render(); return; }
      this.busy = true; this.message = t('Adopting portraits…'); this.render();
      const results = [];
      for (const item of items) {
        try {
          const r = await publishPortrait(item, {upload: uploadPortrait, reencode: reencodeDataUrl});
          results.push(`${item.actor.name}: ${t('done')}${r.tokens ? ` · ${t('{count} tokens updated', {count: r.tokens})}` : ''}${r.keptTokens ? ` · ${t('{count} tokens with own artwork kept', {count: r.keptTokens})}` : ''}`);
        } catch (e) { console.error(ID, e); results.push(`${item.actor.name}: ${t(e?.message ?? 'Operation failed.')}`); }
      }
      this.busy = false; this.message = results.join('\n'); this.render();
    }
    build() {
      const root = el('div'); root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:10px;overflow:auto;max-height:70vh';
      if (!game.user?.isGM) { root.append(el('p', t('Only the GM can change this.'))); return root; }
      root.append(el('p', t('Players choose a portrait in the module. It stays in the module until you adopt it here: the picture is uploaded, written to the character sheet, the prototype token and the placed tokens that still show the old or the default picture.')));
      const pending = pendingPortraits().filter(p => !p.superseded);
      if (!pending.length) root.append(el('p', t('No portraits waiting.')));
      for (const item of pending) {
        const row = el('div'); row.style.cssText = 'display:flex;gap:10px;align-items:center';
        const img = el('img'); img.src = item.entry.data; img.alt = ''; img.style.cssText = 'width:72px;height:72px;object-fit:cover;border:1px solid #888';
        const info = el('div'); info.style.flex = '1';
        info.append(el('strong', item.actor.name), el('div', `${item.user.name} · ${new Date(item.entry.at).toLocaleString()}`));
        const discard = el('button', t('Discard')); discard.type = 'button'; discard.disabled = this.busy;
        discard.addEventListener('click', async () => { await discardPortrait(item.user, item.actor); this.render(); });
        if (item.conflict) {
          info.append(el('div', t('The sheet picture was changed after this one was chosen. Adopting replaces the new sheet picture.')));
          const force = el('button', t('Adopt anyway')); force.type = 'button'; force.disabled = this.busy;
          force.addEventListener('click', () => this.run([item]));
          row.append(img, info, force, discard);
        } else row.append(img, info, discard);
        root.append(row);
      }
      if (pending.some(p => !p.conflict)) {
        const go = el('button', t('Adopt all portraits')); go.type = 'button'; go.disabled = this.busy;
        go.addEventListener('click', () => this.run(pending.filter(p => !p.conflict)));
        root.append(go);
      }
      if (this.message) { const m = el('p', this.message); m.style.whiteSpace = 'pre-line'; root.append(m); }
      return root;
    }
  };
}
