// Foundry-Anbindung: Eidolon auf die Stufe des Beschwörers heben (Logik und Prüfungen: eidolon-levelup.mjs).
// Einstellung writeCompanion (Welt, Standard aus). Vor dem Schreiben immer eine Sicherung (guardedWrite, risky).
import {ID} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {guardedWrite} from './backup.mjs';
import {withLevelUpPrompts} from './levelup.mjs';
import {featureKind, targetLevel, choiceSteps, checkPicks, stepKey, sourceWithPick} from './eidolon-levelup.mjs';

export const raiseEnabled = () => { try { return setupComplete() && globalThis.game?.settings?.get?.(ID, 'writeCompanion') === true; } catch { return false; } };
const sourceIdOf = i => i.sourceId ?? i._stats?.compendiumSource ?? null;
const levelOf = a => a?.system?.details?.level?.value ?? a?.level;
const wait = ms => new Promise(r => setTimeout(r, ms));
// Eidolon und Tiergefährte: beide haben eine Klasse; beim Tiergefährten gibt es keine Merkmale mit Wahl, es wird nur die Stufe gehoben.
const eidolonClass = c => c?.items?.find?.(i => i.type === 'class' && ['eidolon', 'animal-companion'].includes(i.system?.slug)) ?? null;

async function loadSource(uuid) {
  const d = await globalThis.fromUuid(uuid); if (!d) throw Error(`Source not found: ${uuid}`);
  const o = d.toObject(); delete o._id; o._stats ??= {}; o._stats.compendiumSource = uuid; o._stats.duplicateSource = null; return o;
}

/** Plan für den Eidolon c bis zur Stufe des Beschwörers: {from, to, steps:[{level, uuid, name, kind, src}]} oder null. */
export async function raisePlan(c, master) {
  const cls = eidolonClass(c); if (!cls) return null;
  const from = levelOf(c), to = targetLevel(levelOf(master), from); if (to === null) return null;
  const items = Object.values(cls.system?.items ?? {});
  const sources = new Map(), kinds = new Map();
  for (const i of items) {
    if (!(i.level > from && i.level <= to) || typeof i.uuid !== 'string') continue;
    const src = await loadSource(i.uuid); sources.set(i.uuid, src); kinds.set(i.uuid, featureKind(src));
  }
  const steps = choiceSteps(items, from, to, u => kinds.get(u) ?? null).map(s => ({...s, src: sources.get(s.uuid)}));
  return {from, to, steps};
}

/** Hebt den Eidolon stufenweise an. picks: {[stepKey]: Attribute}. Wirft mit einer Meldung, die der Aufrufer übersetzt. */
export async function raiseEidolon(c, master, picks, {now = Date.now()} = {}) {
  if (!raiseEnabled()) throw Error('Writing is switched off.');
  if (!c.isOwner) throw Error('Character is not editable.');
  const plan = await raisePlan(c, master); if (!plan) throw Error('Eidolon level could not be raised.');
  const chk = checkPicks(plan.steps, picks); if (!chk.ok) throw Error('Eidolon level could not be raised.');
  await guardedWrite(c, {reason: 'eidolon-level', risk: 'risky', now}, async () => {
    for (let level = plan.from + 1; level <= plan.to; level++) {
      const creates = plan.steps.filter(s => s.level === level && !c.items.some(i => sourceIdOf(i) === s.uuid))
        .map(s => { const d = sourceWithPick(s.src, s.kind, picks[stepKey(s)]); d._id = globalThis.foundry.utils.randomID(); return d; });
      if (creates.length) {
        const {prompts} = await withLevelUpPrompts(undefined,()=> c.createEmbeddedDocuments('Item', creates, {keepId: true}));
        if (prompts.length) throw Error('The level change opened a dialog. Nothing further was changed.');
      }
      const {prompts} = await withLevelUpPrompts(undefined,()=> c.update({'system.details.level.value': level}));
      if (prompts.length) throw Error('The level change opened a dialog. Nothing further was changed.');
      await wait(400);
    }
  });
  const missing = plan.steps.filter(s => !c.items.some(i => sourceIdOf(i) === s.uuid));
  if (missing.length || levelOf(c) !== plan.to) throw Error('Eidolon level could not be raised.');
  return {from: plan.from, to: plan.to};
}
