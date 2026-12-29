import type { CacheStore } from '#tools/cache-store';
import type { Sha } from '#tools/git';
import type { GithubRepository } from '#tools/github';
import { ENTRY_NAMESPACE } from '../../constants/entryFormat';
import type { StorableAnswer } from '../../types/storedAnswer';
import { encodeEntry } from './encodeEntry';
import { entryKey } from './entryKey';
import { storedFrom } from './storedFrom';

/**
 * Stores an answer under the key of its kind (card `prt-8`), if it may be stored at all.
 * It is the only writer of this module's entries.
 * @param repository - The repository that was asked.
 * @throws RangeError (as a rejection) when a time does not fit the entry.
 */
export async function writeEntry(
  store: CacheStore,
  repository: GithubRepository,
  commit: Sha,
  answer: StorableAnswer,
): Promise<void> {
  const stored = storedFrom(answer);
  if (stored !== undefined) {
    const key = entryKey(stored.kind, repository, commit);
    await store.put(ENTRY_NAMESPACE, key, encodeEntry(stored));
  }
}
