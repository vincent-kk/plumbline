/**
 * Keeps what has to be stopped before the process ends: a server, a browser.
 * @returns `add` for one more, and `stopAll`, which stops the last one first. A signal does so too and ends the process.
 */
export function createStops() {
  const stops = [];
  const stopAll = async () => {
    for (const stop of stops.splice(0).reverse()) {
      await stop();
    }
  };
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGHUP', 129],
    ['SIGTERM', 143],
  ]) {
    process.on(signal, () => void stopAll().finally(() => process.exit(code)));
  }
  return { add: (stop) => void stops.push(stop), stopAll };
}
