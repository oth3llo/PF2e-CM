// Zuordnung beim Login (Paket 1, Entwurf). Reine Logik ohne Foundry-Zugriff, Anbindung in main.mjs.
// Regel (Jules, 27.12.2026): Besitzt ein Spieler mindestens einen Charakter, wird dieser beim Login automatisch übernommen.
// Besitzt er keinen, wird er aufgefordert, einen neuen anzulegen oder den GM zu informieren.
export const FLAG = 'lastActor';
export const INFORM_FLAG = 'gmInformed';
export const INFORM_COOLDOWN = 3600000;

// Welcher Charakter ist aktiv? Reihenfolge: bereits gewählt, zuletzt benutzt (User-Flag), Foundry-Charakter des Users, erster eigener.
export function chooseActor({ids = [], current = null, stored = null, userCharacter = null} = {}) {
  for (const id of [current, stored, userCharacter]) if (id && ids.includes(id)) return id;
  return ids[0] ?? null;
}

// 'has': mindestens ein eigener Charakter. 'none': Spieler ohne Charakter (Aufforderung zeigen). 'gm': GM, keine Aufforderung.
export function loginState({ids = [], isGM = false} = {}) {
  if (ids.length) return 'has';
  return isGM ? 'gm' : 'none';
}

// Darf der Spieler den GM erneut informieren? Einmal je Stunde, damit der Chat nicht vollläuft.
export const informDue = (last, now = Date.now(), cooldown = INFORM_COOLDOWN) => !Number.isFinite(last) || now - last >= cooldown;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const informContent = (userName, text) => `<p>PF2e Mobile Player: <strong>${esc(userName)}</strong> ${esc(text)}</p>`;

// Flüster-Nachricht an alle GMs (auch nicht angemeldete, sie sehen sie beim nächsten Login). Rückgabe: {ok, reason}.
export async function informGm({user, users, create, text, now = Date.now()}) {
  const last = user.getFlag?.('pf2e-mobile-player', INFORM_FLAG);
  if (!informDue(last, now)) return {ok: false, reason: 'recent'};
  const gms = users.filter(u => u.isGM).map(u => u.id);
  if (!gms.length) return {ok: false, reason: 'no-gm'};
  await create({whisper: gms, content: informContent(user.name, text)});
  await user.setFlag('pf2e-mobile-player', INFORM_FLAG, now);
  return {ok: true};
}
