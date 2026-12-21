/**
 * Start the background feat catalog load exactly once. Without Babele: after delayMs.
 * With Babele that has not finished: when it reports ready (then after delayMs), or after
 * fallbackMs at the latest. In one world "babele.ready" never arrived because it had already
 * fired before this hook was registered (0.1.11), so the preload never ran.
 *
 * At the fallback the state is checked again (isBabeleInitialized). If Babele still is not
 * initialized, the load runs anyway but its result is provisional: it may hold untranslated
 * names. Should "babele.ready" arrive afterwards, reload() discards it and loads again (it
 * waits for the running load first).
 * deps: { waitForBabele, onBabeleReady(callback), run, reload, isBabeleInitialized, delayMs,
 *         fallbackMs, setTimer }
 */
export function schedulePreload({ waitForBabele, onBabeleReady, run, reload, isBabeleInitialized, delayMs = 3000, fallbackMs = 10000, setTimer = setTimeout }) {
  let started = false;
  let provisional = false;
  let current = null;
  const launch = () => {
    try {
      current = Promise.resolve(run());
    } catch (err) {
      current = Promise.reject(err);
    }
    current.catch(() => {});
    return current;
  };
  const start = (delay) => {
    if (started) return;
    started = true;
    setTimer(launch, delay);
  };
  if (!waitForBabele) {
    start(delayMs);
    return;
  }
  onBabeleReady(() => {
    if (!provisional) return start(delayMs);
    provisional = false;
    if (typeof reload !== "function") return;
    // Let the provisional load finish first, or it would write its stale result afterwards.
    Promise.resolve(current).catch(() => {}).then(() => reload());
  });
  setTimer(() => {
    if (started) return;
    provisional = !(typeof isBabeleInitialized === "function" && isBabeleInitialized());
    start(0);
  }, fallbackMs);
}
