// Talent einer früheren Stufe gegen ein anderes tauschen (0.17.6, Opus-Beratung 02.01.2027).
// Reihenfolge: neues Talent anlegen und prüfen, dann das alte löschen und prüfen, alles in einem riskanten guardedWrite
// (Sicherung vorher). Verweigert wird, sobald das Löschen mehr trifft als die vorher berechnete und bestätigte Menge.
import {ID, owned} from './adapter.mjs';
import {levelSlots, candidateMatches, currentLevel, variantState} from './planner.mjs';
import {guardedWrite} from './backup.mjs';
import {withLevelUpPrompts} from './levelup.mjs';
import {writeEnabled} from './build-write.mjs';
import {enforcePrerequisites} from './prerequisite-policy.mjs';
import {loadLeveler} from './leveler-loader.mjs';
import {advancement} from './advancement.mjs';

const LOCATION = /^(class|skill|general|ancestry|archetype)-(\d+)$/;
const busy = new Set();
const itemsOf = actor => Array.from(actor?.items ?? []);
const grantedBy = i => i?.flags?.pf2e?.grantedBy ?? null;
const locationOf = i => String(i?.system?.location ?? '');
const slugOf = i => i?.slug ?? i?.system?.slug ?? null;

/** Platz aus dem Ort des Talents ("class-2"), nur einfache Plätze. null, wenn nicht tauschbar. */
export function slotOf(actor, old) {
  const m = LOCATION.exec(locationOf(old));
  if (!m) return null;
  const level = Number(m[2]);
  if (old.system?.level?.taken !== level || !Number.isInteger(currentLevel(actor)) || level > currentLevel(actor)) return null;
  const kind = m[1];
  const slot = levelSlots(actor, level, variantState()).find(s => s.kind === kind && !s.variant);
  return slot ? {...slot, kind, level} : null;
}

/** Alles, was mit dem alten Talent mitgelöscht würde (Kinder über grantedBy, rekursiv), und ein Grund, wenn das nicht sicher ist. */
export function removalSet(actor, oldId) {
  const all = itemsOf(actor), old = all.find(i => i.id === oldId);
  if (!old) return {ids: [], names: [], problem: 'This feat cannot be swapped here.'};
  if (grantedBy(old)) return {ids: [oldId], names: [], problem: 'This feat was granted by another feature.'};
  const grants = old.flags?.pf2e?.itemGrants ?? {};
  if (Object.values(grants).some(g => g && g.onDelete && g.onDelete !== 'cascade')) return {ids: [oldId], names: [], problem: 'Swapping would also remove items that cannot be removed safely.'};
  const ids = [oldId], names = [];
  for (let n = 0; n < ids.length; n++) {
    for (const c of all) {
      if (ids.includes(c.id) || grantedBy(c)?.id !== ids[n]) continue;
      if (!['feat', 'action'].includes(c.type) || LOCATION.test(locationOf(c)) || (c.flags?.pf2e?.itemGrants && Object.values(c.flags.pf2e.itemGrants).some(g => g?.onDelete && g.onDelete !== 'cascade'))) {
        return {ids, names, problem: 'Swapping would also remove items that cannot be removed safely.'};
      }
      ids.push(c.id); names.push(c.name);
    }
  }
  return {ids, names, problem: null};
}

// Ersatz-User: liest alle Flags wie der echte, nur der Umlernentwurf zu `oldId` wird überlagert (nichts wird gespeichert).
function overlayUser(user, actor, oldId, draft) {
  const advKey = `advancement-${actor.id}`;
  const view = Object.create(user ?? null);
  view.getFlag = (scope, k) => {
    const v = user?.getFlag?.(scope, k);
    if (k !== advKey) return v;
    const {[oldId]: _own, ...others} = v?.retraining ?? {};
    return {...v, retraining: draft ? {...others, [oldId]: draft} : others};
  };
  return view;
}

const eligibilityOf = row => row?.report?.eligibility ?? 'unknown';
const list = (names, max = 5) => names.slice(0, max).join(', ') + (names.length > max ? ` (+${names.length - max})` : '');

/** Prüft den Tausch, schreibt nie. → {state:'blocked'|'review'|'ok', reasons, warnings, removes, names} (Texte als englische Schlüssel). */
export async function checkSwap(actor, oldId, doc, pack, {user = globalThis.game?.user, engine = null} = {}) {
  const reasons = [], warnings = [];
  const old = itemsOf(actor).find(i => i.id === oldId);
  const out = extra => ({state: reasons.length ? 'blocked' : warnings.length ? 'review' : 'ok', reasons, warnings, removes: [], names: [], ...extra});
  if (!old || old.type !== 'feat') { reasons.push({key: 'This feat cannot be swapped here.'}); return out(); }
  const removal = removalSet(actor, oldId);
  if (removal.problem) { reasons.push({key: removal.problem}); return out({removes: removal.ids}); }
  const slot = slotOf(actor, old);
  if (!slot) { reasons.push({key: 'This feat cannot be swapped here.'}); return out({removes: removal.ids}); }
  if (!doc || doc.type !== 'feat' || !candidateMatches(actor, slot, doc)) { reasons.push({key: 'The new feat does not fit this slot.'}); return out({removes: removal.ids}); }
  const sl = slugOf(doc), repeat = Number(doc.system?.maxTakable ?? 1) > 1;
  if (!repeat && sl && itemsOf(actor).some(i => !removal.ids.includes(i.id) && i.type === 'feat' && slugOf(i) === sl)) reasons.push({key: 'The character already has this feat.'});
  if (sl && slugOf(old) === sl) reasons.push({key: 'The character already has this feat.'});
  if (doc.system?.onlyLevel1 && slot.level !== 1) reasons.push({key: 'The new feat does not fit this slot.'});
  if (reasons.length) return out({removes: removal.ids, names: removal.names});
  if (removal.names.length) warnings.push({key: 'Also removed: {names}.', vars: {names: list(removal.names, 8)}});
  let eng = null;
  try { eng = engine ?? await loadLeveler(); } catch (e) { console.warn(ID, 'Rule engine unavailable', e); }
  if (!eng) { reasons.push({key: 'The prerequisite check failed. Nothing is written.'}); return out({removes: removal.ids, names: removal.names}); }
  const {inspectPlanPrerequisites: inspect, grantInfo} = eng;
  const og = grantInfo(old);
  if (og.skills || og.unknown) warnings.push({key: 'The old feat may have granted skill ranks, languages or spells. These stay on the sheet and have to be checked.'});
  // Abhängigkeiten: dieselbe Prüfung wie im Plan, einmal ohne und einmal mit dem Tausch (als Entwurf überlagert).
  try {
    const draft = {original: old.name, name: doc.name, slug: sl, id: doc._id ?? doc.id, pack, level: slot.level};
    const removedIds = new Set(removal.ids.filter(id => id !== oldId));
    const before = await inspect(actor, null, overlayUser(user, actor, oldId, null), {});
    const after = await inspect(actor, null, overlayUser(user, actor, oldId, draft), {removedIds});
    const was = new Map(before.map(r => [r.key, eligibilityOf(r)]));
    const broken = [], unclear = [];
    for (const row of after) {
      if (row.key === oldId) {
        if (row.unavailable) reasons.push({key: 'The prerequisite check failed. Nothing is written.'});
        else if (eligibilityOf(row) === 'blocked') (enforcePrerequisites() ? reasons : warnings).push({key: 'The prerequisites of the new feat are not met.'});
        else if (eligibilityOf(row) === 'unknown') warnings.push({key: 'The prerequisites of the new feat could not be fully checked.'});
        continue;
      }
      if (removal.ids.includes(row.key)) continue;
      const w = was.get(row.key), n = eligibilityOf(row);
      if (w !== 'blocked' && n === 'blocked') broken.push(row.name);
      else if (w === 'met' && n === 'unknown') unclear.push(row.name);
    }
    if (broken.length) (enforcePrerequisites() ? reasons : warnings).push({key: '{names} would no longer meet their prerequisites.', vars: {names: list(broken)}});
    if (unclear.length) warnings.push({key: 'Prerequisites of {names} can no longer be verified.', vars: {names: list(unclear)}});
  } catch (e) {
    console.warn(ID, 'Swap check failed', e);
    reasons.push({key: 'The prerequisite check failed. Nothing is written.'});
  }
  return out({removes: removal.ids, names: removal.names});
}

const hpOf = actor => ({max: Number(actor?.system?.attributes?.hp?.max ?? 0), value: Number(actor?.system?.attributes?.hp?.value ?? 0)});

/** Tausch auf dem Actor. `confirmed` ist das bestätigte checkSwap-Ergebnis. → {removed, created} */
export async function swapFeat(actor, oldId, doc, pack, {ask = null, confirmed = null, user = globalThis.game?.user, guard = guardedWrite, enabled = writeEnabled, check = checkSwap} = {}) {
  if (!enabled()) throw Error('Writing the build is switched off by the GM.');
  if (!owned(actor) || actor.type !== 'character') throw Error('Character is not editable.');
  const flags = actor.flags?.[ID] ?? {};
  if (flags.levelup || flags.abc) throw Error('Another build step is still running.');
  if (busy.has(actor.id)) throw Error('Another build step is still running.');
  busy.add(actor.id);
  try {
    const first = await check(actor, oldId, doc, pack, {user});
    if (first.state === 'blocked') throw Error(first.reasons[0]?.key ?? 'Choice is not valid.');
    if (!confirmed || first.warnings.length > confirmed.warnings.length || first.removes.join() !== confirmed.removes.join()) throw Error('The situation changed. Check the swap again.');
    const old = itemsOf(actor).find(i => i.id === oldId);
    return await guard(actor, {reason: 'swap-feat', risk: 'risky'}, async () => {
      const again = await check(actor, oldId, doc, pack, {user});
      if (again.state === 'blocked' || again.warnings.length > confirmed.warnings.length || again.removes.join() !== confirmed.removes.join()) throw Error('The situation changed. Check the swap again.');
      const location = locationOf(old), taken = old.system.level.taken;
      const beforeIds = new Set(itemsOf(actor).map(i => i.id));
      const beforeGrant = new Map(itemsOf(actor).map(i => [i.id, grantedBy(i)]));
      const hp0 = hpOf(actor);
      let bump = 0;
      const data = doc.toObject();
      delete data._id;
      data.system = {...data.system, location, level: {...data.system?.level, taken}};
      data._stats = {...(data._stats ?? {}), compendiumSource: doc.uuid ?? data._stats?.compendiumSource};
      const rollback = async () => {
        // Erst gewährte Verweise bestehender Items zurücksetzen, sonst löscht die Kaskade sie mit dem neuen Talent.
        const fix = itemsOf(actor).filter(i => beforeIds.has(i.id) && JSON.stringify(grantedBy(i) ?? null) !== JSON.stringify(beforeGrant.get(i.id) ?? null))
          .map(i => ({_id: i.id, 'flags.pf2e.grantedBy': beforeGrant.get(i.id) ?? null}));
        try { if (fix.length) await actor.updateEmbeddedDocuments('Item', fix); } catch { /* Sicherung bleibt der Rückweg */ }
        const fresh = itemsOf(actor).filter(i => !beforeIds.has(i.id)).map(i => i.id);
        try { if (fresh.length) await actor.deleteEmbeddedDocuments('Item', fresh); } catch { /* Sicherung bleibt der Rückweg */ }
        try { if (bump > 0) await actor.update({'system.attributes.hp.value': Math.max(0, hpOf(actor).value - bump)}); } catch { /* ebenso */ }
      };
      try {
        const {prompts} = (await withLevelUpPrompts(ask, () => actor.createEmbeddedDocuments('Item', [data]))) ?? {};
        if (prompts?.length) throw Error('Operation failed.');
        const created = itemsOf(actor).filter(i => !beforeIds.has(i.id));
        const root = created.find(i => i.type === 'feat' && locationOf(i) === location && !grantedBy(i));
        if (!root || created.filter(i => i.type === 'feat' && locationOf(i) === location).length !== 1) throw Error('Operation failed.');
        if (!itemsOf(actor).some(i => i.id === oldId)) throw Error('Operation failed.');
        bump = Math.max(0, hpOf(actor).max - hp0.max);
        const removal = removalSet(actor, oldId);
        if (removal.problem || removal.ids.join() !== confirmed.removes.join()) throw Error('The situation changed. Check the swap again.');
        await actor.deleteEmbeddedDocuments('Item', removal.ids);
        const now = itemsOf(actor);
        const gone = removal.ids.every(id => !now.some(i => i.id === id));
        const kept = [...beforeIds].filter(id => !removal.ids.includes(id)).every(id => now.some(i => i.id === id));
        const still = created.every(c => now.some(i => i.id === c.id));
        if (!gone || !kept || !still) {
          // Hat das Löschen schon etwas getroffen, ist automatische Reparatur zu riskant: Sicherung. Sonst Rollback.
          if (!kept || removal.ids.some(id => !now.some(i => i.id === id))) {
            const e = Error('Written partially. Check the character.');
            e.partial = true;
            throw e;
          }
          throw Error('Operation failed.');
        }
        // HP: relativ rechnen, Schaden während der Dialoge bleibt erhalten, keine Gratisheilung.
        const hp1 = hpOf(actor), want = Math.min(Math.max(0, hp1.value - bump + Math.max(0, hp1.max - hp0.max)), hp1.max);
        if (want !== hp1.value) { try { await actor.update({'system.attributes.hp.value': want}); } catch { /* nur Anzeige */ } }
        return {removed: removal.ids, created: created.map(i => i.id)};
      } catch (e) {
        if (!e?.partial && itemsOf(actor).some(i => i.id === oldId)) await rollback();
        throw e;
      }
    });
  } finally {
    busy.delete(actor.id);
  }
}

/** Entwurf zum getauschten Talent entfernen. Fehler nur melden, der Tausch gilt. */
export async function dropDraft(actor, oldId, user = globalThis.game?.user) {
  try {
    if (!advancement(actor, user).retraining?.[oldId]) return;
    await user.update({[`flags.${ID}.advancement-${actor.id}.retraining.-=${oldId}`]: null});
  } catch (e) { console.warn(ID, 'Retraining draft could not be removed', e); }
}
