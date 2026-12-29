// filid:contract AC-blame-view-watch-set
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RepoChange } from '@plumbline/core/tools/repo';
import { createWatchSet } from '../lib/documents/createWatchSet';
import { WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';

const NOTHING: RepoChange = {
  ...{ head: false, refs: false, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};

describe('the watches of the lenses', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setUp = () => {
    const told = new Map<string, (change: RepoChange) => void>();
    const heard: string[] = [];
    const lines: string[] = [];
    const set = createWatchSet(
      {
        watch: ({ gitDir }, on) => {
          told.set(gitDir, on);
          return {
            check: () => undefined,
            dispose: () => told.delete(gitDir),
          };
        },
        log: (line) => lines.push(line),
        locator: {
          locate: async () => ({ ok: true, value: undefined }),
          known: () => undefined,
          onKnown: () => ({ dispose: () => undefined }),
          forget: (gitDir) => heard.push(`forget ${gitDir}`),
        },
        resetKeys: ({ gitDir }) => heard.push(`reset ${gitDir}`),
      },
      (gitDir) => heard.push(`change ${gitDir}`),
    );
    const tell = (change: Partial<RepoChange>, gitDir = WORKTREE.gitDir) =>
      told.get(gitDir)?.({ ...NOTHING, ...change });
    return { set, told, heard, lines, tell };
  };

  it('log once that a watch stopped and that it is back, and keep it', () => {
    const { set, told, heard, lines, tell } = setUp();
    set.ensure(WORKTREE);
    const [watch] = told.values();
    tell({ stopped: true });
    tell({ stopped: true, refs: true });
    tell({ stopped: true, head: true });
    set.ensure(WORKTREE);
    expect([...told.values()]).toEqual([watch]);
    tell({});
    tell({ refs: true });
    expect(lines).toEqual([
      'watch stopped; HEAD and reference changes are seen up to a minute late',
      'watch opened again',
    ]);
    // Only what changed makes anything be read again.
    expect(heard).toEqual(Array(3).fill('change /repo/.git'));
    expect(set.changes().count).toBe(3);
  });

  it('end with their folder, and are made anew when it is back', () => {
    const { set, told, heard, tell } = setUp();
    set.ensure(WORKTREE);
    tell({ gone: true });
    expect([told.size, heard]).toEqual([
      ...[0, ['forget /repo/.git', 'change /repo/.git']],
    ]);
    set.ensure(WORKTREE);
    expect(told.size).toBe(1);
  });
});
