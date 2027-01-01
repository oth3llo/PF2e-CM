// Einrichtungsassistent (GM): Sicherungskopien der Spielercharaktere, Überblick über die Schreibschalter, Abschluss.
// Logik und Tor: setup-backup.mjs, setup-gate.mjs. Das Fenster ist erneut aufrufbar, um Kopien zu ergänzen.
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {findSources, copiesBySource, planCopies, canFinish, runCopies, FOLDER_NAME, DONE_KEY, setupComplete} from './setup-backup.mjs';

const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const SWITCHES = [['writeLevelUp', 'Writing · Level up'], ['writeBuild', 'Writing · Planned skill ranks and boosts'], ['writeXp', 'Writing · XP entry'],
  ['writeCharacterBuild', 'Writing · Class and ancestry change'], ['playerCreateCharacters', 'Writing · New characters'], ['writeCompanion', 'Writing · Eidolon and familiar']];
const STEPS = ['Backup copies', 'Writing switches', 'Finish setup'];

export const currentPlan = (game = globalThis.game) => planCopies(findSources(game.actors?.contents ?? [], game.users?.contents ?? []), copiesBySource(game.actors?.contents ?? []));

async function ensureFolder(game = globalThis.game) {
  const found = game.folders?.find(f => f.type === 'Actor' && f.name === FOLDER_NAME && !f.folder);
  if (found) return found.id;
  const f = await Folder.create({name: FOLDER_NAME, type: 'Actor'});
  return f.id;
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
    go(n) { this.step = n; this.render(); }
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
