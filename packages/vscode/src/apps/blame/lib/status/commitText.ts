import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { nameInLine } from '#vscode/tools/commit-facts';
import {
  cleanText,
  cutColumns,
  escapeIcons,
} from '@plumbline/core/tools/safe-text';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { PRESENTATION } from '../../constants/presentation';
import { broughtBy, PULL_TEXT } from '#vscode/tools/pull-words';
import { authorAndTime } from '../format/authorAndTime';

/** What the item says of a line. */
export interface LineText {
  /** For the bar, where VS Code draws `$(id)` as an icon. */
  readonly text: string;
  /** For a screen reader: the whole name, and words in place of icons. */
  readonly spoken: string;
}

/**
 * Tells who wrote a commit, when, and which pull request brought it (card `len-26`):
 * `Ann Example, 3 days ago · #12`. Its state is for the hover and for a screen reader.
 * @param trace - What is known of its pull request; nothing is said while there is none.
 * @param nowSeconds - The present, in Unix seconds.
 */
export function commitText(
  { authorName, authorTime }: CommitInfo,
  trace: PullTrace | undefined,
  nowSeconds: number,
): LineText {
  const { authorColumns } = PRESENTATION.statusItem;
  const name = cleanText(authorName);
  const shown = escapeIcons(cutColumns(nameInLine(name), authorColumns));
  const said = (one: string) => authorAndTime(one, authorTime, nowSeconds);
  const [text, spoken] = [said(shown), said(name)];
  const pull = broughtBy(trace);
  if (pull === undefined) {
    return { text, spoken };
  }
  const { label, separator, states } = PULL_TEXT;
  const state = pull.state === undefined ? '' : ` ${states[pull.state].text}`;
  return {
    text: `${text}${separator}#${pull.number}`,
    spoken: `${spoken}, ${label}${pull.number}${state}`,
  };
}
