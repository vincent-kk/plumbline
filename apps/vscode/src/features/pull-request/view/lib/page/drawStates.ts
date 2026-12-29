import { element } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { ListShown, PullRow } from '../../types/told';
import { coloredIcon } from './coloredIcon';

type Look = readonly [icon: Parameters<typeof coloredIcon>[0], look: string];
const DECISIONS: Readonly<Record<NonNullable<PullRow['decision']>, Look>> = {
  approved: ['pass', 'good'],
  'changes-requested': ['diff-single', 'bad'],
  'review-required': ['eye', 'quiet'],
};
const CHECKS: Readonly<Record<NonNullable<PullRow['checks']>, Look>> = {
  passed: ['pass', 'good'],
  failed: ['error', 'bad'],
  pending: ['watch', 'wait'],
  unknown: ['question', 'quiet'],
};
const looksOf = ({ checks, decision }: PullRow) => [
  decision && ([...DECISIONS[decision], TEXTS.decisions[decision]] as const),
  checks && ([...CHECKS[checks], TEXTS.checks[checks]] as const),
];

/** Draws what the reviewers and the checks say. It is only read, so nothing of it looks like a button or a box. */
export const drawStates = (pull: PullRow): readonly HTMLElement[] =>
  looksOf(pull).flatMap((look) =>
    look === undefined
      ? []
      : [
          element(
            'span',
            { class: 'said' },
            coloredIcon(look[0], look[1]),
            look[2],
          ),
        ],
  );

/**
 * Draws them as two icons at the end of a row. Their place is kept while they are not known, so that nothing moves when
 * they come.
 */
export const drawMarks = (
  pull: PullRow,
  marks: ListShown['marks'],
  whyMissing: string,
): HTMLElement =>
  element(
    'span',
    {
      class: 'end marks',
      ...(marks === 'failed' && { title: whyMissing }),
    },
    ...looksOf(pull).map((look) =>
      element(
        'span',
        { class: 'mark', ...(look && { title: look[2], label: look[2] }) },
        ...(look ? [coloredIcon(look[0], look[1])] : []),
      ),
    ),
  );
