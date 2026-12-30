import {
  GIT_NOTE_REF,
  REF_FOLDER,
  COUNT_SIDES,
  readGraphChanges,
  readGraphRefs,
  readOperation,
} from '#features/graph/data';
import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitRunner,
  type Sha,
} from '@plumbline/tools/git';
import { listRemotes } from '@plumbline/tools/github';
import {
  isRangeInDoubt,
  listBehindEnd,
  readCutCommits,
  type RepoWorktree,
} from '@plumbline/tools/repo';
import type { FactReader } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';
import { readRawCommits } from '../rewrite/readRawCommits';
import { readChain } from './readChain';
import { readConflicted } from './readConflicted';
import { readHooks } from './readHooks';
import { readNewest } from './readNewest';
import { readRebasedFrom } from './readRebasedFrom';
import { readOnRemotes } from './readOnRemotes';
import { readRows } from './readRows';
import { readSetting } from './readSetting';
import { valueOf } from './valueOf';

const IS_ANCESTOR = '--is-ancestor';
const ONE_WITH_PARENTS = ['--parents', GIT_OPTION.oneCommit];

const FORK_POINT = '--fork-point';
/** Keeps the first answer of a question. */
const once = <T>(ask: () => Promise<T>) => {
  let answer: Promise<T> | undefined;
  return () => (answer ??= ask());
};

/**
 * Creates the reader of one preview, or of one run: what it has read stays as it was, so that all
 * facts are of one moment as nearly as git allows.
 */
export function createFactReader(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): FactReader {
  const options = { background: true, signal };
  const refs = once(async () =>
    valueOf(await readGraphRefs(runner, wt, signal)),
  );
  const setting = (key: string) => readSetting(runner, wt, key, signal);
  const isInDoubt = async (base: Sha, head: Sha) =>
    valueOf(await isRangeInDoubt(runner, wt, { base, head }, signal));
  return {
    commonDir: wt.commonDir,
    refs,
    common: once(async () => {
      const [{ head }, { operation }] = await Promise.all([
        refs(),
        readOperation(runner, wt, signal),
      ]);
      return { head, ...(operation && { operation }) };
    }),
    changes: once(async () =>
      valueOf(await readGraphChanges(runner, wt, signal)),
    ),
    conflicted: () => readConflicted(runner, wt, signal),
    putAway: async () => {
      const { verify, verifyQuietly } = GIT_OPTION;
      const words = [verify, verifyQuietly, GIT_NOTE_REF.mergeAutostash];
      const read = await runner.run(
        wt,
        [GIT_SUBCOMMAND.revParse, ...words],
        options,
      );
      return !read.ok && isNo(read.error)
        ? undefined
        : Buffer.from(valueOf(read)).toString().trim();
    },
    rebasedFrom: () => readRebasedFrom(wt),
    defaultBranchOf: async (remote) => {
      const ref = `${REF_FOLDER.remoteBranches}${remote}/HEAD`;
      const args = [GIT_SUBCOMMAND.forEachRef, '--format=%(symref)', ref];
      const [[name] = []] = await readRows(runner, wt, args, signal);
      return name;
    },
    addressOf: async (remote) => {
      const words = [GIT_OPTION.remoteGetUrl, remote];
      const args = [GIT_SUBCOMMAND.remote, ...words];
      const read = await runner.run(wt, args, options);
      return Buffer.from(valueOf(read)).toString().trimEnd();
    },
    forkPoint: async (ref) => {
      const args = [GIT_SUBCOMMAND.mergeBase, FORK_POINT, ref, 'HEAD'];
      const read = await runner.run(wt, args, options);
      return !read.ok && isNo(read.error)
        ? undefined
        : Buffer.from(valueOf(read)).toString().trim();
    },
    remotes: once(async () => valueOf(await listRemotes(runner, wt, signal))),
    setting,
    objectOf: async (ref) => {
      const { verify, verifyQuietly } = GIT_OPTION;
      const args = [GIT_SUBCOMMAND.revParse, verify, verifyQuietly, ref];
      const [[id = ''] = []] = await readRows(runner, wt, args, signal);
      return id;
    },
    parentsOf: async (commit) => {
      const args = [GIT_SUBCOMMAND.revList, ...ONE_WITH_PARENTS, commit];
      const [[, ...parents] = []] = await readRows(runner, wt, args, signal);
      return parents;
    },
    chainTo: async (commit) => {
      const { head } = await refs();
      return readChain(runner, wt, head, commit, signal);
    },
    newest: async (count) => {
      const { head } = await refs();
      return readNewest(runner, wt, head, count, signal);
    },
    rawCommits: (commits) => readRawCommits(runner, wt, commits, signal),
    hooks: async (names) => {
      const folder = (await setting('core.hooksPath')).at(-1);
      return readHooks(wt, folder, names);
    },
    since: async (commit) => {
      const range = ['HEAD', `^${commit}`];
      const args = [GIT_SUBCOMMAND.revList, '--parents', ...range];
      const rows = await readRows(runner, wt, args, signal);
      return {
        commits: rows.map(([id = '']) => id),
        merges: rows.filter((row) => row.length > 2).length,
      };
    },
    onRemotes: (commits) => readOnRemotes(runner, wt, commits, signal),
    isAncestor: async (commit, of) => {
      const args = [GIT_SUBCOMMAND.mergeBase, IS_ANCESTOR, commit, of];
      const asked = await runner.run(wt, args, options);
      return !asked.ok && isNo(asked.error)
        ? false
        : valueOf(asked) !== undefined;
    },
    distance: async (ours, theirs) => {
      const sides = `${ours}...${theirs}`;
      const args = [GIT_SUBCOMMAND.revList, ...COUNT_SIDES, sides];
      const [[ahead, behind] = []] = await readRows(runner, wt, args, signal);
      const isDoubtful =
        (await isInDoubt(theirs, ours)) || (await isInDoubt(ours, theirs));
      return {
        ...{ ahead: Number(ahead), behind: Number(behind) },
        ...(isDoubtful && { isInDoubt: true }),
      };
    },
    canBeAncestor: async (commit, of) => {
      const asked = { commits: [commit], base: [of] };
      const behind = await listBehindEnd(runner, wt, asked, signal);
      return valueOf(behind).length > 0;
    },
    requireParent: async (commit) => {
      if ((await readCutCommits(wt)).has(commit)) {
        refuse('history-cut', { commit });
      }
    },
    requireRange: async (base, head, onto = base) => {
      if (await isInDoubt(base, head)) {
        refuse('history-cut');
      }
      if (onto === base) {
        return;
      }
      const args = [GIT_SUBCOMMAND.revList, head, '--not', base, onto];
      const rows = await readRows(runner, wt, args, signal);
      const asked = { commits: rows.map(([id = '']) => id), base: [onto] };
      const behind = valueOf(await listBehindEnd(runner, wt, asked, signal));
      const [commit] = behind;
      if (commit !== undefined) {
        refuse('history-cut', { commit });
      }
    },
  };
}
