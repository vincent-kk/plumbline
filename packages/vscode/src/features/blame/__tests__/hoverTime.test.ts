// filid:contract AC-blame-view-hover-time
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { LineDiff } from '@plumbline/core/tools/blame-engine/history';
import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { POLICY } from '../constants/policy';
import { createBlameAlone } from './helpers/createBlameAlone';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createCommitReads } from '#vscode/tools/commit-facts/lib/reads/createCommitReads';
import { createHoverReads } from '../lib/hover/reads/createHoverReads';
import { within } from '../lib/hover/reads/within';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const MESSAGE = `Revert "x"\n\nThis reverts commit ${OLD}.\n`;
const INFO: CommitInfo = {
  authorName: 'Ann Example',
  authorMail: 'ann@example.invalid',
  authorTime: 1,
  summary: 'Revert "x"',
};
const TOKEN = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};
const FAILED = { ok: false, error: { kind: 'cancelled' } } as const;
type Read<T> = Result<T, GitError>;

/** A read a test answers by hand, and how often it was asked for. */
const heldRead = <T>() => {
  const answers: ((value: Read<T>) => void)[] = [];
  const read = () =>
    new Promise<Read<T>>((resolve) => void answers.push(resolve));
  return { read, answers };
};

/** The reads of the hover with those of the commits, which the blame forget and end together. */
const readsOf = (deps: Parameters<typeof createCommitReads>[0]) => {
  const commits = createCommitReads(deps);
  const hover = createHoverReads(deps, commits);
  return {
    of: hover.of,
    forget: (wt: RepoWorktree) =>
      [commits, hover].forEach((one) => one.forget(wt)),
    dispose: () => [commits, hover].forEach((one) => one.dispose()),
  };
};

describe('the time the hover takes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** A hover over a blamed line whose reads the test answers. */
  const setup = async () => {
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const fake = fakeDependencies(HEAD);
    const message = heldRead<string>();
    const names = heldRead<Map<Sha, CommitInfo>>();
    const change = heldRead<LineDiff | undefined>();
    const state = { areNamesHeld: false };
    const resolves: (AbortSignal | undefined)[] = [];
    const document = new FakeDocument('/repo/a.txt', 'one\n');
    const editor = new FakeEditor(document, 0);
    showEditors([editor]);
    const blame = createBlameAlone({
      ...fake.deps,
      commits: {
        read: async () =>
          state.areNamesHeld
            ? names.read()
            : { ok: true, value: new Map([[HEAD, INFO]]) },
      },
      history: {
        ...fake.deps.history,
        readBody: message.read,
        readLineDiff: change.read,
        resolveCommitId: async (_wt, id, signal) => {
          resolves.push(signal);
          return { ok: true, value: id };
        },
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer(answerOf(HEAD, 1));
    await vi.advanceTimersByTimeAsync(0);
    fire('selection', { textEditor: editor });
    await vi.advanceTimersByTimeAsync(0);
    /** Asks for the hover; `text` stays `waiting` until it answers. */
    const ask = () => {
      const shown = { text: 'waiting' as string | undefined };
      const at = new vscode.Position(0, 3);
      void Promise.resolve(
        register.mock.calls[0]![1].provideHover(document, at, TOKEN),
      ).then((hover) => {
        const [content] = hover?.contents ?? [];
        shown.text =
          typeof content === 'object' && 'value' in content
            ? content.value
            : undefined;
      });
      return shown;
    };
    return { ask, change, fake, blame, message, names, resolves, state };
  };

  it('is 150 ms while the message is late, which the next one has at once', async () => {
    const { ask, change, blame, message, resolves } = await setup();
    const first = ask();
    change.answers[0]?.({ ok: true, value: undefined });
    await vi.advanceTimersByTimeAsync(POLICY.hoverLocalReadMs - 1);
    expect(first.text).toBe('waiting');
    await vi.advanceTimersByTimeAsync(2);
    expect(first.text).toContain('Ann Example');
    expect(first.text).not.toContain('bbbbbbb');
    message.answers[0]?.({ ok: true, value: MESSAGE });
    const second = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.text).toContain('bbbbbbb');
    expect(message.answers).toHaveLength(1);
    blame.dispose();
    expect(resolves.map((signal) => signal?.aborted)).toEqual([true]);
  });

  it('is 300 ms without the names, and then there is no hover', async () => {
    const { ask, change, blame, message, names, state } = await setup();
    state.areNamesHeld = true;
    const first = ask();
    change.answers[0]?.({ ok: true, value: undefined });
    message.answers[0]?.({ ok: true, value: '' });
    await vi.advanceTimersByTimeAsync(POLICY.hoverAnswerMs - 1);
    expect(first.text).toBe('waiting');
    await vi.advanceTimersByTimeAsync(2);
    expect(first.text).toBeUndefined();
    names.answers.forEach((answer) =>
      answer({ ok: true, value: new Map([[HEAD, INFO]]) }),
    );
    const asked = names.answers.length;
    const second = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.text).toContain('Ann Example');
    expect(names.answers).toHaveLength(asked);
    blame.dispose();
  });

  it('is spent again on a read that failed', async () => {
    const { ask, change, blame, message } = await setup();
    const first = ask();
    change.answers[0]?.({ ok: true, value: undefined });
    message.answers[0]?.(FAILED);
    await vi.advanceTimersByTimeAsync(0);
    expect(first.text).toContain('Ann Example');
    const second = ask();
    change.answers[1]?.({ ok: true, value: undefined });
    message.answers[1]?.({ ok: true, value: MESSAGE });
    await vi.advanceTimersByTimeAsync(0);
    expect(second.text).toContain('bbbbbbb');
    blame.dispose();
  });

  it('is 150 ms while the changed line is late', async () => {
    const { ask, change, blame, message } = await setup();
    const first = ask();
    message.answers[0]?.({ ok: true, value: '' });
    await vi.advanceTimersByTimeAsync(POLICY.hoverLocalReadMs + 1);
    expect(first.text).toContain('Ann Example');
    expect(first.text).not.toContain('diff');
    change.answers[0]?.({ ok: true, value: { added: 'const lean = 1;' } });
    const second = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.text).toContain('+ const lean = 1;');
    blame.dispose();
  });

  it('does not end before what is there already was seen', async () => {
    const read = new Promise<string>((resolve) => {
      // Runs in the turn after the one in which the time was up.
      setTimeout(() => setTimeout(() => resolve('there'), 0), 300);
    });
    const waited = within(read, 300);
    await vi.advanceTimersByTimeAsync(302);
    expect(await waited).toBe('there');
  });

  it('is spent again on a read that threw, which takes no more than its part', async () => {
    const { deps } = fakeDependencies(HEAD);
    const state = { isBroken: true };
    const read = <T>(value: T) => {
      if (state.isBroken) {
        throw new Error('spawn');
      }
      return Promise.resolve({ ok: true as const, value });
    };
    const reads = readsOf({
      commits: { read: async () => read(new Map([[HEAD, INFO]])) },
      history: {
        ...deps.history,
        readBody: () => read('Fix'),
        readLineDiff: () => Promise.reject(new Error('spawn')),
      },
    });
    const origin = { commit: HEAD, path: Buffer.from('a.txt'), line: 1 };
    const all = async () => {
      const { info, message, commits, change } = reads.of(
        WORKTREE,
        origin,
        true,
      );
      return Promise.all([info, message, commits, change]);
    };
    expect(await all()).toEqual([undefined, undefined, new Map(), undefined]);
    state.isBroken = false;
    expect(await all()).toEqual([INFO, 'Fix', new Map(), undefined]);
  });

  it('is saved for the lines asked for last, and not spent on the others', async () => {
    const asked: number[] = [];
    const signals = new Map<number, AbortSignal | undefined>();
    const messages: (AbortSignal | undefined)[] = [];
    const { deps } = fakeDependencies(HEAD);
    const reads = readsOf({
      commits: {
        read: async () => ({ ok: true, value: new Map([[HEAD, INFO]]) }),
      },
      history: {
        ...deps.history,
        readLineDiff: async (_wt, { line }, signal) => {
          asked.push(line);
          signals.set(line, signal);
          return { ok: true, value: undefined };
        },
        readBody: async (_wt, _commit, signal) => {
          messages.push(signal);
          return { ok: true, value: '' };
        },
      },
    });
    const read = async (line: number) => {
      const origin = { commit: HEAD, path: Buffer.from('a.txt'), line };
      await Promise.all(Object.values(reads.of(WORKTREE, origin, true)));
      await vi.advanceTimersByTimeAsync(0);
    };
    const lines = Array.from(
      { length: POLICY.hoverReadsKept + 1 },
      (_, at) => at + 1,
    );
    for (const line of [...lines.slice(0, -1), 1, ...lines.slice(-1)]) {
      await read(line);
    }
    expect(asked).toEqual(lines);
    await read(1);
    expect(asked).toEqual(lines);
    expect([1, 2, 3].map((line) => signals.get(line)?.aborted)).toEqual([
      false,
      true,
      false,
    ]);
    // The lines are of one commit, whose message is read once.
    expect(messages).toHaveLength(1);
    await read(2);
    expect(asked).toEqual([...lines, 2]);
    // A fetch may have brought a commit that a message names.
    reads.forget(WORKTREE);
    await read(2);
    expect(asked).toEqual([...lines, 2, 2]);
    expect(messages[0]?.aborted).toBe(true);
    reads.dispose();
    expect(signals.get(2)?.aborted).toBe(true);
    expect(messages[1]?.aborted).toBe(true);
  });

  it('is not saved once the references changed', async () => {
    const { ask, change, fake, blame, message } = await setup();
    ask();
    message.answers[0]?.({ ok: true, value: '' });
    change.answers[0]?.({ ok: true, value: undefined });
    await vi.advanceTimersByTimeAsync(0);
    ask();
    expect(message.answers).toHaveLength(1);
    fake.change({ refs: true });
    ask();
    expect(message.answers).toHaveLength(2);
    blame.dispose();
  });
});
