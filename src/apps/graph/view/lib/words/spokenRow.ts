import type { RowFacts } from '../../types/row';
import { pullName } from './pullName';
import { rowTitle } from './rowTitle';
import { shortId } from '@tools/commit-facts';

/** Says all of a commit in one, as a screen reader is told of its row. */
export function spokenRow({ id, labels, words }: RowFacts): string {
  const pull = words?.pull;
  return [
    ...labels.map(({ told }) => told),
    pull && pullName(pull),
    words && rowTitle(words),
    words?.author,
    shortId(id),
  ]
    .filter(Boolean)
    .join(', ');
}
