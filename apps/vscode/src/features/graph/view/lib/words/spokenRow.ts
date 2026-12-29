import type { RowFacts } from '../../types/row';
import { shortId } from '#vscode/tools/commit-facts';

/** Says all of a commit in one, as a screen reader is told of its row. */
export function spokenRow({ id, labels, words }: RowFacts): string {
  return [
    ...labels.map(({ told }) => told),
    words?.subject,
    words?.author,
    shortId(id),
  ]
    .filter(Boolean)
    .join(', ');
}
