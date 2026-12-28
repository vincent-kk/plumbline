// filid:contract AC-page-kit-answer
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_MS } from '../../constants/answerTimes';
import { turnIcon } from '../lib/turnIcon';

/** An element as far as an icon and its button need one. */
class FakeElement {
  className = '';
  shown: FakeElement | undefined;
  readonly attributes = new Map<string, string>();
  append(): void {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  querySelector(): FakeElement | null {
    return this.shown ?? null;
  }
  replaceWith(next: FakeElement): void {
    button.shown = next;
  }
}

let button: FakeElement;

describe('the icon of a button that one waits for', () => {
  let show: ReturnType<typeof turnIcon>;
  const look = () => button.shown?.className;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { createElement: () => new FakeElement() });
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    button = new FakeElement();
    button.shown = new FakeElement();
    // It is as much of an element as is needed here.
    show = turnIcon(button as unknown as HTMLElement, 'repo-push');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('turns and says that it is busy while it runs', () => {
    show('running');
    expect(look()).toBe('codicon codicon-loading');
    expect(button.attributes.get('aria-busy')).toBe('true');
  });

  it('has a check that stands still when done, and then its own icon', () => {
    show('running');
    show('done');
    expect(look()).toBe('codicon codicon-check');
    expect(button.attributes.get('aria-busy')).toBe('false');
    vi.advanceTimersByTime(ANSWER_MS.done - 1);
    expect(look()).toBe('codicon codicon-check');
    vi.advanceTimersByTime(1);
    expect(look()).toBe('codicon codicon-repo-push');
  });

  it('calls the timer off at a press that comes before it', () => {
    show('done');
    show('running');
    vi.advanceTimersByTime(ANSWER_MS.done);
    expect(look()).toBe('codicon codicon-loading');
  });
});
