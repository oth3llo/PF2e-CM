// Early boot layer for phone players. It is the second esmodule on purpose: it has almost no imports, so it
// runs while main.mjs is still fetching its dependency tree. It covers Foundry's own interface with the
// Codex loading view, owns the boot state model and shows an error view (retry, logout, after two failures
// an exit to plain Foundry). main.mjs reports the outcome through globalThis.__pf2eMpBoot.
import {mobileDevice} from './mobile-warning.mjs';
import {cleanupWanted} from './mobile-cleanup.mjs';

export const STORE_FAILS = 'pf2e-mp-boot-failures';
export const WATCHDOG_MS = 150000;
export const EMERGENCY_AFTER = 2;

// init: page is loading. ready: shell is up (Foundry's interface stays hidden by body.mp-clean).
// error: start failed or took too long. logout: player chose Abmelden.
// A failure after ready is ignored here (the shell reports its own problems); a late ready recovers from error.
const table = {
  init: { ready: 'ready', fail: 'error', timeout: 'error', logout: 'logout' },
  error: { ready: 'ready', logout: 'logout', fail: 'error', timeout: 'error' },
  ready: { logout: 'logout' },
  logout: {},
};
export function nextState(state, event) { return table[state]?.[event] ?? state; }
export function failureKind({ online, event }) {
  if (online === false) return 'connection';
  return event === 'timeout' ? 'timeout' : 'init';
}
export const emergencyVisible = failures => Number(failures) >= EMERGENCY_AFTER;
export function emergencyUrl(href) { const u = new URL(href); u.searchParams.set('mobile-player', '0'); return u.toString(); }
export function joinPath(pathname) { return pathname.replace(/\/game\/?$/, '/join'); }

const text = {
  de: {
    title: 'Adventurer’s Codex', loading: 'Dein Kodex wird geöffnet …', loadingSub: 'Charakterdaten werden geladen.',
    failed: 'Der Kodex konnte nicht geöffnet werden.',
    connection: 'Überprüfe deine Verbindung und versuche es erneut.',
    init: 'Beim Start ist ein Fehler aufgetreten. Versuche es erneut.',
    timeout: 'Der Start dauert ungewöhnlich lange. Versuche es erneut.',
    retry: 'Erneut versuchen', logout: 'Abmelden', loggingOut: 'Du wirst abgemeldet …',
    emergency: 'Foundry-Oberfläche öffnen', emergencyHint: 'Wenn es weiter nicht klappt, öffnet dieser Knopf Foundry ohne die mobile Ansicht.',
  },
  en: {
    title: 'Adventurer’s Codex', loading: 'Your codex is opening …', loadingSub: 'Loading character data.',
    failed: 'The codex could not be opened.',
    connection: 'Check your connection and try again.',
    init: 'An error occurred while starting. Try again.',
    timeout: 'Starting takes unusually long. Try again.',
    retry: 'Try again', logout: 'Log out', loggingOut: 'Logging you out …',
    emergency: 'Open Foundry interface', emergencyHint: 'If it still fails, this opens Foundry without the mobile view.',
  },
};
export function pickLanguage(stored, navigatorLanguage) {
  let lang = stored; try { lang = JSON.parse(stored); } catch { /* plain string */ }
  const code = String(lang || navigatorLanguage || 'en').toLowerCase();
  return code.startsWith('de') ? 'de' : 'en';
}

// env: { doc, local, session, nav, loc, setTimeout, clearTimeout, getGame }
export function createBoot(env) {
  let state = 'init', timer = null, view = null;
  const lang = pickLanguage(safe(() => env.local.getItem('core.language')), env.nav?.language);
  const T = text[lang];
  const log = (from, event, to) => { try { console.debug('pf2e-mobile-player boot:', from, '-', event, '->', to); } catch { /* ignore */ } };
  function safe(fn, fallback) { try { return fn(); } catch { return fallback; } }
  const fails = () => Number(safe(() => env.session.getItem(STORE_FAILS), 0)) || 0;

  function make(tag, cls, content) { const n = env.doc.createElement(tag); if (cls) n.className = cls; if (content !== undefined) n.textContent = content; return n; }
  function build() {
    const root = make('div', 'mp-boot'); root.id = 'pf2e-mp-boot'; root.setAttribute('role', 'status'); root.setAttribute('aria-live', 'polite');
    const card = make('div', 'mp-boot-card');
    const glyph = make('span', 'mp-boot-glyph'); glyph.setAttribute('aria-hidden', 'true');
    const title = make('h1', 'mp-boot-title', T.title);
    const status = make('p', 'mp-boot-status', T.loading);
    const detail = make('p', 'mp-boot-detail', T.loadingSub);
    const spinner = make('span', 'mp-boot-spinner'); spinner.setAttribute('aria-hidden', 'true');
    const actions = make('div', 'mp-boot-actions');
    const retry = make('button', 'mp-boot-btn mp-boot-primary', T.retry); retry.type = 'button';
    retry.addEventListener('click', () => api.retry());
    const out = make('button', 'mp-boot-btn', T.logout); out.type = 'button';
    out.addEventListener('click', () => api.logout());
    const hint = make('p', 'mp-boot-detail mp-boot-hint', T.emergencyHint);
    const exit = make('button', 'mp-boot-btn', T.emergency); exit.type = 'button';
    exit.addEventListener('click', () => api.emergency());
    const emergencyBox = make('div', 'mp-boot-emergency'); emergencyBox.append(hint, exit);
    actions.append(retry, out, emergencyBox);
    card.append(glyph, title, status, detail, spinner, actions);
    root.append(card);
    return { root, status, detail, emergencyBox };
  }
  function show() {
    if (view?.root.isConnected) return view;
    // One root only: a second start (double module load) reuses the element that is already there.
    const existing = env.doc.getElementById('pf2e-mp-boot');
    if (existing) { view = { root: existing, status: existing.querySelector('.mp-boot-status'), detail: existing.querySelectorAll('.mp-boot-detail')[0], emergencyBox: existing.querySelector('.mp-boot-emergency') }; return view; }
    view = build();
    (env.doc.body ?? env.doc.documentElement).append(view.root);
    return view;
  }
  function render(kind) {
    const v = show();
    v.root.dataset.state = state;
    if (state === 'error') {
      v.status.textContent = T.failed; v.detail.textContent = T[kind] ?? T.init;
      v.emergencyBox.hidden = !emergencyVisible(fails());
    } else if (state === 'logout') { v.status.textContent = T.loggingOut; v.detail.textContent = ''; }
  }
  function dispatch(event, kind) {
    const to = nextState(state, event);
    log(state, event, to);
    const from = state; state = to;
    if (state === 'ready') { clearTimer(); env.doc.documentElement.classList.remove('mp-boot'); view?.root.remove(); view = null; safe(() => env.session.removeItem(STORE_FAILS)); return; }
    if (state === 'error' && from !== 'error') safe(() => env.session.setItem(STORE_FAILS, String(fails() + 1)));
    if (state === 'error' || state === 'logout') render(kind);
  }
  function clearTimer() { if (timer != null) { env.clearTimeout(timer); timer = null; } }
  const api = {
    get state() { return state; },
    start() {
      env.doc.documentElement.classList.add('mp-boot'); show(); render();
      timer = env.setTimeout(() => dispatch('timeout', failureKind({ online: env.nav?.onLine, event: 'timeout' })), WATCHDOG_MS);
    },
    ready() { dispatch('ready'); },
    fail(err) { try { console.error('pf2e-mobile-player boot failed', err); } catch { /* ignore */ } clearTimer(); dispatch('fail', failureKind({ online: env.nav?.onLine, event: 'fail' })); },
    retry() { env.loc.reload(); },
    logout() {
      dispatch('logout');
      const game = env.getGame?.();
      if (typeof game?.logOut === 'function') { try { game.logOut(); return; } catch { /* fall through */ } }
      env.loc.assign(joinPath(env.loc.pathname));
    },
    emergency() { safe(() => env.session.removeItem(STORE_FAILS)); env.loc.assign(emergencyUrl(env.loc.href)); },
  };
  return api;
}

// Role of the logged-in user from the world data. Not known when this file runs (game is only a stub then),
// but available in the init hook and later.
export function userIsGM(g) {
  try {
    const id = g.game?.userId ?? g.game?.data?.userId;
    const users = g.game?.data?.users ?? g.game?.users?.contents ?? [];
    const me = [...users].find(u => (u._id ?? u.id) === id);
    if (!me) return null;
    return (me.role ?? 0) >= 4;
  } catch { return null; }
}

// Players without a map: decide as early as possible. Until the role is known (init hook) a phone counts as a
// player's; a GM on a phone sees the loading view only until init, then it is dismissed.
export function startBoot(g = globalThis) {
  if (g.__pf2eMpBoot || typeof g.document === 'undefined') return g.__pf2eMpBoot ?? null;
  let optIn = true; try { optIn = g.localStorage.getItem('pf2e-mobile-player.mobileCleanup') !== 'false'; } catch { /* default on */ }
  const mode = (() => { try { return new URLSearchParams(g.location.search).get('mobile-player'); } catch { return null; } })();
  const mobile = mobileDevice(g.navigator, g.screen);
  if (!cleanupWanted({ mobile, isGM: false, mode, optIn })) return null;
  const boot = createBoot({ doc: g.document, local: g.localStorage, session: g.sessionStorage, nav: g.navigator, loc: g.location, setTimeout: g.setTimeout.bind(g), clearTimeout: g.clearTimeout.bind(g), getGame: () => g.game });
  g.__pf2eMpBoot = boot;
  boot.start();
  try {
    g.Hooks?.once?.('init', () => { if (userIsGM(g) === true) boot.ready(); });
  } catch { /* main.mjs corrects at ready */ }
  return boot;
}
try { startBoot(); } catch (e) { console.warn('pf2e-mobile-player boot layer unavailable', e); try { globalThis.document?.documentElement.classList.remove('mp-boot'); } catch { /* ignore */ } }
