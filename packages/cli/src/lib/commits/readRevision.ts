import type { Result, Sha } from '@plumbline/core/tools/git';
import { resolveCommit, type RepoWorktree } from '@plumbline/core/tools/repo';
import type { Session } from '../../types/session';
import { failureOf } from '../failures/failureOf';

/** A word that git could take for an option, or for more than one name. */
const NO_NAME = /^[-^]|[\s:\p{Cc}]/u;

/**
 * Finds the commit that a word of the user names, such as a branch, a tag or a shortened id.
 * @returns The whole id, or a sentence that says why there is none.
 */
export async function readRevision(
  { runner }: Pick<Session, 'runner'>,
  wt: RepoWorktree,
  word: string,
): Promise<Result<Sha, string>> {
  const missing = { ok: false, error: `There is no commit ${word}.` } as const;
  if (word === '' || NO_NAME.test(word)) {
    return missing;
  }
  const found = await resolveCommit(runner, wt, word);
  if (!found.ok) {
    return { ok: false, error: failureOf(found.error) };
  }
  return found.value === undefined ? missing : { ok: true, value: found.value };
}
