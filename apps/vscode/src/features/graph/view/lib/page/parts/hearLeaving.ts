/** Keys that do nothing by themselves, as while the user changes to another window. */
const MODIFIERS: readonly string[] = ['Shift', 'Control', 'Alt', 'Meta'];

/**
 * Hears that the user goes elsewhere: by the wheel, a press on a row or the scroll bar, or a key, also in a field beside
 * the list. The event of a scroll would not do, since the page scrolls by itself too.
 */
export function hearLeaving(
  page: HTMLElement,
  scroller: HTMLElement,
  onLeave: () => void,
): void {
  scroller.addEventListener('wheel', onLeave, { passive: true });
  scroller.addEventListener('pointerdown', onLeave);
  page.addEventListener('keydown', ({ key }) => {
    if (!MODIFIERS.includes(key)) {
      onLeave();
    }
  });
}
