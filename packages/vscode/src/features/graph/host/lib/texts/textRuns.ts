import type { CommitText } from '@plumbline/core/features/graph/data';
import type { RowText, RowTexts } from '../../types/hostMessage';
import { rowTextOf } from './rowTextOf';

/**
 * Collects texts into runs of rows that follow each other, as the page is told them.
 * @param texts - Rows with their texts, from the top.
 * @param most - The rows of a run at most.
 */
export function textRuns(
  texts: Iterable<readonly [number, CommitText]>,
  most = Infinity,
): readonly RowTexts[] {
  const runs: { readonly first: number; readonly texts: RowText[] }[] = [];
  for (const [row, text] of texts) {
    const last = runs.at(-1);
    const isNext = last !== undefined && last.first + last.texts.length === row;
    if (isNext && last.texts.length < most) {
      last.texts.push(rowTextOf(text));
    } else {
      runs.push({ first: row, texts: [rowTextOf(text)] });
    }
  }
  return runs;
}
