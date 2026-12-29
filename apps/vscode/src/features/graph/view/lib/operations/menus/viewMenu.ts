import type { GraphColumns, GraphForm } from '#vscode/features/graph/host';
import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';

/** What the menu of the view changes. */
export interface ViewNeeds {
  readonly onColumns: (columns: GraphColumns) => void;
  /** @param change - What becomes another one; all else stays as it is by then. */
  readonly onForm: (change: Partial<GraphForm>) => void;
}

const COLUMNS = ['date', 'author', 'commit'] as const;
const ORDERS = ['date', 'author-date', 'topology'] as const;
const PARTS = ['firstParentOnly', 'hidesTags', 'hidesStashes'] as const;

/**
 * Makes the menu for what is used now and then: the columns, the order, and which rows there are.
 * @param isPicking - Whether picked branches are shown alone, which no stash is among.
 */
export const viewMenu = (
  columns: GraphColumns,
  form: GraphForm,
  isPicking: boolean,
  { onColumns, onForm }: ViewNeeds,
): readonly MenuItem[] => [
  ...COLUMNS.map((name): MenuItem => ({
    ...{ label: BAR_WORDS.columns[name], isOn: columns[name] },
    onPress: () => onColumns({ ...columns, [name]: !columns[name] }),
  })),
  'line',
  ...ORDERS.map((order): MenuItem => ({
    ...{ label: BAR_WORDS.orders[order], isOn: form.order === order },
    onPress: () => onForm({ order }),
  })),
  'line',
  ...PARTS.map((name): MenuItem => ({
    ...{ label: BAR_WORDS.parts[name], isOn: form[name] },
    ...(isPicking && name === 'hidesStashes'
      ? { why: BAR_WORDS.resting }
      : { onPress: () => onForm({ [name]: !form[name] }) }),
  })),
];
