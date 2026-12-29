import type { Sha } from '#core/tools/git';
import type { GithubRepository } from '#core/tools/github';
import { STORED_ANSWERS } from '#core/tools/pr-trace/constants/entryFormat';
import { readEntry } from '../../entry/readEntry';
import { isPermanent } from '../../records/isPermanent';
import { storedPull } from '../../records/storedPull';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Reads what the shared cache knows about commits, before anything else is asked. A stored "no
 * pull request" does not replace a later answer in memory, nor a stored one what GitHub said for good.
 */
export async function storePhase(
  { store, records, nowSeconds }: TraceContext,
  { wt, isForced, update }: TraceJob,
  repository: GithubRepository,
  commits: readonly Sha[],
): Promise<void> {
  const now = nowSeconds();
  const read = async (commit: Sha) => {
    const [github, local] = await Promise.all([
      readEntry(store, repository, commit, now, STORED_ANSWERS),
      readEntry(store, repository, commit, now, ['local']),
    ]);
    if (local?.kind === 'local' && !records.get(wt, commit).local) {
      update(commit, { local: { answer: local.answer, isStored: true } });
    }
    if (github !== undefined && !records.get(wt, commit).local) {
      const kinds = ['search'] as const;
      const search = await readEntry(store, repository, commit, now, kinds);
      if (search?.kind === 'search' && search.isOpen) {
        update(commit, { isSearchOpen: true });
      }
    }
    const isKept = !isForced && isPermanent(records.get(wt, commit));
    if (github?.kind === 'found' && !isKept) {
      update(commit, { github: storedPull(github, now) });
    } else if (
      github?.kind === 'none' &&
      github.checkedAt > (records.get(wt, commit).github?.askedAt ?? 0)
    ) {
      const { picture, refuted, checkedAt: askedAt } = github;
      const choice = { kind: 'none', certain: true, refuted } as const;
      const none = {
        ...{ choice, pulls: [], askedAt, picture },
        ...{ isStored: true, isCurrent: true },
      };
      update(commit, { github: none });
    }
  };
  await Promise.all(commits.map(read));
}
