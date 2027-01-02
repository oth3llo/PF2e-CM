// Einrichtungsassistent (GM): Sicherungskopien der Spielercharaktere, Überblick über die Schreibschalter, Abschluss.
// Logik und Tor: setup-backup.mjs, setup-gate.mjs. Das Fenster ist erneut aufrufbar, um Kopien zu ergänzen.
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {FILTER_KEY,readFilter,collectSources,buildFilter,sourceKey} from './source-filter.mjs';
import {readablePacks} from './compendium.mjs';
import {findSources, copiesBySource, planCopies, canFinish, runCopies, FOLDER_NAME, DONE_KEY, setupComplete} from './setup-backup.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const SWITCHES = [['writeLevelUp', 'Writing · Level up'], ['writeBuild', 'Writing · Planned skill ranks and boosts'], ['writeXp', 'Writing · XP entry'],
  ['writeCharacterBuild', 'Writing · Class and ancestry change'], ['playerCreateCharacters', 'Writing · New characters'], ['writeCompanion', 'Writing · Eidolon and familiar']];
const STEPS = ['Backup copies', 'Sourcebooks', 'Writing switches', 'Finish setup'];

export const currentPlan = (game = globalThis.game) => planCopies(findSources(game.actors?.contents ?? [], game.users?.contents ?? []), copiesBySource(game.actors?.contents ?? []));

async function ensureFolder(game = globalThis.game) {
  const found = game.folders?.find(f => f.type === 'Actor' && f.name === FOLDER_NAME && !f.folder);
  if (found) return found.id;
  const f = await Folder.create({name: FOLDER_NAME, type: 'Actor'});
  return f.id;
}

// Alle Quellenangaben der lesbaren Item-Kompendien (nur der Index, je Kompendium ein Aufruf).
export async function scanSources(game = globalThis.game) {
  const rows = [];
  for (const pack of readablePacks(game.packs)) {
    try { rows.push(...Array.from(await pack.getIndex({fields: ['system.publication.title', 'system.source.value']}))); } catch (e) { console.warn(ID, 'source scan failed', pack.collection, e); }
  }
  return collectSources(rows);
}

let running = false;
// Legt die fehlenden Kopien an. Nur der aktive GM; ein zweiter Aufruf während des Laufs wird abgewiesen.
export async function createCopies(game = globalThis.game) {
  if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return {error: 'gm'};
  if (running) return {error: 'running'};
  running = true;
  try {
    const plan = currentPlan(game);
    const folderId = await ensureFolder(game);
    const results = await runCopies(plan, {
      folderId, now: Date.now(), label: n => t('{name} (backup)', {name: n}),
      findCopy: id => copiesBySource(game.actors.contents).get(id) ?? null,
      createActor: data => Actor.create(data, {renderSheet: false}),
      lockOwnership: a => a.update({'ownership.default': 0}),
      deleteActor: a => a.delete(),
    });
    return {results};
  } finally { running = false; }
}

const resultLine = r => t(r.state === 'created' ? '{name}: copy created' : r.state === 'skipped' ? '{name}: copy exists already'
  : r.state === 'busy' ? '{name}: waiting, a level up or change is running' : '{name}: failed ({reason})', {name: r.name, reason: r.reason});

export function createSetupApp(Base = foundry.applications.api.ApplicationV2) {
  return class SetupAssistantApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-setup', classes: ['pf2e-mp-setup'], window: {title: 'Setup assistant', resizable: true}, position: {width: 560, height: 'auto'}};
    step = 0;
    busy = false;
    lines = [];
    scan = null;
    scanning = false;
    draft = null;
    srcMsg = '';
    srcQuery = '';
    get title() { return t('Setup assistant'); }
    async _renderHTML() { return this.build(); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
    async copy() {
      if (this.busy) return;
      this.busy = true; this.lines = [t('Working…')]; this.render();
      try {
        const r = await createCopies();
        this.lines = r.error ? [t('Only the active GM can create the copies.')] : r.results.map(resultLine);
      } catch (e) { console.error(ID, 'setup copy failed', e); this.lines = [t('{name}: failed ({reason})', {name: '', reason: String(e?.message ?? e)})]; }
      this.busy = false; this.render();
    }
    async finish() {
      if (this.busy || !canFinish(currentPlan())) return;
      await game.settings.set(ID, DONE_KEY, true);
      this.render();
    }
    async loadScan() {
      if (this.scan || this.scanning) return;
      this.scanning = true;
      try { this.scan = await scanSources(); } catch (e) { console.error(ID, 'source scan failed', e); this.scan = {sources: [], unknown: 0}; }
      const f = readFilter();
      this.draft = {checked: new Set(f.active ? f.allowed.map(sourceKey) : this.scan.sources.map(x => sourceKey(x.title))), unknown: f.unknown};
      this.scanning = false; this.render();
    }
    async saveSources() {
      if (!game.user?.isGM || !this.scan || !this.draft) return;
      const titles = this.scan.sources.map(x => x.title);
      const value = buildFilter(titles, titles.filter(x => this.draft.checked.has(sourceKey(x))), this.draft.unknown);
      await game.settings.set(ID, FILTER_KEY, value);
      this.srcMsg = t('Selection saved. Players see the change the next time they open a list.'); this.render();
    }
    go(n) { this.step = n; this.srcMsg = ''; this.render(); }
    build() {
      const root = el('div'); root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:10px;overflow:auto;max-height:70vh';
      if (!game.user?.isGM) { root.append(el('p', t('Only the GM can change this.'))); return root; }
      const plan = currentPlan(), done = setupComplete();
      root.append(el('p', t('Until the setup is finished, the module changes nothing on character sheets, creates no characters and sets no Foundry permissions. Hit points, resources, conditions and rolls keep working.')));
      const head = el('h3', `${t('Step {step} of {total}', {step: this.step + 1, total: STEPS.length})}: ${t(STEPS[this.step])}`); root.append(head);
      if (this.step === 0) {
        root.append(el('p', t('Copies go into the actor folder "{folder}" in the Actors tab. They belong to the GM only, so players and the module do not see them as characters. Existing copies are never overwritten. This does not replace your world backup.', {folder: FOLDER_NAME})));
        if (!plan.length) root.append(el('p', t('No characters are assigned to players yet.')));
        const ul = el('ul');
        for (const p of plan) ul.append(el('li', `${p.name}${p.owners.length ? ` (${p.owners.join(', ')})` : ''}: ${t(p.status === 'done' ? 'Saved' : p.status === 'busy' ? 'Waiting: a level up or change is running' : 'Not saved')}`));
        root.append(ul);
        const go = el('button', t('Create backup copies')); go.type = 'button'; go.disabled = this.busy || !plan.some(p => p.status === 'todo');
        go.addEventListener('click', () => this.copy()); root.append(go);
        if (this.lines.length) { const m = el('p', this.lines.join('\n')); m.style.whiteSpace = 'pre-line'; root.append(m); }
      } else if (this.step === 1) {
        root.append(el('p', t('Choose the rulebooks and sourcebooks whose content players may use. Everything else is hidden from players in the module: all selection lists, the compendium, search, character creation, level up, group and companions. You always see everything. What a character already has stays visible.')));
        if (!this.scan) { root.append(el('p', t('Loading sources…'))); this.loadScan(); }
        else {
          const f = readFilter();
          root.append(el('p', f.active ? t('Currently {count} of {total} sources are allowed for players.', {count: this.scan.sources.filter(x => f.allowed.map(sourceKey).includes(sourceKey(x.title))).length, total: this.scan.sources.length}) : t('Currently players see all content.')));
          if (!this.scan.sources.length) root.append(el('p', t('No sources found.')));
          const bar = el('div'); bar.style.cssText = 'display:flex;gap:8px';
          const all = el('button', t('Select all')); all.type = 'button'; all.addEventListener('click', () => { this.draft.checked = new Set(this.scan.sources.map(x => sourceKey(x.title))); this.draft.unknown = true; this.render(); });
          const none = el('button', t('Select none')); none.type = 'button'; none.addEventListener('click', () => { this.draft.checked = new Set(); this.draft.unknown = false; this.render(); });
          bar.append(all, none); root.append(bar);
          const list = el('div'); list.style.cssText = 'display:flex;flex-direction:column;gap:4px;max-height:38vh;overflow:auto';
          const row = (label, on, onChange) => {
            const l = el('label'); l.style.cssText = 'display:flex;gap:8px;align-items:center';
            const c = document.createElement('input'); c.type = 'checkbox'; c.checked = on; c.addEventListener('change', () => onChange(c.checked));
            l.append(c, el('span', label)); return l;
          };
          const find = document.createElement('input'); find.type = 'search'; find.value = this.srcQuery; find.placeholder = t('Search sources');
          find.addEventListener('input', () => { this.srcQuery = find.value; const q = sourceKey(find.value); for (const lab of list.children) lab.hidden = !!q && !sourceKey(lab.textContent).includes(q); });
          root.append(find);
          for (const s of this.scan.sources) list.append(row(`${s.title} (${s.count})`, this.draft.checked.has(sourceKey(s.title)), on => { on ? this.draft.checked.add(sourceKey(s.title)) : this.draft.checked.delete(sourceKey(s.title)); }));
          root.append(list); find.dispatchEvent(new Event('input'));
          if (this.scan.unknown) root.append(row(t('Allow entries without a source ({count})', {count: this.scan.unknown}), this.draft.unknown, on => { this.draft.unknown = on; }));
          const save = el('button', t('Save selection')); save.type = 'button'; save.addEventListener('click', () => this.saveSources()); root.append(save);
          if (this.srcMsg) root.append(el('p', this.srcMsg));
        }
      } else if (this.step === 2) {
        root.append(el('p', t('These switches decide what players may write after the setup. You change them in the module settings.')));
        const ul = el('ul');
        for (const [key, label] of SWITCHES) { let on = false; try { on = game.settings.get(ID, key) === true; } catch { /* nicht registriert */ } ul.append(el('li', `${t(label)}: ${t(on ? 'On' : 'Off')}`)); }
        root.append(ul);
      } else {
        if (done) root.append(el('p', t('The setup is finished.')));
        else {
          root.append(el('p', t('Finishing is possible as soon as every assigned character has a copy.')));
          const fin = el('button', t('Finish setup')); fin.type = 'button'; fin.disabled = this.busy || !canFinish(plan);
          fin.addEventListener('click', () => this.finish()); root.append(fin);
        }
        root.append(el('p', t('After finishing, players have to reload the page once so that their devices know the setup is finished.')));
      }
      const nav = el('div'); nav.style.cssText = 'display:flex;gap:8px;justify-content:space-between';
      const back = el('button', t('Back')); back.type = 'button'; back.disabled = this.step === 0; back.addEventListener('click', () => this.go(this.step - 1));
      const next = el('button', t('Next')); next.type = 'button'; next.disabled = this.step === STEPS.length - 1; next.addEventListener('click', () => this.go(this.step + 1));
      nav.append(back, next); root.append(nav);
      return root;
    }
  };
}

// Beim Login des GM: solange die Einrichtung offen ist, erscheint der Assistent von selbst.
export async function showSetupOnLogin(App, game = globalThis.game) {
  if (!game.user?.isGM || setupComplete(game)) return null;
  const app = new App(); app.render(true); return app;
}
