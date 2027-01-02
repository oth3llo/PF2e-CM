// Verbindet die Besitzrechte der Gruppe mit der Einstellung 'partyStash'. Nur der aktive GM schreibt.
import {ID, isBackupCopy} from './adapter.mjs';
import {setupComplete} from './setup-gate.mjs';
import {planPartyAccess, ownershipUpdate} from './party-stash.mjs';

export const partyStashOn = () => { try { return globalThis.game.settings.get(ID, 'partyStash') !== false; } catch { return true; } };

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
      const users = (game.users?.contents ?? []).map(u => ({id: u.id, isGM: u.isGM, ownsCharacter: chars.some(c => c.testUserPermission?.(u, 'OWNER'))}));
      let grant = foundry.utils.deepClone(game.settings.get(ID, 'partyGrant') ?? {});
      for (const party of parties) {
        const plan = planPartyAccess({enabled: partyStashOn(), party: {id: party.id, ownership: party.ownership}, users, grant});
        if (!plan.changed) continue;
        if (Object.keys(plan.set).length || plan.remove.length) await party.update({ownership: ownershipUpdate(plan)}, {diff: false, recursive: true});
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
