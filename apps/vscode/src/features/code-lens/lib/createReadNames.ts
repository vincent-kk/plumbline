import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import type { BlamedDocument } from '#vscode/features/blame';

/** The names the code lenses of each open document read, for when the lenses are listed again. */
export interface ReadNames {
  /** @param infos - What was found; a commit without a name counts as read too. */
  keep(
    record: BlamedDocument,
    commits: readonly Sha[],
    infos: ReadonlyMap<Sha, CommitInfo>,
  ): void;
  /** Gives the names of commits, or none unless all of them were read. */
  of(
    record: BlamedDocument,
    commits: readonly Sha[],
  ): ReadonlyMap<Sha, CommitInfo>;
}

/** Creates an empty memory; what it holds of a document goes with its record. */
export function createReadNames(): ReadNames {
  const documents = new WeakMap<
    BlamedDocument,
    Map<Sha, CommitInfo | undefined>
  >();
  return {
    keep: (record, commits, infos) => {
      const names = documents.get(record) ?? new Map();
      commits.forEach((commit) => names.set(commit, infos.get(commit)));
      documents.set(record, names);
    },
    of: (record, commits) => {
      const names = documents.get(record);
      // The latest of some commits need not be the latest of all.
      return !commits.every((commit) => names?.has(commit))
        ? new Map()
        : new Map(
            commits.flatMap((commit) => {
              const info = names?.get(commit);
              return info === undefined ? [] : [[commit, info] as const];
            }),
          );
    },
  };
}
