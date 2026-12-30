import type { Result, Sha } from '@plumbline/tools/git';
import {
  listCommits,
  readCutCommits,
  type RepoWorktree,
} from '@plumbline/tools/repo';
import type { Session } from '../../types/session';
import { failureOf } from '../failures/failureOf';
import { readRevision } from './readRevision';

/** Between the ends of a range, as git writes it. One with three points means something else and is refused. */
const RANGE = '..';

/** The commits that words name. */
interface NamedCommits {
  /** Each once, those of a range with the newest first. */
  readonly ids: readonly Sha[];
  /** Whether a range met the end of a shallow clone, so that commits can be missing or too many. */
  readonly isShallow: boolean;
}

/**
 * Finds the commits that the words of the user name.
 * @param words - Names of commits, and ranges whose missing end is `HEAD`.
 * @returns The commits, or a sentence that says which word names none.
 */
export async function readRevisions(
  session: Pick<Session, 'runner'>,
  wt: RepoWorktree,
  words: readonly string[],
): Promise<Result<NamedCommits, string>> {
  const cut = await readCutCommits(wt);
  const found = new Set<Sha>();
  let isShallow = false;
  for (const word of words) {
    const ends = word.split(RANGE);
    if (ends.length > 2 || ends.some((end) => end.startsWith('.'))) {
      return { ok: false, error: `${word} is no range. Write it as a..b.` };
    }
    const ids: Sha[] = [];
    for (const end of ends) {
      const id = await readRevision(session, wt, end || 'HEAD');
      if (!id.ok) return id;
      ids.push(id.value);
    }
    const [base = '', head] = ids;
    if (head === undefined) {
      found.add(base);
      continue;
    }
    const listed = await listCommits(session.runner, wt, { base, head });
    if (!listed.ok) return { ok: false, error: failureOf(listed.error) };
    listed.value.toReversed().forEach(({ id }) => found.add(id));
    if (cut.size === 0 || isShallow) continue;
    // Where the history of the beginning is cut off, commits that it has are listed as if it lacked them.
    const other = await listCommits(session.runner, wt, {
      ...{ base: head, head: base },
    });
    if (!other.ok) return { ok: false, error: failureOf(other.error) };
    isShallow = [...listed.value, ...other.value].some(({ id }) => cut.has(id));
  }
  return { ok: true, value: { ids: [...found], isShallow } };
}
