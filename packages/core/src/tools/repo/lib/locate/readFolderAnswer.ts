import {
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type RunOptions,
  type Worktree,
} from '#core/tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';
import { parseRevParse } from './parseRevParse';

/** What discovery remembers for one folder. */
export interface FolderAnswer {
  readonly worktree: RepoWorktree;
  /** The folder's path from the top level, ending in `/`, or empty at the top level. */
  readonly prefix: Uint8Array;
}

/** Prints the worktree's top level folder. */
const SHOW_TOPLEVEL = '--show-toplevel';

/** Prints the worktree's own git folder. */
const GIT_DIR = '--git-dir';

/** Prints the folder the repository's references and objects live in. */
const GIT_COMMON_DIR = '--git-common-dir';

/** Prints the folder's path from the top level. */
const SHOW_PREFIX = '--show-prefix';

/** The discovery call; `parseRevParse` reads its four answers in this order. */
const DISCOVERY = [
  GIT_SUBCOMMAND.revParse,
  GIT_OPTION.absolutePaths,
  SHOW_TOPLEVEL,
  GIT_DIR,
  GIT_COMMON_DIR,
  SHOW_PREFIX,
];

/** What git says of a folder outside of every repository, and of one inside a git folder. */
const NO_WORKTREE = /not a git repository|must be run in a work tree/;

/**
 * Asks git, from inside `folder`, which worktree holds it (card `repo-1`).
 * @param isPartialClone - Answers for a worktree's repository; the caller memoizes it.
 * @param options - The share of the pool that it counts for, since no repository is known yet.
 * @returns The answer; `undefined` when git says that the folder is in no worktree, or prints an unreadable
 *   answer; any other failure as is, such as settings that git cannot read.
 */
export async function readFolderAnswer(
  runner: GitRunner,
  folder: string,
  isPartialClone: (
    wt: Worktree,
    commonDir: string,
    signal: AbortSignal,
  ) => Promise<Result<boolean, GitError>>,
  options: Required<Pick<RunOptions, 'limitMs' | 'share' | 'signal'>>,
): Promise<Result<FolderAnswer | undefined, GitError>> {
  const output = await runner.run({ root: folder }, DISCOVERY, {
    background: true,
    ...options,
  });
  if (!output.ok) {
    const { error } = output;
    return error.kind === GIT_ERROR.fatal && NO_WORKTREE.test(error.stderr)
      ? { ok: true, value: undefined }
      : output;
  }
  const answer = parseRevParse(output.value);
  if (answer === undefined) {
    return { ok: true, value: undefined };
  }
  const partial = await isPartialClone(
    { root: answer.root },
    answer.commonDir,
    options.signal,
  );
  if (!partial.ok) {
    return partial;
  }
  const { prefix, ...folders } = answer;
  return {
    ok: true,
    value: { worktree: { ...folders, partialClone: partial.value }, prefix },
  };
}
