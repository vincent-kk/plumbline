import {
  readTitleNumber,
  type PullTrace,
} from '@plumbline/core/tools/pr-trace';
import { cleanText, upTo } from '@plumbline/core/tools/safe-text';
import { datedAge, formatShortAge } from '#vscode/tools/time-words';
import {
  containingPull,
  pullIcon,
  pullWords,
  withoutPullNumber,
} from '#vscode/tools/pull-words';
import { COMMIT_TEXT, shortId } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { HistoryChange } from '../../types/history';

/** What the row of a commit says, in plain texts. */
export interface HistoryRow {
  readonly icon: string;
  /** The theme color of the icon, for a pull request whose state is known. */
  readonly color?: string;
  /** Such as `#12 Measure the lean`. */
  readonly label: string;
  /** How old it is, such as `3d`; the tooltip has it in full. */
  readonly age: string;
  /** Who. */
  readonly detail: string;
  readonly tooltip: string;
  /** What a screen reader says: the icon's meaning too. */
  readonly spoken: string;
  /** The page of the pull request. */
  readonly pullUrl?: string;
}

/**
 * Writes the row of a commit in a history.
 * @param trace - What is known of its pull requests.
 * @param timeZone - The zone of dates; local when omitted.
 */
export function historyRow(
  change: HistoryChange,
  trace: PullTrace | undefined,
  nowSeconds: number,
  timeZone?: string,
): HistoryRow {
  const { authorName, authorTime, commit, path, previous, summary } = change;
  const { panel } = SIDE_BAR;
  const pull = containingPull(trace);
  const number = pull?.number ?? readTitleNumber(summary);
  const cut = (text: string) => upTo(cleanText(text), COMMIT_TEXT.titleLimit);
  const said = pull && pullWords(pull, trace, nowSeconds, summary);
  // The number stands before the title here.
  const title = cut(withoutPullNumber(summary, number)) || shortId(commit);
  const label = number === undefined ? title : `#${number} ${title}`;
  const { age, dated } = datedAge(nowSeconds, authorTime, timeZone);
  const author = cleanText(authorName);
  const saying = (time: string) => [time, author].join(panel.separator);
  const look = pull && said && pullIcon(pull, said.unknownIcon);
  const pullLine = said && [said.name, said.tail].filter(Boolean).join(' ');
  const cameFrom =
    previous !== undefined && previous.path !== (path ?? previous.path)
      ? `${SIDE_BAR.history.from} ${cleanText(previous.path)}`
      : undefined;
  return {
    icon: look?.icon ?? panel.changeIcon,
    ...(look?.color !== undefined && { color: look.color }),
    label,
    age: formatShortAge(nowSeconds, authorTime),
    detail: author,
    tooltip: [cut(summary), saying(dated), pullLine, cameFrom]
      .filter(Boolean)
      .join('\n'),
    spoken: [label, said?.tail, age, author].filter(Boolean).join(', '),
    ...(pull?.url !== undefined && { pullUrl: pull.url }),
  };
}
