/** What the Tab key can reach. */
const REACHED = 'button, a[href], input, textarea, summary, [tabindex="0"]';

/**
 * Changes a part of the page without losing the focus. When what had it is gone or disabled afterwards, it goes to
 * what stands in the same place of that part, or else to where `onLeave` puts it. A focus that is lost
 * falls to the whole page, where no key does anything and a screen reader begins from the top. So
 * whatever takes away or makes anew something that can have the focus does it by this. Nothing scrolls for it: the user
 * may be reading at another place than that of the focus.
 * @param root - The part that `work` changes; it may be gone itself then.
 * @param onLeave - Takes the focus when nothing is left there.
 */
export function keepFocus(
  root: HTMLElement,
  work: () => void,
  onLeave: () => void,
): void {
  const held = document.activeElement;
  if (held === null || !root.contains(held)) {
    work();
    return;
  }
  const reached = () =>
    [...root.querySelectorAll<HTMLElement>(REACHED)].filter(
      (one) => one.getClientRects().length > 0 && !one.matches(':disabled'),
    );
  const at = reached().findIndex((one) => one === held);
  work();
  const isSeen = held.isConnected && held.getClientRects().length > 0;
  if (isSeen && !held.matches(':disabled')) {
    return;
  }
  const left = reached();
  const next = left[Math.min(Math.max(at, 0), left.length - 1)];
  if (next === undefined) {
    onLeave();
  } else {
    next.focus({ preventScroll: true });
  }
}
