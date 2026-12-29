import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { detailsModel } from '#vscode/features/commit-details/lib/model/detailsModel';
import { detailsPage } from '#vscode/features/commit-details/lib/page/detailsPage';
import type { ContainingPull } from '../data/pullsByCommit';
import type { MadeUpCommit } from '../data/madeUpRepository';
import type { HostMessage } from '#vscode/features/graph/host';
import { SAMPLE_IMAGE } from '../../world/pictures';
import { authorFigure } from '#vscode/tools/author-pictures/lib/draw/authorFigure';
import { framedImage } from '#vscode/tools/author-pictures/lib/draw/framedImage';

type Details = Extract<HostMessage, { readonly kind: 'details' }>;

const URL = 'https://github.com/o/r';
/** What is drawn for an author: the picture that is there, or the figure in its place. */
export const DRAWN = {
  picture: framedImage(SAMPLE_IMAGE),
  figure: authorFigure(),
};
/** The one author whose picture is not there. */
const UNPICTURED = 'Cho Placeholder';
const FILES = [
  ['src/measure/wall.ts', 'modified'],
  ['src/measure/hinge.ts', 'added'],
  ['src/measure/__tests__/wall.test.ts', 'modified'],
  ['docs/manual.md', 'modified'],
  ['src/report/print.ts', 'renamed'],
  ['src/old/level.ts', 'deleted'],
] as const;
const BODY =
  'A door that stands open hides its hinges, so the lean was taken from the frame alone. The hinges are now looked for on both sides first.\n\nFollows #31.';

/** Tells of a commit as `Commit Details` and `Changed Files` do, by the product's own code. */
export function readDetails(
  pull: ContainingPull | undefined,
  {
    at,
    author,
    body = BODY,
    commit,
    files: changed,
    otherPull,
    subject,
  }: MadeUpCommit,
  nowSeconds: number,
  picture = author === UNPICTURED ? DRAWN.figure : DRAWN.picture,
): Pick<Details, 'piece' | 'files'> {
  const size = parseInt(commit.slice(0, 2), 16);
  const files = (changed ?? FILES.slice(0, 1 + (size % FILES.length))).map(
    ([path, status], index): CommitFile => ({
      ...{ path, status, oldMode: '100644', newMode: '100644' },
      ...{ oldId: '', newId: '' },
      additions: status === 'deleted' ? 0 : 3 + ((size + index) % 40),
      deletions: status === 'added' ? 0 : (size + index) % 12,
    }),
  );
  const worktree = {
    ...{ root: '/', gitDir: '/.git', commonDir: '/.git', partialClone: false },
  };
  const model = detailsModel(
    {
      subject: { kind: 'commit', worktree, commit },
      info: {
        authorName: author,
        authorMail: 'made-up@example.invalid',
        authorTime: at,
        summary: subject,
      },
      message: `${subject}\n\n${body}`,
      commits: new Map(),
      files: { files, total: files.length },
      picture,
      trace: {
        isStored: false,
        grade: pull ? 'confirmed' : 'none',
        repositoryUrl: URL,
        host: 'github.com',
        ...(pull && {
          pulls: [
            {
              ...{ number: pull.number, state: pull.state, at },
              ...{ url: `${URL}/pull/${pull.number}`, title: pull.knownAs },
            },
            ...(otherPull
              ? [
                  {
                    ...{ ...otherPull, state: 'open' as const, at },
                    url: `${URL}/pull/${otherPull.number}`,
                  },
                ]
              : []),
          ],
        }),
      },
    },
    nowSeconds,
  );
  return {
    piece: detailsPage({ ...model, isInGraph: true }),
    files: {
      files: files.map((file) => ({ ...file, canCompare: true })),
      total: files.length,
    },
  };
}
