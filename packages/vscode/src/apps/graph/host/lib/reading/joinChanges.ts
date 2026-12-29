import type { RepoChange } from '@plumbline/core/tools/repo';

/** What is to be read again: what a change may have changed, or all of it. */
export type Due = RepoChange | 'all';

/** A change of nothing, for a read that only another choice asks for. */
export const NO_CHANGE: RepoChange = {
  ...{ head: false, refs: false, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};

/** Gives both together. */
export function joinChanges(one: Due | undefined, other: Due): Due {
  if (one === undefined) {
    return other;
  }
  return one === 'all' || other === 'all'
    ? 'all'
    : {
        head: one.head || other.head,
        refs: one.refs || other.refs,
        shallow: one.shallow || other.shallow,
        grafts: one.grafts || other.grafts,
        ...{ gone: other.gone, stopped: other.stopped },
      };
}
