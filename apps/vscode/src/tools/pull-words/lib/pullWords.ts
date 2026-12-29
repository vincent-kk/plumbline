import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { PULL_TEXT } from '../constants/pullText';
import { formatRelativeTime } from '#vscode/tools/time-words';
import type { ShownPull } from './shownPulls';
import { withoutPullNumber } from './withoutPullNumber';

/** What a row tells of a pull request, as plain texts; the hover and the side bar draw them. */
export interface PullWords {
  /**
   * Its title, `PR #12` while the title is not known, or `#12` when it is that of the commit, which stands above.
   */
  readonly name: string;
  /**
   * Such as `#12 merged 2 days ago`, without a number that the name has, and its grade where that says more.
   */
  readonly tail: string;
  /** What is doubtful about the number. */
  readonly note?: { readonly icon: string; readonly text: string };
  /** The tooltip of the name. */
  readonly tip: string;
  /** Its icon while its state is not known. */
  readonly unknownIcon: string;
}

/**
 * Writes what is known of a pull request of a commit.
 * @param summary - The title of that commit, as it is shown above.
 */
export function pullWords(
  { number, url, title: written, state, at }: ShownPull,
  trace: PullTrace | undefined,
  nowSeconds: number,
  summary: string,
): PullWords {
  const { grades, label, notes, rewritten, separator, states, tipLimit } =
    PULL_TEXT;
  // The grade and the note are those of the one number that was found, not of the others.
  const isFound = number === trace?.number;
  const grade = isFound && trace.grade ? grades[trace.grade] : undefined;
  const title = cleanText(written ?? '');
  const isKnown = title !== '' && state !== undefined;
  const isSame = cleanText(withoutPullNumber(summary, number)) === title;
  const since =
    at === undefined ? '' : ` ${formatRelativeTime(nowSeconds, at)}`;
  const isDoubted = grade?.text === grades.unconfirmed.text;
  const tail = [
    ...(isKnown
      ? [`${isSame ? '' : `#${number} `}${states[state].text}${since}`]
      : []),
    ...(grade && (isDoubted || !isKnown) ? [grade.text] : []),
  ].join(separator);
  const note = isFound && trace.note ? notes[trace.note] : undefined;
  return {
    name: !isKnown ? `${label}${number}` : isSame ? `#${number}` : title,
    tail,
    ...(note && { note }),
    tip: [
      isKnown ? title.slice(0, tipLimit) : (url ?? ''),
      ...(isFound && trace.isRewritten ? [rewritten] : []),
    ].join(separator),
    unknownIcon: (grade ?? grades.open).icon,
  };
}
