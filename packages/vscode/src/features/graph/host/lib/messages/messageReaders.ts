import { ACTS as PIECE_ACTS } from '#vscode/features/commit-details/piece';
import { LIMITS } from '../../constants/limits';
import type { PageMessage, Search } from '../../types/pageMessage';
import { FIELD, SAID } from './fields';
import { FORM_READERS } from './formReaders';
import { NOTE_FIELDS } from './noteFields';
import { wordOf } from './wordOf';
import {
  flag,
  oneOf,
  optional,
  type Reader,
  shape,
  text,
  where,
} from '#vscode/tools/page-messages';

type Kind = PageMessage['kind'];
type Of<K extends Kind> = Extract<PageMessage, { readonly kind: K }>;

const { given, place, row, rows } = FIELD;

const OF_GRAPH = { ...SAID, graph: given };

const plain = <const K extends Kind>(kind: K) => ({
  ...SAID,
  kind: oneOf(kind),
});
const ofRun = <const K extends Kind>(kind: K) => ({
  ...plain(kind),
  run: given,
});

/** How each message is read, but for those about an operation; one without a reader does not compile. */
export const MESSAGE_READERS: {
  readonly [K in Exclude<Kind, 'preview' | 'run'>]: Reader<
    Extract<PageMessage, { readonly kind: K }>
  >;
} = {
  ready: shape({ kind: oneOf('ready') }),
  'choose-repository': shape({ ...plain('choose-repository'), place }),
  filter: shape({ ...plain('filter'), filters: FORM_READERS.filters }),
  form: shape({ ...plain('form'), form: FORM_READERS.form }),
  columns: shape({ ...plain('columns'), columns: FORM_READERS.columns }),
  'files-view': shape({ ...plain('files-view'), isList: flag }),
  refresh: shape(plain('refresh')),
  visible: where(
    shape<Of<'visible'>>({
      ...{ ...OF_GRAPH, kind: oneOf('visible') },
      ...{ first: row, last: row },
    }),
    ({ first, last }) => first <= last && last - first < LIMITS.visibleMax,
  ),
  select: shape({ ...OF_GRAPH, kind: oneOf('select'), rows }),
  details: shape({ ...OF_GRAPH, kind: oneOf('details'), row }),
  compare: shape<Of<'compare'>>({
    ...{ ...OF_GRAPH, kind: oneOf('compare') },
    rows: (value) => {
      const [older, newer, ...more] = rows(value)?.value ?? [];
      return older === undefined || newer === undefined || more.length > 0
        ? undefined
        : { value: [older, newer] };
    },
  }),
  file: shape({
    ...{ ...plain('file'), details: given, file: place },
    path: text(LIMITS.pathMax),
    act: wordOf<Of<'file'>['act']>({
      ...{ 'open-change': true, 'open-file': true, 'copy-path': true },
    }),
  }),
  'piece-act': shape<Of<'piece-act'>>({
    ...{
      ...plain('piece-act'),
      details: given,
      name: oneOf(...PIECE_ACTS),
    },
    at: optional(place),
  }),
  'follow-pull': shape({ ...OF_GRAPH, kind: oneOf('follow-pull'), row }),
  'leave-pull': shape(plain('leave-pull')),
  'look-up-pull': shape({ ...plain('look-up-pull'), follow: given }),
  'open-pull': shape({
    ...{ ...OF_GRAPH, kind: oneOf('open-pull') },
    ...{ row, number: given },
  }),
  search: shape({
    ...plain('search'),
    search: shape<Search>({
      text: text(LIMITS.queryMax),
      ...{ isCaseSensitive: flag, isPattern: flag },
    }),
  }),
  'open-source-control': shape(plain('open-source-control')),
  notify: shape<Of<'notify'>>({ ...plain('notify'), ...NOTE_FIELDS }),
  unfilter: shape({ ...plain('unfilter'), seek: given }),
  optimize: shape(plain('optimize')),
  cancel: shape(ofRun('cancel')),
  'force-stop': shape({ ...ofRun('force-stop'), step: FIELD.name }),
  'open-terminal': shape(ofRun('open-terminal')),
};
