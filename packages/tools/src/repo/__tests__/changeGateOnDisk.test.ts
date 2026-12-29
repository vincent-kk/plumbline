// filid:contract AC-repo-change-gate-disk
import { afterEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import {
  createChangeGate,
  type ChangeGate,
} from '../lib/watch/createChangeGate';
import type { RepoChange } from '../types/repoWorktree';
import { createHearing, heardBy, HEARING_LIMIT } from './helpers/hearing';
import { seedUnheard } from './helpers/seedUnheard';
import { untilOld } from './helpers/untilOld';

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe('a gate in front of a real watch', HEARING_LIMIT, () => {
  let repository: TestRepository | undefined;
  let gate: ChangeGate | undefined;
  const cleanUp = () => {
    gate?.dispose();
    repository?.dispose();
    [gate, repository] = [undefined, undefined];
  };
  afterEach(cleanUp);
  const heardAll = heardBy(cleanUp);

  const setUp = async () => {
    const repo = seedUnheard({}, (made) => made.run(['branch', 'side']));
    repository = repo;
    const wt = repo.worktree();
    const hearing = createHearing(wt.commonDir);
    const heard: RepoChange[] = [];
    /** What the system told and the watch has not heard yet. How late that is differs by seconds, so the test decides it. */
    const waiting: (() => void)[] = [];
    const made = createChangeGate({
      open: (folder, options, tell) =>
        hearing.open(folder, options, (event, name) => {
          waiting.push(() => tell(event, name));
        }),
      onFailure: (error) => {
        throw error;
      },
    });
    gate = made;
    await untilOld();
    made.watch(wt, (change) => heard.push(change));
    await hearing.mark(() => heard.some(({ stopped }) => stopped));
    expect(heard).toEqual([]);
    return {
      ...{ heard, repo },
      hold: () => made.hold(wt.commonDir),
      /** Waits until the system told of a file, and gives what has the watch hear all that came by then. */
      eventsOf: async (file: string) => {
        await hearing.hear(file);
        hearing.names.clear();
        return () => waiting.splice(0).forEach((tell) => tell());
      },
    };
  };

  it(
    'tells once of each operation, as soon as it ended',
    heardAll(async () => {
      const { eventsOf, heard, hold, repo } = await setUp();
      for (const [file, ...args] of [
        ['HEAD', 'checkout', '-q', 'side'],
        ['refs/heads/side', 'commit', '-q', '--allow-empty', '-m', 'Two'],
        ['refs/heads/renamed', 'branch', '-m', 'side', 'renamed'],
        ['HEAD', 'checkout', '-q', 'main'],
      ] as const) {
        const release = hold();
        repo.run(args);
        const tellAll = await eventsOf(file);
        await release(true);
        expect(heard, args.join(' ')).toHaveLength(1);
        // As the last ones come: when the operation is over and was told.
        tellAll();
        await pause(300);
        expect(heard.splice(0), args.join(' ')).toHaveLength(1);
      }
    }),
  );

  it(
    'tells of a commit in a terminal right after an operation',
    heardAll(async () => {
      const { eventsOf, heard, hold, repo } = await setUp();
      const release = hold();
      repo.run(['checkout', '-q', 'side']);
      await release(true);
      heard.length = 0;
      repo.run(['commit', '-q', '--allow-empty', '-m', 'Two']);
      (await eventsOf('refs/heads/side'))();
      await expect.poll(() => heard.some(({ refs }) => refs)).toBe(true);
    }),
  );
});
