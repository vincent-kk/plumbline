import type { ChangeCounts } from '@plumbline/core/features/pull-request/diff';
import { cleanText } from '@plumbline/core/tools/safe-text';
import type { OpenedPull } from '@plumbline/core/tools/github';
import { REVIEW_TEXT } from '#vscode/features/pull-request/host/constants/presentation';
import type { OpenState } from '#vscode/features/pull-request/host/types/review';
import type { Unsent } from '#vscode/features/pull-request/host/types/unsent';
import { countUnsent } from '../../unsent/countUnsent';
import type {
  PullShown,
  Told,
} from '#vscode/features/pull-request/host/types/toPage';
import { aboutOf } from './aboutOf';
import { countOf } from './countOf';
import { toldOf } from './toldOf';

const { added, countsGithub, countsHere, removed, separator } = REVIEW_TEXT;

const countsText = ({ additions, deletions, files }: ChangeCounts) =>
  `${countOf(files, REVIEW_TEXT.files)} ${added}${additions} ${removed}${deletions}`;

/** Says that something is another one here than on GitHub. */
const differing = (here: string, github: string): Told => ({
  kind: 'warning',
  text: [
    REVIEW_TEXT.differs,
    `${countsHere} ${here}`,
    `${countsGithub} ${github}`,
  ].join(separator),
});

/** Makes the second step without its files. */
export function pullShown(
  opened: OpenedPull,
  { commits, diff, isRenewing, of, problems }: OpenState,
  waiting: Unsent,
): PullShown {
  const { severalBases } = diff ?? {};
  // Until new commits are compared, what is shown belongs to those before, which GitHub counts no more.
  const isCompared = diff?.facts.head === opened.facts.head;
  const differs = isCompared ? diff?.differs : undefined;
  const listed = commits?.length ?? opened.commits;
  const { opening, pages } = problems;
  return {
    about: aboutOf(opened, countUnsent(waiting)),
    ...{ isRenewing, of },
    isBehind: diff !== undefined && !isCompared,
    commits: (commits ?? []).map(({ author, authorTime, id, title }) => ({
      ...{ id, at: authorTime, title: cleanText(title) },
      author: cleanText(author),
    })),
    told: [
      ...(diff && !isCompared && waiting.comments.length > 0
        ? [{ kind: 'note', text: REVIEW_TEXT.newCommits } as const]
        : []),
      ...(opening ? [toldOf(opening)] : []),
      ...(problems.commits ? [toldOf(problems.commits)] : []),
      ...(pages
        ? [
            {
              ...toldOf(pages),
              text: [REVIEW_TEXT.pages, toldOf(pages).text].join(separator),
            },
          ]
        : []),
      ...(differs
        ? [differing(countsText(differs.here), countsText(differs.github))]
        : []),
      ...(isCompared && listed !== opened.commits
        ? [
            differing(
              countOf(listed, REVIEW_TEXT.commits),
              countOf(opened.commits, REVIEW_TEXT.commits),
            ),
          ]
        : []),
      ...(severalBases
        ? [{ kind: 'warning', text: REVIEW_TEXT.severalBases } as const]
        : []),
    ],
  };
}
