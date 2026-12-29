/** How far the pointer goes, in pixels, until a press is the beginning of a drag. */
export const DRAG_PX = 5;
/** So long nothing is heard of a press until it is taken for over: its release can be lost, as outside of the window. */
const LONGEST_MS = 2000;
/** Where the space bar writes a space. */
const TEXT_FIELD = 'textarea, input:not([type=checkbox], [type=radio])';

/**
 * Tells while the user holds the button of the mouse or the space bar down. A browser makes no click of a press whose element
 * was replaced before its release, so whoever draws an element anew waits until it is over. A press that becomes a drag is over
 * there: what is dragged is drawn as ever.
 * @param onEnd - Called each time when it is over, after the click has done what it does.
 * @param page - Hears the events of the whole page.
 * @returns Whether one is held now. It never stays so for long without a sign of the press.
 */
export function createPressHold(
  onEnd: () => void,
  page: Window = window,
): () => boolean {
  let isHeld = false;
  /** Where the pointer went down; nothing for the space bar. */
  let from: Pick<PointerEvent, 'clientX' | 'clientY'> | undefined;
  /** What the pointer went down on. */
  let on: EventTarget | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(timer);
    if (isHeld) {
      isHeld = false;
      onEnd();
    }
  };
  const endIn = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(end, ms);
  };
  const begin = (place?: typeof from) => {
    isHeld = true;
    from = place;
    endIn(LONGEST_MS);
  };
  // Before all others, of which one may keep the event to itself.
  const first = { capture: true };
  page.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button === 0) {
        begin(event);
        on = event.target;
      }
    },
    first,
  );
  page.addEventListener(
    'pointermove',
    ({ buttons, clientX, clientY }) => {
      if (isHeld && from !== undefined) {
        const way = Math.hypot(clientX - from.clientX, clientY - from.clientY);
        if (buttons === 0 || way >= DRAG_PX) {
          end();
        } else {
          endIn(LONGEST_MS);
        }
      }
    },
    first,
  );
  // After all others: whoever acts on the key itself has the browser make no click of it.
  page.addEventListener('keydown', ({ defaultPrevented, key, target }) => {
    const isText = target instanceof Element && target.matches(TEXT_FIELD);
    if (key === ' ' && !isText && !defaultPrevented) {
      begin();
    }
  });
  /** The click, and that of two presses after it, come in the same task as the release. */
  const release = () => {
    if (isHeld) {
      endIn(0);
    }
  };
  page.addEventListener('pointerup', release, first);
  page.addEventListener(
    'keyup',
    ({ key }) => {
      if (key === ' ') {
        release();
      }
    },
    first,
  );
  // The scroll bar of what was pressed is dragged, of which a browser tells nothing else. The rows that come into sight are
  // drawn meanwhile. Where the bar is cannot be measured: that of macOS lies over the content and has no width.
  page.addEventListener(
    'scroll',
    ({ target }) => {
      if (from !== undefined && target === on) {
        end();
      }
    },
    first,
  );
  // No release may come after one of these.
  page.addEventListener('pointercancel', end);
  page.addEventListener('blur', end);
  page.addEventListener('visibilitychange', end);
  return () => isHeld;
}
