// Fenster "Charakter-Sicherung" in den Moduleinstellungen (Spieler und GM). Die Sicherungen selbst
// laufen automatisch (backup.mjs); hier liegen nur Liste, Sichern, Zurückspielen und Herunterladen.
import {ID} from './adapter.mjs';
import {t} from './i18n.mjs';
import {askConfirm} from './confirm.mjs';
import {takeSnapshot,listSnapshots,unpack,diffSummary,restoreSnapshot,downloadName,canBackup} from './backup.mjs';

const reasons = {manual: 'Manual backup', 'add-item': 'Before adding an item', quantity: 'Before changing a quantity', daily: 'Daily backup', 'before-restore': 'Before restoring'};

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
    if (a.type === 'character' || a.type === 'familiar') return a.isOwner || gm;
    return !gm && a.isOwner && ['npc', 'vehicle'].includes(a.type);
  });
}
const kindLabel = {familiar: 'Familiar', npc: 'Companion', vehicle: 'Vehicle'};

let appClass = null;
let instance = null;
export function openBackupWindow() {
  instance ??= new (appClass ??= createBackupApp())();
  return instance.render({force: true});
}
export function createBackupApp(Base = foundry.applications.api.ApplicationV2) {
  return class BackupSettingsApp extends Base {
  static DEFAULT_OPTIONS = {id: 'pf2e-mobile-player-backup', classes: ['pf2e-mp-backup'], window: {title: 'Character backup', resizable: true}, position: {width: 520, height: 'auto'}};
  actorId = null;
  message = '';
  busy = false;
  get title() { return t('Character backup'); }
  async _renderHTML() { return this.build(); }
  _replaceHTML(result, content) { content.replaceChildren(result); }

  async run(fn) {
    if (this.busy) return;
    this.busy = true; this.message = '';
    try { await fn(); this.message = t('Updated'); } catch (e) { this.message = t(e?.message ?? 'Operation failed.'); console.error(ID, e); }
    this.busy = false; this.render();
  }

  build() {
    const root = el('div', '', 'mp-backup-window');
    root.style.cssText = 'padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:70vh';
    const actors = backupActors();
    if (!actors.length) { root.append(el('p', t('No owned character. Ask your GM to assign ownership.'))); return root; }
    if (!actors.some(a => a.id === this.actorId)) this.actorId = (actors.find(a => a.id === game.user.character?.id) ?? actors[0]).id;
    const actor = actors.find(a => a.id === this.actorId);
    const pick = el('select'); pick.setAttribute('aria-label', t('Character'));
    for (const a of actors) { const o = el('option', kindLabel[a.type] ? `${a.name} (${t(kindLabel[a.type])})` : a.name); o.value = a.id; o.selected = a.id === this.actorId; pick.append(o); }
    pick.addEventListener('change', () => { this.actorId = pick.value; this.message = ''; this.render(); });
    root.append(pick, el('p', t('The module saves this character automatically before it changes items. The newest copies are kept.')));
    if (!canBackup(actor)) { root.append(el('p', t('Backup unavailable.'))); return root; }
    root.append(btn(t('Back up now'), () => this.run(() => takeSnapshot(actor, {reason: 'manual', kind: 'manual'}))));
    if (this.message) root.append(el('p', this.message));
    const list = listSnapshots(actor.id);
    if (!list.length) root.append(el('p', t('No backup yet.')));
    for (const e of list) {
      const row = el('div'); row.style.cssText = 'border:1px solid currentColor;border-radius:4px;padding:6px;display:flex;flex-direction:column;gap:4px';
      row.append(el('strong', new Date(e.meta.at).toLocaleString(game.i18n.lang || undefined)));
      row.append(el('small', `${t(reasons[e.meta.reason] ?? 'Backup')} · ${t('Level')} ${e.meta.level ?? '?'} · ${e.userName}`));
      const acts = el('div'); acts.style.cssText = 'display:flex;gap:6px';
      acts.append(btn(t('Restore'), () => this.run(async () => {
        const snap = await unpack(e.user.getFlag(ID, e.key).data); const d = diffSummary(actor.toObject(), snap);
        const text = [t('Restore this backup?'), `${t('Items coming back')}: ${d.back.join(', ') || '–'}`, `${t('Items disappearing')}: ${d.gone.join(', ') || '–'}`,
          `${t('Changed quantities')}: ${d.quantity.map(q => `${q.name} ${q.from}→${q.to}`).join(', ') || '–'}`, d.levelChanged ? `${t('Level')}: ${d.level[0]} → ${d.level[1]}` : ''].filter(Boolean).join('\n');
        if (!await askConfirm({title: t('Restore'), message: t('Restore this backup?'), lines: text.split('\n').slice(1), confirmLabel: t('Restore'), danger: true})) return;
        await restoreSnapshot(actor, e);
      })), btn(t('Download'), async () => {
        try {
          const snap = await unpack(e.user.getFlag(ID, e.key).data);
          const url = URL.createObjectURL(new Blob([JSON.stringify(snap)], {type: 'application/json'}));
          const a = document.createElement('a'); a.href = url; a.download = downloadName(e); document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (err) { this.message = t(err?.message ?? 'Operation failed.'); this.render(); }
      }));
      row.append(acts); root.append(row);
    }
    return root;
  }
}
}
