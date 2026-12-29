import type {
  LineDiff,
  LineOrigin,
} from '@plumbline/core/tools/blame-engine/history';
import { POLICY } from '#vscode/features/blame/constants/policy';
import type { BlameDependencies } from '#vscode/features/blame/types/blameDependencies';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import {
  type CommitReader,
  type CommitReads,
  createKeptReads,
  valueOf,
} from '#vscode/tools/commit-facts';

/** What is read of a line. */
export interface HoverReads extends CommitReads {
  /** `undefined` when the read failed or no change holds the line. */
  readonly change: Promise<LineDiff | undefined>;
}

/** The reads of the hover, kept for the next one. */
export interface HoverReader {
  /** @param hasPrevious - Whether something is known of the time before the commit. */
  of(wt: RepoWorktree, origin: LineOrigin, hasPrevious: boolean): HoverReads;
  /**
   * Reads what a line that is not committed was before, for a file that `HEAD` has.
   * @param mark - Differs with each state of the file, whose change is another one then.
   */
  ofUncommitted(
    wt: RepoWorktree,
    origin: LineOrigin,
    mark: string,
  ): HoverReads['change'];
  /** Forgets the changes that were read of a worktree, whose repository may answer otherwise now. */
  forget(wt: RepoWorktree): void;
  dispose(): void;
}

/**
 * Creates the reads of the hover.
 * @param commitReads - What is read of the commits of the lines. They belong to who made them, who also forgets them.
 */
export function createHoverReads(
  { history }: Pick<BlameDependencies, 'history'>,
  commitReads: CommitReader,
): HoverReader {
  const changes = createKeptReads<HoverReads['change']>(POLICY.hoverReadsKept);
  const changeOf: HoverReader['ofUncommitted'] = (wt, origin, mark) => {
    const { commit, line, path } = origin;
    const name = Buffer.from(path).toString('hex');
    return changes.of(
      [wt.gitDir, commit, line, name, mark].join('\0'),
      ({ signal, onFailure }) =>
        valueOf(() => history.readLineDiff(wt, origin, signal), onFailure),
    );
  };
  return {
    of: (wt, origin, hasPrevious) => ({
      ...commitReads.of(wt, origin.commit),
      change: hasPrevious
        ? changeOf(wt, origin, '')
        : Promise.resolve(undefined),
    }),
    ofUncommitted: changeOf,
    forget: ({ gitDir }) => changes.forget(`${gitDir}\0`),
    dispose: () => changes.forget(''),
  };
}
