// filid:contract AC-pr-review-form
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { memoryFiles } from './helpers/reviewSetup';
import { openWindow, OWNER, TICK, world } from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const GOOD = { op: 'draft', verdict: 'approve', body: 'Good' } as const;

describe('the form of a review', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  it('is there in the next window, and in each for its own pull request', async () => {
    const files = memoryFiles();
    const one = await openWindow(world(), [], files);
    await one.write('Good\n', 'approve');
    await one.press({ kind: 'back' });
    expect(one.told('list')?.list.preview).toMatchObject({ unsent: 1 });
    await one.press({ kind: 'start', number: 1 });
    expect(one.form()).toEqual(['comment', '']);
    await one.write('Of the first');
    await one.reviewer.flush();
    await one.press({ kind: 'back' });
    await one.press({ kind: 'start', number: 2 });
    expect(one.form()).toEqual(['approve', 'Good\n']);
    vi.restoreAllMocks();
    const two = await openWindow(world(), [], files);
    expect(two.form()).toEqual(['approve', 'Good\n']);
    await two.press({ kind: 'list', whose: 'all', state: 'open' });
    const rows = two.told('list')?.list.rows ?? [];
    expect(rows.map(({ number, unsent }) => [number, unsent])).toEqual([
      [2, 1],
      [1, 1],
    ]);
  });

  it('is written down after a pause, once, and when its page goes', async () => {
    const { kept, page, write } = await openWindow(world(), []);
    vi.useFakeTimers();
    await write('G');
    vi.advanceTimersByTime(499);
    await write('Go');
    await vi.advanceTimersByTimeAsync(499);
    expect(kept()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(kept()).toEqual([{ op: 'draft', verdict: 'comment', body: 'Go' }]);
    await write('Goo');
    page.setVisible(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(kept()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(kept()).toHaveLength(2);
  });

  it('is not told to the page that says it, nor again after a refresh', async () => {
    const { page, reviewer, turn, write } = await openWindow(world(), []);
    const before = turn();
    page.posted.length = 0;
    await write('Good');
    await reviewer.refresh();
    await reviewer.flush();
    await reviewer.refresh();
    expect(page.posted.filter(({ kind }) => kind === 'draft')).toEqual([]);
    expect(turn()).toBe(before);
    page.say({ kind: 'ready' });
    expect(page.posted.filter(({ kind }) => kind === 'draft')).toEqual([
      { kind: 'draft', turn: before, verdict: 'comment', message: 'Good' },
    ]);
  });

  it('is that of the account, and what was said before the change is of nobody', async () => {
    const github = world();
    const { form, kept, press, reviewer, send, turn, write } = await openWindow(
      github,
      [TICK],
    );
    await write('By me', 'approve');
    const before = turn();
    github.now.viewer = 'other';
    await reviewer.refresh();
    expect(form()).toEqual(['comment', '']);
    // Both were on their way when the answer came.
    await press({
      ...{ kind: 'draft', turn: before, verdict: 'approve' },
      message: 'By me too',
    });
    await press({ kind: 'send', turn: before });
    await reviewer.flush();
    expect(form()).toEqual(['comment', '']);
    expect(github.asked).toEqual([]);
    expect(JSON.stringify(kept())).not.toContain('By me too');
    await send();
    expect(github.sent).toEqual([]);
    github.now.viewer = 'me';
    await reviewer.refresh();
    expect(form()).toEqual(['approve', 'By me']);
  });

  it('shows what another window wrote since, and gives back what it had', async () => {
    const github = world();
    const { files, form, reviewer, send, write } = await openWindow(github, []);
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    warn.mockResolvedValue({ title: 'Copy Text' });
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    await write('Of this window');
    await reviewer.flush();
    await files.append(OWNER, [GOOD]);
    // What the user did not see is not sent.
    await send();
    expect(github.asked).toEqual([]);
    expect(form()).toEqual(['approve', 'Good']);
    expect(String(warn.mock.calls[0]?.[0])).toContain('another window');
    await vi.waitFor(() =>
      expect(copied).toHaveBeenCalledWith('Of this window'),
    );
    await send();
    expect(github.sent).toMatchObject([{ review: { body: 'Good' } }]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['has not been read here since', false],
    ['could not be read here', true],
  ])('gives back a text that %s, when it writes over it', async (_, fails) => {
    const files = memoryFiles();
    const { read } = files;
    let isBroken = fails;
    files.read = async (owner) => {
      if (isBroken) {
        throw new Error('EMFILE');
      }
      return read(owner);
    };
    const { form, reviewer, write } = await openWindow(world(), [], files);
    isBroken = false;
    await files.append(OWNER, [{ ...GOOD, body: 'Half an hour of work' }]);
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    warn.mockResolvedValue({ title: 'Copy Text' });
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    await write('', 'approve');
    await reviewer.flush();
    await write('More', 'approve');
    await reviewer.flush();
    expect(copied.mock.calls).toEqual([['Half an hour of work']]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(form()).toEqual(['approve', 'More']);
  });

  it('gives back a text that a refresh reads while something else is written here', async () => {
    const github = world();
    const files = memoryFiles();
    const answer = Promise.withResolvers<void>();
    let isSlow = false;
    const { form, reviewer, write } = await openWindow(github, [], files, {
      openedPull: async (...asked) => {
        await (isSlow ? answer.promise : undefined);
        return github.answers.openedPull!(...asked);
      },
    });
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    await files.append(OWNER, [{ ...GOOD, body: 'Half an hour of work' }]);
    isSlow = true;
    const refreshing = reviewer.refresh();
    await write('H');
    answer.resolve();
    await refreshing;
    await write('Hi');
    await reviewer.flush();
    await reviewer.refresh();
    expect(form()).toEqual(['comment', 'Hi']);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('gives nothing back that this window writes itself on a slow disk', async () => {
    const files = memoryFiles();
    const { append } = files;
    files.append = async (...asked) => {
      await new Promise((done) => setTimeout(done, 20));
      await append(...asked);
    };
    const { form, reviewer, write } = await openWindow(world(), [], files);
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    await write('Go');
    const first = reviewer.flush();
    await new Promise((done) => setTimeout(done, 5));
    await write('Good');
    await Promise.all([first, reviewer.flush()]);
    expect(form()).toEqual(['comment', 'Good']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('that cannot be written is told once while that of another pull request is', async () => {
    const files = memoryFiles();
    const { append } = files;
    files.append = async (owner, more) => {
      if (owner.number === 1) {
        throw new Error('EACCES');
      }
      await append(owner, more);
    };
    const { press, write } = await openWindow(world(), [], files);
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    vi.useFakeTimers();
    for (const [number, text] of [
      ...([[1, 'One']] as const),
      ...([
        [2, 'T'],
        [2, 'Tw'],
        [2, 'Two'],
      ] as const),
    ]) {
      await press({ kind: 'back' });
      await press({ kind: 'start', number });
      await write(text);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('keeps an empty first line while other things are told', async () => {
    const { form, tick, turn, write } = await openWindow(world(), [TICK]);
    const before = turn();
    await write('\n');
    await tick(true, 'a.txt');
    expect(turn()).toBe(before);
    await write('\nHm');
    expect(form()).toEqual(['comment', '\nHm']);
  });

  it('is written down and sent though that of another pull request cannot be', async () => {
    const files = memoryFiles();
    const { append } = files;
    files.append = async (owner, more) => {
      if (owner.number === 1) {
        throw new Error('EACCES');
      }
      await append(owner, more);
    };
    const github = world();
    const made = await openWindow(github, [], files);
    await made.press({ kind: 'back' });
    await made.press({ kind: 'start', number: 1 });
    await made.write('One');
    await made.press({ kind: 'back' });
    await made.press({ kind: 'start', number: 2 });
    await made.write('Two');
    await expect(made.reviewer.flush()).rejects.toThrow('EACCES');
    expect(made.kept()).toEqual([
      { op: 'draft', verdict: 'comment', body: 'Two' },
    ]);
    await made.send();
    expect(github.sent).toMatchObject([{ review: { body: 'Two' } }]);
  });

  it('gives nothing back that was sent, empty or the same', async () => {
    const files = memoryFiles();
    const github = world();
    const one = await openWindow(github, [GOOD], files);
    vi.restoreAllMocks();
    const two = await openWindow(github, [], files);
    const warn = vi.spyOn(vscode.window, 'showWarningMessage');
    await files.append(OWNER, [{ ...GOOD, body: 'Good\n' }]);
    await one.reviewer.refresh();
    expect(one.form()).toEqual(['approve', 'Good\n']);
    await two.send();
    await one.reviewer.refresh();
    expect(one.form()).toEqual(['comment', '']);
    await files.append(OWNER, [{ ...GOOD, body: 'New' }]);
    await one.reviewer.refresh();
    expect(one.form()).toEqual(['approve', 'New']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('that cannot be written down is told once and stays', async () => {
    const files = memoryFiles();
    const { append } = files;
    const state = { isFull: true };
    files.append = async (...asked) => {
      if (state.isFull) {
        throw new Error('ENOSPC');
      }
      await append(...asked);
    };
    const { form, kept, write } = await openWindow(world(), [], files);
    const say = vi.spyOn(vscode.window, 'showInformationMessage');
    vi.useFakeTimers();
    await write('Good');
    await vi.advanceTimersByTimeAsync(500);
    await write('Good!');
    await vi.advanceTimersByTimeAsync(500);
    expect(say.mock.calls.flat()).toEqual([
      expect.stringContaining('could not be kept'),
    ]);
    expect(form()).toEqual(['comment', 'Good!']);
    state.isFull = false;
    await write('Good.');
    await vi.advanceTimersByTimeAsync(500);
    expect(kept()).toEqual([
      { op: 'draft', verdict: 'comment', body: 'Good.' },
    ]);
  });
});
