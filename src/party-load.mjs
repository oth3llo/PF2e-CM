// Gruppenlast (Jules, 2.1.2027): Die Tragkraft aller Mitglieder wird aufaddiert. Gezählt wird alles, was die Mitglieder
// tragen, plus das Gruppeninventar. Belastet und Maximum der Gruppe sind die Summen der Einzelgrenzen. Ist die Gruppe
// belastet, bekommen alle Mitglieder den Zustand "Belastet" (Ungeschickt 1, Geschwindigkeit −10 Fuß), wie ihn PF2e
// bei einzelnen Charakteren selbst anwendet. Ändert sich die Last oder eine Grenze eines Einzelnen, ändert sich die Gruppe mit.
import {ID} from './adapter.mjs';

/** Bulk in Leichteinheiten (1 Bulk = 10) als Text wie PF2e: "3", "3; 2L", "4L". */
export function lightText(light) {
  const n = Math.floor(Math.max(0, light) / 10), l = Math.max(0, light) % 10;
  return n && l ? `${n}; ${l}L` : n ? String(n) : l ? `${l}L` : '0';
}
const lightOf = b => { try { const v = b?.value; return typeof v?.toLightUnits === 'function' ? Number(v.toLightUnits()) : NaN; } catch { return NaN; } };

/** Mitglieder (Charaktere) der Gruppe mit ihren Werten. Fehlende Werte lassen das Mitglied weg (nichts raten). */
export function memberLoads(party) {
  const out = [];
  for (const m of party?.members ?? []) {
    if (m?.type !== 'character') continue;
    const b = m.inventory?.bulk, light = lightOf(b), after = Number(b?.encumberedAfter), max = Number(b?.max);
    if (!Number.isFinite(light) || !Number.isFinite(after) || !Number.isFinite(max)) continue;
    out.push({id: m.id, name: m.name, light, after, max, encumbered: !!b.isEncumbered});
  }
  return out;
}
/**
 * Gruppenlast (Jules, 2.1.2027): Jedes Mitglied kann bis zu seiner Belastungsschwelle noch etwas tragen. Die Gruppe hat die Summe
 * dieser Restkapazitäten (wer schon drüber ist, zählt 0). Gegenstände im Gruppeninventar ziehen davon ab. Steckt sich jemand
 * etwas ein, sinkt seine Restkapazität und die Gruppe hat entsprechend weniger. Unter 0: alle sind belastet.
 * Dasselbe gilt für das Maximum. Alles in Leichteinheiten (1 Bulk = 10).
 */
export function groupLoad(members, stashLight = 0) {
  if (!members?.length) return null;
  const stash = Number.isFinite(stashLight) ? stashLight : 0;
  const rows = members.map(m => ({...m, freeAfter: Math.max(0, m.after * 10 - m.light), freeMax: Math.max(0, m.max * 10 - m.light)}));
  const freeAfter = rows.reduce((s, m) => s + m.freeAfter, 0), freeMax = rows.reduce((s, m) => s + m.freeMax, 0);
  const poolAfter = freeAfter - stash, poolMax = freeMax - stash;
  return {stash, freeAfter, freeMax, poolAfter, poolMax, free: Math.max(0, poolAfter), freeText: lightText(Math.max(0, poolAfter)),
    encumbered: poolAfter < 0, overMax: poolMax < 0,
    percent: freeAfter > 0 ? Math.max(0, Math.min(100, Math.round(stash / freeAfter * 100))) : (stash > 0 ? 100 : 0), members: rows};
}
export const stashLightOf = party => lightOf(party?.inventory?.bulk);
export const loadOfParty = party => groupLoad(memberLoads(party), stashLightOf(party));

/**
 * Was die Gruppenlast an den Mitgliedern ändern muss. tagged: Ids der Mitglieder, die schon unseren Zustand tragen.
 * Wer von sich aus belastet ist, bekommt nichts (PF2e zeigt es selbst); unser Zustand dort wird entfernt, damit nichts doppelt wirkt.
 */
export function planGroupCondition({load, enabled, automation, tagged}) {
  const want = new Set();
  if (enabled && automation && load?.encumbered) for (const m of load.members) if (!m.encumbered) want.add(m.id);
  const have = new Set(tagged ?? []);
  return {add: [...want].filter(id => !have.has(id)), remove: [...have].filter(id => !want.has(id))};
}

// ------------------------------------------------------------------ Schreiben (nur aktiver GM)

export const FLAG = 'groupEncumbered';
const taggedItem = a => (a.items?.contents ?? []).find(i => i.type === 'condition' && i.getFlag?.(ID, FLAG) === true);

let running = null, again = false;
export async function syncGroupLoad() {
  const game = globalThis.game;
  if (!game?.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
  const {setupComplete} = await import('./setup-gate.mjs');
  if (!setupComplete()) return;
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      const enabled = (() => { try { return game.settings.get(ID, 'partyLoad') !== false; } catch { return true; } })();
      const automation = !!game.pf2e?.settings?.encumbrance;
      // Gewünscht: Mitglieder belasteter Gruppen, die nicht selbst belastet sind. Alles andere, was unsere Markierung trägt, wird entfernt
      // (auch bei Mitgliedern, die die Gruppe verlassen haben, und nach dem Löschen einer Gruppe).
      const want = new Set();
      for (const party of (game.actors?.contents ?? []).filter(a => a.type === 'party')) {
        const load = loadOfParty(party);
        for (const id of planGroupCondition({load, enabled, automation, tagged: []}).add) want.add(id);
      }
      for (const a of (game.actors?.contents ?? []).filter(x => x.type === 'character')) {
        const it = taggedItem(a);
        if (it && !want.has(a.id)) await it.delete();
        else if (!it && want.has(a.id)) {
          const doc = game.pf2e.ConditionManager.getCondition('encumbered'); if (!doc) continue;
          const data = doc.toObject(); delete data._id;
          data.flags = {...(data.flags ?? {}), [ID]: {[FLAG]: true}};
          await a.createEmbeddedDocuments('Item', [data]);
        }
      }
    } while (again);
  })().catch(e => console.warn(ID, 'group load sync failed', e)).finally(() => { running = null; });
  return running;
}

export function registerGroupLoadSync() {
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(() => syncGroupLoad(), 700); };
  // Jede Item-Änderung an Charakteren und Gruppen (Talente und Effekte ändern Kapazitäten), nur Zustände nicht (eigene Schreibvorgänge lösen so keine Schleife aus).
  for (const h of ['createItem', 'updateItem', 'deleteItem']) globalThis.Hooks.on(h, i => { if (i?.type !== 'condition' && ['character', 'party'].includes(i.parent?.type)) later(); });
  // Umschalten der PF2e-Belastungsautomatik.
  globalThis.Hooks.on('updateSetting', s => { if (/automation\.encumbrance$/.test(s?.key ?? '')) later(); });
  globalThis.Hooks.on('updateActor', a => { if (['character', 'party'].includes(a?.type)) later(); });
  later();
}
