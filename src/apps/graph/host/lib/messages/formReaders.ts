import type {
  GraphColumns,
  GraphFilters,
  GraphForm,
} from '../../types/graphForm';
import { FIELD } from './fields';
import { wordOf } from './wordOf';
import {
  flag,
  optional,
  type Reader,
  shape,
  whole,
} from '@tools/page-messages';

/** What the user can choose about the graph. */
interface Choices {
  readonly filters: GraphFilters;
  readonly form: GraphForm;
  readonly columns: GraphColumns;
}

/** Ten years. */
const DAYS_MAX = 3_650;

/** The width of a column in pixels, up to more than any screen has. */
const pixels = optional(whole(1, 10_000));

/** How each choice is read, from the page and from what was stored. */
export const FORM_READERS: {
  readonly [K in keyof Choices]: Reader<Choices[K]>;
} = {
  filters: shape<GraphFilters>({
    ...{ hidesInactive: flag, hidesLocal: flag, hidesRemote: flag },
    inactiveDays: whole(1, DAYS_MAX),
  }),
  form: shape<GraphForm>({
    order: wordOf<GraphForm['order']>({
      ...{ date: true, 'author-date': true, topology: true },
    }),
    ...{ firstParentOnly: flag, hidesTags: flag, hidesStashes: flag },
    ...{ onlyBranches: FIELD.refs, hiddenRemotes: FIELD.refs },
  }),
  columns: shape<GraphColumns>({
    ...{ date: flag, author: flag, commit: flag, pull: flag },
    ...{ dateWidth: pixels, authorWidth: pixels, pullWidth: pixels },
  }),
};
