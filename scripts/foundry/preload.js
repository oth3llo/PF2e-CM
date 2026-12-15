/**
 * Start the background feat catalog load exactly once. Without Babele: after delayMs.
 * With Babele that has not finished: when it reports ready (then after delayMs), or after
 * fallbackMs at the latest. In one world "babele.ready" never arrived because it had already
 * fired before this hook was registered (0.1.11), so the preload never ran.
 * deps: { waitForBabele, onBabeleReady(callback), run, delayMs, fallbackMs, setTimer }
 */
export function schedulePreload({ waitForBabele, onBabeleReady, run, delayMs = 3000, fallbackMs = 10000, setTimer = setTimeout }) {
  let started = false;
  const start = (delay) => {
    if (started) return;
    started = true;
    setTimer(run, delay);
  };
  if (!waitForBabele) {
    start(delayMs);
    return;
  }
  onBabeleReady(() => start(delayMs));
  setTimer(() => start(0), fallbackMs);
}
