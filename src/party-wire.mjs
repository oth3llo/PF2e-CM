// Verbindet die Besitzrechte der Gruppe mit der Einstellung 'partyStash'. Nur der aktive GM schreibt.
import {ID, isBackupCopy, partyStashEnabled} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {planPartyAccess, ownershipUpdate} from './party-stash.mjs';

export const partyStashOn = partyStashEnabled;

let running = null, again = false;
export async function syncPartyAccess() {
  const game = globalThis.game;
  if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id || !setupComplete()) return;
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      const parties = (game.actors?.contents ?? []).filter(a => a.type === 'party');
      const chars = (game.actors?.contents ?? []).filter(a => a.type === 'character' && !isBackupCopy(a));
      let grant = foundry.utils.deepClone(game.settings.get(ID, 'partyGrant') ?? {});
      for (const party of parties) {
        // Mit Mitgliedern: nur wer ein Mitglied besitzt. Ohne Mitglieder: wer irgendeinen Charakter besitzt.
        const members = (party.members ?? []).filter(m => m.type === 'character' && !isBackupCopy(m));
        const pool = members.length ? members : chars;
        const users = (game.users?.contents ?? []).map(u => ({id: u.id, isGM: u.isGM, ownsCharacter: pool.some(c => c.testUserPermission?.(u, 'OWNER'))}));
        const plan = planPartyAccess({enabled: partyStashOn(), party: {id: party.id, ownership: party.ownership}, users, grant});
        if (!plan.changed) continue;
        // Erst merken, dann schreiben: bricht es dazwischen ab, bleibt kein Recht ohne Eintrag.
        const merged = {...grant, ...plan.grant};
        const fresh = {...merged, [party.id]: {...(grant[party.id] ?? {}), ...(plan.grant[party.id] ?? {})}};
        if (Object.keys(plan.set).length) await game.settings.set(ID, 'partyGrant', fresh);
        if (Object.keys(plan.set).length || plan.remove.length) await party.update({ownership: ownershipUpdate(plan, party.ownership)}, {diff: false, recursive: false});
        grant = plan.grant;
        await game.settings.set(ID, 'partyGrant', grant);
      }
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

export function registerPartyAccessSync() {
  const run = () => syncPartyAccess().catch(e => console.warn(ID, 'party access sync failed', e));
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(run, 400); };
  for (const h of ['createActor', 'deleteActor', 'updateUser', 'createUser', 'deleteUser']) globalThis.Hooks.on(h, later);
  globalThis.Hooks.on('updateActor', (actor, change) => { if (change?.ownership || ('ownership' in (change ?? {}))) later(); });
  run();
}
