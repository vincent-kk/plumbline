import { PIECES_PAGE } from '#core/tools/github/constants/openedPull';
import type { OpenedPull, PullPart } from '#core/tools/github/types/openedPull';
import type { QueryAnswer } from '../../client/askQuery';
import { areChecksRefused } from '../areChecksRefused';
import { readPullFacts } from '../readPullFacts';
import { readPullReview } from '../readPullReview';
import { readPieces } from './readPieces';

/**
 * Reads the answer to the question that opens a pull request.
 * @param number - The one that was asked for.
 * @param asked - The parts that were asked for beside what every server tells.
 * @param missing - Those that the server does not know.
 * @returns Nothing when a field is missing or of another form.
 */
export function readOpenedPull(
  answer: QueryAnswer,
  number: number,
  asked: ReadonlySet<PullPart>,
  missing: readonly PullPart[],
): OpenedPull | undefined {
  const { repository, viewer } = (answer.data ?? {}) as {
    repository?: { pullRequest?: Partial<Record<string, unknown>> | null };
    viewer?: { login?: unknown } | null;
  };
  const pull = repository?.pullRequest ?? {};
  const { all, author, bodyHTML, headRef, headRefName, id } = pull;
  const { isCrossRepository, viewerDidAuthor } = pull;
  const { login } = (author ?? {}) as { login?: unknown };
  const { totalCount } = (all ?? {}) as { totalCount?: unknown };
  const facts = readPullFacts(pull, number);
  const pieces = readPieces(pull, asked);
  // With one page left, a question from the end would bring the same files.
  const isFromEnd =
    pieces?.next?.files !== undefined &&
    facts !== undefined &&
    facts.files > 2 * PIECES_PAGE;
  const updatedAt = Date.parse(String(pull.updatedAt)) / 1000;
  return facts !== undefined &&
    pieces !== undefined &&
    typeof viewer?.login === 'string' &&
    typeof id === 'string' &&
    typeof bodyHTML === 'string' &&
    typeof headRefName === 'string' &&
    typeof headRef === 'object' &&
    typeof isCrossRepository === 'boolean' &&
    typeof viewerDidAuthor === 'boolean' &&
    typeof totalCount === 'number' &&
    Number.isFinite(updatedAt)
    ? {
        ...{ facts, id, updatedAt, missing, ...pieces },
        ...(isFromEnd && { next: { ...pieces.next, fromEnd: {} } }),
        ...{ viewer: viewer.login, isMine: viewerDidAuthor },
        ...{ branch: headRefName, commits: totalCount, bodyHtml: bodyHTML },
        ...{ isFromFork: isCrossRepository, isBranchGone: headRef === null },
        ...(typeof login === 'string' && { author: login }),
        ...readPullReview(pull, areChecksRefused(answer)),
      }
    : undefined;
}
