import { listCommits } from '@plumbline/core/apps/pull-request/diff';
import type { Result, Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Session } from '../../types/session';
import { failureOf } from '../failures/failureOf';
import { readRevision } from './readRevision';

/** Between the ends of a range, as git writes it. One with three points means something else and is refused. */
const RANGE = '..';

/**
 * Finds the commits that the words of the user name, each once.
 * @param words - Names of commits, and ranges whose missing end is `HEAD`.
 * @returns The ids, those of a range with the newest first, or a sentence that says which word names none.
 */
export async function readRevisions(
  session: Pick<Session, 'runner'>,
  wt: RepoWorktree,
  words: readonly string[],
): Promise<Result<readonly Sha[], string>> {
  const found = new Set<Sha>();
  for (const word of words) {
    const ends = word.split(RANGE);
    if (ends.length > 2 || ends.some((end) => end.startsWith('.'))) {
      return { ok: false, error: `${word} is no range. Write it as a..b.` };
    }
    const ids: Sha[] = [];
    for (const end of ends) {
      const id = await readRevision(session, wt, end || 'HEAD');
      if (!id.ok) {
        return id;
      }
      ids.push(id.value);
    }
    const [base = '', head] = ids;
    if (head === undefined) {
      found.add(base);
      continue;
    }
    const listed = await listCommits(session.runner, wt, { base, head });
    if (!listed.ok) {
      return { ok: false, error: failureOf(listed.error) };
    }
    listed.value.toReversed().forEach(({ id }) => found.add(id));
  }
  return { ok: true, value: [...found] };
}
