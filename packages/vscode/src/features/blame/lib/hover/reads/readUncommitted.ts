import { authorFigure } from '#vscode/tools/author-pictures';
import { BLAME_SOURCE } from '@plumbline/core/tools/blame-engine';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import type { LineOrigin } from '@plumbline/core/tools/blame-engine/history';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { POLICY } from '#vscode/features/blame/constants/policy';
import type { BlameDependencies } from '#vscode/features/blame/types/blameDependencies';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';
import type { HoverUncommitted } from '#vscode/features/blame/types/hoverCard';
import { changedAt } from '../../rules/changedAt';
import { isInHead } from '../../rules/isInHead';
import type { HoverReader } from './createHoverReads';
import { within } from './within';

type Sources = Pick<
  BlameDependencies,
  'hoverSettings' | 'nowSeconds' | 'ownCommits' | 'pullRequests' | 'userName'
>;

/** The picture of the user where a commit of theirs has it by now, else the figure. Nobody is asked for it. */
const ownPicture = (deps: Sources, wt: RepoWorktree) => {
  const figure = authorFigure();
  return (
    deps
      .ownCommits(wt)
      .map((commit) => deps.pullRequests.picture(wt, commit))
      .find((picture) => picture !== figure) ?? figure
  );
};

/**
 * Finds out what is known of a line that is not committed. What it was before is told where the table is of the file on the disk, which
 * git compares, and not of unsaved edits.
 * @param origin - Where the line is, and where `HEAD` has the file.
 */
export async function readUncommitted(
  deps: Sources,
  reads: HoverReader,
  {
    answer,
    file,
    fileMark,
    writtenAt,
  }: DocumentRecord & Required<Pick<DocumentRecord, 'file'>>,
  origin: LineOrigin,
  isDirty: boolean,
): Promise<Omit<HoverUncommitted, 'target'>> {
  const { previous } = origin;
  const { worktree } = file;
  const userName = within(deps.userName(worktree), POLICY.hoverLocalReadMs);
  const change =
    previous !== undefined && answer?.source === BLAME_SOURCE.workingTree
      ? await within(
          reads.ofUncommitted(
            worktree,
            origin,
            `${previous.commit} ${fileMark}`,
          ),
          POLICY.hoverLocalReadMs,
        )
      : undefined;
  return {
    ...(change && { change }),
    userName: (await userName) ?? COMMIT_TEXT.you,
    changedAt: changedAt({ writtenAt }, isDirty, deps.nowSeconds()),
    ...(deps.hoverSettings().showAuthorPicture && {
      picture: ownPicture(deps, worktree),
    }),
    tools: {
      hasPrevious: previous !== undefined,
      hasHistory: answer !== undefined && isInHead(answer.blame),
    },
  };
}
