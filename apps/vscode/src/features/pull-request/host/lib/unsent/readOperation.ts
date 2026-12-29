import {
  flag,
  listOf,
  number,
  oneOf,
  optional,
  shape,
  text,
} from '#vscode/tools/page-messages';
import { MOST_COMMENT_CHARACTERS } from '../../constants/commentLimit';
import { MOST_COMMENTS } from '../../constants/sending';
import type { UnsentComment, UnsentOperation } from '../../types/unsent';

const id = text(64);
const path = text(4096);
const line = number(1, 2 ** 31 - 1);
const body = text(MOST_COMMENT_CHARACTERS);
const at = number(0, Number.MAX_SAFE_INTEGER);
const verdict = oneOf('comment', 'approve', 'request-changes');
const comment = {
  ...{ id, commit: id, path },
  ...{ line, startLine: optional(line), body },
};

const READERS: readonly ((
  value: unknown,
) => { readonly value: UnsentOperation } | undefined)[] = [
  shape({ op: oneOf('tick'), path, isViewed: flag, blob: id }),
  shape<Extract<UnsentOperation, { op: 'untick' }>>({
    ...{ op: oneOf('untick'), path },
    was: optional(shape({ isViewed: flag, blob: id })),
  }),
  shape({ op: oneOf('mark'), path, isViewed: flag, blob: id }),
  shape<Extract<UnsentOperation, { op: 'comment' }>>({
    ...{ op: oneOf('comment'), ...comment },
  }),
  shape({ op: oneOf('drop'), id }),
  shape({ op: oneOf('draft'), verdict, body }),
  shape<Extract<UnsentOperation, { op: 'attempt' }>>({
    ...{ op: oneOf('attempt'), id, at, githubAt: optional(at) },
    ...{ commit: id, verdict, body },
    comments: listOf(shape<UnsentComment>(comment), MOST_COMMENTS),
  }),
  shape({ op: oneOf('lost'), id, at }),
  shape({ op: oneOf('arrived'), id }),
  shape({ op: oneOf('closed'), id }),
  shape({ op: oneOf('review'), id }),
];

/** Reads an operation by its form; nothing for what is none. */
export function readOperation(value: unknown): UnsentOperation | undefined {
  for (const read of READERS) {
    const found = read(value);
    if (found !== undefined) {
      return found.value;
    }
  }
  return undefined;
}
