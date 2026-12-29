// filid:contract AC-extension-title-answer
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { answeringCommands } from '../lib/commands/answeringCommands';
import {
  createTitleAnswer,
  type BeforeOpening,
  type TitleAnswer,
} from '../lib/commands/createTitleAnswer';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const KEY = 'plumbline.someAnswer';

describe('a button in a title bar that one waits for', () => {
  let answer: TitleAnswer;
  let states: unknown[];
  beforeEach(() => {
    vi.useFakeTimers();
    states = [];
    vi.spyOn(vscode.commands, 'executeCommand').mockImplementation(
      async (command, key, state) => {
        expect([command, key]).toEqual(['setContext', KEY]);
        states.push(state);
      },
    );
    answer = createTitleAnswer(KEY);
  });
  afterEach(() => {
    answer.dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  /** What the icon was after another, without what changes nothing. */
  const looks = () => {
    const all = states.map((state) => state ?? 'own');
    return all.filter((one, at) => one !== all[at - 1]);
  };
  /** Presses it, and gives how that ends. */
  const press = (files?: number) => {
    const { promise, reject, resolve } = Promise.withResolvers<boolean>();
    const began = vi.fn();
    const pressed = answer.run(async (beforeOpening: BeforeOpening) => {
      if (files !== undefined) {
        await beforeOpening(files);
      }
      began();
      return promise;
    });
    return { began, pressed, reject, end: resolve };
  };

  it('begins with its own icon, whatever the window still holds', () => {
    expect(states).toEqual([undefined]);
  });

  it('shows nothing of what ends before 0.3 seconds', async () => {
    const { end, pressed } = press();
    await vi.advanceTimersByTimeAsync(299);
    end(true);
    await pressed;
    await vi.advanceTimersByTimeAsync(5000);
    expect(looks()).toEqual(['own']);
  });

  it('turns until it is done, and has a check for a moment', async () => {
    const { end, pressed } = press();
    await vi.advanceTimersByTimeAsync(300);
    expect(looks()).toEqual(['own', 'running']);
    await vi.advanceTimersByTimeAsync(60_000);
    end(true);
    await pressed;
    await vi.advanceTimersByTimeAsync(1499);
    expect(looks()).toEqual(['own', 'running', 'done']);
    await vi.advanceTimersByTimeAsync(1);
    expect(looks()).toEqual(['own', 'running', 'done', 'own']);
  });

  it.each(['said', 'thrown'])(
    'has its own icon again after a failure that is %s',
    async (how) => {
      const { end, pressed, reject } = press();
      await vi.advanceTimersByTimeAsync(300);
      if (how === 'said') {
        end(false);
        await pressed;
      } else {
        reject(new Error('gone'));
        await expect(pressed).rejects.toThrow('gone');
      }
      expect(looks()).toEqual(['own', 'running', 'own']);
      // It can be pressed again.
      const { began } = press();
      expect(began).toHaveBeenCalledOnce();
    },
  );

  it('does nothing at a press while it runs, and runs again at one on the check', async () => {
    const first = press();
    await vi.advanceTimersByTimeAsync(300);
    const second = press();
    await second.pressed;
    expect(second.began).not.toHaveBeenCalled();
    first.end(true);
    await first.pressed;
    const third = press();
    expect(third.began).toHaveBeenCalledOnce();
    // The check of the first one does not end the third.
    await vi.advanceTimersByTimeAsync(5000);
    expect(looks()).toEqual(['own', 'running', 'done', 'running']);
  });

  it('turns before many files are opened, since VS Code stands still from then on', async () => {
    const { began, end, pressed } = press(100);
    await vi.advanceTimersByTimeAsync(99);
    expect([looks(), began.mock.calls]).toEqual([['own', 'running'], []]);
    await vi.advanceTimersByTimeAsync(1);
    expect(began).toHaveBeenCalledOnce();
    end(true);
    await pressed;
    expect(looks()).toEqual(['own', 'running', 'done']);
  });

  it('opens a few files at once', async () => {
    const { began, end, pressed } = press(99);
    await vi.advanceTimersByTimeAsync(0);
    expect(began).toHaveBeenCalledOnce();
    end(true);
    await pressed;
    expect(looks()).toEqual(['own']);
  });

  /** The same for every button. */
  const allOf = <T>(act: T) => ({
    ...{ refresh: act, openAll: act, openCommit: act },
    ...{ previousOfCommit: act, nextOfCommit: act },
    ...{ previousOfReview: act, nextOfReview: act },
  });

  it('gives its own command and that of the check the tab that was pressed, each button for itself', async () => {
    vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);
    const act = vi.fn(async () => true);
    const { answers, commands } = answeringCommands(allOf(act));
    const pressed = Object.keys(commands);
    expect(pressed).toHaveLength(21);
    for (const id of pressed) {
      await commands[id]?.(id);
    }
    expect(act.mock.calls.map((given: unknown[]) => given[1])).toEqual(pressed);
    answers.dispose();
  });

  it('turns one page at a time, and does the rest meanwhile', async () => {
    vi.mocked(vscode.commands.executeCommand).mockResolvedValue(undefined);
    const first = Promise.withResolvers<boolean>();
    const act = vi.fn(async () => true).mockReturnValueOnce(first.promise);
    const { answers, commands } = answeringCommands(allOf(act));
    const press = (id: string) => commands[`plumbline.${id}`]?.();
    const turning = press('review.openNextFiles');
    await press('review.openPreviousFiles');
    await press('commit.openNextFiles');
    expect(act).toHaveBeenCalledOnce();
    await press('review.refresh');
    expect(act).toHaveBeenCalledTimes(2);
    first.resolve(true);
    await turning;
    await press('review.openPreviousFiles');
    expect(act).toHaveBeenCalledTimes(3);
    answers.dispose();
  });
});
