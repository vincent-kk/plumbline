/* global performance, window -- `workAfterPress` runs in the page */
/** Longer than two presses may lie apart. */
const BUSY_MS = 800;

/** Runs in the page, so it holds all it needs. */
function workAfterPress(ms) {
  const work = () => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      // Nothing else is heard meanwhile.
    }
  };
  window.addEventListener('click', work, { once: true });
}

/** Has a page do nothing else for a while after the next press in it, so that what the user does then waits. */
export const keepBusy = (frame) => frame.evaluate(workAfterPress, BUSY_MS);
