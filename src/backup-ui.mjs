// Fenster "Charakter-Sicherung" in den Moduleinstellungen (Spieler und GM). Die Sicherungen selbst
// laufen automatisch (backup.mjs); hier liegen nur Liste, Sichern, Zurückspielen und Herunterladen.
import {ID, isBackupCopy} from './adapter.mjs';
import {t} from './i18n.mjs';
import {askConfirm} from './confirm.mjs';
import {takeSnapshot,listSnapshots,unpack,diffSummary,restoreSnapshot,downloadName,canBackup} from './backup.mjs';

const CANCELLED = Symbol('cancelled');
const reasons = {manual: 'Manual backup', 'add-item': 'Before adding an item', quantity: 'Before changing a quantity', daily: 'Daily backup', 'before-restore': 'Before restoring', 'build-change': 'Before a change to class, ancestry or background', 'lore-rank': 'Before changing a Lore rank', 'lore-remove': 'Before removing a Lore skill', 'past-feat': 'Before adding a feat to a past level'};

function el(tag, text = '', cls = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
function btn(text, fn) {
  const b = el('button', text); b.type = 'button'; b.addEventListener('click', fn); return b;
}
// Charaktere und Begleiter: Eidolons und Tiergefährten sind eigene character-Actors, Vertraute eigene
// familiar-Actors. Der GM sieht alle Charaktere und Vertrauten; sonstige NPC/Fahrzeuge nur, wenn man sie als Spieler besitzt.
export function backupActors(game = globalThis.game) {
  const gm = game.user?.isGM;
  return (game.actors?.contents ?? []).filter(a => {
    if (isBackupCopy(a)) return false;
    if (a.type === 'character' || a.type === 'familiar') return a.isOwner || gm;
    return !gm && a.isOwner && ['npc', 'vehicle'].includes(a.type);
  });
}
const kindLabel = {familiar: 'Familiar', npc: 'Companion', vehicle: 'Vehicle'};

// Eine Ansicht für beide Hüllen: Karte im Moduldesign (Blatt am Handy, zentriert am Tablet) und
// Foundry-Fenster aus den Moduleinstellungen. `state` hält Auswahl, Meldung und Sperre, `redraw` baut neu.
export function buildBackup(state, redraw) {
  const root = el('div', '', 'mp-backup');
  const actors = backupActors();
  if (!actors.length) { root.append(el('p', t('No owned character. Ask your GM to assign ownership.'))); return root; }
  if (!actors.some(a => a.id === state.actorId)) state.actorId = (actors.find(a => a.id === game.user.character?.id) ?? actors[0]).id;
  const actor = actors.find(a => a.id === state.actorId);
  const run = async fn => {
    if (state.busy) return;
    state.busy = true; state.message = '';
    try { const r = await fn(); state.message = r === CANCELLED ? '' : t('Updated'); } catch (e) { state.message = t(e?.message ?? 'Operation failed.'); console.error(ID, e); }
    state.busy = false; redraw();
  };
  const pick = el('select', '', 'mp-backup-pick'); pick.disabled = !!state.busy; pick.setAttribute('aria-label', t('Character'));
  for (const a of actors) { const o = el('option', kindLabel[a.type] ? `${a.name} (${t(kindLabel[a.type])})` : a.name); o.value = a.id; o.selected = a.id === state.actorId; pick.append(o); }
  pick.addEventListener('change', () => { state.actorId = pick.value; state.message = ''; redraw(); });
  root.append(pick, el('p', t('The module saves this character automatically before it changes items. The newest copies are kept.'), 'mp-backup-hint'));
  if (!canBackup(actor)) { root.append(el('p', t('Backup unavailable.'))); return root; }
  const now = btn(t('Back up now'), () => run(() => takeSnapshot(actor, {reason: 'manual', kind: 'manual'})));
  now.classList.add('mp-primary'); root.append(now);
  if (state.message) { const m = el('p', state.message, 'mp-backup-message'); m.setAttribute('role', 'status'); root.append(m); }
  const list = listSnapshots(actor.id);
  if (!list.length) root.append(el('p', t('No backup yet.')));
  for (const e of list) {
    const row = el('div', '', 'mp-backup-row');
    row.append(el('strong', new Date(e.meta.at).toLocaleString(game.i18n.lang || undefined)));
    row.append(el('small', `${t(reasons[e.meta.reason] ?? 'Backup')} · ${t('Level')} ${e.meta.level ?? '?'} · ${e.userName}`));
    const acts = el('div', '', 'mp-backup-actions');
    acts.append(btn(t('Restore'), () => run(async () => {
      const snap = await unpack(e.user.getFlag(ID, e.key).data); const d = diffSummary(actor.toObject(), snap);
      const lines = [`${t('Items coming back')}: ${d.back.join(', ') || '–'}`, `${t('Items disappearing')}: ${d.gone.join(', ') || '–'}`,
        `${t('Changed quantities')}: ${d.quantity.map(q => `${q.name} ${q.from}→${q.to}`).join(', ') || '–'}`, d.levelChanged ? `${t('Level')}: ${d.level[0]} → ${d.level[1]}` : ''].filter(Boolean);
      if (!await askConfirm({title: t('Restore'), message: t('Restore this backup?'), lines, confirmLabel: t('Restore'), danger: true})) return CANCELLED;
      await restoreSnapshot(actor, e);
    })), btn(t('Download'), async () => {
      try {
        const snap = await unpack(e.user.getFlag(ID, e.key).data);
        const url = URL.createObjectURL(new Blob([JSON.stringify(snap)], {type: 'application/json'}));
        const a = document.createElement('a'); a.href = url; a.download = downloadName(e); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) { state.message = t(err?.message ?? 'Operation failed.'); redraw(); }
    }));
    row.append(acts); root.append(row);
  }
  return root;
}

// Im Modul: Blatt im Moduldesign, liegt im Top-Layer über der Hülle und braucht keine Foundry-Fensterverwaltung.
export function openBackupSheet(host = document.getElementById('pf2e-mobile-player') ?? document.body, actorId = null) {
  const old = host.querySelector('dialog.mp-backup-sheet'); if (old) old.close();
  const d = el('dialog', '', 'mp-picker mp-backup-sheet'); d.setAttribute('aria-label', t('Character backup'));
  const heading = el('div', '', 'mp-picker-heading');
  const h = el('h2', t('Character backup')); h.tabIndex = -1;
  const x = btn('×', () => d.close()); x.className = 'mp-dialog-close'; x.setAttribute('aria-label', t('Close')); x.title = t('Close');
  heading.append(h, x);
  const body = el('div', '', 'mp-backup-body');
  const state = {actorId, message: '', busy: false};
  const redraw = () => body.replaceChildren(buildBackup(state, redraw));
  redraw();
  d.append(heading, body);
  d.addEventListener('close', () => d.remove(), {once: true});
  host.append(d); d.showModal(); h.focus({preventScroll: true});
  return d;
}

// Foundry-Fenster (Moduleinstellungen, außerhalb der Hülle).
let appClass = null;
let instance = null;
export function openBackupWindow() {
  instance ??= new (appClass ??= createBackupApp())();
  return instance.render({force: true});
}
export function createBackupApp(Base = foundry.applications.api.ApplicationV2) {
  return class BackupSettingsApp extends Base {
    static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-backup', classes: ['pf2e-mp-backup'], window: {title: 'Character backup', resizable: true}, position: {width: 520, height: 'auto'}};
    state = {actorId: null, message: '', busy: false};
    get title() { return t('Character backup'); }
    async _renderHTML() { return buildBackup(this.state, () => this.render()); }
    _replaceHTML(result, content) { content.replaceChildren(result); }
  };
}
