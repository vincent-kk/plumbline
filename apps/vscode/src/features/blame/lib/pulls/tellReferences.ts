import type { BlameDependencies } from '../../types/blameDependencies';

/**
 * Makes the watch of a worktree also tell the tracer of changes of the references and of the end of its history. A second watch of
 * a worktree tells at once: what changed since the first one stopped was not seen.
 * @returns `watch`, for the document store.
 */
export function tellReferences({
  watch,
  pullRequests,
}: Pick<
  BlameDependencies,
  'watch' | 'pullRequests'
>): BlameDependencies['watch'] {
  const known = new Set<string>();
  return (wt, on) => {
    const watching = watch(wt, (change) => {
      if (change.refs || change.shallow || change.grafts) {
        void pullRequests.refsChanged(wt);
      }
      on(change);
    });
    if (known.has(wt.gitDir)) {
      void pullRequests.refsChanged(wt);
    }
    known.add(wt.gitDir);
    return watching;
  };
}
