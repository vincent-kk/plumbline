import {
  GIT_ERROR,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { DRAWN_REFS } from '../../constants/refFolders';
import { REF_FORMAT } from '../../constants/refFormat';
import type { RefRow } from '../../types/refRow';
import { findMissingRefs } from './findMissingRefs';
import { parseRefRows } from './utils/parseRefRows';

/** The references that can be read, and the names of those whose commit is missing. */
interface ReadRefs {
  readonly rows: readonly RefRow[];
  readonly leftOut: readonly string[];
}

/** How many references are left out at most, since each is a word of the call. */
const LEFT_OUT_MAX = 1000;

/** How git ends over a missing object: it says so, or some of its versions crash, which is a signal, and on Windows a code. */
const MAY_MISS_OBJECT: readonly string[] = [
  GIT_ERROR.fatal,
  GIT_ERROR.killed,
  GIT_ERROR.exit,
];

/** git may have ended by a signal, which tells nobody what to repair. */
const tooManyMissing = (refs: string): Result<never, GitError> => ({
  ok: false,
  error: {
    kind: GIT_ERROR.fatal,
    code: 128,
    stderr: `the commits of ${refs} are missing`,
  },
});

/**
 * Lists the references the graph draws in one background call. git lists nothing at all when the
 * commit of one is missing; that is looked up then, and the others are listed without it.
 */
export async function readRefRows(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<Result<ReadRefs, GitError>> {
  const list = async (
    leftOut: readonly string[],
  ): Promise<Result<ReadRefs, GitError>> => {
    const without = leftOut.map((ref) => `--exclude=${ref}`);
    const listed = await runner.run(
      wt,
      [GIT_SUBCOMMAND.forEachRef, REF_FORMAT, ...without, ...DRAWN_REFS],
      { background: true, signal },
    );
    return listed.ok
      ? { ok: true, value: { rows: parseRefRows(listed.value), leftOut } }
      : listed;
  };
  const all = await list([]);
  if (all.ok || !MAY_MISS_OBJECT.includes(all.error.kind)) {
    return all;
  }
  const missing = await findMissingRefs(runner, wt, signal);
  if (!missing.ok || missing.value.length === 0) {
    return all;
  }
  const [first, ...others] = missing.value;
  return others.length < LEFT_OUT_MAX
    ? list(missing.value)
    : tooManyMissing(`${first} and ${others.length} others`);
}
