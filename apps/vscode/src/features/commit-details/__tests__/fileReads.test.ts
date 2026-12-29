// filid:contract AC-commit-details-reads
import { describe, expect, it } from 'vitest';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { createFileReads } from '../lib/reads/createFileReads';

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];

describe('the reads of files', () => {
  it('remember a failure until another commit, a change of the repository or a new look', async () => {
    const { deps } = fakeDependencies(A);
    const started: string[] = [];
    const reads = createFileReads({
      history: {
        ...deps.history,
        readFiles: async (_wt, commit) => {
          started.push(commit);
          return { ok: false, error: { kind: 'cancelled' } };
        },
      },
    });
    const ask = (commit: string) =>
      reads.of({ kind: 'commit', worktree: WORKTREE, commit });
    await ask(A);
    await ask(A);
    expect(started).toEqual([A]);
    reads.forget(WORKTREE);
    await ask(A);
    expect(started).toEqual([A, A]);
    await ask(B);
    await ask(A);
    expect(started).toEqual([A, A, B, A]);
    // Nobody saw the answer any more; whoever looks again wants another try.
    reads.end();
    await ask(A);
    expect(started).toEqual([A, A, B, A, A]);
  });

  it('have the lines when somebody sees them, and leave a list alone that has them', async () => {
    const { deps } = fakeDependencies(A);
    const started: {
      asked: string;
      signal: AbortSignal | undefined;
      answer(): void;
    }[] = [];
    const seen = { lines: false };
    const reads = createFileReads(
      {
        history: {
          ...deps.history,
          readFiles: (_wt, commit, _limit, { countsLines, signal } = {}) =>
            new Promise((done) =>
              started.push({
                ...{ asked: `${commit[0]} ${countsLines}`, signal },
                answer: () =>
                  done({ ok: true, value: { files: [], total: 0 } }),
              }),
            ),
        },
      },
      () => seen.lines,
    );
    const ask = (commit: string) =>
      void reads.of({ kind: 'commit', worktree: WORKTREE, commit });
    const all = () => started.map(({ asked }) => asked);
    ask(A);
    ask(A);
    expect(all()).toEqual(['a false']);
    seen.lines = true;
    ask(A);
    expect(all()).toEqual(['a false', 'a true']);
    // `Commit Details` waits for the first one still.
    expect(started.map(({ signal }) => signal?.aborted)).toEqual([
      false,
      false,
    ]);
    seen.lines = false;
    ask(A);
    expect(all()).toHaveLength(2);
    started[0]?.answer();
    await new Promise(setImmediate);
    ask(B);
    // The one that had ended is kept, and the other one is ended.
    expect(started.map(({ signal }) => signal?.aborted)).toEqual([
      ...[false, true, false],
    ]);
    ask(A);
    expect(all()).toEqual(['a false', 'a true', 'b false']);
    reads.end();
    expect(started[2]?.signal?.aborted).toBe(true);
    seen.lines = true;
    ask(B);
    seen.lines = false;
    ask(B);
    expect(all().slice(3)).toEqual(['b true']);
  });
});
