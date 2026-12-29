import type { KnownPull } from '#vscode/features/graph/host';
import { circumstanceRow, PULL_TEXT } from '#vscode/tools/pull-words';
import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import { HOST_REFUSALS } from '#vscode/features/graph/view/constants/refusals';
import type { MenuEntry } from '#vscode/features/graph/view/types/menuItem';

/** What a press on the pull request of a commit does. */
export interface PullActs {
  /** Opens the page of the one with this number. */
  readonly onOpen: (number: number) => void;
  /** Has GitHub asked. */
  readonly onLookUp: () => void;
}

type Unknown = Extract<KnownPull, { readonly kind: 'unknown' }>;

const reasonOf = ({ authSource, circumstance, ...about }: Unknown) => {
  if (circumstance === undefined) {
    return HOST_REFUSALS['read-failed'];
  }
  const row = circumstanceRow(about, circumstance, undefined, authSource);
  return [row.text, row.detail].filter(Boolean).join(PULL_TEXT.separator);
};

/** Says in the menu of a commit what is known of its pull request, in one entry whatever that is. */
export function pullEntry(
  pull: KnownPull,
  { onLookUp, onOpen }: PullActs,
): MenuEntry {
  const { circumstances, grades, lookUp } = PULL_TEXT;
  const opening = { label: BAR_WORDS.openPull, icon: PULL_TEXT.open.icon };
  switch (pull.kind) {
    case 'number': {
      const { number } = pull;
      const label = `${opening.label} #${number}`;
      return { ...opening, label, onPress: () => onOpen(number) };
    }
    case 'none':
      return { ...opening, label: grades.none.text, why: grades.none.text };
    case 'waiting':
      return { ...opening, why: circumstances['looking-up'].text };
    case 'unasked': {
      const { icon, text } = lookUp;
      return { label: text, icon, onPress: onLookUp, stays: true };
    }
    case 'unknown':
      return { ...opening, why: reasonOf(pull) };
  }
}
