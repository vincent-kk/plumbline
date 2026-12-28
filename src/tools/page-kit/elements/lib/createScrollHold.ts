/** So long after a turn of the wheel or a move of a finger a scroll is taken for what came of it. A busy page tells it late. */
const ASKED_MS = 500;
/** So long nothing moves until a scroll is taken for over: its end can be lost, and a finger that rests is no end. */
const LONGEST_MS = 10_000;

/**
 * Tells while the user scrolls something with the wheel, a trackpad, a finger or its scroll bar. A browser ends such a gesture once the element
 * that it scrolls is replaced, so whoever draws an element anew waits until it is over, momentum included. A scroll of the page
 * itself, as one that sets a place again, is none.
 * @param onEnd - Called each time when it is over.
 * @param page - Hears the events of the whole page.
 * @returns Whether one goes on now. It is over as well once what scrolls was taken from the page, which is told to nobody:
 *   whoever took it away has drawn.
 */
export function createScrollHold(
  onEnd: () => void,
  page: Window = window,
): () => boolean {
  /** What scrolls. */
  let on: Node | undefined;
  /** What the pointer holds down. It is what scrolls when its bar is dragged, and else something inside of that. */
  let pressed: EventTarget | null = null;
  let isAsked = false;
  let whenOver: ReturnType<typeof setTimeout> | undefined;
  let whenForgotten: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    if (on !== undefined) {
      on = undefined;
      onEnd();
    }
  };
  const ask = () => {
    isAsked = true;
    clearTimeout(whenForgotten);
    whenForgotten = setTimeout(() => (isAsked = false), ASKED_MS);
  };
  // A scroll of an element does not bubble. The browser need not wait for this before it scrolls.
  const first = { capture: true, passive: true };
  page.addEventListener('wheel', ask, first);
  page.addEventListener('touchmove', ask, first);
  page.addEventListener(
    'pointerdown',
    ({ target }) => (pressed = target),
    first,
  );
  page.addEventListener('pointerup', () => (pressed = null), first);
  page.addEventListener(
    'scroll',
    ({ target }) => {
      if (
        target instanceof Node &&
        (isAsked || target === on || target === pressed)
      ) {
        on = target;
        clearTimeout(whenOver);
        whenOver = setTimeout(end, LONGEST_MS);
      }
    },
    first,
  );
  page.addEventListener(
    'scrollend',
    ({ target }) => {
      if (target === on) {
        end();
      }
    },
    first,
  );
  // What is hidden is not scrolled on, and its end may not be told.
  page.addEventListener('visibilitychange', end);
  return () => on?.isConnected ?? false;
}
