import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { PULL_TEXT } from '../constants/pullText';

/** Says below the pull requests of a commit that there is none, and which other number the history names. */
export function pullNotes(
  trace: Pick<PullTrace, 'grade' | 'localNumber'> | undefined,
): { readonly icon: string; readonly text: string }[] {
  const { grades, label, localNumber } = PULL_TEXT;
  const other = trace?.localNumber;
  return [
    ...(trace?.grade === 'none' ? [grades.none] : []),
    ...(other === undefined
      ? []
      : [
          {
            icon: localNumber.icon,
            text: `${localNumber.text} ${label}${other}`,
          },
        ]),
  ];
}
