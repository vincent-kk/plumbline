import { repositoryName } from '#tools/github';
import type { Sha } from '#tools/git';
import type { Placement } from '#tools/pr-trace/types/placement';
import { findBases } from '../../base/findBases';
import { writeEntry } from '../../entry/writeEntry';
import { failJob } from './failJob';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Applies the local rules to commits of one choice. An answer is stored only when the
 * repository is known: without it the owner in a merge title counted unchecked. What is in doubt is not stored, as nobody else could
 * tell that it is.
 */
export async function localPhase(
  context: TraceContext,
  job: TraceJob,
  choice: Placement,
  commits: readonly Sha[],
): Promise<void> {
  const { runner, rules, store, records, defaultBranches } = context;
  const { wt, signal, update, settle } = job;
  const chosen = choice.kind === 'chosen' ? choice : undefined;
  const repository = chosen?.repository;
  const sources =
    chosen === undefined
      ? {}
      : {
          remote: chosen.remote,
          sameAsOrigin: chosen.sameAsOrigin,
          defaultBranch: defaultBranches.get(repositoryName(chosen.repository)),
        };
  const bases = await findBases(runner, wt, commits, sources, signal);
  if (!bases.ok) {
    failJob(context, job, commits);
    return;
  }
  const left = new Set(commits);
  for (const { base, reference, commits: own, passed } of bases.value) {
    const target = {
      ...{ base, passed },
      ...(repository === undefined ? {} : { repository }),
    };
    // What a failure leaves without an answer is still in `left` afterwards.
    await rules.apply(
      wt,
      own,
      target,
      (commit, answer, isInDoubt = false) => {
        left.delete(commit);
        const { isSearchOpen } = records.get(wt, commit);
        const local = {
          ...{ answer, isStored: false },
          ...(isInDoubt && { isInDoubt: true as const }),
        };
        update(commit, { local, ...(!isInDoubt && { isSearchOpen: false }) });
        if (chosen === undefined) {
          settle(commit);
        }
        if (isInDoubt) {
          return;
        }
        if (answer !== undefined && repository !== undefined) {
          const entry = { kind: 'local', answer, reference } as const;
          void writeEntry(store, repository, commit, entry);
        } else if (isSearchOpen === true && repository !== undefined) {
          const entry = { kind: 'search', isOpen: false } as const;
          void writeEntry(store, repository, commit, entry);
        }
      },
      signal,
    );
  }
  failJob(context, job, [...left]);
}
