// Oberfläche für Wahlen in Klassenmerkmalen (ADR-005 Paket 6, S2): im Block "Stufenaufstieg bereit" erscheint zu
// jedem gesperrten Klassenmerkmal mit offener Wahl eine Auswahl. Die Optionen liefert PF2e selbst (`choiceOptions`),
// gespeichert wird im Benutzer-Flag (`saveClassChoice`), auf den Bogen schreibt dieser Teil nichts.
import {t} from './i18n.mjs';
import {choiceOptions} from './choice-options.mjs';
import {saveClassChoice} from './class-choices.mjs';

// deps: el(tag,cls,text), pickRow(options,onPick), act(fn) aus main.mjs.
export function mountClassChoice(host, actor, item, {el, pickRow, act, options = choiceOptions, save = saveClassChoice}) {
  const box = el('div', 'mp-class-choice');
  host.append(box);
  const selections = {};
  async function step() {
    box.replaceChildren(el('small', 'mp-muted', t('Loading…')));
    const r = await options(actor, item.uuid, selections);
    if (r.desktop && r.reason === 'empty' && Object.keys(selections).length) {
      // Eine frühere Antwort ("vorhandenen Gegenstand nutzen") führt ins Leere: nochmal von vorn wählen lassen.
      const again = el('button', 'mp-primary', t('Choose again'));
      again.type = 'button';
      again.addEventListener('click', () => { for (const k of Object.keys(selections)) delete selections[k]; step().catch(e => box.replaceChildren(el('small', 'mp-plan-review', t(e?.message ?? 'Operation failed.')))); });
      box.replaceChildren(el('small', 'mp-plan-review', t('No matching item in your inventory. Choose again and pick a new item instead.')), again);
      return;
    }
    if (r.desktop) { box.replaceChildren(el('small', 'mp-plan-review', t('This choice cannot be made on the phone. Choose on the desktop sheet.'))); return; }
    Object.assign(selections, r.skipped ?? {});
    if (!r.next) { await act(() => save(actor, item.uuid, item.name, selections)); return; }
    const row = el('div');
    if (r.next.prompt) row.append(el('small', 'mp-muted', r.next.prompt));
    row.append(pickRow(r.next.options.map(o => ({v: o.value, label: o.label, on: false})), o => {
      const picked = r.next.options.find(x => JSON.stringify(x.value) === JSON.stringify(o.v));
      selections[r.next.index] = {flag: r.next.flag, value: o.v, label: picked?.label ?? ''};
      step().catch(e => box.replaceChildren(el('small', 'mp-plan-review', t(e?.message ?? 'Operation failed.'))));
    }));
    box.replaceChildren(row);
  }
  const start = el('button', 'mp-primary', t('Choose'));
  start.type = 'button';
  start.addEventListener('click', () => { start.remove(); step().catch(e => box.replaceChildren(el('small', 'mp-plan-review', t(e?.message ?? 'Operation failed.')))); });
  box.append(start);
  return box;
}
