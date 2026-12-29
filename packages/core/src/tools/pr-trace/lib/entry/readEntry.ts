import type { CacheStore } from '#core/tools/cache-store';
import type { Sha } from '#core/tools/git';
import type { GithubRepository } from '#core/tools/github';
import { ENTRY_NAMESPACE } from '../../constants/entryFormat';
import type { StoredAnswer } from '../../types/storedAnswer';
import { isNoneFresh } from '../records/isNoneFresh';
import { decodeEntry } from './decodeEntry';
import { entryKey } from './entryKey';

/** Whether an answer still holds; only "no pull request" ages. */
const isFresh = (answer: StoredAnswer, now: number) =>
  answer.kind !== 'none' || isNoneFresh(answer.checkedAt, now);

/**
 * Reads the stored answer of a commit (card `prt-8`).
 * @param repository - The repository that would be asked.
 * @param now - The time in Unix seconds.
 * @param kinds - The kinds to look for, in this order.
 * @returns The first answer that holds, or `undefined` for none.
 */
export async function readEntry(
  store: CacheStore,
  repository: GithubRepository,
  commit: Sha,
  now: number,
  kinds: readonly StoredAnswer['kind'][],
): Promise<StoredAnswer | undefined> {
  for (const kind of kinds) {
    const key = entryKey(kind, repository, commit);
    const value = await store.get(ENTRY_NAMESPACE, key);
    const answer = value === undefined ? undefined : decodeEntry(kind, value);
    if (answer !== undefined && isFresh(answer, now)) {
      return answer;
    }
  }
  return undefined;
}
