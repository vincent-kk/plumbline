import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { namedCommitIds } from '#vscode/tools/commit-facts/lib/message/namedCommitIds';
import type { CommitSources } from '#vscode/tools/commit-facts/types/commitHistory';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { COMMIT_READS } from '#vscode/tools/commit-facts/constants/commitReads';
import type { ReadOptions } from './createKeptReads';
import { valueOf } from './valueOf';

/** What is read of a commit; each gives `undefined` when its read failed. */
export interface CommitReads {
  readonly info: Promise<CommitInfo | undefined>;
  /** The whole message. */
  readonly message: Promise<string | undefined>;
  /** The commits of this repository that the message names, by the ids it uses. */
  readonly commits: Promise<ReadonlyMap<string, Sha>>;
}

/** Starts every read of a commit. The names are shared with other lenses, so they never end. */
export function startCommitReads(
  { commits, history }: CommitSources,
  wt: RepoWorktree,
  commit: Sha,
  { signal, onFailure }: ReadOptions,
): CommitReads {
  const message = valueOf(
    () => history.readBody(wt, commit, signal),
    onFailure,
  );
  const resolved = async (id: string) =>
    [
      id,
      await valueOf(() => history.resolveCommitId(wt, id, signal), onFailure),
    ] as const;
  return {
    info: valueOf(() => commits.read(wt, [commit]), onFailure).then((infos) =>
      infos?.get(commit),
    ),
    message,
    commits: message.then(async (text = '') => {
      const ids = namedCommitIds(text, COMMIT_READS.namedIdsMax);
      const found = await Promise.all(ids.map(resolved));
      return new Map(
        found.flatMap(([id, full]) =>
          full === undefined ? [] : [[id, full] as const],
        ),
      );
    }),
  };
}
