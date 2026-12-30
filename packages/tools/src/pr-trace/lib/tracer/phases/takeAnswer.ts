import type { Sha } from '#tools/git';
import type { GithubRepository } from '#tools/github';
import type { TraceRecord } from '#tools/pr-trace/types/traceRecord';
import { writeEntry } from '../../entry/writeEntry';
import { isPermanent } from '../../records/isPermanent';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/** Remembers what GitHub said about one commit, and stores what may be stored. */
export function takeAnswer(
  { store, records }: TraceContext,
  { wt, update }: TraceJob,
  repository: GithubRepository,
  commit: Sha,
  said: Omit<NonNullable<TraceRecord['github']>, 'isStored' | 'isCurrent'>,
): void {
  const { github: before, fallback, local } = records.get(wt, commit);
  const { choice } = said;
  const github = { ...said, isStored: false, isCurrent: true };
  const isNamed = choice.kind === 'merged' || choice.kind === 'open';
  if (fallback !== undefined && !isNamed) {
    update(commit, { choice: fallback, github: undefined, state: undefined });
    return;
  }
  // Another answer is asked for again, and the local rules then run anew where they found nothing.
  const isKept =
    isPermanent({ github }) || (choice.kind === 'none' && choice.certain);
  // One that was in doubt here goes on where the whole history is.
  const isUnfound = local === undefined || local.isInDoubt === true;
  const isSearchOpen = isKept && isUnfound;
  update(commit, { github, isSearchOpen, state: undefined });
  if (isSearchOpen) {
    // Before the answer, which would else be taken for all there is to find.
    void writeEntry(store, repository, commit, {
      kind: 'search',
      isOpen: true,
    });
  }
  const isOverdue =
    before?.choice.kind === 'none' && isNamed && !isPermanent({ github });
  // It rejects only for a time no entry can hold, which a server may well send.
  writeEntry(
    store,
    repository,
    commit,
    isOverdue ? { kind: 'no-longer-none' } : { kind: 'github', ...said },
  ).catch(() => undefined);
}
