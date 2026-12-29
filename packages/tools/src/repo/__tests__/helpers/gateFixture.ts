import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { vi } from 'vitest';
import { gitPath } from '#tools/__tests__/helpers/gitPath';
import { createChangeGate } from '../../lib/watch/createChangeGate';
import type { WatchedState } from '../../lib/watch/readWatchedState';
import type { OpenWatch } from '../../lib/watch/utils/watchFolder';
import type { RepoChange, RepoWorktree } from '../../types/repoWorktree';

/** A change of nothing. */
export const NONE: RepoChange = {
  ...{ head: false, refs: false, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};
/** What an operation is told as in any case. */
export const BOTH: RepoChange = { ...NONE, head: true, refs: true };
const FILES: WatchedState = {
  ...{ head: '1', refs: '1', shallow: '', grafts: '', index: '', newest: 0 },
};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A gate over watches that hear what a test tells, and over folders whose files the test makes others. It needs a made-up clock. */
export function gateFixture() {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-gate-')),
  );
  /** Three repositories, of which one has a linked worktree with a git folder of its own. */
  const folderOf = (name: string) => path.join(root, name);
  ['r/worktrees/w', 'other', 'third'].forEach((name) =>
    fs.mkdirSync(folderOf(name), { recursive: true }),
  );
  const worktree = (name: string): RepoWorktree => ({
    ...{ root: folderOf(name), gitDir: folderOf(name), partialClone: false },
    commonDir: folderOf(name.split('/')[0] ?? ''),
  });
  /** What each open watch hears by, by its folder, and what was opened and closed. */
  const tellers = new Map<string, Parameters<OpenWatch>[2]>();
  const log: string[] = [];
  const nameOf = (folder: string) => gitPath(path.relative(root, folder));
  const open: OpenWatch = (folder, _options, tell) => {
    const name = nameOf(folder);
    log.push(`open ${name}`);
    tellers.set(name, tell);
    return {
      close: () => {
        log.push(`close ${name}`);
        tellers.delete(name);
      },
      on: () => undefined,
    };
  };
  const files = new Map<string, Partial<WatchedState>>();
  /** The worktrees of each look, by their names. */
  const looks: string[][] = [];
  /** What a look waits for after it has seen the files. */
  const slow = { until: Promise.resolve(), isBroken: false, ms: 0 };
  const failures: unknown[] = [];
  const gate = createChangeGate({
    open,
    onFailure: (error) => failures.push(error),
    readFiles: async (all) => {
      const names = all.map(({ gitDir }) => nameOf(gitDir));
      looks.push(names);
      const seen = names.map((name) => ({ ...FILES, ...files.get(name) }));
      await slow.until;
      if (slow.ms > 0) {
        await pause(slow.ms);
      }
      if (slow.isBroken) {
        throw new Error('EIO');
      }
      return seen;
    },
  });
  const heard: [string, RepoChange | 'index'][] = [];
  const listen = (name: string, as = name) =>
    gate.watch(
      worktree(name),
      (change) => heard.push([as, change]),
      () => heard.push([as, 'index']),
    );
  /** Makes files of a worktree others. */
  const write = (name: string, changed: Partial<WatchedState>) =>
    files.set(name, { ...files.get(name), ...changed });
  /** Has the watch of a repository hear of a file; nothing when it has none. */
  const event = (repository: string, file: string | null) =>
    tellers.get(repository)?.('rename', file);
  /** Lets the made-up clock go on for longer than events gather, and gives what was heard by then. */
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(120);
    return heard.splice(0);
  };
  return {
    ...{ event, failures, folderOf, gate, heard, listen, log, looks },
    ...{ settle, slow, worktree, write },
    hold: (name: string) => gate.hold(folderOf(name)),
    dispose: () => {
      gate.dispose();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
