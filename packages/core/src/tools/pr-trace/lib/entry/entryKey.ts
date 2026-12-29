import type { Sha } from '#core/tools/git';
import type { GithubRepository } from '#core/tools/github';
import { ENTRY_FORMAT_VERSION } from '../../constants/entryFormat';
import type { StoredAnswer } from '../../types/storedAnswer';

/** The first field of every key of this module. */
const KEY_MARK = 'plumbline-pr';

/**
 * Builds the cache key of one kind of answer (cards `prt-8`, `prt-9`): fields separated by
 * NUL, the format version first, so a reader of one version never forms another's key.
 * @param repository - The repository that was asked, not where the pull request lives.
 */
export function entryKey(
  kind: StoredAnswer['kind'],
  { host, owner, repo }: GithubRepository,
  commit: Sha,
): Uint8Array {
  const text = [
    KEY_MARK,
    String(ENTRY_FORMAT_VERSION),
    kind,
    host.toLowerCase(),
    `${owner}/${repo}`.toLowerCase(),
    commit,
  ].join('\0');
  return Uint8Array.from(Buffer.from(text));
}
