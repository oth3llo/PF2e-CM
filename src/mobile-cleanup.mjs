// Phone view: keep Foundry's own interface out of the way and do not load the map.
// Pure decisions and thin glue; the module never touches world data here, only this
// browser's own client settings (core.noCanvas) and its own localStorage marker.
export const MARKER = 'pf2e-mobile-player.noCanvasBy';
const RELOAD_GUARD = 'pf2e-mobile-player.cleanupReload';

// wanted: this client is a phone/tablet player that gets the module's own view.
// A GM, a desktop browser, ?mobile-player=0 or the client opt-out keep Foundry as it is.
export function cleanupWanted({ mobile, isGM, mode, optIn = true }) {
  return mobile === true && isGM === false && mode !== '0' && optIn !== false;
}

// enable:  switch noCanvas on (it was off), remember that the module did it.
// restore: the module switched it on earlier, the view no longer applies: switch it off again.
// forget:  the module's marker is stale (setting already off): drop the marker only.
// A value the player set by hand (no marker) is never touched; the previous value is
// by construction "off", because the module only switches it on from there.
export function noCanvasAction({ wanted, noCanvas, marked }) {
  if (wanted) return noCanvas ? { action: 'none' } : { action: 'enable' };
  if (!marked) return { action: 'none' };
  return noCanvas ? { action: 'restore' } : { action: 'forget' };
}

function safe(fn, fallback) { try { return fn(); } catch { return fallback; } }

// env: { get(), set(value), storage, session, reload() }
// The new value only applies on the next page load; a restore reloads once so a GM who
// opens the world on a phone gets the map back immediately.
export async function applyNoCanvas(env, input) {
  const noCanvas = safe(() => env.get() === true, false);
  const marked = safe(() => env.storage.getItem(MARKER) === '1', false);
  const { action } = noCanvasAction({ wanted: cleanupWanted(input), noCanvas, marked });
  if (action === 'enable') {
    await env.set(true);
    safe(() => env.storage.setItem(MARKER, '1'));
  } else if (action === 'restore' || action === 'forget') {
    if (action === 'restore') await env.set(false);
    safe(() => env.storage.removeItem(MARKER));
    if (action === 'restore' && safe(() => env.session.getItem(RELOAD_GUARD) !== '1', false)) {
      safe(() => env.session.setItem(RELOAD_GUARD, '1'));
      env.reload();
    }
  }
  return action;
}

// Windows (journals, shared images, PF2e choices) must stay reachable above the shell.
export function promotableWindow(node, root) {
  return !!node && node.nodeType === 1 && !root?.contains(node) && !node.classList?.contains('mp-native-roll');
}
