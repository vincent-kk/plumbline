import { expect, vi } from 'vitest';
import type { RepoChange, RepoWorktree } from '../../types/repoWorktree';
import { createChangeGate } from '../../lib/watch/createChangeGate';
import { readWatchedStates } from '../../lib/watch/readWatchedState';
import { createHearing } from './hearing';
import { untilOld } from './untilOld';

/** Longer than events gather and a look at a small repository takes. */
const GATHERED_MS = 250;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What some changes tell, taken together: the events of one command can come in several. */
export const flagsOf = (changes: readonly RepoChange[]) =>
  (['head', 'refs', 'shallow', 'grafts', 'gone'] as const).filter((flag) =>
    changes.some((change) => change[flag]),
  );

/** Starts a watch and sees that it is open. */
export const observe = async (wt: RepoWorktree) => {
  const changes: RepoChange[] = [];
  const index = { writes: 0 };
  const hearing = createHearing(wt.commonDir);
  let looks = 0;
  const gate = createChangeGate({
    open: hearing.open,
    readFiles: (all) => readWatchedStates(all).finally(() => (looks += 1)),
    onFailure: (error) => {
      throw error;
    },
  });
  await untilOld();
  gate.watch(
    wt,
    (change) => changes.push(change),
    () => (index.writes += 1),
  );
  const isStopped = () => changes.some(({ stopped }) => stopped);
  await hearing.mark(isStopped);
  // One without a name that came until now is of no write of the test.
  hearing.names.delete(null);
  // From then on the files are known.
  await vi.waitFor(() => expect(looks).toBeGreaterThan(0));
  if (isStopped()) {
    // No wait would help: a sandbox, or a system out of watches, refuses to open one.
    throw new Error('the system refused to watch the folder');
  }
  return {
    ...{ changes, hearing, index },
    /** Waits until the watch heard of these files, and gives all that it told since it was opened. */
    told: async (...wanted: readonly string[]) => {
      await hearing.hear(...wanted);
      await pause(GATHERED_MS);
      return flagsOf(changes);
    },
    dispose: () => gate.dispose(),
  };
};
