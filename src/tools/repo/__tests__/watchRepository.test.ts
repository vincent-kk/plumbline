// filid:contract AC-repo-watch
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readGraphChanges } from '@apps/graph/data';
import { testRunner } from '@tests/helpers/countingRunner';
import type { TestRepository } from '@tests/helpers/testRepository';
import type { RepoChange, RepoWorktree } from '../types/repoWorktree';
import {
  createHearing,
  heardBy,
  HEARING_LIMIT,
  Unheard,
} from './helpers/hearing';
import { seedUnheard } from './helpers/seedUnheard';
import { untilOld } from './helpers/untilOld';
import { createChangeGate } from '../lib/watch/createChangeGate';
import { readWatchedStates } from '../lib/watch/readWatchedState';

/** Longer than events gather and a look at a small repository takes. */
const GATHERED_MS = 250;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What some changes tell, taken together: the events of one command can come in several. */
const flagsOf = (changes: readonly RepoChange[]) =>
  (['head', 'refs', 'shallow', 'grafts', 'gone'] as const).filter((flag) =>
    changes.some((change) => change[flag]),
  );

/** Starts a watch and sees that it is open. */
const observe = async (wt: RepoWorktree) => {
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

const worktreeOf = (
  root: string,
  gitDir: string,
  commonDir = gitDir,
): RepoWorktree => ({
  root,
  gitDir,
  commonDir,
  partialClone: false,
});

describe('the watch of a repository on real git', HEARING_LIMIT, () => {
  let repository: TestRepository | undefined;
  let watches: { dispose(): void }[] = [];
  const cleanUp = () => {
    watches.forEach((watch) => watch.dispose());
    watches = [];
    repository?.dispose();
    repository = undefined;
  };
  afterEach(cleanUp);
  const heard = heardBy(cleanUp);
  const observed = async (wt: RepoWorktree) => {
    const watch = await observe(wt);
    watches.push(watch);
    return watch;
  };

  const seeded = (...given: Parameters<typeof seedUnheard>) =>
    (repository = seedUnheard(...given));
  const linkedOf = (repo: TestRepository) =>
    worktreeOf(
      repo.sibling('linked'),
      path.join(repo.root, '.git/worktrees/linked'),
      path.join(repo.root, '.git'),
    );

  it(
    'sees a commit as a reference change',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      repo.write('a.txt', 'b\n');
      repo.commit('second');
      const told = await watch.told('refs/heads/main');
      expect(told).toContain('refs');
      expect(told).not.toContain('gone');
    }),
  );

  it(
    'sees checkout -b as a HEAD and reference change',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      repo.run(['checkout', '-q', '-b', 'topic']);
      expect(await watch.told('HEAD', 'refs/heads/topic')).toEqual([
        ...['head', 'refs'],
      ]);
    }),
  );

  it(
    'sees a branch in folders that are new with it',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      repo.run(['update-ref', 'refs/heads/a/b/c', repo.head()]);
      expect(await watch.told('refs/heads/a/b/c')).toEqual(['refs']);
    }),
  );

  it(
    'sees update-ref of a remote reference',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      repo.run(['update-ref', 'refs/remotes/origin/main', repo.head()]);
      expect(await watch.told('refs/remotes/origin/main')).toEqual(['refs']);
    }),
  );

  it(
    'sees a commit in a reftable repository',
    heard(async () => {
      const repo = seeded({ refFormat: 'reftable' });
      expect(fs.existsSync(path.join(repo.root, '.git/reftable'))).toBe(true);
      const watch = await observed(repo.worktree());
      repo.write('a.txt', 'b\n');
      repo.commit('second');
      expect(await watch.told('reftable/tables.list')).toEqual([
        'head',
        'refs',
      ]);
    }),
  );

  it(
    'sees a branch switch in a linked worktree of a reftable repository',
    heard(async () => {
      const repo = seeded({ refFormat: 'reftable', isLinked: true });
      const watch = await observed(linkedOf(repo));
      repo.run(['checkout', '-q', '--detach'], { cwd: repo.sibling('linked') });
      expect(
        await watch.told('worktrees/linked/reftable/tables.list'),
      ).toContain('head');
    }),
  );

  it(
    'tells a linked worktree its own HEAD change and not the main worktree',
    heard(async () => {
      const repo = seeded({ isLinked: true });
      const linked = await observed(linkedOf(repo));
      const main = await observed(repo.worktree());
      repo.run(['checkout', '-q', '--detach'], { cwd: repo.sibling('linked') });
      const head = 'worktrees/linked/HEAD';
      expect(await linked.told(head)).toContain('head');
      // Which branch is taken elsewhere changed.
      expect(await main.told(head)).toEqual(['refs']);
    }),
  );

  it(
    'sees the shallow and info/grafts files',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      fs.writeFileSync(
        path.join(repo.root, '.git/shallow'),
        `${repo.head()}\n`,
      );
      expect(await watch.told('shallow')).toEqual(['shallow']);
      fs.mkdirSync(path.join(repo.root, '.git/info'), { recursive: true });
      fs.writeFileSync(
        path.join(repo.root, '.git/info/grafts'),
        `${repo.head()}\n`,
      );
      expect(await watch.told('info/grafts')).toEqual(['shallow', 'grafts']);
    }),
  );

  it.each([
    ['the main worktree', 'index'],
    ['a linked worktree', 'worktrees/linked/index'],
  ])(
    'tells apart that the index of %s was written, and of no other',
    heard(async (_: string, file: string) => {
      const repo = seeded({ isLinked: true });
      const main = await observed(repo.worktree());
      const linked = await observed(linkedOf(repo));
      const [own, other, root] =
        file === 'index'
          ? [main, linked, repo.root]
          : [linked, main, repo.sibling('linked')];
      fs.writeFileSync(path.join(root, 'a.txt'), 'b\n');
      repo.run(['add', 'a.txt'], { cwd: root });
      expect(await own.told(file)).toEqual([]);
      expect(await other.told(file)).toEqual([]);
      expect(own.index.writes).toBeGreaterThan(0);
      expect(other.index.writes).toBe(0);
    }),
  );

  it(
    'hears nothing of the index when it is only read',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      const index = path.join(repo.root, '.git/index');
      const before = fs.statSync(index);
      // git would note the new time in the index, if it may.
      fs.utimesSync(path.join(repo.root, 'a.txt'), 1, 1);
      await readGraphChanges(testRunner(), repo.worktree());
      // The proof that needs no event: git writes another file and puts it in the place of this one.
      const { ino, mtimeMs } = fs.statSync(index);
      expect([ino, mtimeMs]).toEqual([before.ino, before.mtimeMs]);
      fs.writeFileSync(path.join(repo.root, '.git/later'), '');
      expect(await watch.told('later')).toEqual([]);
      expect(watch.index.writes).toBe(0);
    }),
  );

  it(
    'stays quiet for object writes',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      const input = 'loose object\n';
      const id = repo.text(['hash-object', '-w', '--stdin'], { input });
      // The watch heard of it, and told nothing.
      const file = `objects/${id.slice(0, 2)}/${id.slice(2)}`;
      expect(await watch.told(file)).toEqual([]);
      expect(watch.changes).toEqual([]);
    }),
  );

  it(
    'stays quiet after dispose',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      const other = await observed(repo.worktree());
      watch.dispose();
      // The one that goes on hears nothing for a moment when another is closed.
      await other.hearing.mark();
      repo.write('a.txt', 'b\n');
      repo.commit('second');
      // One that goes on heard of it.
      expect(await other.told('refs/heads/main')).toContain('refs');
      expect([watch.changes, watch.index.writes]).toEqual([[], 0]);
      expect(watch.hearing.names).not.toContain('refs/heads/main');
    }),
  );

  it(
    'hears of a repository that was deleted and made anew at once',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      fs.rmSync(path.join(repo.root, '.git'), { recursive: true });
      repo.run(['init', '-q', '-b', 'main']);
      repo.commit('Anew');
      // It goes on writing until the watch hears of it, which one of the old folder never does.
      await watch.hearing.mark();
      expect(await watch.told()).toEqual(expect.arrayContaining(['refs']));
      watch.changes.length = 0;
      repo.run(['branch', 'later']);
      expect(await watch.told('refs/heads/later')).toEqual(['refs']);
    }),
  );

  it(
    'reports a git folder that vanished',
    heard(async () => {
      const repo = seeded();
      const watch = await observed(repo.worktree());
      const { size } = watch.hearing.names;
      fs.rmSync(path.join(repo.root, '.git'), { recursive: true, force: true });
      await vi
        .waitFor(() => expect(flagsOf(watch.changes)).toContain('gone'), {
          timeout: 3_000,
        })
        .catch((error: unknown) => {
          throw watch.hearing.names.size === size
            ? new Unheard('of .git')
            : error;
        });
    }),
  );
});
