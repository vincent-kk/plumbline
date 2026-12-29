import { LIMITS } from '../../constants/limits';
import type { Note, NoteAct } from '../../types/note';
import { FIELD } from './fields';
import { wordOf } from './wordOf';
import {
  anyOf,
  listOf,
  oneOf,
  optional,
  type Reader,
  shape,
  text,
} from '#vscode/tools/page-messages';

type Of<K extends NoteAct['kind']> = Extract<NoteAct, { readonly kind: K }>;

/** What a button may do; a kind without a reader does not compile. */
const ACTS: { readonly [K in NoteAct['kind']]: Reader<Of<K>> } = {
  copy: shape({ kind: oneOf('copy'), text: text(LIMITS.noteMax) }),
  'open-terminal': shape({ kind: oneOf('open-terminal'), run: FIELD.given }),
  operation: anyOf<Of<'operation'>>(
    shape({ kind: oneOf('operation'), operation: oneOf('fetch') }),
    shape({
      ...{ kind: oneOf('operation'), ref: FIELD.ref, commit: FIELD.id },
      operation: oneOf('forget-remote-branch'),
    }),
  ),
  unfilter: shape({ kind: oneOf('unfilter'), seek: FIELD.given }),
};
const act = anyOf<NoteAct>(...Object.values(ACTS));

/** The fields of what the page has shown. */
export const NOTE_FIELDS = {
  tone: wordOf<Note['tone']>({ done: true, attention: true, failed: true }),
  text: text(LIMITS.noteMax),
  output: optional(text(LIMITS.noteMax)),
  buttons: listOf<Note['buttons'][number]>(
    shape({ label: FIELD.name, act }),
    LIMITS.noteButtonsMax,
  ),
} as const;
