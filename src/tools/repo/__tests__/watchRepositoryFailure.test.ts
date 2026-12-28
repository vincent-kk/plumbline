// filid:contract AC-repo-watch-failure
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@tests/helpers/testRepository';
import {
  createChangeGate,
  type ChangeGate,
  type WorktreeWatch,
} from '../lib/watch/createChangeGate';
import { watchFolder, type OpenWatch } from '../lib/watch/utils/watchFolder';
import type { RepoChange } from '../types/repoWorktree';
import { untilOld } from './helpers/untilOld';

/** A watch that hears of nothing, unless a test makes it. */
class SilentWatch extends EventEmitter {
  isClosed = false;
  close() {
    this.isClosed = true;
  }
  constructor(readonly tell: (event: string, name: string | null) => void) {
    super();
  }
}

const QUIET = { head: false, refs: false, shallow: false, grafts: false };
const NOTHING = { ...QUIET, gone: false, stopped: false };
const LOST = { ...NOTHING, stopped: true };
const WAITS = [100, 160, 220];
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

describe('a watch that the system does not keep', () => {
  let repository: TestRepository;
  let gate: ChangeGate | undefined;
  let watch: WorktreeWatch | undefined;
  let changes: RepoChange[];
  /** What was opened, and when. */
  let opened: { watcher: SilentWatch; at: number }[];
  beforeEach(async () => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    await untilOld();
    changes = [];
    opened = [];
  });
  afterEach(() => {
    gate?.dispose();
    repository.dispose();
  });

  /** @param refuses - Whether the system refuses the watch of a number, counted from 0. */
  const start = (
    refuses: (count: number) => boolean,
    throws = false,
    onChange: () => void = () => undefined,
    retryMs: readonly number[] = WAITS,
  ) => {
    const open: OpenWatch = (_folder, _options, tell) => {
      const isRefused = refuses(opened.length);
      const watcher = new SilentWatch(tell);
      opened.push({ watcher, at: performance.now() });
      if (isRefused && throws) {
        throw new Error('ENOSPC');
      }
      if (isRefused) {
        setTimeout(() => watcher.emit('error', new Error('EMFILE')), 5);
      }
      return watcher;
    };
    gate?.dispose();
    gate = createChangeGate({
      ...{ open, retryMs },
      onFailure: (error) => {
        throw error;
      },
    });
    watch = gate.watch(repository.worktree(), (one) => {
      changes.push(one);
      onChange();
    });
    return watch;
  };
  const until = (count: number) =>
    expect.poll(() => changes.length, { timeout: 5000 }).toBe(count);

  it.each([[false], [true]])(
    'is opened again, and finds what changed meanwhile (thrown: %s)',
    async (throws) => {
      start((count) => count === 0, throws);
      await until(1);
      expect(changes).toEqual([LOST]);
      repository.run(['branch', 'other']);
      const last = () => changes.at(-1)?.stopped;
      await expect.poll(last, { timeout: 5000 }).toBe(false);
      await pause(300);
      // That it is back can come with what changed, or after it.
      const found = changes.splice(0).slice(1);
      expect(found.filter(({ refs }) => refs)).toHaveLength(1);
      expect(found.some(({ head }) => head)).toBe(false);
      expect(opened[0]?.watcher.isClosed).toBe(!throws);
      // The new one hears of what follows.
      repository.run(['checkout', '-q', '--detach']);
      opened[1]?.watcher.tell('rename', 'HEAD');
      await until(1);
      expect(changes).toEqual([{ ...NOTHING, head: true }]);
    },
  );

  it('is looked after where none can be opened, and tells only what changed', async () => {
    start(() => true);
    await expect.poll(() => opened.length, { timeout: 5000 }).toBe(5);
    const times = opened.map(({ at }) => at);
    const waits = times.slice(1).map((at, index) => at - (times[index] ?? 0));
    WAITS.concat(220).forEach((wait, index) => {
      expect(waits[index]).toBeGreaterThanOrEqual(wait);
    });
    expect(changes).toEqual([LOST]);
    repository.run(['checkout', '-q', '-b', 'topic']);
    await until(2);
    expect(changes[1]).toEqual({ ...LOST, head: true, refs: true });
    fs.writeFileSync(`${repository.root}/.git/shallow`, '');
    await until(3);
    expect(changes[2]).toEqual({ ...LOST, shallow: true });
    // Whoever comes later is told as well.
    const late: RepoChange[] = [];
    repository.run(['worktree', 'add', '-q', repository.sibling('linked')]);
    const root = repository.sibling('linked');
    const common = `${repository.root}/.git`;
    gate?.watch(
      {
        ...{ root, commonDir: common, partialClone: false },
        gitDir: `${common}/worktrees/linked`,
      },
      (one) => late.push(one),
    );
    await expect.poll(() => late.length).toBe(1);
    expect(late[0]?.stopped).toBe(true);
  });

  it('is told of as lost to who listens later in the same worktree', async () => {
    // It is not tried again meanwhile, which would have the files looked at.
    start(() => true, false, undefined, [60_000]);
    await until(1);
    await pause(150);
    const late: RepoChange[] = [];
    gate?.watch(repository.worktree(), (one) => late.push(one));
    // Not only when the files are looked at after an opening.
    await expect.poll(() => late, { timeout: 1500 }).toEqual([LOST]);
  });

  it('is told of as back to all, also when somebody began to listen just before', async () => {
    start((count) => count === 0);
    await until(1);
    const release = gate?.hold(repository.worktree().commonDir);
    const late: RepoChange[] = [];
    // Nobody is told of anything until it is open again.
    gate?.watch(repository.worktree(), (one) => late.push(one));
    await expect.poll(() => opened.length).toBe(2);
    await pause(250);
    expect([changes, late]).toEqual([[LOST], []]);
    await release?.(false);
    expect([changes, late]).toEqual([[LOST, NOTHING], [NOTHING]]);
  });

  it('hides no change that comes while another one is told of', async () => {
    start(
      () => true,
      false,
      () => {
        if (changes.length === 2) {
          fs.writeFileSync(`${repository.root}/.git/shallow`, '');
        }
      },
    );
    await until(1);
    repository.run(['branch', 'other']);
    await until(3);
    expect(changes.slice(1)).toEqual([
      { ...LOST, refs: true },
      { ...LOST, shallow: true },
    ]);
  });

  it('is not opened again once it was closed or its folder is gone', async () => {
    start(() => true);
    await until(1);
    gate?.dispose();
    // Before the system refuses it.
    start(() => true);
    gate?.dispose();
    // The first one can have been opened again before that.
    const before = [opened.length, changes.length];
    await pause(400);
    expect([opened.length, changes.length]).toEqual(before);
    start(() => true);
    fs.rmSync(`${repository.root}/.git`, { recursive: true });
    await expect.poll(() => changes.at(-1)?.gone, { timeout: 5000 }).toBe(true);
    await pause(50);
    const { length } = opened;
    const heard = changes.length;
    await pause(400);
    expect([opened.length, changes.length]).toEqual([length, heard]);
  });

  it.each(['.git', String.raw`\\?\C:\made\up\.git`])(
    'whose folder is gone says so by the name %s, over and over on Windows, and is looked at once',
    (own) => {
      const folder = path.join(repository.root, '.git');
      const heard: (string | undefined)[] = [];
      let tell: Parameters<OpenWatch>[2] = () => undefined;
      const open: OpenWatch = (_folder, _options, on) => {
        tell = on;
        return new SilentWatch(on);
      };
      const close = watchFolder(
        folder,
        { recursive: true },
        { onEvent: (changed) => heard.push(changed), onTry: () => undefined },
        { open },
      );
      const vanish = () => {
        fs.rmSync(folder, { recursive: true });
        Array.from({ length: 1000 }, () => tell('rename', own));
      };
      vanish();
      expect(heard).toEqual([undefined]);
      // Another one in its place can go as well.
      fs.mkdirSync(folder);
      tell('rename', 'HEAD');
      vanish();
      expect(heard).toEqual([undefined, path.join(folder, 'HEAD'), undefined]);
      close();
    },
  );

  it.each(['.git', String.raw`\\?\C:\made\up\.git`, 'HEAD'])(
    'is opened anew, once, when its folder was deleted and made again before anybody looked, by %s',
    async (name) => {
      const folder = path.join(repository.root, '.git');
      const said: string[] = [];
      const watchers: SilentWatch[] = [];
      const open: OpenWatch = (_folder, _options, tell) => {
        said.push('open');
        const watcher = new SilentWatch(tell);
        watchers.push(watcher);
        return watcher;
      };
      const close = watchFolder(
        folder,
        { recursive: true },
        {
          onEvent: () => undefined,
          onTry: (isLost) => said.push(isLost ? 'lost' : 'back'),
        },
        { open },
      );
      const tellOften = () =>
        Array.from({ length: 1000 }, () =>
          watchers.at(-1)?.tell('rename', name),
        );
      fs.writeFileSync(path.join(folder, 'more'), '');
      tellOften();
      await pause(400);
      expect(said).toEqual(['open']);
      fs.rmSync(folder, { recursive: true });
      fs.mkdirSync(folder);
      tellOften();
      // What changed until then was not told, so all is looked at once more.
      await expect.poll(() => said).toEqual(['open', 'open', 'back']);
      expect(watchers.map(({ isClosed }) => isClosed)).toEqual([true, false]);
      fs.writeFileSync(path.join(folder, 'HEAD'), '');
      tellOften();
      await pause(400);
      expect(said).toHaveLength(3);
      close();
    },
  );

  it.each([{}, { refFormat: 'reftable' }] as const)(
    'that is open and silent is found out by a look, once, for a linked worktree and for the main one, in %j',
    async (options) => {
      repository.dispose();
      repository = TestRepository.create(options);
      repository.write('a.txt', '1');
      repository.commit('One');
      const root = repository.sibling('linked');
      repository.run(['worktree', 'add', '-q', root, '-b', 'there']);
      const linked = repository.adopt('linked');
      await untilOld();
      const { check } = start(() => false);
      const own: RepoChange[] = [];
      gate?.watch(
        {
          ...{ root, commonDir: `${repository.root}/.git` },
          gitDir: linked.text(['rev-parse', '--absolute-git-dir']),
          partialClone: false,
        },
        (one) => own.push(one),
      );
      await pause(300);
      expect([changes, own]).toEqual([[], []]);
      // No reference changes, only what is checked out there.
      linked.run(['checkout', '-q', '--detach']);
      check();
      await until(1);
      check();
      await pause(300);
      expect(changes).toMatchObject([{ refs: true }]);
      expect(own).toMatchObject([{ head: true }]);
    },
  );
});
