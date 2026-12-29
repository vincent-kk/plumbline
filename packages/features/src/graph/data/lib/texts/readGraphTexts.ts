import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  fieldsForm,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { CommitText } from '../../types/commitText';
import { readEntries } from '../stream/readEntries';

const FORM = fieldsForm(['%s', '%aN', '%at']);
/** The texts of each commit, in the order in which the commits are asked for. */
const TEXTS = [
  GIT_SUBCOMMAND.log,
  GIT_OPTION.noWalk,
  GIT_OPTION.encodingUtf8,
  GIT_OPTION.noShowSignature,
  GIT_OPTION.nulTerminated,
  FORM.option,
  GIT_OPTION.stdin,
];

/**
 * Reads the texts of many commits in one background call, and hands them on as they come.
 * @param onText - Called with each text and the place of its commit in `commits`, in that order.
 * @returns The failure of git, when there was one; texts may have come before it.
 */
export async function readGraphTexts(
  runner: GitRunner,
  wt: RepoWorktree,
  commits: readonly Sha[],
  onText: (text: CommitText, at: number) => void,
  signal?: AbortSignal,
): Promise<Result<undefined, GitError>> {
  if (commits.length === 0) {
    return { ok: true, value: undefined };
  }
  let at = 0;
  let fields: string[] = [];
  const take = (field: string) => {
    fields.push(field);
    if (fields.length === FORM.count) {
      const [title = '', author = '', time = ''] = fields;
      onText({ title, author, authorTime: Number(time) }, at);
      at += 1;
      fields = [];
    }
  };
  const stdin = Buffer.from(`${commits.join('\n')}\n`);
  const call = { args: TEXTS, stdin, signal, separator: '\0' };
  return readEntries(runner, wt, call, take);
}
