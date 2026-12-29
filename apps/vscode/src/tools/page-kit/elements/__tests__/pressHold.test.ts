// filid:contract AC-page-kit-press
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPressHold, DRAG_PX } from '../lib/createPressHold';

/** A long time for a finger on a button, after which nobody waits for its release any more. */
const LONG_MS = 60_000;
const at = (x: number, more: object = {}) => ({
  ...{ button: 0, buttons: 1, clientX: x, clientY: 0 },
  ...more,
});

/** Stands for the window and for the element that has the focus. */
class FakePage extends EventTarget {
  isField = false;
  matches(): boolean {
    return this.isField;
  }
}

describe('a press that is held', () => {
  let page: FakePage;
  let isHeld: () => boolean;
  /** Whether it was over each time that the end was told. */
  let ends: boolean[];
  const hear = (kind: string, given: object = {}) =>
    page.dispatchEvent(
      Object.defineProperties(
        new Event(kind),
        Object.fromEntries(
          Object.entries(given).map(([name, value]) => [name, { value }]),
        ),
      ),
    );
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Element', FakePage);
    page = new FakePage();
    ends = [];
    isHeld = createPressHold(
      () => ends.push(!isHeld()),
      page as unknown as Window,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lasts until all that comes with the release was heard, and tells its end once', () => {
    expect(isHeld()).toBe(false);
    hear('pointerdown', at(0));
    expect(isHeld()).toBe(true);
    // Whoever drew at one of these would take the pressed element away from the next one.
    ['pointerup', 'click', 'dblclick'].forEach((kind) => {
      hear(kind, at(0, { buttons: 0 }));
      expect([kind, isHeld(), ends]).toEqual([kind, true, []]);
    });
    vi.advanceTimersByTime(0);
    expect([isHeld(), ends]).toEqual([false, [true]]);
  });

  it.each(['pointercancel', 'blur', 'visibilitychange'])(
    'ends with %s, after which no release may come',
    (kind) => {
      hear('pointerdown', at(0));
      hear(kind);
      expect([isHeld(), ends]).toEqual([false, [true]]);
      // Without a press there is no end to tell.
      hear(kind);
      expect(ends).toEqual([true]);
    },
  );

  it('ends when the pointer comes back without its button, or with nothing heard for long', () => {
    hear('pointerdown', at(0));
    hear('pointermove', at(1, { buttons: 0 }));
    expect(isHeld()).toBe(false);
    hear('pointerdown', at(0));
    vi.advanceTimersByTime(LONG_MS);
    expect([isHeld(), ends]).toEqual([false, [true, true]]);
  });

  it('goes on for as long as the hand on it moves a little', () => {
    hear('pointerdown', at(0));
    for (let ms = 0; ms < LONG_MS; ms += 1000) {
      vi.advanceTimersByTime(1000);
      hear('pointermove', at((ms / 1000) % 2));
    }
    expect([isHeld(), ends]).toEqual([true, []]);
  });

  it('is over where a drag begins, and not for a hand that is not still', () => {
    hear('pointerdown', at(10));
    hear('pointermove', at(10 + DRAG_PX - 1));
    expect(isHeld()).toBe(true);
    hear('pointermove', at(10 - DRAG_PX));
    expect([isHeld(), ends]).toEqual([false, [true]]);
  });

  it('is over once what was pressed scrolls, whose bar it is then, and not for a scroll around it', () => {
    // An element inside of the page, whose events the page hears on their way.
    const scrollOf = (target: EventTarget) => hear('scroll', { target });
    const [list, row] = [new FakePage(), new FakePage()];
    hear('pointerdown', at(0, { target: row }));
    scrollOf(list);
    expect(isHeld()).toBe(true);
    hear('pointerdown', at(0, { target: list }));
    scrollOf(list);
    expect([isHeld(), ends]).toEqual([false, [true]]);
    hear('keydown', { key: ' ' });
    scrollOf(list);
    expect(isHeld()).toBe(true);
  });

  it('is one of the first button alone', () => {
    hear('pointerdown', at(0, { button: 2, buttons: 2 }));
    expect(isHeld()).toBe(false);
  });

  it('is one of the space bar too, but not in a field for text', () => {
    hear('keydown', { key: ' ' });
    hear('pointermove', at(50, { buttons: 0 }));
    expect(isHeld()).toBe(true);
    hear('keyup', { key: 'Shift' });
    vi.advanceTimersByTime(0);
    expect(isHeld()).toBe(true);
    hear('keyup', { key: ' ' });
    expect(isHeld()).toBe(true);
    vi.advanceTimersByTime(0);
    expect([isHeld(), ends]).toEqual([false, [true]]);
    hear('keydown', { key: 'Enter' });
    expect(isHeld()).toBe(false);
    // A box that ticks itself at once is drawn at once.
    hear('keydown', { key: ' ', defaultPrevented: true });
    expect(isHeld()).toBe(false);
    page.isField = true;
    hear('keydown', { key: ' ' });
    expect(isHeld()).toBe(false);
  });
});
