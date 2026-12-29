// filid:contract AC-page-kit-scroll
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScrollHold } from '../lib/createScrollHold';

/** Longer than any finger rests on a trackpad, after which nobody waits for the end of a scroll any more. */
const LONG_MS = 60_000;

/** Stands for the window and for what is on it. */
class FakePage extends EventTarget {
  isConnected = true;
}

describe('a scroll that goes on', () => {
  let page: FakePage;
  let list: FakePage;
  let isHeld: () => boolean;
  /** Whether it was over each time that the end was told. */
  let ends: boolean[];
  /** The page hears on its way what an element inside of it is told. */
  const hear = (kind: string, target: EventTarget = list) =>
    page.dispatchEvent(
      Object.defineProperty(new Event(kind), 'target', { value: target }),
    );
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Node', FakePage);
    page = new FakePage();
    list = new FakePage();
    ends = [];
    isHeld = createScrollHold(
      () => ends.push(!isHeld()),
      page as unknown as Window,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['wheel', 'touchmove'])(
    'begins with the first scroll after a %s, and its end is told once',
    (kind) => {
      hear(kind);
      expect(isHeld()).toBe(false);
      hear('scroll');
      expect([isHeld(), ends]).toEqual([true, []]);
      hear('scrollend');
      expect([isHeld(), ends]).toEqual([false, [true]]);
      hear('scrollend');
      expect(ends).toEqual([true]);
    },
  );

  it('is one of the bar of a list too, until that is let go of', () => {
    hear('pointerdown');
    expect(isHeld()).toBe(false);
    hear('scroll');
    vi.advanceTimersByTime(5000);
    expect([isHeld(), ends]).toEqual([true, []]);
    // A browser tells the end of the scroll after the release.
    hear('pointerup');
    hear('scrollend');
    expect([isHeld(), ends]).toEqual([false, [true]]);
    hear('scroll');
    expect(isHeld()).toBe(false);
  });

  it('is none while something in the list is pressed', () => {
    hear('pointerdown', new FakePage());
    hear('scroll');
    expect(isHeld()).toBe(false);
  });

  it('is none when the page sets a place by itself, also long after a gesture', () => {
    hear('scroll');
    expect(isHeld()).toBe(false);
    hear('scrollend');
    expect(ends).toEqual([]);
    hear('wheel');
    vi.advanceTimersByTime(1000);
    hear('scroll');
    expect(isHeld()).toBe(false);
  });

  it('is still one when a busy page tells of it late', () => {
    hear('wheel');
    vi.advanceTimersByTime(400);
    hear('wheel');
    vi.advanceTimersByTime(400);
    hear('scroll');
    expect(isHeld()).toBe(true);
  });

  it('goes on while the fingers rest, and when they move again', () => {
    hear('wheel');
    hear('scroll');
    vi.advanceTimersByTime(5000);
    expect([isHeld(), ends]).toEqual([true, []]);
    // The momentum of a finger moves the list and tells nothing else.
    hear('scroll');
    vi.advanceTimersByTime(8000);
    expect([isHeld(), ends]).toEqual([true, []]);
  });

  it('is over with nothing heard for long', () => {
    hear('wheel');
    hear('scroll');
    vi.advanceTimersByTime(LONG_MS);
    expect([isHeld(), ends]).toEqual([false, [true]]);
  });

  it('is over when the page is hidden', () => {
    hear('wheel');
    hear('scroll');
    hear('visibilitychange', page);
    expect([isHeld(), ends]).toEqual([false, [true]]);
    // Without a scroll there is no end to tell.
    hear('visibilitychange', page);
    expect(ends).toEqual([true]);
  });

  it('is over once what scrolls is gone, and one of what stands there now begins anew', () => {
    hear('wheel');
    hear('scroll');
    list.isConnected = false;
    expect([isHeld(), ends]).toEqual([false, []]);
    const next = new FakePage();
    hear('wheel', next);
    hear('scroll', next);
    expect(isHeld()).toBe(true);
    hear('scrollend', next);
    expect([isHeld(), ends]).toEqual([false, [true]]);
  });

  it('does not end with that of something else', () => {
    hear('wheel');
    hear('scroll');
    hear('scrollend', new FakePage());
    expect([isHeld(), ends]).toEqual([true, []]);
  });
});
