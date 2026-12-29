import {
  GIT_ERROR,
  unlessAborted,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { KeyMemory } from '../../types/blameKey';
import type { WorktreeMemory } from '../../types/worktreeMemory';
import { forgetForMove } from '../headMove/forgetForMove';
import { hashGitFiles } from '../key/hashGitFiles';
import { commitOf } from './commitOf';
import { meetConditions } from './meetConditions';
import { pathKey } from './pathKey';
import { pathsOf } from './pathsOf';

/** What a key is asked for with. */
type Asked = Parameters<KeyMemory['keyFor']>;

/** Ends the worktree's masks and starts the next era. */
const endMasks = (memory: WorktreeMemory) => {
  memory.masks.clear();
  memory.era += 1;
};

/** Forgets the worktree's commits and masks, which another boundary or git would change. */
const forgetAnswers = (memory: WorktreeMemory) => {
  memory.commits.clear();
  endMasks(memory);
};

/**
 * Creates the per-worktree key memory of cards `km-1` to `km-4`, kept for the session.
 * @param runner - Starts every git call, each as a background call.
 * @returns The memory; it holds nothing until a key is asked for.
 */
export function createKeyMemory(runner: GitRunner): KeyMemory {
  const worktrees = new Map<string, WorktreeMemory>();
  const memoryOf = (wt: RepoWorktree) => {
    let memory = worktrees.get(wt.gitDir);
    if (memory === undefined) {
      memory = {
        head: undefined,
        commits: new Map(),
        masks: new Map(),
        paths: undefined,
        hashes: undefined,
        version: undefined,
        era: 0,
        moving: Promise.resolve(),
      };
      worktrees.set(wt.gitDir, memory);
    }
    return memory;
  };
  const move = (
    memory: WorktreeMemory,
    wt: RepoWorktree,
    to: Sha,
    signal?: AbortSignal,
  ) => {
    const from = memory.head;
    memory.head = to;
    endMasks(memory);
    // A call that is stopped forgets everything, which is always right.
    return forgetForMove(runner, wt, memory.commits, { from, to }, signal);
  };
  const enqueue = (
    memory: WorktreeMemory,
    step: () => Promise<void> | void,
  ) => {
    memory.moving = memory.moving.then(step);
    return memory.moving.then(() => true);
  };
  /** Builds a key once the `HEAD` is known that what is remembered belongs to. */
  const keyAfter =
    (step: (memory: WorktreeMemory, ...asked: Asked) => Promise<void> | void) =>
    async (...asked: Asked): ReturnType<KeyMemory['keyFor']> => {
      const [wt, path, commitAt, options, signal] = asked;
      const memory = memoryOf(wt);
      const moved = enqueue(memory, () => step(memory, ...asked));
      if ((await unlessAborted(moved, signal)) === undefined) {
        return { ok: false, error: { kind: GIT_ERROR.cancelled } };
      }
      const paths = await pathsOf(runner, wt, memory, signal);
      if (!paths.ok) {
        return paths;
      }
      const hashes = hashGitFiles(paths.value);
      const version = await runner.version();
      if (!version.ok) {
        return version;
      }
      meetConditions(memory, { hashes, version: version.value }, () =>
        forgetAnswers(memory),
      );
      const commit = await commitOf(runner, wt, memory, commitAt, path, signal);
      if (!commit.ok) {
        return commit;
      }
      return {
        ok: true,
        value: {
          commit: commit.value,
          path: Uint8Array.from(path),
          options,
          ...hashes,
          gitVersion: version.value,
        },
      };
    };
  return {
    keyFor: keyAfter((memory, wt, _path, head, _options, signal) =>
      memory.head === head ? undefined : move(memory, wt, head, signal),
    ),
    keyAt: keyAfter(() => undefined),
    reset: (wt) => forgetAnswers(memoryOf(wt)),
    maskEra: (wt) => memoryOf(wt).era,
    mask: (wt, path, head, era) => {
      const memory = memoryOf(wt);
      if (memory.era !== era) {
        return false;
      }
      memory.masks.set(pathKey(path), head);
      return true;
    },
    isMasked: (wt, path, head) =>
      memoryOf(wt).masks.get(pathKey(path)) === head,
  };
}
