import { PULL_TEXT } from '@tools/pull-words';
import { GRAPH_WORDS } from '../../constants/presentation';
import type { RowPull } from '../../types/row';

/** Names a pull request with its state, as far as that is known, in the words of the hover. */
export const pullName = ({ number, state }: RowPull): string =>
  [`${GRAPH_WORDS.pull} #${number}`, state && PULL_TEXT.states[state].text]
    .filter(Boolean)
    .join(', ');
